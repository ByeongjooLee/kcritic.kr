# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 사이트에 발행된 추천 구성(bge-m3)과 맞춤 모델 구성을 같은 질의로 짝지어 견준다(모든 방향).

발행본 구성 = recommend/build_neighbors.py 의 기본값: KCI = 제목+초록, 박사논문 = (제목+공개 태그) ⊕ 본문 조각 평균,
  현장비평 글 = site/data/find 「글 전체」 — 모두 bge-m3, 유형별 평균을 뺌. 점수 = 뜻 + 낱말 + 공유 인물·개념어 (+ 인용 근접).
맞춤 구성 = 뜻 벡터만 맞춤 모델로 다시 임베딩한 것(글은 제목·개념어·인물·공개 요지·해제를 그 모델로).
질의는 끝까지 학습에 쓰지 않은 test 절반. 인용 근접은 정답이 그 안에 들어 있어 그대로는 잴 수 없으므로
  「참고문헌 절반 가림」 두 방향(KCI → KCI, 박사논문 → KCI)에서만 가린 채로 넣어 잰다.
방향마다 상위 10편 적중·상위 100편 재현율, 발행본과의 차이(질의마다 짝지음, 부트스트랩 95% 구간, 맥니마 p)를 낸다.
정답은 전체 · 다룬 인물이 겹침 · 안 겹침으로도 나눈다. 출력에는 개수와 점수만 있다.

실행: python -X utf8 recommend/custom/eval_site.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> \
      --model <맞춤 모델 벡터 폴더> [--truth-kt <truth_kt.json>] [--keep-kci <bool npy>] --out <결과 폴더> [--name eval_site]
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from build_pairs2 import kt_matrix  # noqa: E402
from evaluate import dense, sparse, year_mask  # noqa: E402
from eval_hn import score, summary, paired  # noqa: E402
C = B.C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--model", required=True); ap.add_argument("--truth-kt")
    ap.add_argument("--keep-kci"); ap.add_argument("--out", required=True); ap.add_argument("--name", default="eval_site")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    n_people = len(C.vocabulary(D)[0]); TP = {t: TM[t][:, :n_people].tocsr() for t in "kte"}
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    n = {"k": len(D.k_ids), "t": len(D.t_ids), "e": len(D.e_ids)}
    corpus = np.where(D.t_corpus)[0]; notc = ~D.t_corpus
    f16 = lambda name: np.load(os.path.join(a.model, name)).astype(np.float32)

    def tvec(tags, body):
        T = C.unit(tags + body); T[corpus] = C.center(T[corpus]); return T

    V = {"발행본": B.base_vectors(D)[0],
         "맞춤": {"k": C.center(f16("kci_abs.f16.npy")), "e": C.center(f16("essay_plain.f16.npy")), "t": tvec(f16("thesis_tags.f16.npy"), f16("thesis_body.f16.npy"))}}
    todo = list(dirs)
    if a.truth_kt:
        Kt = kt_matrix(D, a.truth_kt).tocsr(); Kt = Kt.multiply(D.t_corpus[None, :].astype(np.float32)).tocsr(); Kt.eliminate_zeros()
        qs = np.where(np.asarray(Kt.sum(axis=1)).ravel() >= 1)[0]
        d = B.Dir("kt", "KCI → 박사논문", "k", "t", Kt, qs,
                  year_mask(D.k_year, D.t_year, extra=lambda idx: np.broadcast_to(notc[None, :], (len(idx), n["t"]))), "tk")
        d.test = qs[mask["k"][qs] == 2]; todo.append(d)
    keep = np.load(a.keep_kci) if a.keep_kci else None
    rng = np.random.default_rng(20261227)
    R = {"_weights": B.W, "_keep_kci": int(keep.sum()) if keep is not None else None}
    for d in todo:
        s, t = d.src, d.dst; w = B.W[d.group]; qs = list(d.test)
        assert (mask[s][qs] == 2).all()
        mask_fn, rel = d.mask, d.rel
        if keep is not None:
            if t == "k": mask_fn = lambda idx, f=d.mask: f(idx) | ~keep[None, :]; rel = {q: r[keep[r]] for q, r in d.rel.items()}
            if s == "k": qs = [q for q in qs if keep[q]]
        comp = {"lex": sparse(LF[s], LF[t]), "term": sparse(TM[s], TM[t])}
        if d.drop is not None:
            if d.key == "kk_graph": comp["g"] = C.GraphKK(C.kci_graph(D, drop=d.drop)).all
            else: comp["g"] = C.GraphTK(C.bipartite(D, G["Tk_links"], D.t_pos, D.k_pos, drop=d.drop), G["A"]).all
        combos = {}
        for m in V:
            comp[m] = dense(V[m][s], V[m][t])
            combos[f"{m}|임베딩만"] = {m: 1.0}; combos[f"{m}|조합"] = {m: 1.0, "lex": w[0], "term": w[1]}
            if d.drop is not None: combos[f"{m}|조합+인용 근접"] = {m: 1.0, "lex": w[0], "term": w[1], "g": w[2]}
        rels = {"전체": {q: rel[q] for q in qs}, "인물 겹침": {}, "인물 안 겹침": {}}
        for q in qs:
            r = rel[q]
            ov = np.asarray((TP[s][q] @ TP[t][r].T).todense()).ravel() > 0 if len(r) else np.zeros(0, bool)
            rels["인물 겹침"][q] = r[ov]; rels["인물 안 겹침"][q] = r[~ov]
        S = score(qs, comp, combos, rels, mask_fn)
        res = {"_n": len(qs), "_정답 수": {k: int(sum(len(v[q]) for q in qs)) for k, v in rels.items()}}
        for c in combos: res[c] = {k: summary(S[c][k]) for k in rels}
        res["_paired"] = {}
        for kind in ("임베딩만", "조합", "조합+인용 근접"):
            if f"맞춤|{kind}" not in combos: continue
            res["_paired"][kind] = {k: {"hit@10": paired(S[f"발행본|{kind}"][k], S[f"맞춤|{kind}"][k], rng),
                                        "r@100": paired(S[f"발행본|{kind}"][k], S[f"맞춤|{kind}"][k], rng, "r100")} for k in rels}
        R[d.label] = res
        print(f"\n== {d.label} (질의 {len(qs)}) · 상위 10편 적중 % (괄호 = 상위 100편 재현율 %)")
        print("   " + " | ".join(f"{k}({res['_정답 수'][k]})" for k in rels))
        for c in combos:
            print(f"  {c:22s} " + " | ".join(f"{res[c][k]['hit@10'] * 100:5.1f} ({res[c][k]['r@100'] * 100:4.1f})" for k in rels))
        for kind, P in res["_paired"].items():
            print(f"  Δ {kind:20s} " + " | ".join(f"{P[k]['hit@10']['diff_pt']:+.2f} [{P[k]['hit@10']['ci95_pt'][0]:+.1f},{P[k]['hit@10']['ci95_pt'][1]:+.1f}] p{P[k]['hit@10']['mcnemar_p']:.2g}" for k in rels))
        print(f"  ({time.time() - t0:.0f}s)", flush=True)
        os.makedirs(a.out, exist_ok=True)
        json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
