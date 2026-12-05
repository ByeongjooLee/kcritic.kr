# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 짧은 질문 검색이 나빠지지 않는지 확인(회귀 확인).

① 사이트 글 찾기 46문항(정답이 글 하나): 글 찾기 엔진 2판의 운영 구성(본문 구간 층 없음, 글 전체 0.55 + 칸별 0.45, int8)으로
   bge 그대로와 변환층을 얹은 것의 MRR 을 견준다. 「뜻만」(임베딩 점수만으로 줄 세움)과 「전체」(낱말·인물 관계 포함) 둘 다.
② 박사논문 검색 60질의: 비공개 색인 v3 의 조각 벡터에서 논문 점수 = 가장 가까운 조각의 코사인.
   「질문 쪽만」 = 질문 벡터에만 (I+A)ᵀ(I+A) 를 곱하고 조각 벡터는 그대로(색인을 다시 만들지 않는 쓰임),
   「양쪽」 = 조각 벡터에도 (I+A) 를 곱함(색인을 다시 올려야 하는 쓰임).

두 평가 세트·엔진·색인은 저장소 밖에 있다. 경로는 인자로 받는다. 질문은 이 PC 의 bge-m3(ONNX)로 임베딩한다.
실행(torch·onnxruntime 이 있는 파이썬):
  python -X utf8 recommend/custom/eval_regress.py --model <name>.npz --bge-tools <embed_local_bge.py 폴더> \
      --find-proto <글 찾기 엔진 폴더(engine.py·eval_set.json)> --thesis-index <색인_v3 폴더> --out <결과 폴더> [--name regress]
"""
import argparse, json, os, sys, time
import torch  # noqa: F401  (onnxruntime 보다 먼저 불러야 GPU 가 잡힌다)
import numpy as np


def unit(X):
    X = np.asarray(X, np.float32)
    return X / (np.linalg.norm(X, axis=-1, keepdims=True) + 1e-12)


def q8(M):
    s = np.abs(M).max(axis=-1, keepdims=True) / 127.0
    return np.round(M / s).astype(np.int8).astype(np.float32) * s


def find_eval(a, A, bge):
    sys.path.insert(0, a.find_proto)
    import engine
    S = json.load(open(os.path.join(a.find_proto, "eval_set.json"), encoding="utf-8"))
    E = engine.Engine2(embedder=bge)
    E.has_body[:] = False; engine.LAYER_W = (0.55, 0.45, 0.0)
    E.C = np.zeros((1, 1024), np.float32); E.CD = np.array([0])
    D0, F0 = E.D.copy(), E.F.copy(); emb0 = E.emb_scores
    W = np.eye(1024, dtype=np.float32) + A
    mu = D0.mean(axis=0, keepdims=True)
    variants = {
        "bge 그대로": (D0, F0, lambda q: q),
        "변환층(양쪽)": (unit(D0 @ W.T), unit(F0 @ W.T), lambda q: unit(q @ W.T)),
        "변환층(양쪽, 글 평균 빼고)": (unit(unit(D0 - mu) @ W.T), unit(unit(F0 - mu) @ W.T), lambda q: unit(unit(q - mu[0]) @ W.T)),
        "변환층(질문 쪽만)": (D0, F0, lambda q: unit(q @ W.T @ W)),
    }
    out = {}
    for name, (Dv, Fv, fq) in variants.items():
        E.D, E.F = q8(Dv), np.stack([q8(f) for f in Fv])
        E.emb_scores = lambda qv, fq=fq: emb0(fq(qv))
        res = {}
        for s in ("meta", "body"):
            rr_full, rr_emb = [], []
            for q, g in S[s]:
                ids = [x["id"] for x in E.find(q, 50)["results"]]
                rr_full.append(1 / (ids.index(g) + 1) if g in ids else 0)
                emb, _, _ = E.emb_scores(E.embed(q))
                gi = next(i for i, e in enumerate(E.essays) if e["id"] == g)
                rr_emb.append(1.0 / (1 + int((emb > emb[gi]).sum())))
            res[s] = {"n": len(rr_full), "MRR 전체": round(float(np.mean(rr_full)), 4), "MRR 뜻만": round(float(np.mean(rr_emb)), 4)}
        out[name] = res
        print(f"글 찾기 {name:28s} " + "  ".join(f"{s}: 전체 {r['MRR 전체']:.3f} 뜻만 {r['MRR 뜻만']:.3f}" for s, r in res.items()), flush=True)
    return out


def thesis_eval(a, A, bge):
    idx = a.thesis_index
    Q = json.load(open(os.path.join(idx, "eval", "eval_set.json"), encoding="utf-8"))["queries"]
    M = np.load(os.path.join(idx, "vectors.f16.npy"), mmap_mode="r"); n = M.shape[0]
    offsets = json.load(open(os.path.join(idx, "doc_offsets.json"), encoding="utf-8"))
    doc_of = np.empty(n, np.int32); docs = []
    for k, (did, lo, hi) in enumerate(offsets): doc_of[lo:hi] = k; docs.append(did)
    keep = np.zeros(n, bool); i = 0
    with open(os.path.join(idx, "chunks.jsonl"), encoding="utf-8") as f:
        for line in f:
            if not line.strip(): continue
            j = line.index('"kind": "') + 9; keep[i] = line[j:line.index('"', j)] in ("body", "quote", "abstract"); i += 1
    assert i == n
    dev = torch.device("cuda")
    bge.tok.enable_truncation(512)
    qv = bge.encode([q["q"] for q in Q], batch=16)
    W = np.eye(1024, dtype=np.float32) + A
    forms = {"bge 그대로": (qv, None), "변환층(질문 쪽만)": (unit(qv @ W.T @ W), None), "변환층(양쪽)": (unit(qv @ W.T), W)}
    best = {k: torch.full((len(Q), len(docs)), -2.0, device=dev) for k in forms}
    doc_t = torch.tensor(doc_of, device=dev, dtype=torch.long); keep_t = torch.tensor(keep, device=dev)
    Wt = torch.tensor(W, device=dev)
    for lo in range(0, n, 100000):
        X = torch.tensor(np.asarray(M[lo:lo + 100000]), device=dev).float()
        d = doc_t[lo:lo + 100000]; k = keep_t[lo:lo + 100000]
        for name, (qq, w) in forms.items():
            Y = torch.nn.functional.normalize(X @ Wt.T, dim=-1) if w is not None else X
            s = torch.tensor(qq, device=dev) @ Y.T
            s[:, ~k] = -2.0
            best[name].scatter_reduce_(1, d[None, :].expand(len(Q), -1), s, reduce="amax")
    out = {}
    for name in forms:
        order = torch.argsort(-best[name], dim=1)[:, :20].cpu().numpy(); rows = []
        for q, o in zip(Q, order):
            ranked = [docs[j] for j in o]; rel = set(q["relevant"])
            rr = next((1.0 / (r + 1) for r, dd in enumerate(ranked) if dd in rel), 0.0)
            rows.append((rr, sum(dd in rel for dd in ranked[:5]) / 5, sum(dd in rel for dd in ranked[:10]) / max(1, len(rel)), q["type"]))
        res = {}
        for t in ("all", "author_topic", "concept"):
            sel = [r for r in rows if t == "all" or r[3] == t]
            if sel: res[t] = {"n": len(sel), "MRR": round(float(np.mean([r[0] for r in sel])), 4), "P@5": round(float(np.mean([r[1] for r in sel])), 4),
                              "R@10": round(float(np.mean([r[2] for r in sel])), 4)}
        out[name] = res
        print(f"박사논문 검색 {name:20s} " + json.dumps(res, ensure_ascii=False), flush=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True); ap.add_argument("--bge-tools", required=True)
    ap.add_argument("--find-proto"); ap.add_argument("--thesis-index"); ap.add_argument("--out", required=True); ap.add_argument("--name", default="regress")
    a = ap.parse_args(); t0 = time.time()
    sys.path.insert(0, a.bge_tools)
    from embed_local_bge import LocalBGE
    A = np.load(a.model)["A"]
    R = {}
    if a.find_proto: R["글 찾기 46문항"] = find_eval(a, A, LocalBGE(max_len=128))
    if a.thesis_index: R["박사논문 검색 60질의"] = thesis_eval(a, A, LocalBGE(max_len=512))
    os.makedirs(a.out, exist_ok=True)
    json.dump(R, open(os.path.join(a.out, a.name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
