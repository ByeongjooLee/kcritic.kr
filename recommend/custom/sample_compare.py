# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 현장비평 글의 추천이 bge 와 변환층에서 어떻게 달라지는지 나란히 보는 표본 표.

정답(인용)이 적은 현장비평 → 학술 방향은 숫자만으로 판단하기 어려워 눈으로 본다.
두 쪽 모두 시안의 최종 점수(뜻 + 낱말 + 인물·개념어)를 쓰고 「뜻」 벡터만 다르다.
출력(저장소 밖): 표본_bge_변환층.html (공개 서지만: 제목·필자/저자·연도), sample_compare.json (상위 8편이 얼마나 겹치는지)

실행: python -X utf8 recommend/custom/sample_compare.py --priv … --kci-base … --thesis-docvec … --model <이름>.npz --out <결과 폴더> [--n 20]
"""
import argparse, html, json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
C = B.C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--model", required=True); ap.add_argument("--out", required=True); ap.add_argument("--n", type=int, default=20)
    a = ap.parse_args()
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    V, _ = B.base_vectors(D)
    Va = {t: B.apply_adapter({"A": np.load(a.model)["A"]}, V[t]) for t in "kte"}
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    w = B.W["essay"]
    people = {p["id"]: p["name"] for p in json.load(open(os.path.join(C.REPO, "site/data/v2/people.json"), encoding="utf-8"))}
    rng = np.random.default_rng([20261205, 77])
    has_subj = np.array([bool(e["subjects"]) for e in D.e_meta])
    pick = np.sort(rng.choice(np.where(has_subj)[0], size=a.n, replace=False))
    allq = np.arange(len(D.e_ids))
    notc = ~D.t_corpus
    stats, rows = {}, []
    for d, lab in (("k", "KCI 논문"), ("t", "박사논문")):
        other = np.asarray((LF["e"] @ LF[d].T).todense()) * w[0] + np.asarray((TM["e"] @ TM[d].T).todense()) * w[1]
        tops = {}
        for name, X in (("bge", V), ("변환층", Va)):
            S = X["e"] @ X[d].T + other
            if d == "t": S[:, notc] = -np.inf
            tops[name] = np.argsort(-S, axis=1)[:, :8]
        ov = [len(set(tops["bge"][i]) & set(tops["변환층"][i])) / 8 for i in allq]
        ov3 = [len(set(tops["bge"][i][:3]) & set(tops["변환층"][i][:3])) / 3 for i in allq]
        stats[lab] = {"상위 8편 겹침(평균)": round(float(np.mean(ov)), 3), "상위 3편 겹침(평균)": round(float(np.mean(ov3)), 3),
                      "1위가 같은 글의 비율": round(float(np.mean(tops["bge"][:, 0] == tops["변환층"][:, 0])), 3)}
        rows.append((lab, d, tops))

    def cite(d, j):
        if d == "k":
            m = D.k_meta[D.k_ids[j]]; au = m.get("authors") or m.get("author") or ""
            au = ", ".join(au) if isinstance(au, list) else au
            return f"{html.escape(str(au))}, 「{html.escape(str(m.get('title', '')))}」 ({m.get('year', '')})"
        m = D.t_meta[D.t_ids[j]]
        return f"{html.escape(str(m.get('author', '')))}, 「{html.escape(str(m.get('title', '')))}」 ({m.get('year', '')}, {html.escape(str(m.get('university', '')))})"

    H = ["<!doctype html><meta charset='utf-8'><title>표본 — bge 와 변환층</title>",
         "<style>body{font:14px/1.5 'Malgun Gothic',sans-serif;max-width:1100px;margin:24px auto;padding:0 16px}table{border-collapse:collapse;width:100%;margin:8px 0 28px}"
         "td,th{border:1px solid #ccc;padding:6px 8px;vertical-align:top;text-align:left}th{background:#f3f3f3}.same{color:#888}h2{font-size:16px;margin:0}</style>",
         "<h1>현장비평 글의 추천 — bge 와 변환층 나란히</h1>",
         "<p>두 쪽 모두 「뜻 + 낱말 + 인물·개념어」 점수이고 뜻 벡터만 다르다. 회색 = 두 쪽에 모두 나온 항목.</p>",
         "<pre>" + html.escape(json.dumps(stats, ensure_ascii=False, indent=1)) + "</pre>"]
    for i in pick:
        e = D.e_meta[i]; subj = ", ".join(filter(None, (people.get(p, "") for p in e["subjects"])))
        H.append(f"<h2>{html.escape(people.get(e['critic'], ''))}, 「{html.escape(e['title'])}」 ({e['year']}) — 다룬 작가: {html.escape(subj)}</h2><table><tr><th></th><th>bge</th><th>변환층</th></tr>")
        for lab, d, tops in rows:
            b, c = list(tops["bge"][i][:3]), list(tops["변환층"][i][:3])
            cell = lambda xs, other: "<br>".join(f"<span class='{'same' if j in other else ''}'>{cite(d, j)}</span>" for j in xs)
            H.append(f"<tr><th>{lab}</th><td>{cell(b, c)}</td><td>{cell(c, b)}</td></tr>")
        H.append("</table>")
    os.makedirs(a.out, exist_ok=True)
    open(os.path.join(a.out, "표본_bge_변환층.html"), "w", encoding="utf-8").write("\n".join(H))
    json.dump(stats, open(os.path.join(a.out, "sample_compare.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(stats, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
