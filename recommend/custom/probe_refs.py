# -*- coding: utf-8 -*-
"""판정 없이 확인 — 참고문헌을 「기계가 뽑은 태그」로 얹으면 KCI → KCI 추천이 오르는가.

스키마 태깅의 「이론가」 항목은 참고문헌에서 뽑자는 것이 설계안이다. 태깅을 하기 전에, 참고문헌 목록을 그대로 신호로 써서
「두 논문이 같은 문헌·같은 저자를 참고문헌에 올렸는가」가 지금 방식이 못 찾는 정답(다룬 인물이 겹치지 않는 인용 쌍)을 얼마나 올리는지 본다.
AI 도 사람 판정도 쓰지 않는다. 잣대는 지금까지와 같은 인용(test 질의 4,000건).

  refk  = KCI 가 이어 준 참고문헌(KCI 논문, 후보 묶음 밖의 논문 포함)을 공유
  refu  = KCI id 가 없는 참고문헌(단행본·학위논문·옛 논문 등)을 공유 — 「첫 저자 + 제목」 글자 일치
  refb  = 그 가운데 단행본만
  refa  = 단행본의 저자를 공유(같은 저자의 다른 책이어도 됨) — 「이론가·기댄 학자」의 거친 대용
  reft  = 그 저자 가운데 전거 목록의 이론가(사이트 이론가 2,757명)만
  각 문헌·저자는 2편 이상·전체의 5% 이하 논문에 나온 것만 쓰고 idf 로 무게를 준다.

  정답 논문이 질의의 참고문헌에 들어 있다는 사실 자체는 점수에 들어가지 않는다(견주는 것은 「질의의 참고문헌」과 「후보의 참고문헌」).
  가중치는 val 질의에서 고르고 test 질의로 잰다. 정답을 「다룬 인물이 겹치는 / 안 겹치는」으로 나눈 판, 참고문헌 파일이 있는 글끼리만 본 판도 낸다.

출력에는 개수와 점수만 있다. 참고문헌에서 뽑은 열쇠는 --cache(저장소 밖)에 둔다.
실행: python -X utf8 recommend/custom/probe_refs.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --model <모델 폴더> --cache <비공개 폴더> --out <결과 폴더>
"""
import argparse, collections, gzip, json, os, re, sys, time
import numpy as np
import scipy.sparse as sp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import probe_keywords as PK  # noqa: E402
from build_truth import cloud_only  # noqa: E402
from evaluate import evaluate, dense, sparse, show, tune  # noqa: E402
C = B.C

GRID = [0, .1, .2, .3, .5, .8, 1.2, 2.0, 3.0]
ROLE = re.compile(r"\s*(지음|엮음|옮김|편저|공저|편역|역주|저|편|역|외)\s*$")
HANGUL = re.compile(r"^[가-힣]+$")


def author_key(raw):
    au = re.split(r"[;]", raw or "")[0]
    au = re.sub(r"[\(\[].*?[\)\]]", " ", au)
    for _ in range(2): au = ROLE.sub("", au.strip())
    return PK.norm(au)


def read_refs(D, base, cache):
    """논문마다 참고문헌 열쇠 묶음. cache 가 있으면 그것을 읽는다."""
    path = os.path.join(cache, "ref_keys.json.gz")
    if os.path.exists(path):
        Z = json.load(gzip.open(path, "rt", encoding="utf-8"))
        if Z["ids"] == D.k_ids: return Z["rows"], Z["stats"]
    api = os.path.join(base, "참고문헌_API"); rows = {}; st = collections.Counter(); t0 = time.time()
    for i, aid in enumerate(D.k_ids):
        p = os.path.join(api, aid + ".json")
        if not os.path.exists(p): st["파일 없음"] += 1; continue
        if cloud_only(p): st["클라우드 전용"] += 1; continue
        try: refs = json.load(open(p, encoding="utf-8")).get("references") or []
        except Exception: st["읽기 실패"] += 1; continue
        if not refs: st["참고문헌 0건"] += 1; continue
        k, u, b, a = set(), set(), set(), set()
        for r in refs:
            if r.get("target_kci_id"): k.add(r["target_kci_id"]); st["행: KCI 연결"] += 1; continue
            au = author_key(r.get("author")); ti = PK.norm(r.get("title"))
            if len(ti) < 2: continue
            w = au[:14] + "|" + ti[:18]; u.add(w); st["행: 연결 없음"] += 1
            if r.get("type_code") == "03":
                b.add(w); st["행: 단행본"] += 1
                if len(au) >= 2: a.add(au)
        rows[str(i)] = {"k": sorted(k), "u": sorted(u), "b": sorted(b), "a": sorted(a)}; st["읽음"] += 1
        if (i + 1) % 5000 == 0: print(i + 1, "편", f"{time.time() - t0:.0f}s", flush=True)
    os.makedirs(cache, exist_ok=True)
    json.dump({"ids": D.k_ids, "rows": rows, "stats": dict(st)}, gzip.open(path, "wt", encoding="utf-8"), ensure_ascii=False)
    return rows, dict(st)


def theorist_index():
    """전거 목록의 이론가 이름 → id. 정확히 같은 이름, 외국 이론가는 성(한글·로마자)으로 끝나는 표기도 받는다."""
    T = json.load(open(os.path.join(C.REPO, "site/data/thinkers.json"), encoding="utf-8"))
    exact, tail, head = collections.defaultdict(set), collections.defaultdict(set), collections.defaultdict(set)
    for t in T:
        n = PK.norm(t["name"]); en = t.get("en") or ""
        if len(n) >= 2: exact[n].add(t["id"])
        foreign = bool(en) or " " in t["name"].strip() or not HANGUL.match(n) or len(n) > 4
        if foreign:
            sur = PK.norm(t["name"].split()[-1])
            if len(sur) >= 3 or (len(sur) == 2 and en): tail[sur].add(t["id"])
            if en:
                exact[PK.norm(en)].add(t["id"]); es = PK.norm(en.split()[-1])
                if len(es) >= 4: tail[es].add(t["id"]); head[es].add(t["id"])
    one = lambda d: {k: next(iter(v)) for k, v in d.items() if len(v) == 1}
    return one(exact), one(tail), one(head)


def to_theorist(au, idx, memo):
    if au in memo: return memo[au]
    exact, tail, head = idx; hit = exact.get(au)
    if hit is None:
        for n in range(min(len(au) - 1, 12), 1, -1):
            if au[-n:] in tail: hit = tail[au[-n:]]; break
            if au[:n] in head: hit = head[au[:n]]; break
    memo[au] = hit
    return hit


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--model", required=True); ap.add_argument("--cache", required=True)
    ap.add_argument("--out", required=True); ap.add_argument("--name", default="probe_refs"); ap.add_argument("--keep", help="남길 논문 표(bool npy, KCI 순서) — screen_modern.py 의 modern_mask.npy")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec); nk = len(D.k_ids)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    people_v = C.vocabulary(D)[0]; TPk = TM["k"][:, :len(people_v)].tocsr()
    dirs, _ = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz")); assert (Z["mask_k"] == mask["k"]).all()
    d = next(x for x in dirs if x.key == "kk"); w = B.W["kk"]
    rows, st = read_refs(D, a.kci_base, a.cache)
    idx = theorist_index(); memo = {}
    feats = {f: {int(i): set(r[f]) for i, r in rows.items()} for f in "kuba"}
    feats["t"] = {i: {h for h in (to_theorist(x, idx, memo) for x in s) if h} for i, s in feats["a"].items()}
    feats["ku"] = {i: {"k:" + x for x in feats["k"][i]} | feats["u"][i] for i in feats["k"]}
    M, voc = {}, {}
    for f in ("k", "u", "b", "a", "t", "ku"): M[f], voc[f] = PK.matrix(feats[f], nk)
    has = np.zeros(nk, bool); has[[int(i) for i in rows]] = True
    krows, _ = PK.keywords(D, a.kci_base); KW, _ = PK.matrix(krows, nk)
    stats = {"참고문헌 읽기": st, "참고문헌이 있는 논문": int(has.sum()), "전체 논문": nk,
             "어휘": {"KCI 연결 문헌": voc["k"], "연결 없는 문헌": voc["u"], "단행본": voc["b"], "단행본 저자": voc["a"], "전거 이론가": voc["t"]},
             "논문당 중앙값(있는 논문)": {f: float(np.median([len(feats[f][i]) for i in feats[f]])) for f in ("k", "u", "b", "a", "t")},
             "전거 이론가가 하나라도 잡힌 논문": int(sum(bool(s) for s in feats["t"].values())),
             "단행본 저자 표기 가운데 이론가로 이어진 것": f"{sum(v is not None for v in memo.values())} / {len(memo)}"}
    print(json.dumps(stats, ensure_ascii=False), flush=True)
    V = C.center(np.load(os.path.join(a.model, "kci_abs.f16.npy")).astype(np.float32))
    comp = {"m": dense(V, V), "lex": sparse(LF["k"], LF["k"]), "term": sparse(TM["k"], TM["k"]), "kw": sparse(KW, KW)}
    names = {"k": "KCI 연결 문헌 공유", "u": "연결 없는 문헌 공유", "b": "단행본 공유", "a": "단행본 저자 공유", "t": "전거 이론가 공유", "ku": "문헌 공유(전부)"}
    for f in names: comp["ref" + f] = sparse(M[f], M[f])
    assert (mask["k"][d.test] == 2).all()
    keep = np.load(a.keep) if a.keep else np.ones(nk, bool)          # --keep: 이 논문들만 질의·후보·정답으로 쓴다(현대문학 판별 결과 등)
    mask_fn = (lambda idx: d.mask(idx) | ~keep[None, :]) if a.keep else d.mask
    rel = {q: r[keep[r]] for q, r in d.rel.items()}
    vq = [q for q in B.val_queries(d, mask) if keep[q] and len(rel[q])]; qs = [q for q in d.test if keep[q] and len(rel[q])]
    stats["남긴 논문(--keep)"] = int(keep.sum()); stats["질의(val · test)"] = [len(vq), len(qs)]
    print(json.dumps({"남긴 논문": int(keep.sum()), "val 질의": len(vq), "test 질의": len(qs)}, ensure_ascii=False), flush=True)
    comp["bge"] = dense(C.center(D.K["abs"]), C.center(D.K["abs"]))
    base = {"m": 1.0, "lex": w[0], "term": w[1]}
    bk, _ = tune(vq, comp, base, ["kw"], {"kw": PK.GRID}, rel, mask_fn)
    combos = {"bge 만": {"bge": 1.0}, "bge 조합": {"bge": 1.0, "lex": w[0], "term": w[1]}, "맞춤 모델 만": {"m": 1.0}, "맞춤 모델 조합": base, "+ 저자 키워드": bk}; picked = {"저자 키워드": bk["kw"]}
    for f, lab in names.items():
        best, _ = tune(vq, comp, base, ["ref" + f], {"ref" + f: GRID}, rel, mask_fn)
        combos["+ " + lab] = best; picked[lab] = best["ref" + f]
    best, _ = tune(vq, comp, bk, ["refku", "refa"], {"refku": GRID, "refa": GRID}, rel, mask_fn)
    combos["+ 저자 키워드 + 문헌 공유 + 단행본 저자"] = best; picked["셋 함께"] = {k: best[k] for k in ("kw", "refku", "refa")}
    best, _ = tune(vq, comp, bk, ["refu", "refa"], {"refu": GRID, "refa": GRID}, rel, mask_fn)
    combos["+ 저자 키워드 + 연결 없는 문헌 + 단행본 저자(KCI 연결 빼고)"] = best; picked["KCI 연결 빼고"] = {k: best[k] for k in ("kw", "refu", "refa")}
    print("val 에서 고른 가중치:", json.dumps(picked, ensure_ascii=False), flush=True)
    R = {"_stats": stats, "_picked": picked, "_test_queries": len(qs), "_참고문헌 있는 test 질의": int(has[qs].sum())}
    R["전체"] = evaluate(qs, comp, combos, rel, mask_fn); show("KCI → KCI — test", R["전체"])
    rel_sh, rel_no, rel_no_has = {}, {}, {}
    for q in qs:
        r = rel[q]; ov = np.asarray((TPk[q] @ TPk[r].T).todense()).ravel() > 0
        rel_sh[q] = r[ov]; rel_no[q] = r[~ov]; rel_no_has[q] = r[~ov & has[r]]
    R["인물 겹침"] = evaluate(qs, comp, combos, rel_sh, mask_fn); show("인물이 겹치는 정답", R["인물 겹침"])
    R["인물 안 겹침"] = evaluate(qs, comp, combos, rel_no, mask_fn); show("인물이 겹치지 않는 정답", R["인물 안 겹침"])
    R["인물 안 겹침 · 정답에 참고문헌 있음"] = evaluate(qs, comp, combos, rel_no_has, mask_fn); show("인물이 겹치지 않고 참고문헌 파일이 있는 정답", R["인물 안 겹침 · 정답에 참고문헌 있음"])
    R["_정답 수"] = {"인물 겹침": int(sum(len(v) for v in rel_sh.values())), "인물 안 겹침": int(sum(len(v) for v in rel_no.values())),
                  "인물 안 겹침 · 정답에 참고문헌 있음": int(sum(len(v) for v in rel_no_has.values()))}
    # 못 찾는 정답(인물 안 겹침, 기준 조합 100위 밖)이 참고문헌으로 이어지는 비율 — 판정표 모집단과 같은 정의
    link = collections.Counter(); n = 0
    for lo in range(0, len(qs), 256):
        qi = np.asarray(qs[lo:lo + 256]); S = sum(comp[k](qi) * v for k, v in base.items()); S[mask_fn(qi)] = -np.inf
        for r, q in enumerate(qi):
            for x in rel_no[q]:
                if (S[r] > S[r, x]).sum() < 100: continue
                n += 1; link["질의·정답 모두 참고문헌 있음"] += bool(has[q] and has[x])
                for f, lab in names.items(): link[lab] += M[f][q].multiply(M[f][x]).nnz > 0
    R["_못 찾는 정답(100위 밖)이 이어지는 비율"] = {"쌍": n, **{k: round(v / max(n, 1), 3) for k, v in link.items()}}
    print(json.dumps(R["_못 찾는 정답(100위 밖)이 이어지는 비율"], ensure_ascii=False), flush=True)
    os.makedirs(a.out, exist_ok=True)
    json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
