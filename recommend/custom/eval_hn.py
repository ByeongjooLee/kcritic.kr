# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 모델 여럿을 같은 질의로 재고 기준 모델과 짝지어 견준다(KCI 가 낀 방향만).

방향·질의·후보 거르기·지표는 eval_ft.py 와 같다: KCI → KCI, KCI → KCI(참고문헌 절반 가림), KCI → 현장비평 글, 현장비평 글 → KCI.
  --split val   모델 고르기용(학습에 쓰지 않은 검증 질의)       --split test  성적표(끝까지 학습에 쓰지 않은 질의)
모델마다 「임베딩만」과 「조합」(뜻 + 낱말 + 인물·개념어, 시안의 고정 가중치)을 재고, 정답을 나눠서도 잰다.
  전체 · 인물 겹침 · 인물 안 겹침(질의와 정답이 다룬 인물이 하나도 안 겹침) — 이것을 다시 「질의에 인물이 있는데 정답과 안 겹침」과
  「질의에 인물 표지가 아예 없음」으로 · 학습에 나온 정답 · 학습에 안 나온 정답
짝지은 검정: 기준 모델(--ref)과 질의마다 상위 10편 적중을 견줘 차이·부트스트랩 95% 구간·맥니마 p.

모델 폴더 = finetune_*.py 가 남긴 것(kci_abs.f16.npy, essay_plain.f16.npy). 출력에는 개수와 점수만 있다.
실행: python -X utf8 recommend/custom/eval_hn.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> \
      --models 이름=<모델 폴더>,… --ref <기준 모델 이름> --split val --out <결과 폴더> [--name eval_hn] [--keep-kci <bool npy>]
조합 가중치를 모델에 맞춰 다시 잡아 볼 때(가중치는 val 에서만 고르고 test 에는 고른 값만 넣는다):
      --grid-lex 1,2,3 --grid-term 0,0.3,0.6,1,1.5   모델마다 (낱말, 인물·개념어) 가중치 격자를 재서 표로 보인다
      --extra 이름=낱말:인물,…                        그 가중치의 조합을 「조합*」로 더해 기준 모델과 짝지어 견준다
"""
import argparse, json, os, sys, time
import numpy as np
from scipy.stats import binomtest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from evaluate import dense, sparse  # noqa: E402
C = B.C


def score(queries, comp, combos, rels, mask_fn, chunk=256):
    """{조합: {정답 묶음: {hit, r20, r100, rr}}} — 질의마다 한 값(정답이 없는 질의는 nan)."""
    out = {c: {r: {k: np.full(len(queries), np.nan) for k in ("hit", "r20", "r100", "rr")} for r in rels} for c in combos}
    need = {n for ws in combos.values() for n, w in ws.items() if w}
    for lo in range(0, len(queries), chunk):
        idx = np.asarray(queries[lo:lo + chunk]); parts = {n: comp[n](idx) for n in need}; mask = mask_fn(idx)
        for c, ws in combos.items():
            S = sum(parts[n] * w for n, w in ws.items() if w); S = np.where(mask, -np.inf, S)
            for r, q in enumerate(idx):
                s = S[r]; allrel = rels["전체"][q]; allrel = allrel[~mask[r, allrel]]
                if not len(allrel): continue
                v = s[allrel]
                rank = 1 + (s[None, :] > v[:, None]).sum(axis=1) + ((s[None, :] == v[:, None]).sum(axis=1) - 1) / 2.0
                rk = dict(zip(allrel.tolist(), rank))
                for name, rel in rels.items():
                    x = np.array([rk[j] for j in rel[q].tolist() if j in rk])
                    if not len(x): continue
                    o = out[c][name]; o["hit"][lo + r] = float((x <= 10).any()); o["r20"][lo + r] = float((x <= 20).mean())
                    o["r100"][lo + r] = float((x <= 100).mean()); o["rr"][lo + r] = 1.0 / x.min()
    return out


def summary(o):
    ok = ~np.isnan(o["hit"])
    return {"n": int(ok.sum()), "hit@10": round(float(o["hit"][ok].mean()), 4), "r@20": round(float(o["r20"][ok].mean()), 4),
            "r@100": round(float(o["r100"][ok].mean()), 4), "mrr": round(float(o["rr"][ok].mean()), 4)}


def paired(x, y, rng, key="hit"):
    """y − x (질의마다). hit 는 맥니마, 다른 지표는 부트스트랩 구간만."""
    ok = ~np.isnan(x[key]) & ~np.isnan(y[key]); a, b = x[key][ok], y[key][ok]; d = b - a
    boot = d[rng.integers(0, len(d), (2000, len(d)))].mean(axis=1)
    res = {"n": int(ok.sum()), "diff_pt": round(float(d.mean() * 100), 2), "ci95_pt": [round(float(np.percentile(boot, 2.5) * 100), 2), round(float(np.percentile(boot, 97.5) * 100), 2)]}
    if key == "hit":
        up, dn = int(((b == 1) & (a == 0)).sum()), int(((a == 1) & (b == 0)).sum())
        res["up_down"] = [up, dn]; res["mcnemar_p"] = float(f"{binomtest(up, up + dn, 0.5).pvalue:.3g}") if up + dn else 1.0
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--models", required=True); ap.add_argument("--ref", required=True)
    ap.add_argument("--split", default="val", choices=["val", "test"]); ap.add_argument("--dirs", default="kk,kk_graph,ke,ek")
    ap.add_argument("--keep-kci"); ap.add_argument("--out", required=True); ap.add_argument("--name", default="eval_hn")
    ap.add_argument("--grid-lex"); ap.add_argument("--grid-term"); ap.add_argument("--extra")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec); nk = len(D.k_ids)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    n_people = len(C.vocabulary(D)[0]); TP = {t: TM[t][:, :n_people].tocsr() for t in "kte"}
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    seen = np.zeros(nk, bool); seen[Z["cite_kk__a"]] = True; seen[Z["cite_kk__p"]] = True
    keep = np.load(a.keep_kci) if a.keep_kci else None
    f16 = lambda p: np.load(p).astype(np.float32)
    V = {"bge": {"k": C.center(D.K["abs"]), "e": C.center(D.E["plain"])}}
    for kv in a.models.split(","):
        name, path = kv.split("=", 1)
        V[name] = {"k": C.center(f16(os.path.join(path, "kci_abs.f16.npy"))), "e": C.center(f16(os.path.join(path, "essay_plain.f16.npy")))}
    models = list(V); assert a.ref in V
    extra = {kv.split("=")[0]: tuple(float(x) for x in kv.split("=")[1].split(":")) for kv in a.extra.split(",")} if a.extra else {}
    grid = [(float(l), float(t)) for l in a.grid_lex.split(",") for t in a.grid_term.split(",")] if a.grid_lex else []
    rng = np.random.default_rng(20261226)
    R = {"_split": a.split, "_models": models, "_ref": a.ref, "_weights": B.W, "_keep_kci": int(keep.sum()) if keep is not None else None}
    for d in dirs:
        if d.key not in a.dirs.split(","): continue
        s, t = d.src, d.dst; w = B.W[d.group]
        qs = list(d.test) if a.split == "test" else list(B.val_queries(d, mask))
        assert (mask[s][qs] == (2 if a.split == "test" else 1)).all()
        mask_fn, rel = d.mask, d.rel
        if keep is not None:
            if t == "k": mask_fn = lambda idx, f=d.mask: f(idx) | ~keep[None, :]; rel = {q: r[keep[r]] for q, r in d.rel.items()}
            if s == "k": qs = [q for q in qs if keep[q]]
        comp = {"lex": sparse(LF[s], LF[t]), "term": sparse(TM[s], TM[t])}
        combos = {}
        for m in models:
            comp[m] = dense(V[m][s], V[m][t])
            combos[f"{m}|만"] = {m: 1.0}; combos[f"{m}|조합"] = {m: 1.0, "lex": w[0], "term": w[1]}
            if m in extra: combos[f"{m}|조합*"] = {m: 1.0, "lex": extra[m][0], "term": extra[m][1]}
            if m != "bge":
                for l, tt in grid: combos[f"{m}|격자 {l:g}:{tt:g}"] = {m: 1.0, "lex": l, "term": tt}
        rels = {"전체": {q: rel[q] for q in qs}, "인물 겹침": {}, "인물 안 겹침": {}, "안 겹침·질의에 인물 있음": {}, "질의에 인물 없음": {}}
        has_p = np.asarray(TP[s].sum(axis=1)).ravel() > 0
        for q in qs:
            r = rel[q]
            ov = np.asarray((TP[s][q] @ TP[t][r].T).todense()).ravel() > 0 if len(r) else np.zeros(0, bool)
            rels["인물 겹침"][q] = r[ov]; rels["인물 안 겹침"][q] = r[~ov]
            rels["안 겹침·질의에 인물 있음"][q] = r[~ov] if has_p[q] else r[:0]; rels["질의에 인물 없음"][q] = r[:0] if has_p[q] else r
        if t == "k":
            rels["학습에 나온 정답"] = {q: rel[q][seen[rel[q]]] for q in qs}; rels["학습에 안 나온 정답"] = {q: rel[q][~seen[rel[q]]] for q in qs}
        S = score(qs, comp, combos, rels, mask_fn)
        res = {"_n": len(qs), "_정답 수": {k: int(sum(len(v[q]) for q in qs)) for k, v in rels.items()}}
        for c in combos:
            res[c] = {k: summary(S[c][k]) for k in rels}
        res["_paired"] = {}
        for m in models:
            if m == a.ref: continue
            for kind in ("만", "조합", "조합*"):
                if f"{m}|{kind}" not in combos: continue
                rk = kind if f"{a.ref}|{kind}" in combos else "조합"                  # 기준 모델에 「조합*」가 없으면 고정 가중치 조합과 견준다
                res["_paired"][f"{m}|{kind} − {a.ref}|{rk}"] = {k: {"hit@10": paired(S[f"{a.ref}|{rk}"][k], S[f"{m}|{kind}"][k], rng),
                                                                  "r@100": paired(S[f"{a.ref}|{rk}"][k], S[f"{m}|{kind}"][k], rng, "r100")} for k in rels}
        R[d.label] = res
        print(f"\n== {d.label} — {a.split} (질의 {len(qs)}) · 상위 10편 적중 % (괄호 = 상위 100편 재현율 %)")
        print("   " + " | ".join(f"{k}({res['_정답 수'][k]})" for k in rels))
        for c in combos:
            print(f"  {c:20s} " + " | ".join(f"{res[c][k]['hit@10'] * 100:5.1f} ({res[c][k]['r@100'] * 100:4.1f})" for k in rels))
        for lab, P in res["_paired"].items():
            print(f"  Δ {lab:28s} " + " | ".join(f"{P[k]['hit@10']['diff_pt']:+.2f} [{P[k]['hit@10']['ci95_pt'][0]:+.1f},{P[k]['hit@10']['ci95_pt'][1]:+.1f}] p{P[k]['hit@10']['mcnemar_p']:.2g} · r100 {P[k]['r@100']['diff_pt']:+.2f}" for k in rels))
        print(f"  ({time.time() - t0:.0f}s)", flush=True)
        os.makedirs(a.out, exist_ok=True)
        json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
