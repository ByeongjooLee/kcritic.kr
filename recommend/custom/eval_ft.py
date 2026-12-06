# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 — 미세조정한 모델의 test 성적표(KCI 가 낀 방향만).

방향: KCI → KCI, KCI → KCI(참고문헌 절반 가림), KCI → 현장비평 글, 현장비평 글 → KCI.
  질의·후보 거르기·지표는 1단계(eval_custom.py)·추천 시안과 같다. 박사논문이 낀 방향은 다시 임베딩하지 않아 재지 않는다.
견주는 것: 낱말만 · bge 만 · bge 조합 · <모델>만 · <모델> 조합 (조합 = 뜻 + 낱말 + 인물·개념어, 시안의 고정 가중치; val 에서 다시 고른 판도)
  현장비평 글 벡터는 두 쪽 모두 「제목 + 개념어 + 인물 + 요지·해제」를 그 모델로 임베딩한 것(essay_plain)이다 — 같은 글을 같은 방식으로.
덧붙임: 글 찾기 46문항을 임베딩 점수만으로 줄 세운 MRR(짧은 질문 → 글). bge 쪽 질문 벡터는 --bge-queries 로 준다.

모델 폴더 = finetune_kci.py·embed_ft.py 가 남긴 것(kci_abs.f16.npy, essay_plain.f16.npy, find_queries.npz).
실행: python -X utf8 recommend/custom/eval_ft.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> \
      --models 이름=<모델 폴더>,… [--find-proto <글 찾기 엔진 폴더> --bge-queries <find_queries.npz>] --out <결과 폴더> [--name results_ft]
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from evaluate import evaluate, dense, sparse, show, tune, LEXG, TERMG  # noqa: E402
C = B.C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--models", required=True)
    ap.add_argument("--find-proto"); ap.add_argument("--bge-queries")
    ap.add_argument("--out", required=True); ap.add_argument("--name", default="results_ft"); ap.add_argument("--no-tune", action="store_true")
    a = ap.parse_args(); t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    n_people = len(C.vocabulary(D)[0]); TP = {t: TM[t][:, :n_people].tocsr() for t in "kte"}
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    f16 = lambda p: np.load(p).astype(np.float32)
    raw = {"bge": {"k": D.K["abs"], "e": D.E["plain"]}}
    for kv in a.models.split(","):
        name, path = kv.split("=", 1)
        raw[name] = {"k": f16(os.path.join(path, "kci_abs.f16.npy")), "e": f16(os.path.join(path, "essay_plain.f16.npy"))}
        raw[name]["_dir"] = path
    V = {m: {t: C.center(X[t]) for t in "ke"} for m, X in raw.items()}
    models = [m for m in raw if m != "bge"]
    seen = np.zeros(len(D.K["abs"]), bool); seen[Z["cite_kk__a"]] = True; seen[Z["cite_kk__p"]] = True
    R = {"_models": models, "_weights": B.W}
    for d in dirs:
        if d.key not in ("kk", "kk_graph", "ke", "ek"): continue
        assert (mask[d.src][d.test] == 2).all()
        w = B.W[d.group]; s, t = d.src, d.dst
        comp = {"lex": sparse(LF[s], LF[t]), "term": sparse(TM[s], TM[t])}
        combos = {"낱말(TF-IDF)만": {"lex": 1.0}}
        if d.drop is not None: comp["g"] = C.GraphKK(C.kci_graph(D, drop=d.drop)).all
        vq = list(B.val_queries(d, mask)); tuned = {}
        for m in ["bge"] + models:
            comp[m] = dense(V[m][s], V[m][t])
            combos[f"{m}만"] = {m: 1.0}; combos[f"{m} 조합"] = {m: 1.0, "lex": w[0], "term": w[1]}
            if d.drop is not None: combos[f"{m} 조합 + 인용 근접"] = {m: 1.0, "lex": w[0], "term": w[1], "g": w[2]}
            if not a.no_tune and len(vq) >= 30:
                best, _ = tune(vq, comp, {m: 1.0}, ["lex", "term"], {"lex": LEXG, "term": TERMG}, d.rel, d.mask)
                combos[f"{m} 조합(val 재선택)"] = best; tuned[m] = best
        test = list(d.test)
        res = evaluate(test, comp, combos, d.rel, d.mask); res["_tuned"] = tuned; res["_val_queries"] = len(vq)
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
        if t == "k":  # 정답 글이 학습 쌍에 (어느 쪽으로든) 나온 적이 있는가 — 「자주 인용되는 글을 외운 것」인지 가려 본다
            rel_in = {q: d.rel[q][seen[d.rel[q]]] for q in test}; rel_out = {q: d.rel[q][~seen[d.rel[q]]] for q in test}
            res["_학습에 나온 정답"] = evaluate(test, comp, keep, rel_in, d.mask)
            res["_학습에 안 나온 정답"] = evaluate(test, comp, keep, rel_out, d.mask)
            res["_정답 수"].update({"학습에 나온": int(sum(len(v) for v in rel_in.values())), "학습에 안 나온": int(sum(len(v) for v in rel_out.values()))})
        R[d.label] = res
        show(d.label + " — test", {k: v for k, v in res.items() if not k.startswith("_")})
        for lab in ("_인물 겹침", "_인물 안 겹침"): show(d.label + " " + lab + f" ({res['_정답 수'][lab[4:]]}건)", res[lab])
        if t == "k":
            for lab in ("_학습에 나온 정답", "_학습에 안 나온 정답"): show(d.label + " " + lab + f" ({res['_정답 수'][lab[1:-3]]}건)", res[lab])
    if a.find_proto:
        S = json.load(open(os.path.join(a.find_proto, "eval_set.json"), encoding="utf-8"))
        qsrc = {m: os.path.join(raw[m]["_dir"], "find_queries.npz") for m in models}
        if a.bge_queries: qsrc["bge"] = a.bge_queries
        F = {}
        for m, p in qsrc.items():
            if not os.path.exists(p): continue
            Q = np.load(p); F[m] = {}
            for s in ("meta", "body"):
                S_ = Q[s].astype(np.float32) @ C.unit(raw[m]["e"]).T; rr = []
                for (q, g), row in zip(S[s], S_):
                    rr.append(1.0 / (1 + int((row > row[D.e_pos[g]]).sum())) if g in D.e_pos else 0.0)
                F[m][s] = {"n": len(rr), "MRR": round(float(np.mean(rr)), 4), "1위": round(float(np.mean([r == 1 for r in rr])), 4)}
            print(f"글 찾기(임베딩만) {m:12s} " + json.dumps(F[m], ensure_ascii=False))
        if a.bge_queries:  # 질문은 원래 bge-m3(Workers AI)로, 글은 미세조정한 모델로 — 두 공간이 섞여도 되는지
            Q = np.load(a.bge_queries)
            for m in models:
                F[f"bge 질문 × {m} 글"] = {}
                for s in ("meta", "body"):
                    S_ = Q[s].astype(np.float32) @ C.unit(raw[m]["e"]).T
                    rr = [1.0 / (1 + int((row > row[D.e_pos[g]]).sum())) if g in D.e_pos else 0.0 for (q, g), row in zip(S[s], S_)]
                    F[f"bge 질문 × {m} 글"][s] = {"n": len(rr), "MRR": round(float(np.mean(rr)), 4), "1위": round(float(np.mean([r == 1 for r in rr])), 4)}
                print(f"글 찾기(임베딩만) bge 질문 × {m} 글 " + json.dumps(F[f"bge 질문 × {m} 글"], ensure_ascii=False))
        R["글 찾기 46문항(임베딩만)"] = F
    for m in models: raw[m].pop("_dir", None)
    os.makedirs(a.out, exist_ok=True)
    json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
