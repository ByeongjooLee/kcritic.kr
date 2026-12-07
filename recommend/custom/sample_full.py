# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 — 같은 글·논문의 추천이 bge 와 미세조정 모델에서 어떻게 달라지는지 나란히 보는 표본 표.

기준 글 = 현장비평 글 · 박사논문 · KCI 논문에서 test 로 떼어 둔 것 가운데 고정 씨앗으로 뽑은 n 편씩.
갈래(현장비평 글 · 박사논문 · KCI)마다 상위 5편을 두 쪽에 나란히 놓는다. 두 쪽 모두 「뜻 + 낱말 + 인물·개념어」 점수이고 뜻 벡터만 다르다.
회색 = 두 쪽에 모두 나온 항목, ★ = 기준 글과 인용 관계가 확인된 항목.

출력(저장소 밖): 표본_bge_맞춤모델.html (공개 서지만: 제목·필자/저자·연도), sample_full.json (상위 5편이 얼마나 겹치는지)
실행: python -X utf8 recommend/custom/sample_full.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --model 이름=<모델 폴더> [--truth-kt …] --out <결과 폴더> [--n 10]
"""
import argparse, html, json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from build_pairs2 import kt_matrix  # noqa: E402
C = B.C
LAB = {"e": "현장비평 글", "t": "박사논문", "k": "KCI 논문"}
TOP = 5


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--model", required=True); ap.add_argument("--truth-kt")
    ap.add_argument("--out", required=True); ap.add_argument("--n", type=int, default=10)
    a = ap.parse_args()
    name, path = a.model.split("=", 1)
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    corpus = np.where(D.t_corpus)[0]; notc = ~D.t_corpus
    f16 = lambda p: np.load(p).astype(np.float32)

    def tvec(tags, body):
        T = C.unit(tags + body); T[corpus] = C.center(T[corpus]); return T

    V = {"bge": {"k": C.center(D.K["abs"]), "e": C.center(D.E["plain"]), "t": tvec(D.T["tags"], D.T["body"])},
         name: {"k": C.center(f16(os.path.join(path, "kci_abs.f16.npy"))), "e": C.center(f16(os.path.join(path, "essay_plain.f16.npy"))),
                "t": tvec(f16(os.path.join(path, "thesis_tags.f16.npy")), f16(os.path.join(path, "thesis_body.f16.npy")))}}
    cite = {("k", "k"): G["A"], ("t", "k"): G["Tk"], ("t", "t"): G["Tt"], ("t", "e"): G["Te"], ("k", "e"): G["Ke"]}
    if a.truth_kt: cite[("k", "t")] = kt_matrix(D, a.truth_kt).tocsr()

    def linked(s, t, i, j):
        f = cite.get((s, t)); b = cite.get((t, s))
        return bool((f is not None and f[i, j]) or (b is not None and b[j, i]))

    def weights(s, t):
        return B.W["essay" if "e" in (s, t) else "tt" if s == t == "t" else "kk" if s == t == "k" else "tk"]

    people = {p["id"]: p["name"] for p in json.load(open(os.path.join(C.REPO, "site/data/v2/people.json"), encoding="utf-8"))}

    def ref(t, j):
        if t == "k":
            m = D.k_meta[D.k_ids[j]]; au = m.get("authors") or m.get("author") or ""
            au = ", ".join(au) if isinstance(au, list) else au
            return f"{html.escape(str(au))}, 「{html.escape(str(m.get('title', '')))}」 ({m.get('year', '')})"
        if t == "t":
            m = D.t_meta[D.t_ids[j]]
            return f"{html.escape(str(m.get('author', '')))}, 「{html.escape(str(m.get('title', '')))}」 ({m.get('year', '')}, {html.escape(str(m.get('university', '')))})"
        e = D.e_meta[j]
        return f"{html.escape(people.get(e['critic'], '') or str(e.get('critic_name') or ''))}, 「{html.escape(e['title'])}」 ({e['year']})"

    rng = np.random.default_rng([20261207, 5])
    ok = {"e": (mask["e"] == 2) & np.array([bool(e["subjects"]) for e in D.e_meta]), "t": (mask["t"] == 2) & D.t_corpus, "k": mask["k"] == 2}
    stats, H = {}, ["<!doctype html><meta charset='utf-8'><title>표본 — bge 와 맞춤 모델</title>",
                    "<style>body{font:14px/1.5 'Malgun Gothic',sans-serif;max-width:1200px;margin:24px auto;padding:0 16px}table{border-collapse:collapse;width:100%;margin:8px 0 28px}"
                    "td,th{border:1px solid #ccc;padding:6px 8px;vertical-align:top;text-align:left}th{background:#f3f3f3}td{width:44%}.same{color:#888}h2{font-size:16px;margin:0}h3{margin-top:36px}</style>",
                    "<h1>같은 글·논문의 추천 — bge 와 맞춤 모델 나란히</h1>",
                    f"<p>두 쪽 모두 「뜻 + 낱말 + 인물·개념어」 점수이고 뜻 벡터만 다르다(오른쪽 = {html.escape(name)}). 회색 = 두 쪽에 모두 나온 항목, ★ = 기준 글과 인용 관계가 확인된 항목. "
                    "기준 글은 학습에 쓰지 않은 글에서 뽑았다.</p>"]
    for s in "etk":
        big = np.sort(rng.choice(np.where(ok[s])[0], size=min(400, int(ok[s].sum())), replace=False)); pick = big[np.sort(rng.choice(len(big), size=a.n, replace=False))]
        tops = {}
        for t in "etk":
            w = weights(s, t)
            other = np.asarray((LF[s][big] @ LF[t].T).todense()) * w[0] + np.asarray((TM[s][big] @ TM[t].T).todense()) * w[1]
            for m in V:
                S = V[m][s][big] @ V[m][t].T + other
                if t == "t": S[:, notc] = -np.inf
                if s == t: S[np.arange(len(big)), big] = -np.inf
                tops[(t, m)] = np.argsort(-S, axis=1)[:, :TOP]
            b, c = tops[(t, "bge")], tops[(t, name)]
            stats[f"{LAB[s]} → {LAB[t]}"] = {"상위 5편 겹침(평균)": round(float(np.mean([len(set(x) & set(y)) / TOP for x, y in zip(b, c)])), 3),
                                           "1위가 같은 비율": round(float(np.mean(b[:, 0] == c[:, 0])), 3), "기준 글 수": int(len(big))}
        H.append(f"<h3>기준: {LAB[s]}</h3>")
        for i in pick:
            r = int(np.where(big == i)[0][0])
            H.append(f"<h2>{ref(s, i)}</h2><table><tr><th></th><th>bge</th><th>{html.escape(name)}</th></tr>")
            for t in "etk":
                b, c = list(tops[(t, "bge")][r]), list(tops[(t, name)][r])
                cell = lambda xs, oth: "<br>".join(f"<span class='{'same' if j in oth else ''}'>{'★ ' if linked(s, t, i, j) else ''}{ref(t, j)}</span>" for j in xs)
                H.append(f"<tr><th>{LAB[t]}</th><td>{cell(b, c)}</td><td>{cell(c, b)}</td></tr>")
            H.append("</table>")
    H.insert(5, "<pre>" + html.escape(json.dumps(stats, ensure_ascii=False, indent=1)) + "</pre>")
    os.makedirs(a.out, exist_ok=True)
    open(os.path.join(a.out, "표본_bge_맞춤모델.html"), "w", encoding="utf-8").write("\n".join(H))
    json.dump(stats, open(os.path.join(a.out, "sample_full.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(stats, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
