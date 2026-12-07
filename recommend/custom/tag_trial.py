# -*- coding: utf-8 -*-
"""태깅 시범(판정 없이) — 판정표의 논문에 스키마 태그를 달아, 지금 방식이 못 찾는 인용 쌍이 태그로 이어지는지 센다.

연구자 판정(「추천할 만한가」)을 대신하지는 않는다. 「태깅을 하면 이 쌍을 찾을 수 있는가」만 본다.

  태깅 대상 = 판정표 120쌍의 논문 240편 + 견줌 200편.
  견줌     = 못 찾는 정답 100쌍마다, 같은 질의의 후보 가운데
             (가) 정답과 순위가 가장 가까운 「인용하지 않은」 글 하나(정답과 같은 조건: 다룬 인물이 안 겹치고 초록 있음),
             (나) 지금 방식이 10위 안에 올린 「인용하지 않은」 글 하나(무작위).
             여기에 논문을 무작위로 다시 짝지은 쌍(우연히 태그가 겹칠 비율)을 더한다.
  태그     = 대상 인물 · 대상 작품 · 이론가(중심/보조) · 개념어 3~7 · 매체·단체 · 시기 · 갈래 (설계안 3절).
  입력     = 제목 · 저자 키워드 · 국문 초록 · 참고문헌의 단행본 저자(KCI 가 준 서지, 저자별로 묶음).
  태깅은 논문 한 편씩 따로 한다 — 어느 논문이 어느 논문과 짝인지 태깅하는 쪽은 모른다(같은 짝의 글은 다른 묶음에 넣는다).

  prepare  → <작업 폴더>/tag_in_NN.json(태깅 입력) · tag_key.json(짝·순위, 태깅하는 쪽에 주지 않는다) · tag_guide.md(지침)
  collect  → tag_out_NN.json 을 모아 틀·이름을 검사하고 tags.json 으로
  analyze  → 쌍 종류별로 태그가 이어지는 비율(tag_trial.json · 표)

작업 폴더에는 초록이 들어간다. 저장소 밖에 둘 것.
실행: python -X utf8 recommend/custom/tag_trial.py prepare --priv … --kci-base … --thesis-docvec … --model <모델 폴더> --sheet <판정표 폴더> --work <작업 폴더>
      python -X utf8 recommend/custom/tag_trial.py collect --work <작업 폴더>
      python -X utf8 recommend/custom/tag_trial.py analyze --work <작업 폴더> [--canon <통일 표 json>] --out <결과 폴더>
"""
import argparse, collections, glob, json, math, os, re, sys, unicodedata
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

PERIODS = ["근대 이전", "개화기·1900년대", "1910년대", "1920년대", "1930년대", "일제 말기(1937~1945)", "해방기(1945~1950)", "1950년대", "1960년대",
           "1970년대", "1980년대", "1990년대", "2000년대 이후", "여러 시기에 걸침", "해당 없음"]
GENRES = ["시", "소설", "비평·이론", "희곡·연극", "수필·산문", "아동·청소년문학", "고전문학", "국어교육·문학교육", "영화·대중문화·매체", "번역·비교문학", "어학", "기타"]
FIELDS = ["subjects", "works", "theorists", "concepts", "media", "periods", "genres"]

GUIDE = """# 논문 태깅 지침 (시범)

한국 현대문학 분야 학술 논문에 아래 일곱 항목의 태그를 단다. 논문 한 편씩 **따로** 본다. 다른 논문과 견주거나 맞추려 하지 않는다.

입력은 논문마다 `code`(번호) · `title`(제목) · `keywords`(저자가 단 키워드) · `abstract`(국문 초록) · `books`(참고문헌의 단행본을 저자별로 묶은 것, 「저자(인용 수): 책 제목 / 책 제목」; 없을 수 있다)이다.

## 항목

1. **subjects — 대상 인물**: 논문이 연구 대상으로 삼은 작가·시인·비평가·사상가. 비평가가 연구 대상이면 비평가도 넣는다. 배경으로 한 번 언급한 사람은 넣지 않는다. 0~5명.
2. **works — 대상 작품**: 논문이 직접 분석한 작품·저작(「」『』 안의 제목 등). 잡지·신문은 여기가 아니라 media. 0~6편.
3. **theorists — 이론가**: 논의의 틀로 삼은 이론가·학자. `weight` 는 「중심」(제목·초록에서 틀로 내세운 사람) 또는 「보조」(초록에는 없지만 `books` 에 두 번 이상 나오거나, 초록에서 곁들여 쓴 이론가). 연구 대상인 사람은 여기 넣지 않는다. 선행 연구자(같은 주제를 연구한 국문학자)는 넣지 않는다 — 이론·사상·방법의 출처가 되는 사람만. 0~6명.
4. **concepts — 개념어**: 논지의 중심 개념 3~7개. 짧은 명사구(2~10자). 학계에서 가장 흔히 쓰는 표기로 적는다(예: 「미적 근대성」「타자」「젠더」「기억」「식민지 근대성」「숭고」). 「연구」「양상」「의미」「특징」「분석」 같은 일반어, 작가·작품 이름, 문장은 넣지 않는다.
5. **media — 매체·단체·제도**: 논문이 다루는 잡지·신문·출판사·동인·문학 단체·제도(예: 『개벽』, 카프, 구인회, 신춘문예). 0~4개.
6. **periods — 시기**: 논문이 다루는 시대. 아래 목록에서 1~3개 고른다.
   {periods}
7. **genres — 갈래**: 아래 목록에서 1~2개 고른다.
   {genres}

## 이름 적는 법

- 인물(subjects·theorists)은 `{{"name": 통용되는 전체 이름, "as": 입력에 실제로 적힌 표기}}` 로 적는다. 예: 초록에 「벤야민」만 있으면 `{{"name": "발터 벤야민", "as": "벤야민"}}`, 「춘원」으로만 나오면 `{{"name": "이광수", "as": "춘원"}}`. 외국인은 한글 통용 표기(발터 벤야민, 미셸 푸코, 자크 라캉, 가라타니 고진).
- `as` 는 입력(title·keywords·abstract·books)에 **글자 그대로** 있어야 한다. 입력에 없는 사람을 지식으로 보태지 않는다.
- 작품은 `{{"title": 제목, "author": 작가 전체 이름 또는 ""}}`. 제목은 입력에 적힌 대로(괄호·낫표는 뺀다).
- 확신이 없으면 넣지 않는다. 빈 목록도 정상이다.

## 출력

입력 파일과 같은 순서로, 논문마다 아래 꼴의 객체를 담은 JSON 배열 하나를 지정된 출력 파일에 쓴다(다른 글 없이 JSON 만, UTF-8).

```json
{{"code": "P001",
  "subjects": [{{"name": "김수영", "as": "김수영"}}],
  "works": [{{"title": "풀", "author": "김수영"}}],
  "theorists": [{{"name": "마르틴 하이데거", "as": "하이데거", "weight": "중심"}}],
  "concepts": ["존재", "시적 언어", "참여시"],
  "media": [],
  "periods": ["1960년대"],
  "genres": ["시"]}}
```
"""


def norm(s):
    return re.sub(r"[^0-9A-Za-z가-힣一-鿿ぁ-ヿ]", "", unicodedata.normalize("NFKC", s or "")).lower()


# ---------------------------------------------------------------- prepare
def books(kci_base, aid, cap=25):
    """참고문헌의 단행본을 저자별로 묶는다 — 「저자(인용 수): 제목 / 제목」."""
    from build_truth import cloud_only
    p = os.path.join(kci_base, "참고문헌_API", aid + ".json")
    if not os.path.exists(p) or cloud_only(p): return None
    try: refs = json.load(open(p, encoding="utf-8")).get("references") or []
    except Exception: return None
    by = collections.OrderedDict()
    for r in refs:
        if r.get("target_kci_id") or r.get("type_code") != "03": continue
        au = " ".join(re.split(r"[;]", r.get("author") or "")[0].split())[:30]; ti = " ".join((r.get("title") or "").split())[:32]
        if not au or not ti: continue
        k = norm(au); by.setdefault(k, [au, []])
        if ti not in by[k][1]: by[k][1].append(ti)
    rows = sorted(by.values(), key=lambda v: -len(v[1]))[:cap]
    return [f"{au}({len(ts)}): " + " / ".join(ts[:2]) for au, ts in rows]


def prepare(a):
    import base as B, make_judge_sheet as MJ
    C = B.C
    key = json.load(open(os.path.join(a.sheet, "private", "key.json"), encoding="utf-8"))
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True); npv = len(C.vocabulary(D)[0]); TP = TM["k"][:, :npv].tocsr()
    dirs, _ = B.directions(D); B.splits(D, dirs); d = next(x for x in dirs if x.key == "kk"); w = B.W["kk"]
    V = C.center(np.load(os.path.join(a.model, "kci_abs.f16.npy")).astype(np.float32))
    ab = MJ.abstracts(D, a.kci_base); ok = lambda i: len(ab.get(D.k_ids[i], "")) >= a.min_abstract
    rng = np.random.default_rng([20261207, 7])
    used = {D.k_pos[k[x]] for k in key["pairs"] for x in ("citing", "cited")}
    miss = [k for k in key["pairs"] if k["group"] == "miss"]
    idx = np.array([D.k_pos[k["citing"]] for k in miss])
    S = V[idx] @ V.T + w[0] * np.asarray((LF["k"][idx] @ LF["k"].T).todense()) + w[1] * np.asarray((TM["k"][idx] @ TM["k"].T).todense())
    S[d.mask(idx)] = -np.inf
    extra = {}
    for r, k in enumerate(miss):
        q = int(idx[r]); ans = D.k_pos[k["cited"]]; cited = set(map(int, d.M[q].indices))
        order = np.argsort(-S[r], kind="stable"); pos = int(np.where(order == ans)[0][0])
        nop = lambda c: TP[q].multiply(TP[c]).nnz == 0
        valid = lambda c: np.isfinite(S[r, c]) and c not in cited and c not in used and ok(c)
        nb = None
        for off in range(1, 2000):
            for p in (pos + off, pos - off):
                if 10 <= p < len(order) and valid(int(order[p])) and nop(int(order[p])): nb = (int(order[p]), p + 1); break
            if nb: break
        used.add(nb[0])
        top = [(int(c), p + 1) for p, c in enumerate(order[:40]) if int(c) not in cited][:10]
        top = [t for t in top if valid(t[0])]
        tp = top[int(rng.integers(len(top)))]; used.add(tp[0])
        extra[k["no"]] = {"near": nb, "top": tp, "top_shares_person": not nop(tp[0])}
    papers = {}                                   # 논문 위치 → 번호
    def code(i):
        if i not in papers: papers[i] = None
        return i
    groups = []
    for k in key["pairs"]:
        g = {"no": k["no"], "group": k["group"], "rank": k["rank"], "q": code(D.k_pos[k["citing"]]), "a": code(D.k_pos[k["cited"]])}
        if k["no"] in extra:
            e = extra[k["no"]]; g.update(near=code(e["near"][0]), near_rank=e["near"][1], top=code(e["top"][0]), top_rank=e["top"][1], top_shares_person=e["top_shares_person"])
        groups.append(g)
    order = rng.permutation(len(papers)); pos_list = list(papers)
    for n, j in enumerate(order, 1): papers[pos_list[j]] = f"P{n:03d}"
    nb = math.ceil(len(papers) / a.batch); batch = {}; size = [0] * nb
    for g in groups:                              # 같은 짝의 글은 서로 다른 묶음에
        taken = set()
        for f in ("q", "a", "near", "top"):
            if f not in g: continue
            b = min((x for x in range(nb) if x not in taken), key=lambda x: (size[x], rng.random()))
            batch[g[f]] = b; taken.add(b); size[b] += 1
    os.makedirs(a.work, exist_ok=True); nobooks = 0
    for b in range(nb):
        rows = []
        for i in sorted((i for i in papers if batch[i] == b), key=lambda i: papers[i]):
            aid = D.k_ids[i]; bk = books(a.kci_base, aid); nobooks += bk is None
            rows.append({"code": papers[i], "title": C.clean(D.k_meta[aid]["title"]), "keywords": MJ.raw_keywords(a.kci_base, aid),
                         "abstract": " ".join(ab[aid].split()), "books": bk or []})
        json.dump(rows, open(os.path.join(a.work, f"tag_in_{b + 1:02d}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for g in groups:
        for f in ("q", "a", "near", "top"):
            if f in g: g[f] = papers[g[f]]
    json.dump({"sheet_id": key["sheet_id"], "papers": {papers[i]: D.k_ids[i] for i in papers}, "groups": groups},
              open(os.path.join(a.work, "tag_key.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open(os.path.join(a.work, "tag_guide.md"), "w", encoding="utf-8").write(GUIDE.format(periods=" · ".join(PERIODS), genres=" · ".join(GENRES)))
    print("논문", len(papers), "편 · 묶음", nb, "개", size, "· 참고문헌 파일 없는 논문", nobooks)
    print("견줌(가) 순위 차 중앙값", float(np.median([abs(g["near_rank"] - g["rank"]) for g in groups if "near" in g])),
          "· 견줌(나) 가운데 인물이 겹치는 글", sum(g.get("top_shares_person", False) for g in groups))


# ---------------------------------------------------------------- collect
def collect(a):
    inp = {}
    for f in sorted(glob.glob(os.path.join(a.work, "tag_in_*.json"))):
        for r in json.load(open(f, encoding="utf-8")): inp[r["code"]] = r
    tags, bad = {}, collections.Counter()
    for f in sorted(glob.glob(os.path.join(a.work, "tag_out_*.json"))):
        try: rows = json.load(open(f, encoding="utf-8"))
        except Exception as e: print("읽지 못함", os.path.basename(f), e); continue
        for r in rows:
            c = r.get("code")
            if c not in inp or c in tags: bad["모르는 번호·중복"] += 1; continue
            src = inp[c]; hay = norm(" ".join([src["title"], " ".join(src["keywords"]), src["abstract"], " ".join(src["books"])]))
            t = {}
            for f2 in ("subjects", "theorists"):
                keep = []
                for x in r.get(f2) or []:
                    if not isinstance(x, dict) or not x.get("name"): bad[f2 + " 틀"] += 1; continue
                    if norm(x.get("as") or x["name"]) not in hay: bad[f2 + " 입력에 없는 이름"] += 1; continue
                    keep.append({"name": x["name"].strip(), "as": (x.get("as") or x["name"]).strip(), **({"weight": x.get("weight") if x.get("weight") in ("중심", "보조") else "보조"} if f2 == "theorists" else {})})
                t[f2] = keep
            keep = []
            for x in r.get("works") or []:
                if not isinstance(x, dict) or not x.get("title"): bad["works 틀"] += 1; continue
                if norm(x["title"]) not in hay: bad["works 입력에 없는 제목"] += 1; continue
                keep.append({"title": x["title"].strip(), "author": (x.get("author") or "").strip()})
            t["works"] = keep
            t["concepts"] = [x.strip() for x in r.get("concepts") or [] if isinstance(x, str) and 1 < len(x.strip()) <= 14][:7]
            t["media"] = [x.strip() for x in r.get("media") or [] if isinstance(x, str) and x.strip()][:4]
            t["periods"] = [x for x in r.get("periods") or [] if x in PERIODS]; bad["목록에 없는 시기"] += len(r.get("periods") or []) - len(t["periods"])
            t["genres"] = [x for x in r.get("genres") or [] if x in GENRES]; bad["목록에 없는 갈래"] += len(r.get("genres") or []) - len(t["genres"])
            tags[c] = t
    missing = sorted(set(inp) - set(tags))
    json.dump(tags, open(os.path.join(a.work, "tags.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    n = len(tags) or 1
    print("태깅된 논문", len(tags), "/", len(inp), "· 빠진 번호", missing[:20])
    print("버린 것", dict(bad))
    print("논문당 평균", {f: round(sum(len(t[f]) for t in tags.values()) / n, 2) for f in FIELDS})
    print("비어 있는 논문 비율", {f: round(sum(not t[f] for t in tags.values()) / n, 2) for f in FIELDS})
    names = collections.Counter(x["name"] for t in tags.values() for f in ("subjects", "theorists") for x in t[f])
    cons = collections.Counter(x for t in tags.values() for x in t["concepts"])
    json.dump({"people": sorted(names), "concepts": sorted(cons), "media": sorted({x for t in tags.values() for x in t["media"]}),
               "works": sorted({x["title"] for t in tags.values() for x in t["works"]})},
              open(os.path.join(a.work, "tag_vocab.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("서로 다른 인물", len(names), "· 개념어", len(cons), "(2편 이상", sum(v > 1 for v in cons.values()), ")")


# ---------------------------------------------------------------- analyze
def keysets(t, canon):
    cp = lambda s: canon.get("people", {}).get(s, s); cc = lambda s: canon.get("concepts", {}).get(s, s); cm = lambda s: canon.get("media", {}).get(s, s)
    subj = {norm(cp(x["name"])) for x in t["subjects"]} | {norm(cp(x["author"])) for x in t["works"] if x["author"]}
    theo = {norm(cp(x["name"])) for x in t["theorists"]}
    return {"subject": subj, "theorist": theo, "theorist_main": {norm(cp(x["name"])) for x in t["theorists"] if x["weight"] == "중심"},
            "person": subj | theo, "work": {norm(x["title"]) for x in t["works"]}, "concept": {norm(cc(x)) for x in t["concepts"]},
            "concept_raw": {norm(x) for x in t["concepts"]}, "media": {norm(cm(x)) for x in t["media"]},
            "period": set(t["periods"]) - {"해당 없음", "여러 시기에 걸침"}, "genre": set(t["genres"]) - {"기타"}}


LINKS = [("대상 인물이 같다", lambda x, y: x["subject"] & y["subject"]), ("대상 작품이 같다", lambda x, y: x["work"] & y["work"]),
         ("이론가가 같다", lambda x, y: x["theorist"] & y["theorist"]), ("한쪽의 대상이 다른 쪽의 이론가", lambda x, y: (x["subject"] & y["theorist"]) | (x["theorist"] & y["subject"])),
         ("개념어가 같다(통일 뒤)", lambda x, y: x["concept"] & y["concept"]), ("개념어가 같다(적힌 그대로)", lambda x, y: x["concept_raw"] & y["concept_raw"]),
         ("매체·단체가 같다", lambda x, y: x["media"] & y["media"]), ("시기가 겹친다", lambda x, y: x["period"] & y["period"]), ("갈래가 겹친다", lambda x, y: x["genre"] & y["genre"])]
STRONG = ["대상 인물이 같다", "대상 작품이 같다", "이론가가 같다", "한쪽의 대상이 다른 쪽의 이론가", "개념어가 같다(통일 뒤)", "매체·단체가 같다"]


def analyze(a):
    tags = json.load(open(os.path.join(a.work, "tags.json"), encoding="utf-8")); key = json.load(open(os.path.join(a.work, "tag_key.json"), encoding="utf-8"))
    canon = json.load(open(a.canon, encoding="utf-8")) if a.canon else {}
    K = {c: keysets(t, canon) for c, t in tags.items()}
    paren = re.compile(r"[(\[（【](.*?)[)\]）】]")
    for f in sorted(glob.glob(os.path.join(a.work, "tag_in_*.json"))):      # 견줄 상대: 저자가 단 키워드(괄호 안팎을 나눠 글자 일치)
        for r in json.load(open(f, encoding="utf-8")):
            if r["code"] in K:
                K[r["code"]]["keyword"] = {v for k in r["keywords"] for v in [norm(paren.sub(" ", k))] + [norm(m) for m in paren.findall(k)] if len(v) >= 2}
    if a.refs:                                    # 견줄 상대 둘째: 참고문헌에 같은 문헌이 있는가(probe_refs.py 가 만든 열쇠)
        import gzip
        Z = json.load(gzip.open(a.refs, "rt", encoding="utf-8")); at = {aid: str(i) for i, aid in enumerate(Z["ids"])}
        for c, aid in key["papers"].items():
            r = Z["rows"].get(at.get(aid, ""), None)
            if c in K and r: K[c]["ref"] = {"k:" + x for x in r["k"]} | set(r["u"])
    rng = np.random.default_rng(11)
    sets = collections.OrderedDict()
    miss = [g for g in key["groups"] if g["group"] == "miss"]; found = [g for g in key["groups"] if g["group"] == "found"]
    sets["못 찾는 정답(인용함, 100위 밖)"] = [(g["q"], g["a"]) for g in miss]
    sets["견줌 가: 순위가 비슷한 글(인용 안 함)"] = [(g["q"], g["near"]) for g in miss]
    sets["견줌 나: 10위 안의 글(인용 안 함)"] = [(g["q"], g["top"]) for g in miss]
    sets["찾는 정답(인용함, 10위 안)"] = [(g["q"], g["a"]) for g in found]
    qs = [g["q"] for g in miss]; As = [g["a"] for g in miss]; rnd = []
    for _ in range(20):
        p = rng.permutation(len(As)); rnd += [(qs[i], As[j]) for i, j in enumerate(p) if i != j]
    sets["무작위로 다시 짝지은 쌍"] = rnd
    res = {"_논문": len(tags), "_통일 표": bool(canon)}
    for name, pairs in sets.items():
        pairs = [(x, y) for x, y in pairs if x in K and y in K]; n = len(pairs); row = {"쌍": n}
        hits = {lab: np.array([bool(fn(K[x], K[y])) for x, y in pairs]) for lab, fn in LINKS}
        for lab in hits: row[lab] = round(float(hits[lab].mean()), 3)
        strong = np.any([hits[l] for l in STRONG], axis=0); row["위 여섯 가운데 하나라도"] = round(float(strong.mean()), 3)
        row["인물·작품·매체로(개념어 빼고)"] = round(float(np.any([hits[l] for l in STRONG if "개념어" not in l], axis=0).mean()), 3)
        kw = np.array([bool(K[x].get("keyword", set()) & K[y].get("keyword", set())) for x, y in pairs])
        row["저자 키워드가 같다(견줄 상대)"] = round(float(kw.mean()), 3); row["태그로는 이어지고 저자 키워드로는 안 이어짐"] = round(float((strong & ~kw).mean()), 3)
        row["태그 또는 저자 키워드"] = round(float((strong | kw).mean()), 3)
        if a.refs:
            rf = np.array([bool(K[x].get("ref", set()) & K[y].get("ref", set())) for x, y in pairs])
            row["참고문헌에 같은 문헌(견줄 상대)"] = round(float(rf.mean()), 3); row["저자 키워드 또는 참고문헌(태깅 없이 되는 것)"] = round(float((kw | rf).mean()), 3)
            row["태그로만 이어짐(키워드·참고문헌으로는 안 됨)"] = round(float((strong & ~kw & ~rf).mean()), 3); row["셋 가운데 하나라도"] = round(float((strong | kw | rf).mean()), 3)
        res[name] = row
    top = collections.Counter(c for g in miss if g["q"] in K and g["a"] in K for c in K[g["q"]]["concept"] & K[g["a"]]["concept"])
    df = collections.Counter(c for k in K.values() for c in k["concept"])
    res["_못 찾는 정답을 이은 개념어(쌍 수 · 그 개념어가 붙은 논문 수)"] = {c: [n, df[c]] for c, n in top.most_common(25)}
    sub = {}
    for lab, cond in (("1000위 안", lambda g: g["rank"] <= 1000), ("1000위 밖", lambda g: g["rank"] > 1000)):
        gs = [g for g in miss if cond(g) and g["q"] in K and g["a"] in K]
        sub[lab] = {"쌍": len(gs), "정답": round(float(np.mean([any(fn(K[g["q"]], K[g["a"]]) for l, fn in LINKS if l in STRONG) for g in gs])), 3),
                    "견줌 가": round(float(np.mean([any(fn(K[g["q"]], K[g["near"]]) for l, fn in LINKS if l in STRONG) for g in gs if g["near"] in K])), 3)}
    res["_못 찾는 정답 · 순위별(하나라도 이어짐)"] = sub
    both = [(any(fn(K[g["q"]], K[g["a"]]) for l, fn in LINKS if l in STRONG), any(fn(K[g["q"]], K[g["near"]]) for l, fn in LINKS if l in STRONG))
            for g in miss if g["q"] in K and g["a"] in K and g["near"] in K]
    res["_짝 비교(정답 vs 견줌 가)"] = {"정답만 이어짐": sum(x and not y for x, y in both), "견줌만 이어짐": sum(y and not x for x, y in both),
                                    "둘 다": sum(x and y for x, y in both), "둘 다 아님": sum(not x and not y for x, y in both)}
    if a.judgments:                               # 연구자 판정(판정표 CSV)과 대조 — 판정별로 태그·키워드·참고문헌이 이어 주는 쌍 수
        import csv
        J = {int(r["번호"]): r["판정"].strip() for r in csv.DictReader(open(a.judgments, encoding="utf-8-sig", newline="")) if r["판정"].strip()}
        cross = {}
        for grp, lab in (("miss", "못 찾는 정답"), ("found", "찾는 정답")):
            for g in key["groups"]:
                if g["group"] != grp or g["no"] not in J or g["q"] not in K or g["a"] not in K: continue
                x, y = K[g["q"]], K[g["a"]]; tag = any(fn(x, y) for l, fn in LINKS if l in STRONG); con = bool(x["concept"] & y["concept"])
                free = bool(x.get("keyword", set()) & y.get("keyword", set())) or bool(x.get("ref", set()) & y.get("ref", set()))
                c = cross.setdefault(lab, {}).setdefault(J[g["no"]], collections.Counter())
                c["쌍"] += 1; c["태그로 이어짐"] += tag; c["그중 개념어로"] += con; c["키워드·참고문헌으로 이어짐"] += free
                c["태그로만 이어짐"] += tag and not free; c["어느 것으로도 안 이어짐"] += not tag and not free
        res["_판정과 대조"] = {lab: {v: dict(c) for v, c in d.items()} for lab, d in cross.items()}
    os.makedirs(a.out, exist_ok=True)
    json.dump(res, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    labs =[l for l, _ in LINKS] + ["위 여섯 가운데 하나라도", "인물·작품·매체로(개념어 빼고)", "저자 키워드가 같다(견줄 상대)", "태그로는 이어지고 저자 키워드로는 안 이어짐", "태그 또는 저자 키워드"]
    if a.refs: labs += ["참고문헌에 같은 문헌(견줄 상대)", "저자 키워드 또는 참고문헌(태깅 없이 되는 것)", "태그로만 이어짐(키워드·참고문헌으로는 안 됨)", "셋 가운데 하나라도"]
    print(f"{'':34s}" + "".join(f"{n[:12]:>14s}" for n in sets))
    print(f"{'쌍':34s}" + "".join(f"{res[n]['쌍']:>14d}" for n in sets))
    for l in labs: print(f"{l:34s}" + "".join(f"{100 * res[n][l]:>13.0f}%" for n in sets))
    print(json.dumps({k: v for k, v in res.items() if k.startswith("_")}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(); ap.add_argument("cmd", choices=["prepare", "collect", "analyze"])
    ap.add_argument("--priv"); ap.add_argument("--kci-base"); ap.add_argument("--thesis-docvec"); ap.add_argument("--model"); ap.add_argument("--sheet")
    ap.add_argument("--work", required=True); ap.add_argument("--out"); ap.add_argument("--canon"); ap.add_argument("--refs"); ap.add_argument("--judgments"); ap.add_argument("--name", default="tag_trial")
    ap.add_argument("--batch", type=int, default=40); ap.add_argument("--min-abstract", type=int, default=200)
    a = ap.parse_args()
    {"prepare": prepare, "collect": collect, "analyze": analyze}[a.cmd](a)
