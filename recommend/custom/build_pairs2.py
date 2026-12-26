# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 — 1단계 학습 쌍(pairs.npz)에 「KCI 논문 → 박사논문」 인용 쌍을 더한다.

cite_kt = build_truth_kt.py 가 찾은 연결 가운데, KCI 쪽·박사논문 쪽이 모두 학습용(val·test 아님)이고 박사논문에 본문이 있는 쌍.
나눔은 1단계와 같다(pairs.npz 의 mask 와 같은지 확인한다).

출력(비공개 폴더): pairs2.npz (cite_kt__a, cite_kt__p), pairs2_stats.json
실행: python -X utf8 recommend/custom/build_pairs2.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --truth-kt <truth_kt.json> --out <비공개 폴더>
"""
import argparse, json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
C = B.C


def kt_matrix(D, path):
    """KCI × 박사논문 인용 행렬(전체)."""
    links = json.load(open(path, encoding="utf-8"))["kci_thesis"]
    return C.bipartite(D, links, D.k_pos, D.t_pos)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--truth-kt", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    M = kt_matrix(D, a.truth_kt).tocoo()
    ok = (mask["k"][M.row] == 0) & (mask["t"][M.col] == 0) & D.t_corpus[M.col]
    stats = {"kci_thesis 전체": int(M.nnz), "본문 있는 박사논문 쪽": int(D.t_corpus[M.col].sum()),
             "cite_kt (엄격)": int(ok.sum()), "인용하는 KCI": int(len(set(M.row[ok]))), "인용된 박사논문": int(len(set(M.col[ok]))),
             "test 질의(KCI 가 test)": int(len(set(M.row[(mask["k"][M.row] == 2) & D.t_corpus[M.col]]))),
             "val 질의": int(len(set(M.row[(mask["k"][M.row] == 1) & D.t_corpus[M.col]])))}
    os.makedirs(a.out, exist_ok=True)
    np.savez_compressed(os.path.join(a.out, "pairs2.npz"), cite_kt__a=M.row[ok].astype(np.int32), cite_kt__p=M.col[ok].astype(np.int32))
    json.dump(stats, open(os.path.join(a.out, "pairs2_stats.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(stats, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
