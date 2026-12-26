# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 이웃 목록 두 벌(발행본 · 새로 만든 것)을 방향마다 견준다: 얼마나 바뀌는가.

build_neighbors.py 가 만든 neighbors/ 폴더 둘을 읽는다(번호·점수뿐). 번호표가 같아야 한다.
방향(질의 갈래 → 이웃 갈래)마다
  상위 5편·8편이 얼마나 겹치는가(평균), 상위 5편이 한 편이라도 바뀐 항목의 비율, 1위가 바뀐 항목의 비율
  점수 분포(1위·5위 점수의 중앙값)와 화면 문턱(--min-score)을 넘는 상위 5편의 수 — 모델이 바뀌면 점수 눈금이 달라지므로
  이웃으로 뽑힌 글이 얼마나 몰리는가(한 번이라도 이웃으로 나온 글의 수, 가장 많이 나온 1% 가 차지하는 자리 비율)
  「인용 확인」이 붙은 이웃의 수(상위 5편 안)
출력에는 개수와 비율만 있다.

실행: python -X utf8 recommend/custom/compare_neighbors.py --old <발행본 neighbors> --new <새 neighbors> [--min-score 100] --out <결과 json>
"""
import argparse, json, os, sys
import numpy as np


def load(folder):
    J = lambda *p: json.load(open(os.path.join(folder, *p), encoding="utf-8"))
    idx = J("index.json"); n = {s: len(idx[s]) for s in "etk"}; R = {}
    for s in "et": R[s] = J(s + ".json")
    to = {d: [None] * n["k"] for d in "etk"}; cited = {d: [None] * n["k"] for d in "etk"}
    for sh in range(64):
        f = J("k", f"{sh:02d}.json")
        for d in "etk":
            for r, row in enumerate(f["to"][d]): to[d][r * 64 + sh] = row; cited[d][r * 64 + sh] = f["cited"][d][r]
    R["k"] = {"to": to, "cited": cited}
    return idx, R


def stats(rows, cited, n_target, top, min_score):
    A = np.array(rows, dtype=np.int64); ids, sc = A[:, 0::2], A[:, 1::2]
    slots = ids[:, :top].ravel(); cnt = np.bincount(slots, minlength=n_target); order = np.sort(cnt)[::-1]
    k1 = max(1, n_target // 100)
    return ids, {"1위 점수 중앙값": int(np.median(sc[:, 0])), f"{top}위 점수 중앙값": int(np.median(sc[:, top - 1])),
                 f"문턱({min_score}) 넘는 상위 {top}편 평균": round(float((sc[:, :top] >= min_score).mean() * top), 2),
                 "문턱 넘는 이웃이 하나도 없는 항목 %": round(float(((sc[:, :top] >= min_score).sum(axis=1) == 0).mean() * 100), 2),
                 "이웃으로 나온 글 수": int((cnt > 0).sum()), "가장 많이 나온 1%가 차지하는 자리 %": round(float(order[:k1].sum() / max(1, cnt.sum()) * 100), 1),
                 f"인용 확인(상위 {top}편)": int(sum(sum(1 for x in c if x < top) for c in cited))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--old", required=True); ap.add_argument("--new", required=True)
    ap.add_argument("--top", type=int, default=5); ap.add_argument("--min-score", type=int, default=100); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    io, Ro = load(a.old); inew, Rn = load(a.new)
    assert all(io[s] == inew[s] for s in "etk"), "두 벌의 번호표가 다르다"
    n = {s: len(io[s]) for s in "etk"}; name = {"e": "글", "t": "박사논문", "k": "KCI"}
    out = {"_top": a.top, "_min_score": a.min_score, "_dense": inew.get("dense")}
    for s in "etk":
        for d in "etk":
            ido, so = stats(Ro[s]["to"][d], Ro[s]["cited"][d], n[d], a.top, a.min_score)
            idn, sn = stats(Rn[s]["to"][d], Rn[s]["cited"][d], n[d], a.top, a.min_score)
            ov5 = np.array([len(set(x[:a.top]) & set(y[:a.top])) for x, y in zip(ido, idn)])
            ov8 = np.array([len(set(x) & set(y)) for x, y in zip(ido, idn)])
            res = {"항목 수": n[s], f"상위 {a.top}편 겹침(평균 편수)": round(float(ov5.mean()), 2), "상위 8편 겹침(평균 편수)": round(float(ov8.mean()), 2),
                   f"상위 {a.top}편이 한 편이라도 바뀐 항목 %": round(float((ov5 < a.top).mean() * 100), 1),
                   f"상위 {a.top}편이 모두 바뀐 항목 %": round(float((ov5 == 0).mean() * 100), 2),
                   "1위가 바뀐 항목 %": round(float((ido[:, 0] != idn[:, 0]).mean() * 100), 1), "발행본": so, "새것": sn}
            out[f"{name[s]} → {name[d]}"] = res
            print(f"{name[s]:4s} → {name[d]:4s} | 겹침 {res[f'상위 {a.top}편 겹침(평균 편수)']:.2f}/{a.top} · 바뀐 항목 {res[f'상위 {a.top}편이 한 편이라도 바뀐 항목 %']:5.1f}% · 1위 바뀜 {res['1위가 바뀐 항목 %']:5.1f}%"
                  f" | 1위 점수 {so['1위 점수 중앙값']}→{sn['1위 점수 중앙값']} · {a.top}위 {so[f'{a.top}위 점수 중앙값']}→{sn[f'{a.top}위 점수 중앙값']}"
                  f" | 문턱 넘는 편수 {so[f'문턱({a.min_score}) 넘는 상위 {a.top}편 평균']}→{sn[f'문턱({a.min_score}) 넘는 상위 {a.top}편 평균']}"
                  f" | 몰림 {so['가장 많이 나온 1%가 차지하는 자리 %']}→{sn['가장 많이 나온 1%가 차지하는 자리 %']}% · 인용 확인 {so[f'인용 확인(상위 {a.top}편)']}→{sn[f'인용 확인(상위 {a.top}편)']}")
    # 화면 문턱: 발행본에서 문턱을 넘는(인용 확인이 아닌) 상위 top 편의 수와 같아지는 새 문턱 — export_public.py --min-score-by 에 넣을 값
    match = {}
    for s in "et":
        for d in "etk":
            def sc(R):
                S = np.array(R[s]["to"][d], dtype=np.int64)[:, 1::2][:, :a.top]; c = np.zeros(S.shape, bool)
                for r, cs in enumerate(R[s]["cited"][d]):
                    for x in cs:
                        if x < a.top: c[r, x] = True
                return S, c
            (So, co), (Sn, cn) = sc(Ro), sc(Rn)
            want = int(((So >= a.min_score) & ~co).sum()); vals = np.sort(Sn[~cn])[::-1]
            t = int(vals[want - 1]) if 0 < want <= len(vals) else a.min_score
            match[s + d] = {"발행본에서 문턱 넘는 줄": want, "새것에서 같은 문턱": int(((Sn >= a.min_score) & ~cn).sum()), "같은 수가 되는 문턱": t,
                            "그 문턱에서 넘는 줄": int(((Sn >= t) & ~cn).sum())}
    out["_화면 문턱 맞추기"] = match
    print("--min-score-by " + ",".join(f"{k}={v['같은 수가 되는 문턱']}" for k, v in match.items() if v["같은 수가 되는 문턱"] != a.min_score))
    json.dump(out, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
