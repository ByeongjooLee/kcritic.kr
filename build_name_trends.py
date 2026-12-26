# -*- coding: utf-8 -*-
"""인물·주제별 연구 동향 묶음 (시안, 2026-12-06) → site/data/trend/

통합검색에서 이름이나 주제어를 찾으면 그것이 어떻게 연구돼 왔는지를 함께 보이기 위한 집계다. 생성형 모델은 쓰지 않는다 — 세기만 한다.

  py -X utf8 build_name_trends.py --kci-records <KCI_현대문학_2000-2026/참고문헌_API> \
      --kw-cache <저장소 밖 폴더>/kci_keywords.json [--thesis-index <학술연구 Worker>/private/index.json] [--as-of YYYY-MM-DD]

묶음의 열쇠 = key_of(질문) (한글·숫자·영문만 남기고 붙여 쓴 것 — kc-trend.js 의 key() 와 같아야 한다).

인물 (한 인물 = 한 이름; 같은 이름의 다른 사람은 가르지 못한다)
  · 한 낱말 이름(김수영): 제목에 이름이 낱말로 있거나(세 글자 이상은 낱말 앞머리도 — 김수영론) 저자 키워드가 그 이름인 논문.
    두 글자 이름은 보통명사와 겹치기 쉬워, 글 자료·박사논문 태그로 인물임이 확인된 이름만 낱말로 세고 현대문학으로 판정된 논문에서만 센다.
  · 띄어 쓴 이름(발터 벤야민): 붙여 쓴 온이름(발터벤야민)이 제목에 있거나 키워드이면 세고, 마지막 낱말(벤야민)이 다른 띄어 쓴 이름과
    겹치지 않으면 그 낱말로도 센다. 그 낱말만으로 따로 올라 있는 인물(「벤야민」)은 같은 묶음으로 합친다.
  · 박사논문: 공개 태그의 주요 인물이거나 제목에 이름이 있거나, 본문에서 비중 있게 다룬 논문(검색 색인의 비중 ≥ CENTRAL).
  · 현장비평: 그 인물을 다루거나 인용한 글(essays.json 의 subjects·theorists).

주제 (학술지 논문 저자 키워드로 자주 쓰이는 말 · 현장비평 개념어 · 박사논문 공개 태그의 개념어)
  · 학술지 논문: 저자 키워드가 그 말이거나 제목에 그 말이 낱말로 있는 논문 — 현대문학으로 판정된 논문에서만.
  · 박사논문: 공개 태그의 개념어이거나 제목에 그 말이 있는 논문.  · 현장비평: 개념어로 붙은 글.
  · 너무 흔한 말(논문 GENERIC_MAX 편 넘게 걸리는 말)과 「연구·양상」 같은 말은 주제로 치지 않는다. 인물 이름과 같은 말은 인물 묶음이 차지한다.

묶음에 싣는 것: 연도별 편수, 저자 키워드의 편수(전체·시기별), 박사논문 공개 태그·비평 개념어의 편수, 함께 다뤄진 인물,
많이 인용된 학술지 논문(이미 공개된 서지와 수집 범위 안 피인용 수). 논문별 키워드·초록·본문·벡터·경로는 싣지 않는다.
KCI 기록 원본(초록 포함)과 키워드 캐시는 저장소 밖에만 둔다.
"""
import argparse, collections, hashlib, json, math, os, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / "site" / "data" / "trend"
NS = 64
CENTRAL = 0.1          # 박사논문: 본문 비중이 이 값 이상이면 「비중 있게 다룬」 논문으로 센다
MIN_ITEMS = 3          # 인물: 세 갈래를 합쳐 이만큼은 있어야 묶음을 만든다
TOPIC_MIN = 10         # 주제: 세 갈래를 합쳐 이만큼
GENERIC_MAX = 2500     # 주제: 학술지 논문이 이보다 많이 걸리면 너무 흔한 말로 보고 뺀다
KW_TOPIC_DF = 20       # 저자 키워드가 이만큼의 논문에 붙어 있으면 주제 후보
CONCEPT_TOPIC_DF = 5   # 현장비평 개념어가 이만큼의 글에 붙어 있으면 주제 후보
TAG_TOPIC_DF = 10      # 박사논문 공개 태그의 개념어가 이만큼의 논문에 붙어 있으면 주제 후보
PERIODS = [("2000–2009", 2000, 2009), ("2010–2019", 2010, 2019), ("2020–2026", 2020, 2026)]
PARTS = ["에게서", "에서의", "으로의", "에서", "에게", "으로", "이라는", "의", "은", "는", "이", "가", "을", "를", "과", "와", "에", "도", "만", "로"]
NAME_PARTS = PARTS + ["론", "시", "論"]     # 이름 뒤에는 「론」「시」도 붙는다(김수영론·김수영시)
TOPIC_PARTS = PARTS + ["론", "적", "적인"]   # 주제어 뒤에는 「론」「적」(모더니즘론·모더니즘적)
TOK = re.compile(r"[0-9가-힣]+")
HAN = re.compile(r"[가-힣]+")
# 두 글자 이름 가운데 보통명사와 같은 것: 인물로 세지 않는다(주제어로 센다)
COMMON = {"은유", "모순", "구상", "이성", "정원", "지연", "고원", "유정"}
# 주제로 치지 않는 말
STOP_TOPICS = {"연구", "문학", "한국문학", "현대문학", "작품", "의미", "양상", "고찰", "비교", "분석", "특징", "방법", "문제", "관계", "한국", "의식", "인식", "변화", "과정", "구조",
               "소설", "시", "현대시", "현대소설", "한국현대시", "한국현대소설", "한국소설", "한국시", "작가", "시인", "문학사", "한국문학사", "텍스트", "서사", "담론"}


def shard(s):
    """열쇠 → 0~63. kc-trend.js 의 shard() 와 같아야 한다."""
    h = 0
    for ch in s: h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % NS


def key_of(s):
    """찾을 때의 열쇠: 한글·숫자·영문만 남기고 붙여 쓴다. kc-trend.js 의 key() 와 같아야 한다."""
    return re.sub(r"[^0-9a-z가-힣]", "", str(s or "").lower())


def flat(s): return re.sub(r"\s+", "", str(s or ""))


def load_keywords(records, cache, ids):
    """KCI 기록(XML)에서 저자 키워드만 뽑는다 → {id: [키워드…]}. 캐시는 저장소 밖에 둔다."""
    cache = pathlib.Path(cache).resolve()
    assert ROOT not in cache.parents, "키워드 캐시는 저장소 밖에 둔다"
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    pat = re.compile(r"<keyword>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</keyword>", re.S)
    recall = 0x400000 | 0x1000        # OneDrive 자리 표시(내려받지 않은 파일)는 건너뛴다
    have = {}
    with os.scandir(records) as it:
        for e in it:
            if e.name.endswith(".xml") and e.name[:-4] in ids:
                if not (getattr(e.stat(), "st_file_attributes", 0) & recall): have[e.name[:-4]] = e.path
    out = {}
    for i in sorted(have):
        try: s = open(have[i], encoding="utf-8", errors="replace").read()
        except OSError: continue
        m = re.search(r"<keyword-group>(.*?)</keyword-group>", s, re.S)
        out[i] = [k.strip() for k in pat.findall(m.group(1))] if m else []
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    return out


def clean_kw(raw):
    """「한글(English)」 꼴에서 한글 쪽만. 한글·한자가 없는 키워드는 버린다."""
    out = []
    for part in re.split(r"[;,]", raw):
        k = re.sub(r"\([^)]*\)?", " ", part)                      # 괄호 속(영문 병기)
        k = re.sub(r"[「」『』‘’“”\"'<>《》〈〉\[\]]", " ", k)
        k = re.sub(r"\s+", " ", k).strip(" -–—:./")
        if len(flat(k)) >= 2 and len(k) <= 30 and re.search(r"[가-힣一-鿿]", k): out.append(k)
    return out


class Docs:
    """글 묶음(학술지 논문 또는 박사논문)의 제목·키워드 색인. 낱말·앞머리·붙여 쓴 제목으로 인물·주제를 찾는다."""

    def __init__(self, rows):
        # rows: [(id, 제목, {키워드 열쇠…})]
        self.ids = [r[0] for r in rows]
        self.joined = []                                   # 붙여 쓴 제목(한글·숫자)
        self.name_tok = collections.defaultdict(set)       # 낱말 또는 낱말에서 이름 뒤 조사를 뗀 것 → 글 번호
        self.topic_tok = collections.defaultdict(set)      # 낱말 또는 낱말에서 주제어 뒤 조사를 뗀 것
        self.pre = collections.defaultdict(set)            # 낱말의 앞머리(3~8자)
        self.kw = collections.defaultdict(set)
        for n, (_i, title, kws) in enumerate(rows):
            toks = TOK.findall(title or "")
            self.joined.append("".join(toks))
            for t in set(toks):
                self.name_tok[t].add(n); self.topic_tok[t].add(n)
                for p in NAME_PARTS:
                    if t.endswith(p) and len(t) > len(p): self.name_tok[t[:-len(p)]].add(n)
                for p in TOPIC_PARTS:
                    if t.endswith(p) and len(t) > len(p): self.topic_tok[t[:-len(p)]].add(n)
                for L in range(3, min(len(t), 9)): self.pre[t[:L]].add(n)
            for k in kws: self.kw[k].add(n)

    def phrase(self, ph, hint):
        """붙여 쓴 구(둘 이상의 낱말)가 제목에 있는 글. hint = 구의 마지막 낱말(후보를 줄인다)."""
        cand = self.name_tok.get(hint, set()) | (self.pre.get(hint, set()) if len(hint) >= 3 else set())
        return {n for n in cand if ph in self.joined[n]}

    def person(self, tokens, phrases):
        got = set()
        for f in tokens:
            got |= self.name_tok.get(f, set()) | self.kw.get(f, set())
            if len(f) >= 3: got |= self.pre.get(f, set())
        for ph, hint in phrases: got |= self.kw.get(ph, set()) | self.phrase(ph, hint)
        return got

    def topic(self, key, single):
        got = set(self.kw.get(key, set()))
        if single: got |= self.topic_tok.get(key, set())
        elif len(key) >= 4: got |= {n for n, j in enumerate(self.joined) if key in j}
        return got


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kci-records", required=True)
    ap.add_argument("--kw-cache", required=True)
    ap.add_argument("--thesis-index", default="")
    ap.add_argument("--as-of", default="")
    a = ap.parse_args()
    J = lambda p: json.loads((ROOT / p).read_text(encoding="utf-8"))

    kci = J("site/data/kci-citations-public.json")
    arts = kci["articles"]
    off = set(J("kci_offfield.json")["ids"])
    research = J("site/data/research-public.json")["theses"]
    topics = {t["id"]: t for t in J("site/data/thesis-topics-public.json")["topics"]}
    essays = J("site/data/v2/essays.json")
    people = J("site/data/v2/people.json")
    concepts = J("site/data/concepts.json")

    # ── 글 묶음 색인 ───────────────────────────────────────────────────────────────
    kws = load_keywords(a.kci_records, a.kw_cache, set(arts))
    kw_of, df, surface = {}, collections.Counter(), collections.defaultdict(collections.Counter)
    for i, raw in kws.items():
        if i not in arts: continue
        ks = {}
        for r in raw:
            for k in clean_kw(r):
                if key_of(k): ks.setdefault(key_of(k), k)
        if ks:
            kw_of[i] = ks
            for key, s in ks.items(): df[key] += 1; surface[key][s] += 1
    show = {k: sorted(c.items(), key=lambda x: (-x[1], x[0]))[0][0] for k, c in surface.items()}
    n_kw = len(kw_of)
    aid = sorted(arts)
    AD = Docs([(i, arts[i]["title"], set(kw_of.get(i, ()))) for i in aid])
    infield = {n for n, i in enumerate(aid) if i not in off}
    th = {t["id"]: t for t in research}
    tid = sorted(th)
    TD = Docs([(i, th[i].get("title"), set()) for i in tid])
    tnum = {i: n for n, i in enumerate(tid)}

    # ── 인물 ──────────────────────────────────────────────────────────────────────
    # ent: {key, name, tokens(낱말로 찾는 꼴), phrases([(붙여 쓴 온이름, 마지막 낱말)]), pids(글 자료의 인물 id)}
    ents, alias = {}, {}                    # key → ent, 다른 열쇠 → key
    single, multi = {}, []                  # 한 낱말 이름 → [pid], 띄어 쓴 이름
    for p in people:
        parts = HAN.findall(p["name"])
        if not parts: continue
        if len(parts) == 1 and re.fullmatch(r"[가-힣]{2,10}", p["name"]): single.setdefault(p["name"], []).append(p["id"])
        elif len(parts) >= 2 or p["name"] != parts[0]: multi.append((p, parts))
    for t in topics.values():
        for n in t["people"]:
            if re.fullmatch(r"[가-힣]{2,10}", n): single.setdefault(n, [])
    pname = {p["id"]: p["name"] for p in people}
    trusted = {pname.get(s) for e in essays for s in (e.get("subjects") or []) + (e.get("theorists") or [])} | {n for t in topics.values() for n in t["people"]}
    last_count = collections.Counter(parts[-1] for _p, parts in multi)
    qid = lambda p: next((l["href"].rsplit("/", 1)[-1] for l in p.get("lod") or [] if "wikidata" in l["href"]), None)
    by_name = {p["name"]: p for p in people}
    common = {k for k, c in df.items() if c >= KW_TOPIC_DF} | {key_of(c["name"]) for c in concepts if c.get("essay_count", 0) >= CONCEPT_TOPIC_DF}
    hits = lambda docs, ph, last: len(docs.kw.get(ph, set()) | docs.phrase(ph, last))
    solo = lambda docs, last: len(docs.name_tok.get(last, set()) | docs.kw.get(last, set()))

    def surname_ok(p, parts):
        """띄어 쓴 이름을 마지막 낱말(성)만으로도 세어도 되는가. 근거가 있을 때만:
        ① 그 낱말만으로 따로 올라 있는 인물이 있고 서로 다른 사람이라는 표시(다른 Wikidata 번호)가 없다 — 둘을 한 묶음으로 합친다
        ② 따로 올라 있지 않으면: 온이름이 논문 제목·키워드에 실제로 나오고, 그 낱말이 세 글자 이상이며 흔한 말(주제어)이 아니고,
           그 낱말만 나오는 논문이 온이름이 나오는 논문의 10배를 넘지 않는다(「잭 런던」의 런던, 「러시 도시」의 도시를 거른다)"""
        last = parts[-1]
        if last_count[last] != 1 or len(last) < 2 or last in COMMON: return False
        if last in single:
            a, b = qid(p), qid(by_name.get(last) or {})
            return not (a and b and a != b)
        if len(parts) < 2 or len(last) < 3 or key_of(last) in common: return False
        full = hits(AD, "".join(parts), last) + hits(TD, "".join(parts), last)
        return full >= 1 and solo(AD, last) + solo(TD, last) <= 10 * full
    for p, parts in multi:
        key = key_of(p["name"])
        if not key or key in ents:
            if key in ents: ents[key]["pids"].add(p["id"])
            continue
        e = {"key": key, "name": p["name"], "tokens": set(), "phrases": [], "pids": {p["id"]}}
        if len(parts) >= 2: e["phrases"].append(("".join(parts), parts[-1]))
        last = parts[-1]
        if surname_ok(p, parts):                                                 # 성(마지막 낱말)만으로도 찾는다
            e["tokens"].add(last); e["al"] = last
            if last in single: e["pids"].update(single.pop(last))                 # 「벤야민」으로 따로 올라 있는 인물을 합친다
            alias[key_of(last)] = key
        ents[key] = e
    for n, pids in single.items():
        if n in COMMON or key_of(n) in ents or key_of(n) in alias: continue
        loose = len(n) >= 3 or n in trusted                                         # 두 글자 이름은 인물임이 확인된 것만 낱말로 센다
        ents[n] = {"key": n, "name": n, "tokens": {n} if loose else set(), "phrases": [], "pids": set(pids)}
    person_keys = set(ents) | set(alias)
    ent_of = lambda s: ents.get(alias.get(key_of(s), key_of(s)))

    # 박사논문 검색 색인의 인물 용어: 본문 비중과 언급
    central, mention = collections.defaultdict(set), collections.defaultdict(set)
    if a.thesis_index:
        idx = json.loads(pathlib.Path(a.thesis_index).read_text(encoding="utf-8"))
        pres = pathlib.Path(a.thesis_index).with_name("person-presence.json")
        pres = json.loads(pres.read_text(encoding="utf-8")) if pres.exists() else {}
        by_url = {t.get("riss_url"): t["id"] for t in research if t.get("riss_url")}
        doc_id = [by_url.get(d.get("riss_url")) for d in idx["docs"]]
        for ti, t in enumerate(idx["terms"]):
            e = t.get("person") and ent_of(t["term"])
            if not e: continue
            for d, _w, c in t["postings"]:
                if doc_id[d]:
                    mention[e["key"]].add(doc_id[d])
                    if c >= CENTRAL: central[e["key"]].add(doc_id[d])
            for row in pres.get(str(ti), []):          # 검색 화면의 「본문에서 확인된 논문」과 같은 수가 되게
                if doc_id[row[0]]: mention[e["key"]].add(doc_id[row[0]])
    tag_people = collections.defaultdict(set)          # 인물 key → 박사논문 id (공개 태그)
    for i, t in topics.items():
        if i not in th: continue
        for n in t["people"]:
            e = ent_of(n)
            if e: tag_people[e["key"]].add(i)
    ess_people = collections.defaultdict(list)         # 인물 key → 글(다루거나 인용)
    pid_key = {pid: e["key"] for e in ents.values() for pid in e["pids"]}
    for e in essays:
        for k in {pid_key.get(s) for s in (e.get("subjects") or []) + (e.get("theorists") or [])} - {None}: ess_people[k].append(e)

    # 인물마다: 학술지 논문·박사논문·글
    P_art, P_th = {}, {}
    art_people, th_people = collections.defaultdict(set), collections.defaultdict(set)
    for k, e in ents.items():
        two = {f for f in e["tokens"] if len(f) == 2}
        got = AD.person(e["tokens"] - two, e["phrases"]) | (AD.person(two, []) & infield)      # 두 글자 꼴은 현대문학 논문에서만
        P_art[k] = sorted(got)
        for n in got: art_people[n].add(k)
        tg = {tnum[i] for i in tag_people.get(k, set()) | central.get(k, set())} | TD.person(e["tokens"], e["phrases"])
        P_th[k] = sorted(tg)
        for n in tg: th_people[n].add(k)

    # ── 주제 ──────────────────────────────────────────────────────────────────────
    cdf = collections.Counter(c for t in topics.values() for c in set(t["concepts"]))
    edf = collections.Counter(c for e in essays for c in set(e.get("concepts") or []))
    cand = {}                                           # key → 보이는 꼴
    for k, c in df.items():
        if c >= KW_TOPIC_DF: cand.setdefault(k, show[k])
    for c in concepts:
        if c.get("essay_count", 0) >= CONCEPT_TOPIC_DF and key_of(c["name"]): cand.setdefault(key_of(c["name"]), c["name"])
    for c, n in cdf.items():
        if n >= TAG_TOPIC_DF and key_of(c): cand.setdefault(key_of(c), c)
    for n in COMMON: cand.setdefault(n, n)
    stop = {key_of(s) for s in STOP_TOPICS}
    cand = {k: v for k, v in cand.items() if len(k) >= 2 and re.search(r"[가-힣]", k) and k not in person_keys and k not in stop and not k.isdigit()}
    ess_topic = collections.defaultdict(list)
    for e in essays:
        for k in {key_of(c) for c in e.get("concepts") or []} & set(cand): ess_topic[k].append(e)
    tag_topic = collections.defaultdict(set)
    for i, t in topics.items():
        if i not in th: continue
        for k in {key_of(c) for c in t["concepts"]} & set(cand): tag_topic[k].add(tnum[i])
    T_art, T_th = {}, {}
    for k, name in cand.items():
        single_tok = bool(re.fullmatch(r"[0-9가-힣]+", name.strip()))
        got = AD.topic(k, single_tok) & infield
        if len(got) > GENERIC_MAX: continue
        T_art[k] = sorted(got)
        T_th[k] = sorted(TD.topic(k, single_tok) | tag_topic.get(k, set()))
    cand = {k: v for k, v in cand.items() if k in T_art}

    year = lambda v: int(str(v)[:4]) if re.match(r"\d{4}", str(v or "")) else None
    hist = lambda ys: {str(y): n for y, n in sorted(collections.Counter(y for y in ys if y).items())}

    def lifted(counter, dfs, total, n_docs, top, floor=2):
        """그 묶음의 글에 특히 많은 것: 편수 × log(전체/그 낱말이 붙은 글 수) 순. 한 번만 나온 것은 싣지 않는다."""
        rows = [(c * math.log(total / max(1, dfs[k])), c, k) for k, c in counter.items() if c >= floor and c <= n_docs]
        return [[k, c] for _s, c, k in sorted(rows, key=lambda x: (-x[0], -x[1], x[2]))[:top]]

    def profile(ka, ta, ea, own, self_key, mention_n=0):
        """ka·ta: 글 번호(AD·TD), ea: 현장비평 글, own: 제 이름 꼴(키워드에서 뺀다), self_key: 함께 다뤄진 인물에서 뺄 열쇠"""
        p = {"n": [len(ka), len(ta), len(ea)], "y": {}}
        if mention_n: p["tm"] = mention_n
        if ka: p["y"]["k"] = hist(year(arts[aid[n]]["year"]) for n in ka)
        if ta: p["y"]["t"] = hist(year(th[tid[n]].get("year")) for n in ta)
        if ea: p["y"]["e"] = hist(year(e.get("year")) for e in ea)
        # 저자 키워드 — 제 이름과 인물 이름은 뺀다(인물은 「함께 다뤄진 인물」로)
        cnt, per = collections.Counter(), [collections.Counter() for _ in PERIODS]
        pn, with_kw = [0] * len(PERIODS), 0
        for n in ka:
            i = aid[n]; y = year(arts[i]["year"]); slot = next((x for x, (_l, lo, hi) in enumerate(PERIODS) if y and lo <= y <= hi), None)
            if slot is not None: pn[slot] += 1
            if i in kw_of: with_kw += 1
            for k in kw_of.get(i, {}):
                if k in person_keys or any(o in k for o in own): continue
                cnt[k] += 1
                if slot is not None: per[slot][k] += 1
        if ka: p["kc"] = with_kw; p["pn"] = pn
        if cnt:
            # [키워드, 편수, [시기별 편수…]] — 화면이 「키워드의 변화」 표를 그린다
            kw = sorted(([show[k], c, [per[x][k] for x in range(len(PERIODS))]] for k, c in lifted(cnt, df, n_kw, len(ka), 14)), key=lambda x: -x[1])
            if kw: p["kw"] = kw
        skip = lambda c: key_of(c) in person_keys or any(o in key_of(c) for o in own) or c.isdigit()
        tc = collections.Counter(c for n in ta for c in set((topics.get(tid[n]) or {}).get("concepts", [])) if not skip(c))
        tc = sorted(lifted(tc, cdf, len(topics), len(ta), 8), key=lambda x: -x[1])
        if tc: p["tc"] = tc
        ec = collections.Counter(c for e in ea for c in set(e.get("concepts") or []) if not skip(c))
        ec = sorted(lifted(ec, edf, len(essays), len(ea), 8), key=lambda x: -x[1])
        if ec: p["ec"] = ec
        # 함께 다뤄진 인물: 같은 논문·글에서 다뤄진(글은 다루거나 인용된) 인물 — 세 갈래 편수의 합
        co = collections.Counter()
        for n in ka: co.update(art_people.get(n, set()) - {self_key})
        for n in ta: co.update(th_people.get(n, set()) - {self_key})
        for e in ea: co.update(({pid_key.get(s) for s in (e.get("subjects") or []) + (e.get("theorists") or [])} - {None, self_key}))
        co = [[ents[k]["name"], c] for k, c in sorted(co.items(), key=lambda x: (-x[1], x[0])) if c >= 2][:10]
        if co: p["co"] = co
        top = sorted(((arts[aid[n]].get("cited_by_in_corpus") or 0, aid[n]) for n in ka), key=lambda x: (-x[0], x[1]))[:5]
        top = [[i, arts[i]["title"], arts[i]["authors"], arts[i]["journal"], str(arts[i]["year"]), c] for c, i in top if c >= 2]
        if top: p["top"] = top
        return p

    out, n_person, n_topic = {}, 0, 0
    for k in sorted(ents):
        e = ents[k]; ka, ta, ea = P_art[k], P_th[k], ess_people.get(k, [])
        if len(ka) + len(ta) + len(ea) < MIN_ITEMS: continue
        own = {key_of(f) for f in e["tokens"]} | {ph for ph, _h in e["phrases"]} | {k}
        p = profile(ka, ta, ea, own, k, len(mention.get(k, ())))
        if e["name"] != k: p["nm"] = e["name"]
        if e.get("al"): p["al"] = e["al"]            # 성만으로도 세는 인물의 성 — 통합검색이 온이름 대신 이것으로 찾는다
        out[k] = p; n_person += 1
    for k in sorted(cand):
        ka, ta, ea = T_art[k], T_th[k], ess_topic.get(k, [])
        if len(ka) + len(ta) + len(ea) < TOPIC_MIN: continue
        p = profile(ka, ta, ea, {k}, None)
        p["t"] = "c"
        if cand[k] != k: p["nm"] = cand[k]
        out[k] = p; n_topic += 1
    n_alias = 0
    for al, k in sorted(alias.items()):               # 성만으로 찾는 열쇠 → 온이름 묶음
        if k in out and al not in out: out[al] = {"to": k}; n_alias += 1

    # ── 쓰기 ──
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob("*.json"): f.unlink()
    buckets = collections.defaultdict(dict)
    for n, p in out.items(): buckets[shard(n)][n] = p
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    size = 0
    for b in range(NS):
        s = dump(buckets.get(b, {})); size += len(s.encode("utf-8"))
        (OUT / f"{b:02d}.json").write_text(s, encoding="utf-8", newline="\n")
    index = {
        "version": 2, "as_of": a.as_of or kci.get("coverage", {}).get("latest_retrieved_at", "")[:10], "status": "시안",
        "what": "인물·주제별 연구 동향 묶음: 그 인물(주제)을 다룬 학술지 논문·박사논문·현장비평 글의 연도별 편수, 저자 키워드·개념어의 편수, 함께 다뤄진 인물, 많이 인용된 논문.",
        "key": "묶음의 열쇠는 이름·주제어에서 한글·숫자·영문만 남겨 붙여 쓴 것이다(「발터 벤야민」 → 발터벤야민). {\"to\": 열쇠} 는 다른 묶음을 가리킨다(벤야민 → 발터벤야민).",
        "counted": {"k": "제목에 이름·주제어가 낱말로 있거나 저자 키워드가 그것인 KCI 현대문학 포함·후보 논문(두 글자 이름과 주제어는 현대문학으로 판정된 논문만)",
                    "t": f"공개 태그에 있거나 제목에 있거나(인물은 본문 비중이 {CENTRAL} 이상인 것도) 박사논문", "tm": "본문에 이름이 나오는 박사논문(검색 색인의 인물 용어만)",
                    "e": "인물: 그 인물을 다루거나 인용한 현장비평 글 · 주제: 그 개념어가 붙은 글"},
        "fields": {"n": "[학술지 논문, 박사논문, 현장비평] 편수", "y": "갈래별 연도 → 편수", "kw": "[저자 키워드, 편수, [시기별 편수…]] (그 묶음의 논문에 특히 많은 것)", "pn": "시기별 학술지 논문 수(periods 순)", "kc": "저자 키워드가 확인된 논문 수",
                   "tc": "[박사논문 공개 태그의 개념어, 편수]", "ec": "[현장비평 개념어, 편수]",
                   "co": "[함께 다뤄진 인물, 편수]", "top": "[KCI id, 제목, 저자, 학술지, 연도, 수집 범위 안 피인용 수]",
                   "t": "\"c\" 이면 주제(없으면 인물)", "nm": "보이는 이름(열쇠와 다를 때)", "al": "성만으로도 세는 인물의 성(가리킴 열쇠의 보이는 꼴)", "to": "이 열쇠가 가리키는 묶음의 열쇠"},
        "not_included": "논문별 키워드·초록·본문·벡터는 싣지 않는다. 키워드는 묶음별로 합친 편수만 싣는다.",
        "limits": "같은 이름의 다른 사람을 가르지 못한다. 성만으로 센 외국 인물에는 같은 성의 다른 사람이나 같은 글자의 다른 말이 섞일 수 있다. 제목에도 키워드에도 없는 논문은 세지 못한다. 저자 키워드는 수집 기록이 있는 논문에서만 센다. 학술지 논문은 2000년 이후만 있다.",
        "names": n_person, "topics": n_topic, "aliases": n_alias, "shards": NS, "periods": [p[0] for p in PERIODS],
        "kci_articles": len(arts), "kci_with_keywords": n_kw, "theses": len(research), "essays": len(essays),
    }
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    blob = dump(out)
    assert not re.search(r"[A-Za-z]:[\\/]|onedrive|abstract", blob, re.I), "경로·초록이 섞였다"
    print(f"인물 {n_person:,} · 주제 {n_topic:,} · 가리킴 {n_alias:,} · {size / 1e6:.2f}MB · 키워드 확인 논문 {n_kw:,}/{len(arts):,} · sha {hashlib.sha256(blob.encode()).hexdigest()[:12]}")


if __name__ == "__main__":
    main()
