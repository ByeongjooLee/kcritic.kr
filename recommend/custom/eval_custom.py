# -*- coding: utf-8 -*-
"""맞춤 임베딩 — test 질의 성적표. 추천 시안(evaluate_final.py)과 같은 방향·질의·후보 거르기·지표.

견주는 것(방향마다):
  뜻(bge)만 · bge 조합(뜻 + 낱말 + 인물·개념어, 시안의 고정 가중치) · [가림 판] + 인용 근접
  모델마다: <모델>만 · <모델> 조합(같은 고정 가중치) · <모델> 조합(val 에서 가중치를 다시 고름)
「다룬 인물이 겹치는 정답 / 안 겹치는 정답」으로 나눈 재현율도 낸다 — 같은 작가를 다룬 글만 끌어오게 됐는지 보려는 것.

모델 = train_adapter.py 가 낸 <name>.npz (행렬 A) 또는 <name>.vec.npz (변환한 벡터).
실행: python -X utf8 recommend/custom/eval_custom.py --priv … --kci-base … --thesis-docvec … --models 이름=파일,이름=파일 --out <결과 폴더> [--name results_custom]
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from evaluate import evaluate, dense, sparse, rand, show, tune, LEXG, TERMG  # noqa: E402
C = B.C


def load_model(path, V):
    Z = np.load(path)
    if "A" in Z.files: return {t: B.apply_adapter({"A": Z["A"]}, V[t]) for t in "kte"}
    return {t: Z[t].astype(np.float32) for t in "kte"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True)
    ap.add_argument("--thesis-docvec", required=True); ap.add_argument("--pairs", required=True, help="pairs.npz 가 있는 폴더(나눔 확인용)")
    ap.add_argument("--models", required=True); ap.add_argument("--out", required=True); ap.add_argument("--name", default="results_custom")
    ap.add_argument("--no-tune", action="store_true")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    V, _ = B.base_vectors(D)
    TM = C.term_matrix(D); LT, LF = C.lexical(D, full=False), C.lexical(D, full=True)
    n_people = len(C.vocabulary(D)[0]); TP = {t: TM[t][:, :n_people].tocsr() for t in "kte"}
    dirs, G = B.directions(D)
    mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    models = {kv.split("=")[0]: load_model(kv.split("=", 1)[1], V) for kv in a.models.split(",")}
    n = {"k": len(D.k_ids), "t": len(D.t_ids), "e": len(D.e_ids)}
    R = {"_models": list(models), "_weights": B.W, "_split": {t: {"val": int((m == 1).sum()), "test": int((m == 2).sum())} for t, m in mask.items()}}
    for d in dirs:
        assert (mask[d.src][d.test] == 2).all()
        w = B.W[d.group]; s, t = d.src, d.dst
        comp = {"rnd": rand(n[t]), "lext": sparse(LT[s], LT[t]), "bge": dense(V[s], V[t]), "lex": sparse(LF[s], LF[t]), "term": sparse(TM[s], TM[t])}
        combos = {"무작위": {"rnd": 1.0}, "제목 낱말 일치": {"lext": 1.0}, "낱말(TF-IDF)만": {"lex": 1.0}, "뜻(bge)만": {"bge": 1.0}, "bge 조합": {"bge": 1.0, "lex": w[0], "term": w[1]}}
        if d.drop is not None:
            if d.key == "kk_graph": comp["g"] = C.GraphKK(C.kci_graph(D, drop=d.drop)).all
            else: comp["g"] = C.GraphTK(C.bipartite(D, G["Tk_links"], D.t_pos, D.k_pos, drop=d.drop), G["A"]).all
            combos["bge 조합 + 인용 근접"] = {**combos["bge 조합"], "g": w[2]}
        vq = list(B.val_queries(d, mask))
        tuned = {}
        for m, Vm in models.items():
            comp[m] = dense(Vm[s], Vm[t])
            combos[f"{m}만"] = {m: 1.0}; combos[f"{m} 조합"] = {m: 1.0, "lex": w[0], "term": w[1]}
            if d.drop is not None: combos[f"{m} 조합 + 인용 근접"] = {m: 1.0, "lex": w[0], "term": w[1], "g": w[2]}
            if not a.no_tune and len(vq) >= 30:
                best, _ = tune(vq, comp, {m: 1.0}, ["lex", "term"], {"lex": LEXG, "term": TERMG}, d.rel, d.mask)
                combos[f"{m} 조합(val 재선택)"] = best; tuned[m] = best
        if not a.no_tune and len(vq) >= 30:      # bge 도 같은 val 에서 다시 골라 공평하게
            best, _ = tune(vq, comp, {"bge": 1.0}, ["lex", "term"], {"lex": LEXG, "term": TERMG}, d.rel, d.mask)
            combos["bge 조합(val 재선택)"] = best; tuned["bge"] = best
        test = list(d.test)
        res = evaluate(test, comp, combos, d.rel, d.mask); res["_tuned"] = tuned; res["_val_queries"] = len(vq)
        # 다룬 인물이 겹치는 정답 / 안 겹치는 정답
        rel_sh, rel_no = {}, {}
        for q in test:
            r = d.rel[q]
            if not len(r): rel_sh[q] = r; rel_no[q] = r; continue
            ov = np.asarray((TP[s][q] @ TP[t][r].T).todense()).ravel() > 0
            rel_sh[q] = r[ov]; rel_no[q] = r[~ov]
        keep = {k: v for k, v in combos.items() if k.endswith("만") or k.endswith("조합")}
        res["_인물 겹침"] = evaluate(test, comp, keep, rel_sh, d.mask)
        res["_인물 안 겹침"] = evaluate(test, comp, keep, rel_no, d.mask)
        res["_정답 수"] = {"겹침": int(sum(len(v) for v in rel_sh.values())), "안 겹침": int(sum(len(v) for v in rel_no.values()))}
        R[d.label] = res
        show(d.label + " — test", {k: v for k, v in res.items() if not k.startswith("_")})
        for lab in ("_인물 겹침", "_인물 안 겹침"): show(d.label + " " + lab + f" ({res['_정답 수'][lab[4:]]}건)", res[lab])
        os.makedirs(a.out, exist_ok=True)
        json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
