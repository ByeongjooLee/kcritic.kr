# -*- coding: utf-8 -*-
"""태깅 시범에 앞선 확인 — KCI 저자 키워드를 「공짜 태그」로 얹으면 KCI → KCI 추천이 오르는가.

스키마 태깅(대상 작가·이론가·개념어)을 하기 전에, 이미 있는 가장 가까운 것(논문 저자가 직접 단 키워드)으로
효과의 아래쪽 한계를 본다. 저자 키워드는 통제 어휘가 아니고 역할 구분도 없으므로, 여기서 오르는 만큼은 태깅으로도 오른다고 볼 수 있다.

  키워드 = KCI 원자료(<논문 id>.xml 의 keyword)에서 읽고, 파일이 없으면 source_articles.csv 의 키워드 열을 쓴다.
           「한글(영문)」 꼴은 둘로 나누고, 글자·숫자만 남겨 소문자로. 2편 이상·전체의 5% 이하 논문에 나온 것만.
  kw  = 키워드 전체,  kwn = 인물 이름(지금 쓰는 인물 어휘)과 같은 키워드를 뺀 것(이론·개념·주제 쪽만).
  가중치는 val 질의에서 고르고(시안의 고정 조합 위에 얹음) test 질의로 잰다. 정답을 「다룬 인물이 겹치는 / 안 겹치는」으로 나눈 판도 낸다.

출력에는 개수와 점수만 있다(초록·키워드 글은 쓰지 않는다).
실행: python -X utf8 recommend/custom/probe_keywords.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --models 이름=<모델 폴더> --out <결과 폴더>
"""
import argparse, collections, csv, json, os, re, sys, time, unicodedata
import numpy as np
import scipy.sparse as sp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from build_truth import cloud_only  # noqa: E402
from evaluate import evaluate, dense, sparse, show, tune  # noqa: E402
C = B.C

KW = re.compile(r"<keyword>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</keyword>", re.S)
PAREN = re.compile(r"[(\[（【](.*?)[)\]）】]")
GRID = [0, .1, .2, .3, .5, .8, 1.2]


def norm(s):
    s = unicodedata.normalize("NFKC", s or "").lower()
    return "".join(ch for ch in s if ch.isalnum())


def parts(raw):
    """키워드 하나 → 정규화한 낱말들(괄호 밖 · 괄호 안)."""
    out = {norm(PAREN.sub(" ", raw))} | {norm(m) for m in PAREN.findall(raw)}
    return {v for v in out if 2 <= len(v) <= 40}


def keywords(D, base):
    api = os.path.join(base, "참고문헌_API"); src = collections.Counter(); rows = {}
    csv.field_size_limit(10 ** 9); fallback = {}
    with open(os.path.join(api, "source_articles.csv"), encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["kci_id"] in D.k_pos:
                fallback[r["kci_id"]] = [x for c in r if "keyword" in c.lower() for x in re.split(r"[;,]", r[c] or "") if x.strip()]
    for i, aid in enumerate(D.k_ids):
        p = os.path.join(api, aid + ".xml"); raw = None
        if os.path.exists(p) and not cloud_only(p):
            try: raw = KW.findall(open(p, encoding="utf-8").read())
            except Exception: raw = None
        if raw: src["원자료"] += 1
        else:
            raw = fallback.get(aid) or []; src["목록 파일" if raw else "없음"] += 1
        ws = set()
        for k in raw: ws |= parts(k)
        rows[i] = ws
    return rows, dict(src)


def matrix(rows, n, drop=frozenset()):
    df = collections.Counter(w for ws in rows.values() for w in ws)
    vocab = sorted(w for w, c in df.items() if 2 <= c <= 0.05 * n and w not in drop)
    col = {w: j for j, w in enumerate(vocab)}
    r, c = [], []
    for i, ws in rows.items():
        for w in ws:
            if w in col: r.append(i); c.append(col[w])
    M = sp.csr_matrix((np.ones(len(r), np.float32), (r, c)), shape=(n, len(vocab)))
    idf = np.log((n + 1) / (np.asarray(M.sum(axis=0)).ravel() + 1)).astype(np.float32)
    M = M.multiply(idf[None, :]).tocsr()
    nrm = np.sqrt(np.asarray(M.multiply(M).sum(axis=1)).ravel()); nrm[nrm == 0] = 1
    return (sp.diags(1 / nrm) @ M).tocsr().astype(np.float32), len(vocab)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--models", default=""); ap.add_argument("--out", required=True); ap.add_argument("--name", default="probe_keywords")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    people_v = C.vocabulary(D)[0]; n_people = len(people_v); TPk = TM["k"][:, :n_people].tocsr()
    dirs, _ = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz")); assert (Z["mask_k"] == mask["k"]).all()
    d = next(x for x in dirs if x.key == "kk"); w = B.W["kk"]
    nk = len(D.k_ids)
    rows, src = keywords(D, a.kci_base)
    names = {norm(p) for p in people_v}
    KWa, va = matrix(rows, nk); KWn, vn = matrix(rows, nk, drop=names)
    has = np.array([len(rows[i]) > 0 for i in range(nk)])
    stats = {"키워드 출처": src, "키워드 있는 논문": int(has.sum()), "논문당 키워드 낱말 중앙값": float(np.median([len(rows[i]) for i in range(nk) if rows[i]])),
             "어휘(전체)": va, "어휘(인물 이름 뺌)": vn, "인물 태그가 하나도 없는 논문": int((np.asarray((TPk > 0).sum(axis=1)).ravel() == 0).sum())}
    print(json.dumps(stats, ensure_ascii=False), flush=True)
    V = {"bge": C.center(D.K["abs"])}
    for kv in filter(None, a.models.split(",")):
        name, path = kv.split("=", 1); V[name] = C.center(np.load(os.path.join(path, "kci_abs.f16.npy")).astype(np.float32))
    comp = {"lex": sparse(LF["k"], LF["k"]), "term": sparse(TM["k"], TM["k"]), "kw": sparse(KWa, KWa), "kwn": sparse(KWn, KWn)}
    vq = list(B.val_queries(d, mask)); qs = list(d.test); assert (mask["k"][d.test] == 2).all()
    combos, picked = {}, {}
    for m in V:
        comp[m] = dense(V[m], V[m]); base = {m: 1.0, "lex": w[0], "term": w[1]}
        combos[f"{m} 조합"] = base
        for key, lab in (("kw", "저자 키워드"), ("kwn", "저자 키워드(인물 이름 뺌)")):
            best, log = tune(vq, comp, base, [key], {key: GRID}, d.rel, d.mask)
            combos[f"{m} 조합 + {lab}"] = best; picked[f"{m} {lab}"] = {"가중치": best[key], "val r@20": log[0][key]}
    print("val 에서 고른 가중치:", json.dumps(picked, ensure_ascii=False), flush=True)
    R = {"_stats": stats, "_picked": picked, "_test_queries": len(qs), "_키워드 있는 test 질의": int(has[qs].sum())}
    R["전체"] = evaluate(qs, comp, combos, d.rel, d.mask); show("KCI → KCI — test", R["전체"])
    rel_sh, rel_no = {}, {}
    for q in qs:
        r = d.rel[q]; ov = np.asarray((TPk[q] @ TPk[r].T).todense()).ravel() > 0
        rel_sh[q] = r[ov]; rel_no[q] = r[~ov]
    R["인물 겹침"] = evaluate(qs, comp, combos, rel_sh, d.mask); show("인물이 겹치는 정답", R["인물 겹침"])
    R["인물 안 겹침"] = evaluate(qs, comp, combos, rel_no, d.mask); show("인물이 겹치지 않는 정답", R["인물 안 겹침"])
    R["_정답 수"] = {"인물 겹침": int(sum(len(v) for v in rel_sh.values())), "인물 안 겹침": int(sum(len(v) for v in rel_no.values()))}
    os.makedirs(a.out, exist_ok=True)
    json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
