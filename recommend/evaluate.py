# -*- coding: utf-8 -*-
"""추천 시안 3단계 — 인용 관계를 정답 삼아 추천 점수 조합을 잰다.

  kk        KCI 논문 → KCI 논문        (정답 = 그 논문이 실제로 인용한 논문)
  kk_graph  위와 같되 참고문헌의 절반을 가리고, 남은 절반으로 만든 인용 근접 점수까지 넣어 가린 절반을 맞히는지
  tk        박사논문 → KCI 논문        (정답 = 참고문헌 가운데 KCI 논문으로 확정된 것) — 박사논문 벡터 변형 비교
  tk_graph  위의 가림 판
  tt        박사논문 → 박사논문
  essay     박사논문·KCI 논문 ↔ 현장비평 글 (정답 = 참고문헌의 저자·제목이 글과 일치한 것)
  gap       유형끼리만 뭉치는지: 유형 안/사이 평균 유사도, 한데 섞은 색인에서 이웃의 유형 구성

지표: recall@k(정답 가운데 상위 k 안에 든 비율, 질의 평균) · MRR(첫 정답 순위의 역수 평균) · hit@10(상위 10에 정답이 하나라도).
동점은 가운데 순위로 센다. 후보는 질의보다 늦게 나온 글을 뺀다(인용할 수 없으므로).
가중치를 고르는 조합은 질의를 번갈아 둘로 나눠 한쪽(dev)에서 고르고 다른 쪽(test)에서 잰다.

실행:
  python -X utf8 recommend/evaluate.py --priv <비공개 폴더> --kci-base <KCI 자료 폴더> --thesis-docvec <doc_vectors.json> --out <결과 폴더> [--stage kk,tk,...]
"""
import argparse, json, os, sys, time
import numpy as np
import scipy.sparse as sp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

KS = (5, 10, 20, 50, 100)
LEXG = [0, .2, .5, 1.0, 1.5, 2.0, 3.0]      # 낱말 가중치 후보
TERMG = [0, .1, .2, .3, .5]                # 공유 인물·개념어 가중치 후보
GRAPHG = [0, .1, .25, .5, 1, 2, 4]         # 인용 근접 가중치 후보


def evaluate(queries, comp, combos, rel, mask_fn, chunk=384):
    """queries: 질의 번호 목록. comp: {이름: fn(idx) → (len(idx), 후보 수) 점수}. combos: {표지: {이름: 가중치}}.
    rel: {질의 번호: 후보 번호 배열}. mask_fn(idx) → True 인 칸은 후보에서 뺀다."""
    acc = {lab: {"rr": [], "hit": [], **{k: [] for k in KS}} for lab in combos}
    need = {n for ws in combos.values() for n, w in ws.items() if w}
    ncand = []
    for lo in range(0, len(queries), chunk):
        idx = np.asarray(queries[lo:lo + chunk])
        parts = {n: comp[n](idx) for n in need}
        mask = mask_fn(idx)
        ncand += list((~mask).sum(axis=1))
        for lab, ws in combos.items():
            S = None
            for n, w in ws.items():
                if not w: continue
                S = parts[n] * w if S is None else S + parts[n] * w
            S = np.where(mask, -np.inf, S)
            a = acc[lab]
            for r, q in enumerate(idx):
                rr = rel[q]; rr = rr[~mask[r, rr]]
                if not len(rr): continue
                s = S[r]; v = s[rr]
                gt = (s[None, :] > v[:, None]).sum(axis=1); eq = (s[None, :] == v[:, None]).sum(axis=1)
                rank = 1 + gt + (eq - 1) / 2.0
                a["rr"].append(1.0 / rank.min()); a["hit"].append(float((rank <= 10).any()))
                for k in KS: a[k].append(float((rank <= k).mean()))
    out = {}
    for lab, a in acc.items():
        out[lab] = {"n": len(a["rr"]), "mrr": round(float(np.mean(a["rr"])), 4), "hit@10": round(float(np.mean(a["hit"])), 4),
                    **{f"r@{k}": round(float(np.mean(a[k])), 4) for k in KS}}
    out["_candidates_mean"] = round(float(np.mean(ncand)), 1)
    return out


def dense(Q, Cm):
    Ct = np.ascontiguousarray(Cm.T)
    return lambda idx: Q[idx] @ Ct


def sparse(Qs, Cs):
    Ct = Cs.T.tocsr()
    return lambda idx: np.asarray((Qs[idx] @ Ct).todense(), dtype=np.float32)


def rand(nc, seed=7):
    rng = np.random.default_rng(seed)
    return lambda idx: rng.random((len(idx), nc), dtype=np.float32)


def split(qs):
    return qs[0::2], qs[1::2]


def tune(dev, comp, base, extras, grids, rel, mask_fn, key="r@20"):
    """base 조합에 extras 를 하나씩 얹어 dev 에서 가장 좋은 가중치를 차례로 고른다."""
    best = dict(base); log = []
    for name in extras:
        combos = {f"{name}={w}": {**best, name: w} for w in grids[name]}
        res = evaluate(dev, comp, combos, rel, mask_fn)
        w = max(grids[name], key=lambda w: res[f"{name}={w}"][key])
        log.append({name: {str(g): res[f"{name}={g}"][key] for g in grids[name]}})
        best[name] = w
    return best, log


def show(title, res):
    print("\n## " + title, f"(후보 평균 {res.get('_candidates_mean')})")
    print(f"{'방법':44s} {'n':>6s} {'MRR':>7s} {'hit@10':>7s} " + " ".join(f"{'r@' + str(k):>7s}" for k in KS))
    for lab, m in res.items():
        if lab.startswith("_"): continue
        print(f"{lab:44s} {m['n']:6d} {m['mrr']:7.4f} {m['hit@10']:7.4f} " + " ".join(f"{m['r@' + str(k)]:7.4f}" for k in KS))
    sys.stdout.flush()


def kci_queries(A, min_refs, size, seed):
    """참고문헌이 min_refs 편 이상인 KCI 논문에서 size 편을 뽑는다(씨앗 고정 — 어느 단계만 돌려도 같은 표본)."""
    rng = np.random.default_rng([20261205, seed])
    qs = np.where(np.asarray(A.sum(axis=1)).ravel() >= min_refs)[0]
    return np.sort(rng.choice(qs, size=min(size, len(qs)), replace=False))


def holdout(M, qs, seed):
    """질의마다 참고문헌의 절반을 가린다 → (가린 것, 남긴 것, 뺄 간선)."""
    rng = np.random.default_rng([20261205, seed])
    drop, rel, known = set(), {}, {}
    for q in qs:
        refs = rng.permutation(M[q].indices); h = len(refs) // 2
        rel[q] = np.sort(refs[:h]); known[q] = np.sort(refs[h:]); drop |= {(q, j) for j in refs[:h]}
    return rel, known, drop


def year_mask(qy, cy, self_idx=None, extra=None):
    def f(idx):
        m = (cy[None, :] > qy[idx][:, None]) & (qy[idx][:, None] > 0)
        if self_idx is not None: m[np.arange(len(idx)), idx] = True
        if extra is not None: m |= extra(idx)
        return m
    return f


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True)
    ap.add_argument("--thesis-docvec", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--stage", default="kk,kk_graph,tk,tk_graph,tt,essay,gap")
    a = ap.parse_args()
    stages = set(a.stage.split(","))
    t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D)
    LT, LF = C.lexical(D, full=False), C.lexical(D, full=True)
    print(f"loaded {time.time() - t0:.0f}s  e {len(D.e_ids)} t {len(D.t_ids)} k {len(D.k_ids)}  terms {TM['k'].shape[1]}", flush=True)
    rng = np.random.default_rng([20261205, 9])     # gap 단계의 표본용
    res_path = os.path.join(a.out, "results.json")
    R = json.load(open(res_path, encoding="utf-8")) if os.path.exists(res_path) else {}
    nk, nt, ne = len(D.k_ids), len(D.t_ids), len(D.e_ids)
    Kc = C.center(D.K["abs"])
    corpus = np.where(D.t_corpus)[0]
    # 박사논문 벡터 변형(본문 평균은 검색 대상 논문에만 있다)
    Tv = {"제목+태그": D.T["tags"], "제목": D.T["title"], "본문 평균": D.T["body"],
          "제목+태그 ⊕ 본문": C.unit(D.T["tags"] + D.T["body"])}
    Tc = {}
    for n, X in Tv.items():
        Y = X.copy(); Y[corpus] = C.center(X[corpus]); Tc[n] = Y
    Tab = C.unit(D.T["tags"] + D.T["abst"])

    def save():
        os.makedirs(a.out, exist_ok=True)
        json.dump(R, open(res_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # ------------------------------------------------------------------ KCI → KCI
    A = C.kci_graph(D)
    if "kk" in stages:
        qs = kci_queries(A, 3, 8000, 1)
        rel = {q: A[q].indices for q in qs}
        comp = {"무작위": rand(nk), "제목 낱말(2-gram TF-IDF)": sparse(LT["k"], LT["k"]), "제목+초록 낱말(TF-IDF)": sparse(LF["k"], LF["k"]),
                "공유 인물·개념어": sparse(TM["k"], TM["k"]), "bge 제목만": dense(D.K["title"], D.K["title"]),
                "bge 제목+초록": dense(D.K["abs"], D.K["abs"]), "bge 제목+초록(평균 빼기)": dense(Kc, Kc)}
        mask = year_mask(D.k_year, D.k_year, self_idx=True)
        dev, test = split(list(qs))
        grids = {"제목+초록 낱말(TF-IDF)": LEXG, "공유 인물·개념어": TERMG}
        BK = "bge 제목+초록(평균 빼기)"
        best, log = tune(dev, comp, {BK: 1.0}, list(grids), grids, rel, mask)
        combos = {n: {n: 1.0} for n in comp}
        combos["bge + 낱말"] = {BK: 1.0, "제목+초록 낱말(TF-IDF)": best["제목+초록 낱말(TF-IDF)"] or .3}
        combos["bge + 인물·개념어"] = {BK: 1.0, "공유 인물·개념어": best["공유 인물·개념어"] or .1}
        combos["bge + 낱말 + 인물·개념어 (dev 선택)"] = best
        R["kk"] = evaluate(test, comp, combos, rel, mask); R["kk"]["_weights"] = best; R["kk"]["_tune"] = log
        show("KCI → KCI (test 절반)", R["kk"]); print("가중치", best); save()

    if "kk_graph" in stages:
        qs = kci_queries(A, 4, 4000, 2)
        rel, known, drop = holdout(A, qs, 3)
        A2 = C.kci_graph(D, drop=drop)
        G = C.GraphKK(A2)
        w = R.get("kk", {}).get("_weights", {})
        BK = "bge 제목+초록(평균 빼기)"
        comp = {BK: dense(Kc, Kc), "제목+초록 낱말(TF-IDF)": sparse(LF["k"], LF["k"]),
                "공유 인물·개념어": sparse(TM["k"], TM["k"]), "인용 근접": G.all, "서지 결합": G.bc, "동시 인용": G.cc,
                "참고문헌의 참고문헌": G.hop, "무작위": rand(nk)}
        ym = year_mask(D.k_year, D.k_year, self_idx=True)
        def mask(idx):
            m = ym(idx)
            for r, q in enumerate(idx): m[r, known[q]] = True
            return m
        dev, test = split(list(qs))
        content = {BK: 1.0, "제목+초록 낱말(TF-IDF)": w.get("제목+초록 낱말(TF-IDF)", .3), "공유 인물·개념어": w.get("공유 인물·개념어", .1)}
        grids = {"인용 근접": GRAPHG}
        b1, log1 = tune(dev, comp, {BK: 1.0}, ["인용 근접"], grids, rel, mask)
        b2, log2 = tune(dev, comp, content, ["인용 근접"], grids, rel, mask)
        combos = {n: {n: 1.0} for n in ("무작위", BK, "인용 근접", "서지 결합", "동시 인용", "참고문헌의 참고문헌")}
        combos["bge + 낱말 + 인물·개념어"] = content
        combos["bge + 인용 근접"] = b1
        combos["bge + 낱말 + 인물·개념어 + 인용 근접"] = b2
        R["kk_graph"] = evaluate(test, comp, combos, rel, mask); R["kk_graph"]["_weights"] = b2; R["kk_graph"]["_tune"] = log1 + log2
        show("KCI → KCI, 참고문헌 절반 가림 (test 절반)", R["kk_graph"]); print("가중치", b2); save()

    # ------------------------------------------------------------------ 박사논문 → KCI
    Tk_links = {t: v for t, v in D.truth["thesis_kci"].items() if t in D.t_pos}
    Tk = C.bipartite(D, Tk_links, D.t_pos, D.k_pos)
    if "tk" in stages:
        qs = np.where(np.asarray(Tk.sum(axis=1)).ravel() >= 1)[0]
        rel = {q: Tk[q].indices for q in qs}
        mask = year_mask(D.t_year, D.k_year)
        comp = {"무작위": rand(nk), "제목 낱말(2-gram TF-IDF)": sparse(LT["t"], LT["k"]), "낱말(TF-IDF, 제목+태그 ↔ 제목+초록)": sparse(LF["t"], LF["k"]),
                "공유 인물·개념어": sparse(TM["t"], TM["k"])}
        for n in Tv:
            comp[f"bge {n}"] = dense(Tv[n], D.K["abs"]); comp[f"bge {n} · 평균 빼기"] = dense(Tc[n], Kc)
        comp["bge 제목+태그 → KCI 제목만"] = dense(D.T["tags"], D.K["title"])
        combos = {n: {n: 1.0} for n in comp}
        R["tk_variants"] = evaluate(list(qs), comp, combos, rel, mask)
        show("박사논문 → KCI: 벡터 변형 (전체 질의)", R["tk_variants"]); save()
        # 초록이 있는 논문만: 초록 평균 벡터와 견주기
        qa = [q for q in qs if D.t_has_abst[q]]
        ha = np.where(D.t_has_abst)[0]
        Tabc = D.T["abst"].copy(); Tabc[ha] = C.center(D.T["abst"][ha])
        Tab2 = Tab.copy(); Tab2[ha] = C.center(Tab[ha])
        Tall = C.unit(D.T["tags"] + D.T["abst"] + D.T["body"]); Tall2 = Tall.copy(); Tall2[ha] = C.center(Tall[ha])
        comp2 = {"bge 초록 평균": dense(D.T["abst"], D.K["abs"]), "bge 초록 평균 · 평균 빼기": dense(Tabc, Kc),
                 "bge 제목+태그 ⊕ 초록 · 평균 빼기": dense(Tab2, Kc), "bge 제목+태그 ⊕ 초록 ⊕ 본문 · 평균 빼기": dense(Tall2, Kc),
                 "bge 제목+태그 · 평균 빼기": comp["bge 제목+태그 · 평균 빼기"], "bge 본문 평균 · 평균 빼기": comp["bge 본문 평균 · 평균 빼기"],
                 "bge 제목+태그 ⊕ 본문 · 평균 빼기": comp["bge 제목+태그 ⊕ 본문 · 평균 빼기"]}
        R["tk_abstract_subset"] = evaluate(qa, comp2, {n: {n: 1.0} for n in comp2}, rel, mask)
        show("박사논문 → KCI: 초록이 있는 논문만", R["tk_abstract_subset"]); save()
        # 가장 나은 벡터에 낱말·인물 얹기
        vb = max((n for n in comp if n.startswith("bge ") and "KCI 제목만" not in n), key=lambda n: R["tk_variants"][n]["r@20"])
        dev, test = split(list(qs))
        grids = {"낱말(TF-IDF, 제목+태그 ↔ 제목+초록)": LEXG, "공유 인물·개념어": TERMG}
        best, log = tune(dev, comp, {vb: 1.0}, list(grids), grids, rel, mask)
        combos = {vb: {vb: 1.0}, "무작위": {"무작위": 1.0}, "제목 낱말(2-gram TF-IDF)": {"제목 낱말(2-gram TF-IDF)": 1.0},
                  "+ 낱말 + 인물·개념어 (dev 선택)": best}
        R["tk_combo"] = evaluate(test, comp, combos, rel, mask); R["tk_combo"]["_weights"] = best; R["tk_combo"]["_vector"] = vb; R["tk_combo"]["_tune"] = log
        show(f"박사논문 → KCI: {vb} 에 낱말·인물 얹기 (test 절반)", R["tk_combo"]); print("가중치", best); save()

    if "tk_graph" in stages:
        qs = np.where(np.asarray(Tk.sum(axis=1)).ravel() >= 4)[0]
        rel, known, drop = holdout(Tk, qs, 4)
        Tk2 = C.bipartite(D, Tk_links, D.t_pos, D.k_pos, drop=drop)
        G = C.GraphTK(Tk2, A)
        vb = R.get("tk_combo", {}).get("_vector", "bge 제목+태그 ⊕ 본문 · 평균 빼기")
        name = vb.replace("bge ", "").replace(" · 평균 빼기", "")
        Q = Tc[name] if "평균 빼기" in vb else Tv[name]; Km = Kc if "평균 빼기" in vb else D.K["abs"]
        w = R.get("tk_combo", {}).get("_weights", {})
        comp = {vb: dense(Q, Km), "낱말(TF-IDF, 제목+태그 ↔ 제목+초록)": sparse(LF["t"], LF["k"]), "공유 인물·개념어": sparse(TM["t"], TM["k"]),
                "인용 근접": G.all, "무작위": rand(nk)}
        ym = year_mask(D.t_year, D.k_year)
        def mask(idx):
            m = ym(idx)
            for r, q in enumerate(idx): m[r, known[q]] = True
            return m
        dev, test = split(list(qs))
        content = {k: v for k, v in w.items()} or {vb: 1.0}
        grids = {"인용 근접": GRAPHG}
        b2, log = tune(dev, comp, content, ["인용 근접"], grids, rel, mask)
        combos = {"무작위": {"무작위": 1.0}, vb: {vb: 1.0}, "인용 근접": {"인용 근접": 1.0}, "내용 조합": content, "내용 조합 + 인용 근접": b2}
        R["tk_graph"] = evaluate(test, comp, combos, rel, mask); R["tk_graph"]["_weights"] = b2; R["tk_graph"]["_tune"] = log
        show("박사논문 → KCI, 참고문헌 절반 가림 (test 절반)", R["tk_graph"]); print("가중치", b2); save()

    # ------------------------------------------------------------------ 박사논문 → 박사논문
    if "tt" in stages:
        Tt = C.bipartite(D, D.truth["thesis_thesis"], D.t_pos, D.t_pos)
        qs = np.where(np.asarray(Tt.sum(axis=1)).ravel() >= 1)[0]
        rel = {q: Tt[q].indices for q in qs}
        notc = ~D.t_corpus
        mask = year_mask(D.t_year, D.t_year, self_idx=True, extra=lambda idx: np.broadcast_to(notc[None, :], (len(idx), nt)))
        comp = {"무작위": rand(nt), "제목 낱말(2-gram TF-IDF)": sparse(LT["t"], LT["t"]), "공유 인물·개념어": sparse(TM["t"], TM["t"])}
        for n in Tv:
            comp[f"bge {n}"] = dense(Tv[n], Tv[n]); comp[f"bge {n} · 평균 빼기"] = dense(Tc[n], Tc[n])
        R["tt"] = evaluate(list(qs), comp, {n: {n: 1.0} for n in comp}, rel, mask)
        show("박사논문 → 박사논문 (전체 질의)", R["tt"]); save()

    # ------------------------------------------------------------------ 현장비평
    if "essay" in stages:
        Ec = {n: C.center(X) for n, X in D.E.items()}
        Te = C.bipartite(D, D.truth["thesis_essay"], D.t_pos, D.e_pos)
        Ke = C.bipartite(D, D.truth["kci_essay"], D.k_pos, D.e_pos)
        tq = "제목+태그 ⊕ 본문"
        # 학술 → 현장비평
        for lab, M, Qraw, Qc, qy, LTq, LFq, TMq in (("thesis_essay", Te, Tv[tq], Tc[tq], D.t_year, LT["t"], LF["t"], TM["t"]),
                                                       ("kci_essay", Ke, D.K["abs"], Kc, D.k_year, LT["k"], LF["k"], TM["k"])):
            qs = np.where(np.asarray(M.sum(axis=1)).ravel() >= 1)[0]
            rel = {q: M[q].indices for q in qs}
            mask = year_mask(qy, D.e_year)
            comp = {"무작위": rand(ne), "제목 낱말(2-gram TF-IDF)": sparse(LTq, LT["e"]), "낱말(TF-IDF, 전체 글)": sparse(LFq, LF["e"]),
                    "공유 인물·개념어": sparse(TMq, TM["e"])}
            for en in D.E:
                comp[f"bge → 글 벡터 {en}"] = dense(Qraw, D.E[en]); comp[f"bge → 글 벡터 {en} · 평균 빼기"] = dense(Qc, Ec[en])
            if lab == "thesis_essay":
                comp["bge 제목+태그 → plain · 평균 빼기"] = dense(Tc["제목+태그"], Ec["plain"])
                comp["bge 본문 평균 → plain · 평균 빼기"] = dense(Tc["본문 평균"], Ec["plain"])
            R[lab] = evaluate(list(qs), comp, {n: {n: 1.0} for n in comp}, rel, mask)
            show(f"{lab}: 학술 → 현장비평 (전체 질의)", R[lab]); save()
            vb = max((n for n in comp if n.startswith("bge")), key=lambda n: R[lab][n]["r@20"])
            dev, test = split(list(qs))
            grids = {"낱말(TF-IDF, 전체 글)": LEXG, "공유 인물·개념어": TERMG}
            best, log = tune(dev, comp, {vb: 1.0}, list(grids), grids, rel, mask)
            R[lab + "_combo"] = evaluate(test, comp, {vb: {vb: 1.0}, "+ 낱말 + 인물·개념어 (dev 선택)": best}, rel, mask)
            R[lab + "_combo"]["_weights"] = best; R[lab + "_combo"]["_tune"] = log
            show(f"{lab}: 조합 (test 절반)", R[lab + "_combo"]); print("가중치", best); save()
        # 현장비평 → 학술 (글 화면에 붙일 방향: 그 글을 인용한 논문이 상위에 오는가)
        for lab, M, Craw, Cc, cy, LTc, LFc, TMc, extra in (
                ("essay_thesis", Te.T.tocsr(), Tv[tq], Tc[tq], D.t_year, LT["t"], LF["t"], TM["t"], ~D.t_corpus),
                ("essay_kci", Ke.T.tocsr(), D.K["abs"], Kc, D.k_year, LT["k"], LF["k"], TM["k"], None)):
            qs = np.where(np.asarray(M.sum(axis=1)).ravel() >= 1)[0]
            rel = {q: M[q].indices for q in qs}
            nc = M.shape[1]
            def mask(idx, cy=cy, extra=extra, nc=nc):
                m = (cy[None, :] < D.e_year[idx][:, None]) & (cy[None, :] > 0)      # 글보다 먼저 나온 논문은 그 글을 인용할 수 없다
                if extra is not None: m = m | extra[None, :]
                return m
            comp = {"무작위": rand(nc), "제목 낱말(2-gram TF-IDF)": sparse(LT["e"], LTc), "낱말(TF-IDF, 전체 글)": sparse(LF["e"], LFc),
                    "공유 인물·개념어": sparse(TM["e"], TMc)}
            for en in D.E:
                comp[f"bge 글 벡터 {en}"] = dense(D.E[en], Craw); comp[f"bge 글 벡터 {en} · 평균 빼기"] = dense(Ec[en], Cc)
            R[lab] = evaluate(list(qs), comp, {n: {n: 1.0} for n in comp}, rel, mask)
            show(f"{lab}: 현장비평 → 학술 (전체 질의)", R[lab]); save()
            vb = max((n for n in comp if n.startswith("bge")), key=lambda n: R[lab][n]["r@20"])
            dev, test = split(list(qs))
            grids = {"낱말(TF-IDF, 전체 글)": LEXG, "공유 인물·개념어": TERMG}
            best, log = tune(dev, comp, {vb: 1.0}, list(grids), grids, rel, mask)
            R[lab + "_combo"] = evaluate(test, comp, {vb: {vb: 1.0}, "+ 낱말 + 인물·개념어 (dev 선택)": best}, rel, mask)
            R[lab + "_combo"]["_weights"] = best; R[lab + "_combo"]["_tune"] = log
            show(f"{lab}: 조합 (test 절반)", R[lab + "_combo"]); print("가중치", best); save()

    # ------------------------------------------------------------------ 유형끼리만 뭉치는가
    if "gap" in stages:
        tq = "제목+태그 ⊕ 본문"
        raw = {"e(find)": D.E["find"], "e(plain)": D.E["plain"], "t": Tv[tq][corpus], "k": D.K["abs"]}
        cen = {"e(find)": C.center(D.E["find"]), "e(plain)": C.center(D.E["plain"]), "t": Tc[tq][corpus], "k": Kc}
        out = {}
        for lab, V in (("원래 벡터", raw), ("유형별 평균 빼기", cen)):
            S = {n: X[rng.choice(len(X), size=min(1500, len(X)), replace=False)] for n, X in V.items()}
            out[lab] = {"평균 유사도": {f"{x}–{y}": round(float((S[x] @ S[y].T).mean()), 4) for x in S for y in S if x <= y}}
            # 한데 섞은 색인(글 plain + 박사논문 + KCI)에서 상위 10 이웃의 유형 구성
            pool = np.vstack([V["e(plain)"], V["t"], V["k"]]); typ = np.array(["e"] * len(V["e(plain)"]) + ["t"] * len(V["t"]) + ["k"] * len(V["k"]))
            comp_ = {}
            off = 0
            for n, X in (("e", V["e(plain)"]), ("t", V["t"]), ("k", V["k"])):
                idx = rng.choice(len(X), size=min(800, len(X)), replace=False)
                Sx = X[idx] @ pool.T
                Sx[np.arange(len(idx)), off + idx] = -np.inf
                top = np.argpartition(-Sx, 10, axis=1)[:, :10]
                tt = typ[top]
                comp_[n] = {k: round(float((tt == k).mean()), 3) for k in "etk"}
                off += len(X)
            out[lab]["섞은 색인 상위 10의 유형 구성"] = comp_
        out["전체 구성비"] = {"e": round(ne / (ne + len(corpus) + nk), 3), "t": round(len(corpus) / (ne + len(corpus) + nk), 3), "k": round(nk / (ne + len(corpus) + nk), 3)}
        R["gap"] = out; print(json.dumps(out, ensure_ascii=False, indent=1)); save()
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
