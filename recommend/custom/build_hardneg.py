# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 어려운 오답 만들기: 「같은 작가를 다뤘지만 인용하지 않은 글」.

지금 모델은 다룬 인물이 겹치는 정답은 잘 찾고 겹치지 않는 정답은 절반쯤만 찾는다. 같은 작가를 다룬 글 가운데
무엇을 인용하고 무엇을 인용하지 않는지를 배우게 하려고, 인용하는 글(학습 쌍의 질의 쪽)마다 오답 후보를 만든다.

  작가 오답(w)  질의와 작가 표지가 하나라도 겹치는 글 가운데, 지금 모델로 가장 가까운 --skip 편을 건너뛴 다음 --top 편
                --below-pos R 을 주면 「그 질의의 정답들과의 평균 유사도 × R」보다 가까운 글을 먼저 뺀다
                (인용하지 않았을 뿐 사실은 관련 있는 글 = 가짜 오답을 줄이려는 것)
  이웃 오답(n)  작가와 무관하게 지금 모델의 이웃 --nb-lo ~ --nb-hi 위 (견줄 상대 — 판별 실험의 --hard-neg 와 같은 꼴)
  둘 다 다음을 뺀다: val·test 글 · 질의가 인용한 글 · 질의를 인용한 글 · 질의보다 늦게 나온 글(인용할 수 없었던 글) ·
                   질의의 참고문헌 가운데 KCI 가 잇지 못한 줄과 「첫 저자 + 제목」이 같은 글(이어지지 않았을 뿐 실제로는 인용한 글)

작가 표지 = 초록에서 잡은 작가(--facets, --min-count 번 이상) ∪ 참고문헌에서 뽑은 작가(--ref-labels 의 --rule; KCI 로 이어진 줄을 뺀 규칙만 쓴다).
나눔은 1단계의 엄격한 나눔 그대로다 — 질의도 오답도 train 글뿐이다.

출력(저장소 밖): <out>.npz {anchors, w_ptr, w_cand, n_ptr, n_cand} · <out>.json(개수와 점수만)
실행: python -X utf8 recommend/custom/build_hardneg.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --model <모델 폴더> \
      --facets <facets_kci.jsonl> [--ref-labels <ref_labels.jsonl> --rule strict] [--refs-cache <ref_keys.json.gz 가 있는 폴더>] --out <비공개 경로(확장자 없이)>
"""
import argparse, collections, gzip, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import probe_keywords as PK  # noqa: E402
from probe_refs import author_key  # noqa: E402
C = B.C


def writer_sets(D, facets, ref_labels, rule, min_count):
    W = [set() for _ in D.k_ids]; n = collections.Counter()
    with open(facets, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line); i = D.k_pos.get(r["id"])
            if i is None: continue
            ws = {w for w, c in r["writers"].items() if c >= min_count}
            if ws: W[i] |= ws; n["초록"] += 1
    if ref_labels and rule != "none":
        assert rule in ("strict", "mid", "loose"), "KCI 로 이어진 줄이 든 규칙(leaky)은 쓰지 않는다"
        with open(ref_labels, encoding="utf-8") as f:
            for line in f:
                r = json.loads(line); i = D.k_pos.get(r["id"])
                if i is None or not r[rule]: continue
                n["참고문헌이 보탠 글"] += not W[i]; W[i] |= set(r[rule])
    n["작가 표지 있는 글"] = sum(bool(w) for w in W)
    return W, dict(n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--model", required=True)
    ap.add_argument("--facets", required=True); ap.add_argument("--ref-labels"); ap.add_argument("--rule", default="strict")
    ap.add_argument("--min-count", type=int, default=1); ap.add_argument("--refs-cache")
    ap.add_argument("--skip", type=int, default=0); ap.add_argument("--top", type=int, default=20)
    ap.add_argument("--below-pos", type=float, default=0.0)
    ap.add_argument("--nb-lo", type=int, default=10); ap.add_argument("--nb-hi", type=int, default=100)
    ap.add_argument("--out", required=True)
    a = ap.parse_args(); t0 = time.time()
    assert not os.path.abspath(a.out).startswith(os.path.abspath(C.REPO) + os.sep), "출력은 저장소 밖이어야 한다"
    D = C.load(a.priv, a.kci_base, a.thesis_docvec); nk = len(D.k_ids)
    dirs, G = B.directions(D); mask = B.splits(D, dirs); A = G["A"].tocsr(); At = A.T.tocsr()
    Z = np.load(os.path.join(a.pairs, "pairs.npz")); assert (Z["mask_k"] == mask["k"]).all(), "pairs.npz 의 나눔이 지금 자료와 다르다"
    pa, pp = Z["cite_kk__a"].astype(np.int64), Z["cite_kk__p"].astype(np.int64)
    anchors = np.unique(pa); train = mask["k"] == 0; year = D.k_year
    assert train[anchors].all()
    W, wst = writer_sets(D, a.facets, a.ref_labels, a.rule, a.min_count)
    by_w = collections.defaultdict(list)
    for i in np.where(train)[0]:
        for w in W[i]: by_w[w].append(int(i))
    by_w = {w: np.array(v, np.int64) for w, v in by_w.items()}
    # 이어지지 않은 참고문헌과 같은 글(첫 저자 + 제목)은 오답에서 뺀다
    own = [""] * nk; unl = {}
    if a.refs_cache:
        for n_, i in enumerate(D.k_ids):
            m = D.k_meta[i]; au = m.get("authors") or ""
            au = au[0] if isinstance(au, list) and au else (au if isinstance(au, str) else "")
            ti = PK.norm(m.get("title"))
            if len(ti) >= 2: own[n_] = author_key(au)[:14] + "|" + ti[:18]
        R = json.load(gzip.open(os.path.join(a.refs_cache, "ref_keys.json.gz"), "rt", encoding="utf-8"))
        assert R["ids"] == D.k_ids
        unl = {int(i): set(r["u"]) for i, r in R["rows"].items()}
    V = C.center(np.load(os.path.join(a.model, "kci_abs.f16.npy")).astype(np.float32))

    def allowed(q, cand):
        ok = train[cand] & (cand != q) & (year[cand] > 0) & (year[cand] <= year[q])
        if ok.any():
            bad = set(A[q].indices) | set(At[q].indices)
            u = unl.get(int(q))
            ok &= np.array([(c not in bad) and not (u and own[c] in u) for c in cand])
        return cand[ok]

    sim_p = np.einsum("ij,ij->i", V[pa], V[pp])
    first = {}
    for q, p, s in zip(pa, pp, sim_p): first.setdefault(int(q), []).append(float(s))
    w_out, n_out = {}, {}; st = collections.Counter(); pools = []; guard = 0
    for q in anchors:
        q = int(q)
        if W[q]:
            cand = np.unique(np.concatenate([by_w[w] for w in W[q] if w in by_w] or [np.zeros(0, np.int64)]))
            before = len(cand); cand = allowed(q, cand); pools.append(len(cand))
            u = unl.get(q)
            if u: guard += sum(own[c] in u for c in np.unique(np.concatenate([by_w[w] for w in W[q] if w in by_w] or [np.zeros(0, np.int64)])))
            if len(cand):
                s = V[cand] @ V[q]
                if a.below_pos:
                    ok = s < a.below_pos * float(np.mean(first[q])); st["정답보다 가까워 뺀 작가 후보"] += int((~ok).sum()); cand, s = cand[ok], s[ok]
                order = np.argsort(-s)[a.skip:a.skip + a.top]
                if len(order): w_out[q] = cand[order]
        else:
            st["작가 표지 없는 질의"] += 1
    for lo in range(0, len(anchors), 1024):
        idx = anchors[lo:lo + 1024]; S = V[idx] @ V.T
        S[:, ~train] = -2.0; S[(year[None, :] > year[idx][:, None]) | (year[None, :] <= 0)] = -2.0
        top = np.argsort(-S, axis=1)[:, :a.nb_hi + 40]
        for q, row in zip(idx, top):
            keep = allowed(int(q), row)                              # 순서 유지
            n_out[int(q)] = keep[a.nb_lo:a.nb_hi]
    # ---- 살펴보기: 오답이 정답보다 얼마나 가까운가
    above_w, above_n, sw, sn, ov = [], [], [], [], []
    for q in anchors:
        q = int(q); ps = np.array(first[q])
        for out, above, ss in ((w_out, above_w, sw), (n_out, above_n, sn)):
            if q in out and len(out[q]):
                s = V[out[q]] @ V[q]; ss.append(float(s.mean())); above.append(float((s[:, None] > ps[None, :]).mean()))
        if q in w_out and q in n_out: ov.append(len(set(w_out[q]) & set(n_out[q])) / len(w_out[q]))
    stats = {"질의(인용하는 train 글)": int(len(anchors)), "학습 쌍": int(len(pa)), "작가 표지": wst, "규칙": a.rule, "초록 작가 최소 횟수": a.min_count,
             "작가 표지 있는 질의": int(sum(bool(W[int(q)]) for q in anchors)), "작가 오답이 있는 질의": len(w_out),
             "작가 오답 후보 묶음 크기(중앙값·90%)": [float(np.median(pools)), float(np.percentile(pools, 90))] if pools else None,
             "작가 오답 수(질의마다 평균)": round(float(np.mean([len(v) for v in w_out.values()])), 1),
             "이웃 오답 수(질의마다 평균)": round(float(np.mean([len(v) for v in n_out.values()])), 1),
             "이어지지 않은 참고문헌과 같아 뺀 글(작가 후보에서)": int(guard),
             "평균 유사도": {"정답": round(float(sim_p.mean()), 4), "작가 오답": round(float(np.mean(sw)), 4), "이웃 오답": round(float(np.mean(sn)), 4)},
             "오답이 정답보다 가까운 비율": {"작가 오답": round(float(np.mean(above_w)), 4), "이웃 오답": round(float(np.mean(above_n)), 4)},
             "작가 오답 가운데 이웃 오답이기도 한 비율": round(float(np.mean(ov)), 4),
             "인자": {k: getattr(a, k) for k in ("skip", "top", "below_pos", "nb_lo", "nb_hi")}, **dict(st)}
    print(json.dumps(stats, ensure_ascii=False, indent=1))
    pack = lambda out: (np.cumsum([0] + [len(out.get(int(q), ())) for q in anchors]).astype(np.int64),
                        np.concatenate([out.get(int(q), np.zeros(0, np.int64)) for q in anchors]).astype(np.int32))
    wp, wc = pack(w_out); np_, nc = pack(n_out)
    assert train[wc].all() and train[nc].all(), "오답에 val·test 글이 들어 있다"
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    np.savez_compressed(a.out + ".npz", anchors=anchors.astype(np.int32), w_ptr=wp, w_cand=wc, n_ptr=np_, n_cand=nc)
    json.dump(stats, open(a.out + ".json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done {time.time() - t0:.0f}s")


def load(path, kind):
    """finetune_mix.py 가 읽는다. kind = w(작가 오답) · n(이웃 오답) · wn(작가 오답, 없으면 이웃 오답). {질의: 후보 배열}"""
    Z = dict(np.load(path)); out = {}                               # 한 번만 푼다(npz 는 꺼낼 때마다 다시 읽는다)
    for j, q in enumerate(Z["anchors"]):
        w = Z["w_cand"][Z["w_ptr"][j]:Z["w_ptr"][j + 1]]; n = Z["n_cand"][Z["n_ptr"][j]:Z["n_ptr"][j + 1]]
        out[int(q)] = (w if kind == "w" else n if kind == "n" else (w if len(w) else n)).astype(np.int64)
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
