# -*- coding: utf-8 -*-
"""인물별 연구 동향 묶음 (시안, 2026-12-06) → site/data/trend/

통합검색에서 이름을 찾으면 그 인물이 어떻게 연구돼 왔는지를 함께 보이기 위한 집계다. 생성형 모델은 쓰지 않는다 — 세기만 한다.

  py -X utf8 build_name_trends.py --kci-records <KCI_현대문학_2000-2026/참고문헌_API> \
      --kw-cache <저장소 밖 폴더>/kci_keywords.json [--thesis-index <학술연구 Worker>/private/index.json] [--as-of YYYY-MM-DD]

무엇을 세는가 (한 인물 = 한 이름; 같은 이름의 다른 사람은 가르지 못한다)
  학술지 논문  제목에 이름이 낱말로 있거나 저자 키워드가 그 이름인 논문 (KCI 현대문학 포함·후보 42,575편).
               두 글자 이름(이상·김현)은 현대문학으로 판정된 논문에서만 센다(kci_offfield.json).
  박사논문     공개 태그의 주요 인물이거나 제목에 이름이 있거나, 본문에서 비중 있게 다룬 논문(검색 색인의 비중 ≥ CENTRAL).
  현장비평     그 인물을 다룬 글(site/data/v2/essays.json 의 subjects).

묶음에 싣는 것: 연도별 편수, 저자 키워드의 편수(전체·시기별), 박사논문 공개 태그·비평 개념어의 편수, 함께 다뤄진 인물,
많이 인용된 학술지 논문(이미 공개된 서지와 수집 범위 안 피인용 수). 논문별 키워드·초록·본문·벡터·경로는 싣지 않는다.
KCI 기록 원본(초록 포함)과 키워드 캐시는 저장소 밖에만 둔다.
"""
import argparse, collections, hashlib, json, math, os, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / "site" / "data" / "trend"
NS = 64
CENTRAL = 0.1          # 박사논문: 본문 비중이 이 값 이상이면 「비중 있게 다룬」 논문으로 센다
MIN_ITEMS = 3          # 세 갈래를 합쳐 이만큼은 있어야 묶음을 만든다
PERIODS = [("2000–2009", 2000, 2009), ("2010–2019", 2010, 2019), ("2020–2026", 2020, 2026)]
PARTS = ["에게서", "에서의", "으로의", "에서", "에게", "으로", "이라는", "의", "은", "는", "이", "가", "을", "를", "과", "와", "에", "도", "만", "론", "로", "시", "論"]
HAN = re.compile(r"[가-힣]+")
# 두 글자 이름 가운데 보통명사와 같은 것: 제목·키워드 낱말로는 세지 않는다(공개 태그·다룬 글로만 센다)
COMMON = {"은유", "모순", "구상", "이성", "정원", "지연", "고원", "유정"}


def shard(s):
    """이름 → 0~63. search.js 의 trendShard() 와 같아야 한다 (kc-recommend.js 의 shard 와 같은 식)."""
    h = 0
    for ch in s: h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % NS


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
    pname = {p["id"]: p["name"] for p in people}

    # 묶음을 만들 이름: 현장비평 인물 + 박사논문 공개 태그의 인물 (띄어 쓰지 않은 한글 이름만 — 외국 인물의 「이름 성」 꼴은 제목과 맞지 않는다)
    names = {p["name"] for p in people} | {n for t in topics.values() for n in t["people"]}
    names = {n for n in names if re.fullmatch(r"[가-힣]{2,6}", n)}
    by_len = collections.defaultdict(set)
    for n in names: by_len[len(n)].add(n)
    # 두 글자 이름은 보통명사와 겹치기 쉽다: 다룬 글이나 박사논문 공개 태그로 인물임이 확인된 이름만 제목·키워드 낱말로 센다
    trusted = {pname.get(s) for e in essays for s in e.get("subjects") or []} | {n for t in topics.values() for n in t["people"]}
    loose = {n for n in names if len(n) >= 3 or (n in trusted and n not in COMMON)}

    def names_in(text):
        """글 속 낱말에서 이름을 찾는다: 낱말이 이름과 같거나 이름 + 조사. 세 글자 이상 이름은 낱말의 앞머리여도 친다(김수영론·김수영시)."""
        got = set()
        for tok in HAN.findall(text or ""):
            if tok in names: got.add(tok)
            for p in PARTS:
                if tok.endswith(p) and tok[:-len(p)] in names: got.add(tok[:-len(p)])
            for L in range(3, min(len(tok), 6)):
                if tok[:L] in by_len[L]: got.add(tok[:L])
        return got & loose

    # ── 학술지 논문 ──
    kws = load_keywords(a.kci_records, a.kw_cache, set(arts))
    kw_of, df, surface = {}, collections.Counter(), collections.defaultdict(collections.Counter)
    for i, raw in kws.items():
        if i not in arts: continue
        ks = {}
        for r in raw:
            for k in clean_kw(r): ks.setdefault(flat(k).lower(), k)
        if ks:
            kw_of[i] = ks
            for key, s in ks.items(): df[key] += 1; surface[key][s] += 1
    show = {k: sorted(c.items(), key=lambda x: (-x[1], x[0]))[0][0] for k, c in surface.items()}
    n_kw = len(kw_of)

    A = collections.defaultdict(list)          # 이름 → [논문 id]
    art_names = {}
    for i in sorted(arts):
        r = arts[i]
        got = names_in(r["title"]) | {flat(v) for v in kw_of.get(i, {}).values()} & loose
        got = {n for n in got if len(n) >= 3 or i not in off}
        if got:
            art_names[i] = got
            for n in got: A[n].append(i)

    # ── 박사논문 ──
    central, mention = collections.defaultdict(dict), collections.defaultdict(set)
    if a.thesis_index:
        idx = json.loads(pathlib.Path(a.thesis_index).read_text(encoding="utf-8"))
        pres = pathlib.Path(a.thesis_index).with_name("person-presence.json")
        pres = json.loads(pres.read_text(encoding="utf-8")) if pres.exists() else {}
        by_url = {t.get("riss_url"): t["id"] for t in research if t.get("riss_url")}
        doc_id = [by_url.get(d.get("riss_url")) for d in idx["docs"]]
        for ti, t in enumerate(idx["terms"]):
            if not t.get("person") or t["term"] not in names: continue
            for d, _w, c in t["postings"]:
                if doc_id[d]:
                    mention[t["term"]].add(d)
                    if c >= CENTRAL: central[t["term"]][doc_id[d]] = c
            for row in pres.get(str(ti), []):          # 검색 화면의 「본문에서 확인된 논문」과 같은 수가 되게
                if doc_id[row[0]]: mention[t["term"]].add(row[0])
    T = collections.defaultdict(set)
    th = {t["id"]: t for t in research}
    th_names = collections.defaultdict(set)
    for t in research:
        got = names_in(t.get("title")) | set((topics.get(t["id"]) or {}).get("people", [])) & names
        for n in got: T[n].add(t["id"]); th_names[t["id"]].add(n)
    for n, ds in central.items():
        for d in ds: T[n].add(d); th_names[d].add(n)
    cdf = collections.Counter(c for t in topics.values() for c in set(t["concepts"]))

    # ── 현장비평 ──
    E = collections.defaultdict(list)
    for e in essays:
        for n in {pname.get(s) for s in e.get("subjects") or []} & names: E[n].append(e)
    edf = collections.Counter(c for e in essays for c in set(e.get("concepts") or []))

    year = lambda v: int(str(v)[:4]) if re.match(r"\d{4}", str(v or "")) else None
    hist = lambda ys: {str(y): n for y, n in sorted(collections.Counter(y for y in ys if y).items())}

    def lifted(counter, dfs, total, n_docs, top, floor=2):
        """그 인물의 글에 특히 많은 것: 편수 × log(전체/그 낱말이 붙은 글 수) 순. 한 번만 나온 것은 싣지 않는다."""
        rows = [(c * math.log(total / max(1, dfs[k])), c, k) for k, c in counter.items() if c >= floor and c <= n_docs]
        return [[k, c] for _s, c, k in sorted(rows, key=lambda x: (-x[0], -x[1], x[2]))[:top]]

    out = {}
    for n in sorted(names):
        ka, ta, ea = A.get(n, []), sorted(T.get(n, ())), E.get(n, [])
        if len(ka) + len(ta) + len(ea) < MIN_ITEMS: continue
        p = {"n": [len(ka), len(ta), len(ea)], "y": {}}
        if mention.get(n): p["tm"] = len(mention[n])
        if ka: p["y"]["k"] = hist(year(arts[i]["year"]) for i in ka)
        if ta: p["y"]["t"] = hist(year(th[i].get("year")) for i in ta)
        if ea: p["y"]["e"] = hist(year(e.get("year")) for e in ea)
        # 저자 키워드 — 그 인물 이름과 다른 인물 이름은 뺀다(인물은 「함께 다뤄진 인물」로)
        cnt, per = collections.Counter(), [collections.Counter() for _ in PERIODS]
        pn, with_kw = [0] * len(PERIODS), 0
        for i in ka:
            y = year(arts[i]["year"]); slot = next((x for x, (_l, lo, hi) in enumerate(PERIODS) if y and lo <= y <= hi), None)
            if slot is not None: pn[slot] += 1
            ks = [k for k in kw_of.get(i, {}) if flat(show[k]) not in names and n not in show[k]]
            if i in kw_of: with_kw += 1
            for k in ks:
                cnt[k] += 1
                if slot is not None: per[slot][k] += 1
        if ka: p["kc"] = with_kw
        if cnt:
            p["kw"] = sorted(([show[k], c] for k, c in lifted(cnt, df, n_kw, len(ka), 14)), key=lambda x: -x[1])
            seen, kp = set(), []
            for x, (label, _lo, _hi) in enumerate(PERIODS):
                rows = sorted(per[x].items(), key=lambda kc: (-kc[1], -cnt[kc[0]], df[kc[0]], kc[0]))
                rows = [(k, c) for k, c in rows if c >= 2 or cnt[k] >= 2][:6]
                if pn[x]: kp.append([label, pn[x], [[show[k], c, 0 if (k in seen or not seen) else 1] for k, c in rows]])
                seen |= set(per[x])
            p["kp"] = kp
        tc = collections.Counter(c for i in ta for c in set((topics.get(i) or {}).get("concepts", [])) if c not in names and not c.isdigit())
        tc = sorted(lifted(tc, cdf, len(topics), len(ta), 8), key=lambda x: -x[1])
        if tc: p["tc"] = tc
        ec = collections.Counter(c for e in ea for c in set(e.get("concepts") or []) if c not in names)
        ec = sorted(lifted(ec, edf, len(essays), len(ea), 8), key=lambda x: -x[1])
        if ec: p["ec"] = ec
        # 함께 다뤄진 인물: 같은 논문·글에서 함께 다뤄진 이름 (세 갈래 편수의 합)
        co = collections.Counter()
        for i in ka: co.update(art_names[i] - {n})
        for i in ta: co.update(th_names[i] - {n})
        for e in ea: co.update(({pname.get(s) for s in e.get("subjects") or []} & names) - {n})
        co = [[k, c] for k, c in sorted(co.items(), key=lambda x: (-x[1], x[0])) if c >= 2][:10]
        if co: p["co"] = co
        top = sorted(((arts[i].get("cited_by_in_corpus") or 0, i) for i in ka), key=lambda x: (-x[0], x[1]))[:5]
        top = [[i, arts[i]["title"], arts[i]["authors"], arts[i]["journal"], str(arts[i]["year"]), c] for c, i in top if c >= 2]
        if top: p["top"] = top
        out[n] = p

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
        "version": 1, "as_of": a.as_of or kci.get("coverage", {}).get("latest_retrieved_at", "")[:10], "status": "시안",
        "what": "인물별 연구 동향 묶음: 그 인물을 다룬 학술지 논문·박사논문·현장비평 글의 연도별 편수, 저자 키워드·개념어의 편수, 함께 다뤄진 인물, 많이 인용된 논문.",
        "counted": {"k": "제목에 이름이 낱말로 있거나 저자 키워드가 그 이름인 KCI 현대문학 포함·후보 논문(두 글자 이름은 현대문학으로 판정된 논문만)",
                    "t": f"공개 태그의 주요 인물이거나 제목에 이름이 있거나 본문 비중이 {CENTRAL} 이상인 박사논문", "tm": "본문에 이름이 나오는 박사논문(검색 색인의 인물 용어만)",
                    "e": "그 인물을 다룬 현장비평 글"},
        "fields": {"n": "[학술지 논문, 박사논문, 현장비평] 편수", "y": "갈래별 연도 → 편수", "kw": "[저자 키워드, 편수] (그 인물의 논문에 특히 많은 순)", "kc": "저자 키워드가 확인된 논문 수",
                   "kp": "[시기, 그 시기 논문 수, [[저자 키워드, 편수, 그 시기에 처음 나왔는가]…]]", "tc": "[박사논문 공개 태그의 개념어, 편수]", "ec": "[현장비평 개념어, 편수]",
                   "co": "[함께 다뤄진 인물, 편수]", "top": "[KCI id, 제목, 저자, 학술지, 연도, 수집 범위 안 피인용 수]"},
        "not_included": "논문별 키워드·초록·본문·벡터는 싣지 않는다. 키워드는 인물별로 합친 편수만 싣는다.",
        "limits": "같은 이름의 다른 사람을 가르지 못한다. 제목에도 키워드에도 이름이 없는 논문은 세지 못한다. 저자 키워드는 수집 기록이 있는 논문에서만 센다. 학술지 논문은 2000년 이후만 있다.",
        "names": len(out), "shards": NS, "periods": [p[0] for p in PERIODS],
        "kci_articles": len(arts), "kci_with_keywords": n_kw, "theses": len(research), "essays": len(essays),
    }
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    blob = dump(out)
    assert not re.search(r"[A-Za-z]:[\\/]|onedrive|abstract", blob, re.I), "경로·초록이 섞였다"
    print(f"인물 {len(out):,}명 · {size / 1e6:.2f}MB · 키워드 확인 논문 {n_kw:,}/{len(arts):,} · sha {hashlib.sha256(blob.encode()).hexdigest()[:12]}")


if __name__ == "__main__":
    main()
