# -*- coding: utf-8 -*-
"""맞춤 임베딩 공통 — 기준 벡터, 평가 방향, 학습·검증·평가 나눔.

기준 벡터는 추천 시안의 최종 설정과 같다(evaluate_final.py):
  KCI = 제목+초록, 박사논문 = (제목+공개 태그) ⊕ 본문 조각 평균, 현장비평 = site/data/find 「글 전체」 — 모두 유형별 평균을 뺀다.

나눔(엄격):
  test  = 추천 시안이 방향마다 쓴 질의 목록의 홀수 번째. 이 글들은 **어떤 학습 쌍에도, 어느 쪽으로도** 들어가지 않는다.
  val   = test 가 아닌 질의 가운데 일부(모델 고르기용). 역시 학습 쌍에 들어가지 않는다.
  train = 나머지.
방향이 여럿이라 한 글이 어느 방향에서는 홀수, 다른 방향에서는 짝수 번째일 수 있다. 하나라도 홀수면 test 다.
"""
import os, sys
import numpy as np
import scipy.sparse as sp

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import common as C  # noqa: E402
from evaluate import kci_queries, holdout, year_mask, split  # noqa: E402

W = {"kk": (2.0, 0.3, 1.0), "tk": (0.5, 0.2, 0.5), "tt": (0.5, 0.2, 0.5), "essay": (1.5, 0.2, 0.0)}   # 시안의 낱말·인물개념어·인용근접 가중치


def base_vectors(D):
    """유형별 평균을 뺀 기준 벡터와, 약한 신호에 쓰는 보조 벡터(제목만 등)."""
    corpus = np.where(D.t_corpus)[0]
    V = {"k": C.center(D.K["abs"]), "e": C.center(D.E["find"])}
    T = C.unit(D.T["tags"] + D.T["body"]); T[corpus] = C.center(T[corpus]); V["t"] = T
    aux = {"k_title": C.center(D.K["title"]), "t_title": C.center(D.T["title"])}
    Tb = D.T["body"].copy(); Tb[corpus] = C.center(D.T["body"][corpus]); aux["t_body"] = Tb
    aux["t_tags"] = C.center(D.T["tags"])
    return V, aux


def essay_layers(repo, n):
    """공개 글 벡터의 층(doc·title·concepts·people). int8 + 줄마다 눈금."""
    import json
    meta = json.load(open(os.path.join(repo, "site/data/find/meta.json"), encoding="utf-8"))
    rows = meta["rows"]; path = os.path.join(repo, "site/data/find/vec.bin")
    raw = np.fromfile(path, dtype=np.int8, count=rows * 1024).reshape(rows, 1024)
    scale = np.fromfile(path, dtype="<f4", offset=rows * 1024)
    X = raw.astype(np.float32) * scale[:, None]
    return {name: X[i * n:(i + 1) * n] for i, name in enumerate(meta["layers"])}


class Dir:
    """평가 방향 하나. src·dst = 갈래 부호(k·t·e), M = 정답 행렬, qs = 시안의 질의 목록(순서가 dev/test 를 정한다)."""
    def __init__(self, key, label, src, dst, M, qs, mask, group, rel=None, known=None, drop=None):
        self.key, self.label, self.src, self.dst, self.M, self.mask, self.group = key, label, src, dst, M, mask, group
        self.qs = np.asarray(qs); self.rel = rel if rel is not None else {q: M[q].indices for q in self.qs}
        self.known, self.drop = known, drop
        self.dev, self.test = self.qs[0::2], self.qs[1::2]


def directions(D):
    """추천 시안(evaluate_final.py)과 같은 방향·질의·후보 거르기."""
    nk, nt, ne = len(D.k_ids), len(D.t_ids), len(D.e_ids)
    A = C.kci_graph(D)
    Tk_links = {t: v for t, v in D.truth["thesis_kci"].items() if t in D.t_pos}
    Tk = C.bipartite(D, Tk_links, D.t_pos, D.k_pos)
    Tt = C.bipartite(D, D.truth["thesis_thesis"], D.t_pos, D.t_pos)
    Te = C.bipartite(D, D.truth["thesis_essay"], D.t_pos, D.e_pos)
    Ke = C.bipartite(D, D.truth["kci_essay"], D.k_pos, D.e_pos)
    notc = ~D.t_corpus

    def known_mask(ym, known):
        def f(idx):
            m = ym(idx)
            for r, q in enumerate(idx): m[r, known[q]] = True
            return m
        return f

    def rev_mask(cy, extra):
        def f(idx):
            m = (cy[None, :] < D.e_year[idx][:, None]) & (cy[None, :] > 0)      # 글보다 먼저 나온 논문은 그 글을 인용할 수 없다
            return m | extra[None, :] if extra is not None else m
        return f

    out = []
    qs = kci_queries(A, 3, 8000, 1)
    out.append(Dir("kk", "KCI → KCI", "k", "k", A, qs, year_mask(D.k_year, D.k_year, self_idx=True), "kk"))
    qs = kci_queries(A, 4, 4000, 2); rel, known, drop = holdout(A, qs, 3)
    out.append(Dir("kk_graph", "KCI → KCI (참고문헌 절반 가림)", "k", "k", A, qs,
                   known_mask(year_mask(D.k_year, D.k_year, self_idx=True), known), "kk", rel, known, drop))
    qs = np.where(np.asarray(Tk.sum(axis=1)).ravel() >= 1)[0]
    out.append(Dir("tk", "박사논문 → KCI", "t", "k", Tk, qs, year_mask(D.t_year, D.k_year), "tk"))
    qs = np.where(np.asarray(Tk.sum(axis=1)).ravel() >= 4)[0]; rel, known, drop = holdout(Tk, qs, 4)
    out.append(Dir("tk_graph", "박사논문 → KCI (참고문헌 절반 가림)", "t", "k", Tk, qs, known_mask(year_mask(D.t_year, D.k_year), known), "tk", rel, known, drop))
    qs = np.where(np.asarray(Tt.sum(axis=1)).ravel() >= 1)[0]
    out.append(Dir("tt", "박사논문 → 박사논문", "t", "t", Tt, qs,
                   year_mask(D.t_year, D.t_year, self_idx=True, extra=lambda idx: np.broadcast_to(notc[None, :], (len(idx), nt))), "tt"))
    qs = np.where(np.asarray(Te.sum(axis=1)).ravel() >= 1)[0]
    out.append(Dir("te", "박사논문 → 현장비평 글", "t", "e", Te, qs, year_mask(D.t_year, D.e_year), "essay"))
    qs = np.where(np.asarray(Ke.sum(axis=1)).ravel() >= 1)[0]
    out.append(Dir("ke", "KCI → 현장비평 글", "k", "e", Ke, qs, year_mask(D.k_year, D.e_year), "essay"))
    M = Te.T.tocsr(); qs = np.where(np.asarray(M.sum(axis=1)).ravel() >= 1)[0]
    out.append(Dir("et", "현장비평 글 → 박사논문", "e", "t", M, qs, rev_mask(D.t_year, notc), "essay"))
    M = Ke.T.tocsr(); qs = np.where(np.asarray(M.sum(axis=1)).ravel() >= 1)[0]
    out.append(Dir("ek", "현장비평 글 → KCI", "e", "k", M, qs, rev_mask(D.k_year, None), "essay"))
    graphs = {"A": A, "Tk": Tk, "Tt": Tt, "Te": Te, "Ke": Ke, "Tk_links": Tk_links}
    return out, graphs


def splits(D, dirs):
    """갈래마다 test·val 글 번호 집합. val = test 가 아닌 질의의 짝수 번째(KCI 는 kk 질의에서만 2,000편)."""
    n = {"k": len(D.k_ids), "t": len(D.t_ids), "e": len(D.e_ids)}
    test = {t: set() for t in n}; rest = {t: set() for t in n}
    for d in dirs:
        test[d.src] |= set(map(int, d.test)); rest[d.src] |= set(map(int, d.dev))
    val = {}
    for t in n:
        cand = sorted(rest[t] - test[t])
        val[t] = set(cand[0::2])
    kk = next(d for d in dirs if d.key == "kk")
    kdev = [int(q) for q in kk.dev if int(q) not in test["k"]]
    ke_dev = set(int(q) for d in dirs if d.key == "ke" for q in d.dev) - test["k"]
    val["k"] = set(kdev[0::2]) | set(sorted(ke_dev)[0::2])
    mask = {}
    for t in n:
        m = np.zeros(n[t], np.int8)          # 0 train, 1 val, 2 test
        m[sorted(val[t])] = 1; m[sorted(test[t])] = 2
        mask[t] = m
    return mask


def val_queries(d, mask):
    """방향 d 에서 검증에 쓸 질의 — 시안의 dev 절반 가운데 val 로 정한 글."""
    return np.array([q for q in d.dev if mask[d.src][q] == 1], dtype=np.int64)


def apply_adapter(W, X):
    """변환층을 벡터에 곱하고 길이 1로. W = {'A': (1024,1024)} → x(I + A)ᵀ."""
    X = np.asarray(X, np.float32)
    return C.unit(X + X @ W["A"].T)
