# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 본 실험 — 아홉 방향 성적표(+ KCI → 박사논문). 글·논문을 모델마다 다시 임베딩한 벡터로 잰다.

모델 폴더에 있어야 하는 것: kci_abs.f16.npy · essay_plain.f16.npy · thesis_tags.f16.npy · thesis_body(…).f16.npy
  박사논문 벡터 = (제목 + 공개 태그) ⊕ 본문 조각 평균, 본문 있는 논문끼리 유형 평균을 뺀다(시안과 같은 꼴).
  기준(bge) 쪽 현장비평 글 벡터도 같은 글(essay_plain)을 임베딩한 것을 쓴다 — 같은 글을 같은 방식으로.
방향·질의·후보 거르기·지표는 추천 시안·1단계(eval_custom.py)와 같다.
  --split test : 시안의 test 절반(학습·모델 고르기에 쓰지 않은 글). 조합 가중치는 시안의 고정값, val 에서 다시 고른 판도 함께.
  --split val  : 모델을 고를 때. 조합은 고정 가중치만.
덧붙임
  - KCI → 박사논문: build_truth_kt.py 가 찾은 인용(시안에 없던 방향). 질의 = KCI 가 test(또는 val)인 것.
  - 「다룬 인물이 겹치는 / 안 겹치는 정답」, 「학습 쌍에 나온 / 안 나온 글이 정답」으로 나눈 판.
  - 글 찾기 46문항(임베딩만): 질문·글을 같은 모델로, 그리고 질문은 원래 bge-m3 · 글만 그 모델로.

실행: python -X utf8 recommend/custom/eval_full.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> [--pairs2 <pairs2.npz> --truth-kt <truth_kt.json>] \
      --models 이름=<모델 폴더>[:본문 벡터 파일 이름],… [--bge-body <같은 표본으로 만든 bge 본문 벡터>] [--find-proto … --bge-queries …] --split val|test --out <결과 폴더> --name <이름>
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from build_pairs2 import kt_matrix  # noqa: E402
from evaluate import evaluate, dense, sparse, show, tune, year_mask, LEXG, TERMG  # noqa: E402
C = B.C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--pairs2"); ap.add_argument("--truth-kt")
    ap.add_argument("--models", required=True); ap.add_argument("--bge-body")
    ap.add_argument("--find-proto"); ap.add_argument("--bge-queries")
    ap.add_argument("--split", default="test", choices=("val", "test")); ap.add_argument("--keep-kci", help="남길 KCI 논문 표(bool npy)")
    ap.add_argument("--out", required=True); ap.add_argument("--name", default="results_full")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    n_people = len(C.vocabulary(D)[0]); TP = {t: TM[t][:, :n_people].tocsr() for t in "kte"}
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    Z = dict(np.load(os.path.join(a.pairs, "pairs.npz")))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    if a.pairs2: Z.update(np.load(a.pairs2))
    n = {"k": len(D.k_ids), "t": len(D.t_ids), "e": len(D.e_ids)}
    corpus = np.where(D.t_corpus)[0]; notc = ~D.t_corpus
    f16 = lambda p: np.load(p).astype(np.float32)

    def tvec(tags, body):
        T = C.unit(tags + body); T[corpus] = C.center(T[corpus]); return T

    V = {"bge": {"k": C.center(D.K["abs"]), "e": C.center(D.E["plain"]), "t": tvec(D.T["tags"], f16(a.bge_body) if a.bge_body else D.T["body"])}}
    rawe = {"bge": D.E["plain"]}; mdir = {}
    for kv in a.models.split(","):
        name, path = kv.split("=", 1); body = "thesis_body.f16.npy"
        if ":" in path[2:]: path, body = path[:2] + path[2:].split(":")[0], path[2:].split(":")[1]
        rawe[name] = f16(os.path.join(path, "essay_plain.f16.npy")); mdir[name] = path
        V[name] = {"k": C.center(f16(os.path.join(path, "kci_abs.f16.npy"))), "e": C.center(rawe[name]),
                   "t": tvec(f16(os.path.join(path, "thesis_tags.f16.npy")), f16(os.path.join(path, body)))}
    models = list(mdir)
    # 학습 쌍에 (어느 쪽으로든) 나온 글
    seen = {t: np.zeros(n[t], bool) for t in "kte"}
    for key in Z:
        if key.startswith("cite_") and key.endswith(("__a", "__p")):
            ty = key[:-3][-2] if key.endswith("__a") else key[:-3][-1]; seen[ty][Z[key]] = True
    # KCI → 박사논문 (새 방향)
    todo = [d for d in dirs]
    if a.truth_kt:
        Kt = kt_matrix(D, a.truth_kt).tocsr(); Kt = Kt.multiply(D.t_corpus[None, :].astype(np.float32)).tocsr(); Kt.eliminate_zeros()
        qs = np.where(np.asarray(Kt.sum(axis=1)).ravel() >= 1)[0]
        d = B.Dir("kt", "KCI → 박사논문 (덧붙인 방향)", "k", "t", Kt, qs,
                  year_mask(D.k_year, D.t_year, extra=lambda idx: np.broadcast_to(notc[None, :], (len(idx), n["t"]))), "tk")
        d.test = qs[mask["k"][qs] == 2]; d.dev = qs[mask["k"][qs] == 1]
        todo.append(d)
    if a.keep_kci:                                # KCI 논문을 걸러 잰다(screen_modern.py 의 modern_mask.npy): 질의·후보·정답 모두
        keepk = np.load(a.keep_kci)
        for d in todo:
            if d.dst == "k":
                d.rel = {q: r[keepk[r]] for q, r in d.rel.items()}; d.mask = (lambda f: lambda idx: f(idx) | ~keepk[None, :])(d.mask)
            if d.src == "k":
                d.test = np.array([q for q in d.test if keepk[q]], dtype=np.int64); d.dev = np.array([q for q in d.dev if keepk[q]], dtype=np.int64)
    R = {"_models": models, "_weights": B.W, "_split": a.split, "_bge_body": bool(a.bge_body), "_keep_kci": bool(a.keep_kci)}
    for d in todo:
        w = B.W[d.group]; s, t = d.src, d.dst
        vq = list(B.val_queries(d, mask)) if d.key != "kt" else list(d.dev)
        if d.key != "kt": assert (mask[s][d.test] == 2).all()
        qs = list(d.test) if a.split == "test" else vq
        comp = {"lex": sparse(LF[s], LF[t]), "term": sparse(TM[s], TM[t])}
        combos = {"낱말(TF-IDF)만": {"lex": 1.0}}
        if d.drop is not None:
            if d.key == "kk_graph": comp["g"] = C.GraphKK(C.kci_graph(D, drop=d.drop)).all
            else: comp["g"] = C.GraphTK(C.bipartite(D, G["Tk_links"], D.t_pos, D.k_pos, drop=d.drop), G["A"]).all
        tuned = {}
        for m in ["bge"] + models:
            comp[m] = dense(V[m][s], V[m][t])
            combos[f"{m}만"] = {m: 1.0}; combos[f"{m} 조합"] = {m: 1.0, "lex": w[0], "term": w[1]}
            if d.drop is not None: combos[f"{m} 조합 + 인용 근접"] = {m: 1.0, "lex": w[0], "term": w[1], "g": w[2]}
            if a.split == "test" and len(vq) >= 30:
                best, _ = tune(vq, comp, {m: 1.0}, ["lex", "term"], {"lex": LEXG, "term": TERMG}, d.rel, d.mask)
                combos[f"{m} 조합(val 재선택)"] = best; tuned[m] = best
        res = evaluate(qs, comp, combos, d.rel, d.mask); res["_tuned"] = tuned; res["_val_queries"] = len(vq)
        keep = {k: v for k, v in combos.items() if k.endswith("만") or k.endswith("조합")}
        if a.split == "test":
            rel_sh, rel_no = {}, {}
            for q in qs:
                r = d.rel[q]
                if not len(r): rel_sh[q] = r; rel_no[q] = r; continue
                ov = np.asarray((TP[s][q] @ TP[t][r].T).todense()).ravel() > 0
                rel_sh[q] = r[ov]; rel_no[q] = r[~ov]
            res["_인물 겹침"] = evaluate(qs, comp, keep, rel_sh, d.mask); res["_인물 안 겹침"] = evaluate(qs, comp, keep, rel_no, d.mask)
            rel_in = {q: d.rel[q][seen[t][d.rel[q]]] for q in qs}; rel_out = {q: d.rel[q][~seen[t][d.rel[q]]] for q in qs}
            res["_학습에 나온 정답"] = evaluate(qs, comp, keep, rel_in, d.mask); res["_학습에 안 나온 정답"] = evaluate(qs, comp, keep, rel_out, d.mask)
            res["_정답 수"] = {"인물 겹침": int(sum(len(v) for v in rel_sh.values())), "인물 안 겹침": int(sum(len(v) for v in rel_no.values())),
                            "학습에 나온 정답": int(sum(len(v) for v in rel_in.values())), "학습에 안 나온 정답": int(sum(len(v) for v in rel_out.values()))}
        R[d.label] = res
        show(f"{d.label} — {a.split}", {k: v for k, v in res.items() if not k.startswith("_")})
        if a.split == "test":
            for lab in ("인물 겹침", "인물 안 겹침", "학습에 나온 정답", "학습에 안 나온 정답"):
                show(f"{d.label} _{lab} ({res['_정답 수'][lab]}건)", res["_" + lab])
        os.makedirs(a.out, exist_ok=True)
        json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    if a.find_proto and a.bge_queries:
        S = json.load(open(os.path.join(a.find_proto, "eval_set.json"), encoding="utf-8"))

        def mrr(Q, X):
            o = {}
            for s in ("meta", "body"):
                S_ = Q[s].astype(np.float32) @ C.unit(X).T
                rr = [1.0 / (1 + int((row > row[D.e_pos[g]]).sum())) if g in D.e_pos else 0.0 for (q, g), row in zip(S[s], S_)]
                o[s] = {"n": len(rr), "MRR": round(float(np.mean(rr)), 4), "1위": round(float(np.mean([r == 1 for r in rr])), 4)}
            return o

        Qb = np.load(a.bge_queries); F = {"bge": mrr(Qb, rawe["bge"])}
        for m in models:
            p = os.path.join(mdir[m], "find_queries.npz")
            if os.path.exists(p): F[m] = mrr(np.load(p), rawe[m])
            F[f"bge 질문 × {m} 글"] = mrr(Qb, rawe[m])
        for k, v in F.items(): print(f"글 찾기(임베딩만) {k:20s} " + json.dumps(v, ensure_ascii=False))
        R["글 찾기 46문항(임베딩만)"] = F
        json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
