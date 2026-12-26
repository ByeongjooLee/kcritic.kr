# -*- coding: utf-8 -*-
"""추천 시안 4단계 — 항목마다 세 갈래(현장비평 글·박사논문·KCI 논문) 각각에서 가까운 이웃 상위 N 을 뽑는다.

점수 = 뜻(bge-m3 코사인, 유형별 평균을 뺀 벡터) + a·낱말(글자 2-gram TF-IDF) + t·공유 인물·개념어 + b·인용 근접.
가중치는 evaluate.py 가 고른 값(results.json)을 --weights 로 받거나 기본값을 쓴다.

출력(공개할 수 있는 꼴 — id 와 점수뿐, 제목·초록·벡터 없음):
  neighbors/index.json        {"e": [글 id…], "t": [박사논문 id…], "k": [KCI id…]}  — 아래 파일들이 가리키는 번호표
  neighbors/e.json  t.json    {"to": {"e": [[번호, 점수, 번호, 점수, …], …], "t": […], "k": […]}, "cited": {…}}   점수 = 0~999 정수(합성 점수 × 250)
  neighbors/k/NN.json         KCI 논문은 64조각(번호 % 64)
  neighbors/kci_lookup.json   글·박사논문 화면에 이웃으로 나오는 KCI 논문의 공개 서지(제목·저자·학술지·연도)
  neighbors/sizes.json        파일 크기(원본·gzip)
「cited」 는 이웃 가운데 실제 인용 관계가 확인된 것의 자리 번호다(예: 이 글을 인용한 박사논문).

실행:
  python -X utf8 recommend/build_neighbors.py --priv <비공개 폴더> --kci-base <KCI 자료 폴더> --thesis-docvec <doc_vectors.json> --out <결과 폴더> [--n 8] \
      [--dense-dir <맞춤 모델 벡터 폴더> --dense-name <모델 설명> --dense-pairs kk,kt,ke,tk,tt,te,ek,et]

--dense-dir (2026-12-27): 뜻 벡터만 다른 모델(맞춤 임베딩 — recommend/custom/embed_site.py 가 만든 폴더)의 것으로 바꿔 쓴다.
  --dense-pairs 에 적은 방향(질의 갈래 + 이웃 갈래)에만 쓰고 나머지는 bge-m3 그대로 둔다. 낱말·인물·인용 근접과 가중치는 같다.
  기본값은 인용 관계로 잴 수 있는 여덟 방향 전부 — 글 → 글(ee)은 잴 정답이 없어 bge-m3 로 둔다.
"""
import argparse, gzip, json, os, sys, time
import numpy as np
import scipy.sparse as sp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

# 기본 가중치(evaluate.py 결과로 정한 값 — 보고서 참조). 쌍마다 (낱말, 인물·개념어, 인용 근접)
DEFAULT = {"kk": (2.0, 0.3, 1.0), "tk": (0.5, 0.2, 0.5), "kt": (0.5, 0.2, 0.5), "tt": (0.5, 0.2, 0.5),
           "ek": (1.5, 0.2, 0.0), "ke": (1.5, 0.2, 0.0), "et": (1.5, 0.2, 0.0), "te": (1.5, 0.2, 0.0), "ee": (1.5, 0.2, 0.0)}


def build(a):
    t0 = time.time()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    W = dict(DEFAULT)
    if a.weights: W.update({k: tuple(v) for k, v in json.load(open(a.weights, encoding="utf-8")).items()})
    corpus = np.where(D.t_corpus)[0]; other = np.where(~D.t_corpus)[0]
    # 벡터: 글 = 기존 find 「글 전체」, 박사논문 = 제목+태그 ⊕ 본문 평균(검색 대상) / 제목(그 밖), KCI = 제목+초록. 모두 유형별 평균 빼기
    Tq = C.unit(D.T["tags"] + D.T["body"]); mean_t = Tq[corpus].mean(axis=0, keepdims=True)
    Tq[corpus] = C.center(Tq[corpus]); Tq[other] = C.center(D.T["tags"][other], D.T["tags"][corpus].mean(axis=0, keepdims=True))
    V = {"e": C.center(D.E[a.essay_vec]), "t": Tq, "k": C.center(D.K["abs"])}
    n = {"e": len(D.e_ids), "t": len(D.t_ids), "k": len(D.k_ids)}
    VA, alt = None, set()
    if a.dense_dir:   # 맞춤 모델 벡터 — 같은 꼴(유형별 평균 빼기, 박사논문 = 제목+태그 ⊕ 본문 평균)로 만든다
        ids = lambda f: json.load(open(os.path.join(a.dense_dir, f), encoding="utf-8"))["ids"]
        assert ids("kci_ids.json") == D.k_ids and ids("thesis_ids.json") == D.t_ids and ids("essay_ids.json") == D.e_ids, "맞춤 모델 벡터의 번호표가 지금 자료와 다르다"
        f16 = lambda f: np.load(os.path.join(a.dense_dir, f)).astype(np.float32)
        tags, body = f16("thesis_tags.f16.npy"), f16("thesis_body.f16.npy")
        assert (np.abs(body[corpus]).sum(axis=1) > 0).all(), "본문 벡터가 없는 검색 대상 박사논문이 있다"
        Ta = C.unit(tags + body); Ta[corpus] = C.center(Ta[corpus]); Ta[other] = C.center(tags[other], tags[corpus].mean(axis=0, keepdims=True))
        VA = {"e": C.center(f16("essay_plain.f16.npy")), "t": Ta, "k": C.center(f16("kci_abs.f16.npy"))}
        alt = set(a.dense_pairs.split(","))
        assert alt <= {x + y for x in "etk" for y in "etk"}, alt
    # 인용 그래프(전체)
    A = C.kci_graph(D)
    Tk = C.bipartite(D, D.truth["thesis_kci"], D.t_pos, D.k_pos)
    Tt = C.bipartite(D, D.truth["thesis_thesis"], D.t_pos, D.t_pos)
    Te = C.bipartite(D, D.truth["thesis_essay"], D.t_pos, D.e_pos)
    Ke = C.bipartite(D, D.truth["kci_essay"], D.k_pos, D.e_pos)
    GKK, GTK = C.GraphKK(A), C.GraphTK(Tk, A)
    G_tk = np.vstack([GTK.all(np.arange(lo, min(lo + 256, n["t"]))) for lo in range(0, n["t"], 256)]) + np.asarray(Tk.todense())   # (t, k)
    Tn = C.rownorm(Tk); Ttn = C.rownorm(Tt + Tt.T)
    G_tt = np.asarray((Tn @ Tn.T + Ttn @ Ttn.T + (Tt + Tt.T)).todense(), dtype=np.float32)
    direct = {"kk": (A + A.T).tocsr(), "tk": Tk.tocsr(), "kt": Tk.T.tocsr(), "tt": (Tt + Tt.T).tocsr(),
              "te": Te.tocsr(), "et": Te.T.tocsr(), "ke": Ke.tocsr(), "ek": Ke.T.tocsr()}
    notc = ~D.t_corpus

    def graph(pair, idx):
        if pair == "kk": return GKK.all(idx)
        if pair == "tk": return G_tk[idx]
        if pair == "kt": return np.ascontiguousarray(G_tk[:, idx].T)
        if pair == "tt": return G_tt[idx]
        return None

    os.makedirs(os.path.join(a.out, "neighbors", "k"), exist_ok=True)
    result = {}
    for s in "etk":
        to = {d: [] for d in "etk"}; cited = {d: [] for d in "etk"}
        for lo in range(0, n[s], 384):
            idx = np.arange(lo, min(lo + 384, n[s]))
            for d in "etk":
                pair = s + d; wl, wt, wg = W[pair]
                S = VA[s][idx] @ VA[d].T if pair in alt else V[s][idx] @ V[d].T
                if wl: S += wl * np.asarray((LF[s][idx] @ LF[d].T).todense(), dtype=np.float32)
                if wt: S += wt * np.asarray((TM[s][idx] @ TM[d].T).todense(), dtype=np.float32)
                g = graph(pair, idx) if wg else None
                if g is not None: S += wg * g
                if s == d: S[np.arange(len(idx)), idx] = -np.inf
                if d == "t": S[:, notc] = -np.inf           # 본문 벡터가 없는 박사논문은 후보에서 뺀다(질의로는 받는다)
                top = np.argpartition(-S, a.n, axis=1)[:, :a.n]
                for r in range(len(idx)):
                    o = top[r][np.argsort(-S[r, top[r]], kind="stable")]
                    sc = np.clip(np.round(S[r, o] * 250), 0, 999).astype(int)      # 합성 점수 0~4 → 0~999
                    to[d].append([int(x) for pair_ in zip(o, sc) for x in pair_])
                    dm = direct.get(pair)
                    cited[d].append([k for k, j in enumerate(o) if dm is not None and dm[idx[r], j]] )
            if lo % (384 * 20) == 0: print(s, lo, f"{time.time() - t0:.0f}s", flush=True)
        result[s] = {"to": to, "cited": cited}
    return D, result


def dump(path, obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(path, "wb") as f: f.write(raw)
    return {"bytes": len(raw), "gzip": len(gzip.compress(raw, 6))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True)
    ap.add_argument("--thesis-docvec", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--n", type=int, default=8); ap.add_argument("--weights"); ap.add_argument("--essay-vec", default="find")
    ap.add_argument("--dense-dir", help="맞춤 모델 벡터 폴더(embed_site.py)"); ap.add_argument("--dense-name", default="맞춤 모델")
    ap.add_argument("--dense-pairs", default="kk,kt,ke,tk,tt,te,ek,et", help="맞춤 모델 벡터를 쓸 방향(질의 갈래 + 이웃 갈래)")
    a = ap.parse_args()
    D, R = build(a)
    out = os.path.join(a.out, "neighbors"); sizes = {}
    head = {"version": 1, "n": a.n, "model": "bge-m3", "score": "0~999 = 합성 점수 × 250"}
    if a.dense_dir: head["dense"] = {"name": a.dense_name, "pairs": sorted(a.dense_pairs.split(","))}     # 폴더 경로는 적지 않는다
    sizes["index.json"] = dump(os.path.join(out, "index.json"), {**head, "e": D.e_ids, "t": D.t_ids, "k": D.k_ids})
    for s in "et":
        sizes[f"{s}.json"] = dump(os.path.join(out, f"{s}.json"), R[s])
    tot = {"bytes": 0, "gzip": 0}; NS = 64
    for sh in range(NS):
        rows = list(range(sh, len(D.k_ids), NS))
        obj = {"rows": f"번호를 64로 나눈 나머지가 {sh} 인 KCI 논문, 번호순",
               "to": {d: [R["k"]["to"][d][i] for i in rows] for d in "etk"}, "cited": {d: [R["k"]["cited"][d][i] for i in rows] for d in "etk"}}
        z = dump(os.path.join(out, "k", f"{sh:02d}.json"), obj); tot["bytes"] += z["bytes"]; tot["gzip"] += z["gzip"]
    sizes["k/00..63.json (합계)"] = tot
    used = sorted({row[i] for s in "et" for row in R[s]["to"]["k"] for i in range(0, len(row), 2)})
    look = {D.k_ids[i]: [D.k_meta[D.k_ids[i]]["title"], D.k_meta[D.k_ids[i]]["authors"], D.k_meta[D.k_ids[i]]["journal"], D.k_meta[D.k_ids[i]]["year"]] for i in used}
    sizes["kci_lookup.json"] = dump(os.path.join(out, "kci_lookup.json"), look); sizes["kci_lookup.json"]["articles"] = len(look)
    json.dump(sizes, open(os.path.join(out, "sizes.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(sizes, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
