# -*- coding: utf-8 -*-
"""추천 시안 3-2단계 — 고른 「최종 설정」 하나를 모든 방향에서 잰 성적표.

evaluate.py 가 방향마다 따로 고른 가중치는 표본이 작아 들쭉날쭉하다. 여기서는 세 묶음으로 둥글린 값을 고정해 쓴다.
  KCI ↔ KCI                      낱말 2.0 · 인물·개념어 0.3 · 인용 근접 1.0
  박사논문 ↔ KCI·박사논문          낱말 0.5 · 인물·개념어 0.2 · 인용 근접 0.5
  현장비평 글 ↔ 학술               낱말 1.5 · 인물·개념어 0.2 · (인용 근접 없음)
벡터: KCI = 제목+초록, 박사논문 = 제목+태그 ⊕ 본문 평균, 현장비평 = 기존 find 「글 전체」 벡터 — 모두 유형별 평균 빼기.
질의 표본·dev/test 나눔은 evaluate.py 와 같고(같은 씨앗), 여기서는 test 절반만 잰다(박사논문 → 박사논문은 가중치를 고른 적이 없어 전체).

실행: python -X utf8 recommend/evaluate_final.py --priv … --kci-base … --thesis-docvec … --out …
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from evaluate import evaluate, dense, sparse, rand, split, show, year_mask, kci_queries, holdout  # noqa: E402

W = {"kk": (2.0, 0.3, 1.0), "tk": (0.5, 0.2, 0.5), "tt": (0.5, 0.2, 0.5), "essay": (1.5, 0.2, 0.0)}
RND, LEXT, BGE, FULL, GRAPH = "무작위", "제목 낱말 일치", "뜻(bge)만", "뜻 + 낱말 + 인물·개념어", "뜻 + 낱말 + 인물·개념어 + 인용 근접"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True)
    ap.add_argument("--thesis-docvec", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LT, LF = C.lexical(D, full=False), C.lexical(D, full=True)
    nk, nt, ne = len(D.k_ids), len(D.t_ids), len(D.e_ids)
    corpus = np.where(D.t_corpus)[0]
    V = {"k": C.center(D.K["abs"]), "e": C.center(D.E["find"])}
    T = C.unit(D.T["tags"] + D.T["body"]); T[corpus] = C.center(T[corpus]); V["t"] = T
    A = C.kci_graph(D)
    Tk_links = {t: v for t, v in D.truth["thesis_kci"].items() if t in D.t_pos}
    Tk = C.bipartite(D, Tk_links, D.t_pos, D.k_pos)
    R = {"_weights": {k: dict(zip(("낱말", "인물·개념어", "인용 근접"), v)) for k, v in W.items()}}

    def comps(s, d, nc, w, graph=None):
        c = {"rnd": rand(nc), "lext": sparse(LT[s], LT[d]), "bge": dense(V[s], V[d]), "lex": sparse(LF[s], LF[d]), "term": sparse(TM[s], TM[d])}
        combos = {RND: {"rnd": 1.0}, LEXT: {"lext": 1.0}, BGE: {"bge": 1.0}, FULL: {"bge": 1.0, "lex": w[0], "term": w[1]}}
        if graph is not None:
            c["g"] = graph; combos[GRAPH] = {"bge": 1.0, "lex": w[0], "term": w[1], "g": w[2]}
        return c, combos

    def known_mask(ym, known):
        def f(idx):
            m = ym(idx)
            for r, q in enumerate(idx): m[r, known[q]] = True
            return m
        return f

    # KCI → KCI
    qs = kci_queries(A, 3, 8000, 1); _, test = split(list(qs))
    c, combos = comps("k", "k", nk, W["kk"])
    R["KCI → KCI (인용한 논문 전부가 정답)"] = evaluate(test, c, combos, {q: A[q].indices for q in qs}, year_mask(D.k_year, D.k_year, self_idx=True))
    qs = kci_queries(A, 4, 4000, 2); rel, known, drop = holdout(A, qs, 3); _, test = split(list(qs))
    c, combos = comps("k", "k", nk, W["kk"], C.GraphKK(C.kci_graph(D, drop=drop)).all)
    R["KCI → KCI (참고문헌 절반을 가리고 맞히기)"] = evaluate(test, c, combos, rel, known_mask(year_mask(D.k_year, D.k_year, self_idx=True), known))
    # 박사논문 → KCI
    qs = np.where(np.asarray(Tk.sum(axis=1)).ravel() >= 1)[0]; _, test = split(list(qs))
    c, combos = comps("t", "k", nk, W["tk"])
    R["박사논문 → KCI (인용한 논문 전부가 정답)"] = evaluate(test, c, combos, {q: Tk[q].indices for q in qs}, year_mask(D.t_year, D.k_year))
    qs = np.where(np.asarray(Tk.sum(axis=1)).ravel() >= 4)[0]; rel, known, drop = holdout(Tk, qs, 4); _, test = split(list(qs))
    c, combos = comps("t", "k", nk, W["tk"], C.GraphTK(C.bipartite(D, Tk_links, D.t_pos, D.k_pos, drop=drop), A).all)
    R["박사논문 → KCI (참고문헌 절반을 가리고 맞히기)"] = evaluate(test, c, combos, rel, known_mask(year_mask(D.t_year, D.k_year), known))
    # 박사논문 → 박사논문
    Tt = C.bipartite(D, D.truth["thesis_thesis"], D.t_pos, D.t_pos)
    qs = np.where(np.asarray(Tt.sum(axis=1)).ravel() >= 1)[0]; notc = ~D.t_corpus
    c, combos = comps("t", "t", nt, W["tt"])
    R["박사논문 → 박사논문"] = evaluate(list(qs), c, combos, {q: Tt[q].indices for q in qs},
                                 year_mask(D.t_year, D.t_year, self_idx=True, extra=lambda idx: np.broadcast_to(notc[None, :], (len(idx), nt))))
    # 현장비평
    Te = C.bipartite(D, D.truth["thesis_essay"], D.t_pos, D.e_pos); Ke = C.bipartite(D, D.truth["kci_essay"], D.k_pos, D.e_pos)
    for lab, M, s, qy in (("박사논문 → 현장비평 글", Te, "t", D.t_year), ("KCI → 현장비평 글", Ke, "k", D.k_year)):
        qs = np.where(np.asarray(M.sum(axis=1)).ravel() >= 1)[0]; _, test = split(list(qs))
        c, combos = comps(s, "e", ne, W["essay"])
        R[lab] = evaluate(test, c, combos, {q: M[q].indices for q in qs}, year_mask(qy, D.e_year))
    for lab, M, d, cy, extra in (("현장비평 글 → 박사논문 (그 글을 인용한 논문이 정답)", Te.T.tocsr(), "t", D.t_year, ~D.t_corpus),
                                 ("현장비평 글 → KCI (그 글을 인용한 논문이 정답)", Ke.T.tocsr(), "k", D.k_year, None)):
        qs = np.where(np.asarray(M.sum(axis=1)).ravel() >= 1)[0]; _, test = split(list(qs)); nc = M.shape[1]
        def mask(idx, cy=cy, extra=extra):
            m = (cy[None, :] < D.e_year[idx][:, None]) & (cy[None, :] > 0)
            return m | extra[None, :] if extra is not None else m
        c, combos = comps("e", d, nc, W["essay"])
        R[lab] = evaluate(test, c, combos, {q: M[q].indices for q in qs}, mask)
    for k, v in R.items():
        if not k.startswith("_"): show(k, v)
    json.dump(R, open(os.path.join(a.out, "results_final.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
