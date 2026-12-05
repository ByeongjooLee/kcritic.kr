# -*- coding: utf-8 -*-
"""맞춤 임베딩 1단계 — 학습 쌍 만들기.

출력(저장소 밖 비공개 폴더): pairs.npz (과제마다 글 번호 쌍), pairs_stats.json (건수).
과제 이름:
  cite_kk · cite_tk · cite_tt · cite_te · cite_ke   인용 쌍(인용하는 글 → 인용되는 글). 엄격 나눔
  relaxed_*                                         같은 쌍을 방향별로만 뺀 판(참고용 — 성적표에는 쓰지 않는다)
  weak_k_title · weak_e_title · weak_e_concepts · weak_t_title · weak_t_tags    같은 글의 짧은 꼴 → 긴 꼴
  weak_cocite                                       함께 인용된 KCI 논문끼리(학습용 간선만)
  distill_<s><d>                                    조합 점수(뜻 + 낱말 + 인물·개념어)의 가까운 이웃 — 인용 정답은 쓰지 않는다

val·test 로 정한 글은 어떤 쌍에도, 어느 쪽으로도 넣지 않는다(relaxed_* 만 예외).

실행: python -X utf8 recommend/custom/build_pairs.py --priv <시안 비공개 폴더> --kci-base <KCI 자료 폴더> --thesis-docvec <doc_vectors.json> --out <비공개 출력 폴더>
"""
import argparse, json, os, sys, time
import numpy as np
import scipy.sparse as sp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
C = B.C

TOPM = 5            # 조합 점수 이웃을 anchor 마다 몇 개까지
K_ANCHORS = 12000   # KCI → KCI 조합 점수 이웃을 뽑을 anchor 수(전체는 오래 걸린다)


def coo_pairs(M, keep_r, keep_c):
    M = M.tocoo()
    ok = keep_r[M.row] & keep_c[M.col]
    return M.row[ok].astype(np.int32), M.col[ok].astype(np.int32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True)
    ap.add_argument("--thesis-docvec", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args(); t0 = time.time()
    os.makedirs(a.out, exist_ok=True)
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    V, aux = B.base_vectors(D)
    dirs, G = B.directions(D)
    mask = B.splits(D, dirs)
    tr = {t: m == 0 for t, m in mask.items()}
    P, stats = {}, {"split": {t: {"train": int((m == 0).sum()), "val": int((m == 1).sum()), "test": int((m == 2).sum())} for t, m in mask.items()}}

    # ---- 인용 쌍 (엄격)
    for name, M, s, d in (("cite_kk", G["A"], "k", "k"), ("cite_tk", G["Tk"], "t", "k"), ("cite_tt", G["Tt"], "t", "t"),
                          ("cite_te", G["Te"], "t", "e"), ("cite_ke", G["Ke"], "k", "e")):
        P[name] = coo_pairs(M, tr[s], tr[d])
    # ---- 참고용: 방향별로만 뺀 판. 그 방향의 test 질의와 val 글만 뺀다(현장비평은 역방향 test 도)
    own = {}
    for dd in dirs:
        own.setdefault(dd.key.split("_")[0], set()).update(map(int, dd.test))
    def not_in(n, s):
        m = np.ones(n, bool); m[sorted(s)] = False; return m
    nk, nt, ne = len(D.k_ids), len(D.t_ids), len(D.e_ids)
    e_ok = not_in(ne, own["et"] | own["ek"]) & (mask["e"] != 1)
    all_k, all_t = np.ones(nk, bool), np.ones(nt, bool)
    P["relaxed_kk"] = coo_pairs(G["A"], not_in(nk, own["kk"]) & (mask["k"] != 1), all_k)
    P["relaxed_tk"] = coo_pairs(G["Tk"], not_in(nt, own["tk"]) & (mask["t"] != 1), all_k)
    P["relaxed_tt"] = coo_pairs(G["Tt"], not_in(nt, own["tt"]) & (mask["t"] != 1), all_t)
    P["relaxed_te"] = coo_pairs(G["Te"], not_in(nt, own["te"]) & (mask["t"] != 1), e_ok)
    P["relaxed_ke"] = coo_pairs(G["Ke"], not_in(nk, own["ke"]) & (mask["k"] != 1), e_ok)

    # ---- 약한 신호: 같은 글의 짧은 꼴 → 긴 꼴
    has_abs = (D.K["title"] * D.K["abs"]).sum(axis=1) < 0.999        # 초록이 없으면 두 벡터가 같다
    i = np.where(tr["k"] & has_abs)[0].astype(np.int32); P["weak_k_title"] = (i, i)
    i = np.where(tr["e"])[0].astype(np.int32); P["weak_e_title"] = (i, i)
    has_c = np.array([bool(e["concepts"]) for e in D.e_meta])
    i = np.where(tr["e"] & has_c)[0].astype(np.int32); P["weak_e_concepts"] = (i, i)
    i = np.where(tr["t"] & D.t_corpus)[0].astype(np.int32); P["weak_t_title"] = (i, i); P["weak_t_tags"] = (i, i)
    # ---- 함께 인용된 논문끼리: 학습용 인용 간선만으로, 두 번 이상 함께 인용된 쌍
    r, c = P["cite_kk"]
    At = sp.csr_matrix((np.ones(len(r), np.float32), (r, c)), shape=(nk, nk))
    Cc = (At.T @ At).tocoo()
    ok = (Cc.data >= 2) & (Cc.row < Cc.col)
    P["weak_cocite"] = (Cc.row[ok].astype(np.int32), Cc.col[ok].astype(np.int32))

    # ---- 조합 점수 이웃 (인용 정답은 쓰지 않는다)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    print(f"loaded {time.time() - t0:.0f}s", flush=True)
    rng = np.random.default_rng([20261205, 31])
    group = lambda s, d: "kk" if s + d == "kk" else "essay" if "e" in s + d else "tt" if s + d == "tt" else "tk"
    cand_ok = {"k": tr["k"], "e": tr["e"], "t": tr["t"] & D.t_corpus}
    for s in "ekt":
        anchors = np.where(tr[s] & (D.t_corpus if s == "t" else True))[0]
        for d in "ekt":
            an = anchors
            if s == "k" and d == "k" and len(an) > K_ANCHORS: an = np.sort(rng.choice(an, size=K_ANCHORS, replace=False))
            w = B.W[group(s, d)]
            Vd = np.ascontiguousarray(V[d].T); Ld = LF[d].T.tocsr(); Td = TM[d].T.tocsr()
            bad = ~cand_ok[d]
            A_, P_, S_ = [], [], []
            for lo in range(0, len(an), 512):
                idx = an[lo:lo + 512]
                S = V[s][idx] @ Vd + w[0] * np.asarray((LF[s][idx] @ Ld).todense()) + w[1] * np.asarray((TM[s][idx] @ Td).todense())
                S[:, bad] = -np.inf
                if s == d: S[np.arange(len(idx)), idx] = -np.inf
                top = np.argpartition(-S, TOPM, axis=1)[:, :TOPM]
                A_.append(np.repeat(idx, TOPM)); P_.append(top.ravel()); S_.append(np.take_along_axis(S, top, axis=1).ravel())
            A_, P_, S_ = np.concatenate(A_), np.concatenate(P_), np.concatenate(S_)
            # 맞는 글이 없는 anchor 의 이웃은 가르치지 않는다: anchor 별 최고 점수의 중앙값에 못 미치는 쌍은 버린다
            best = S_.reshape(-1, TOPM).max(axis=1); cut = float(np.median(best))
            ok = S_ >= cut
            P[f"distill_{s}{d}"] = (A_[ok].astype(np.int32), P_[ok].astype(np.int32))
            stats.setdefault("distill_cut", {})[s + d] = round(cut, 4)
            print(f"distill {s}→{d}: anchors {len(an)} pairs {int(ok.sum())} cut {cut:.3f}  {time.time() - t0:.0f}s", flush=True)

    stats["pairs"] = {k: int(len(v[0])) for k, v in P.items()}
    np.savez_compressed(os.path.join(a.out, "pairs.npz"), **{f"{k}__{x}": v[j] for k, v in P.items() for j, x in enumerate("ap")},
                        **{f"mask_{t}": m for t, m in mask.items()})
    json.dump(stats, open(os.path.join(a.out, "pairs_stats.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(stats, ensure_ascii=False, indent=1)); print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
