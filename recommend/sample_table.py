# -*- coding: utf-8 -*-
"""추천 시안 5단계 — 현장비평 글 ↔ 학술 논문 추천을 눈으로 볼 표본 표.

정답이 거의 없는 방향이라 사람이 읽고 판단할 수 있게 낸다.
  ① 현장비평 글 30편(컬렉션별로 고르게, 씨앗 고정) → 박사논문 상위 3 + KCI 논문 상위 3
  ② 박사논문 10편 → 현장비평 글 상위 3     ③ KCI 논문 10편 → 현장비평 글 상위 3
아울러 대리 지표: 글이 「다룬 작가」의 이름이 추천된 논문 제목에 들어 있는 비율(무작위 기대값과 견줌).

입력은 build_neighbors.py 의 neighbors/ 와 저장소의 공개 서지뿐이다(초록·본문 없음).
출력: 표본_현장비평_학술.html · 표본_현장비평_학술.csv(판정 칸 포함) · sample_stats.json

실행: python -X utf8 recommend/sample_table.py --neighbors <결과 폴더>/neighbors --out <결과 폴더>
"""
import argparse, collections, csv, html, json, os, random, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--neighbors", required=True); ap.add_argument("--out", required=True); ap.add_argument("--top", type=int, default=3)
    a = ap.parse_args()
    J = lambda p: json.load(open(p, encoding="utf-8"))
    idx = J(os.path.join(a.neighbors, "index.json")); NB = {s: J(os.path.join(a.neighbors, s + ".json")) for s in "et"}
    essays = J(os.path.join(REPO, "site/data/v2/essays.json")); em = {e["id"]: e for e in essays}
    people = {p["id"]: p["name"] for p in J(os.path.join(REPO, "site/data/v2/people.json"))}
    tm = {t["id"]: t for t in J(os.path.join(REPO, "site/data/research-public.json"))["theses"]}
    km = J(os.path.join(REPO, "site/data/kci-citations-public.json"))["articles"]
    kshard = {}
    def krow(i):
        sh = i % 64
        if sh not in kshard: kshard[sh] = J(os.path.join(a.neighbors, "k", f"{sh:02d}.json"))
        return {d: kshard[sh]["to"][d][i // 64] for d in "etk"}, {d: kshard[sh]["cited"][d][i // 64] for d in "etk"}

    def label(typ, i):
        if typ == "e":
            e = em[idx["e"][i]]; return f"{e['critic_name']}, 「{e['title']}」, {e['coll_name'] if e['coll'] in ('mhs', 'cb') else e['venue'][:30]}, {e['year']}"
        if typ == "t":
            t = tm[idx["t"][i]]; return f"{t['author']}, 「{t['title']}」, {t.get('university', '')} 박사, {t.get('year', '')}"
        k = km[idx["k"][i]]; return f"{k['authors']}, 「{k['title']}」, 『{k['journal']}』, {k['year']}"

    def pairs(row, top):
        return [(row[i], row[i + 1]) for i in range(0, min(len(row), 2 * top), 2)]

    rnd = random.Random(20261205)
    groups = collections.defaultdict(list)
    for n, e in enumerate(essays): groups[e["coll"]].append(n)
    picks = []
    for g in sorted(groups): picks += sorted(rnd.sample(groups[g], min(5, len(groups[g]))))
    rows = []
    for n in picks[:30]:
        for d, name in (("t", "박사논문"), ("k", "KCI 논문")):
            for rank, (j, sc) in enumerate(pairs(NB["e"]["to"][d][n], a.top)):
                rows.append(["글→" + name, label("e", n), rank + 1, label(d, j), sc, "인용 확인" if rank in NB["e"]["cited"][d][n] else ""])
    tcorp = [n for n, i in enumerate(idx["t"]) if tm[i].get("in_search_corpus") is not False]
    for n in sorted(rnd.sample(tcorp, 10)):
        for rank, (j, sc) in enumerate(pairs(NB["t"]["to"]["e"][n], a.top)):
            rows.append(["박사논문→글", label("t", n), rank + 1, label("e", j), sc, "인용 확인" if rank in NB["t"]["cited"]["e"][n] else ""])
    for n in sorted(rnd.sample(range(len(idx["k"])), 10)):
        to, cited = krow(n)
        for rank, (j, sc) in enumerate(pairs(to["e"], a.top)):
            rows.append(["KCI→글", label("k", n), rank + 1, label("e", j), sc, "인용 확인" if rank in cited["e"] else ""])
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, "표본_현장비평_학술.csv"), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f); w.writerow(["방향", "기준 글·논문", "순위", "추천된 글·논문", "점수(0~999)", "인용 관계", "판정(○△×)", "메모"])
        for r in rows: w.writerow(r + ["", ""])
    # HTML
    h = ["<!doctype html><meta charset='utf-8'><title>추천 표본</title><style>body{font:15px/1.6 'Malgun Gothic',sans-serif;max-width:1100px;margin:24px auto;padding:0 16px;color:#222}"
         "h2{margin-top:36px}table{border-collapse:collapse;width:100%;margin:8px 0 22px}td,th{border:1px solid #ccc;padding:6px 9px;vertical-align:top;text-align:left}"
         "th{background:#f3f3f0}.q{background:#fafaf6;font-weight:600}.s{color:#777;white-space:nowrap}.c{color:#a33;font-weight:600}</style>",
         "<h1>현장비평 글 ↔ 학술 논문 추천 표본</h1><p>점수는 0~999(합성 점수 × 250). 「인용 확인」은 참고문헌에서 실제 인용이 확인된 쌍.</p>"]
    cur = None; sect = None
    for r in rows:
        if r[0] != sect:
            if sect: h.append("</table>")
            sect = r[0]; cur = None; h.append(f"<h2>{html.escape(sect)}</h2><table><tr><th>순위</th><th>추천</th><th>점수</th></tr>")
        if r[1] != cur:
            cur = r[1]; h.append(f"<tr><td class='q' colspan='3'>{html.escape(cur)}</td></tr>")
        h.append(f"<tr><td>{r[2]}</td><td>{html.escape(r[3])}{' <span class=c>· 인용 확인</span>' if r[5] else ''}</td><td class='s'>{r[4]}</td></tr>")
    h.append("</table>")
    open(os.path.join(a.out, "표본_현장비평_학술.html"), "w", encoding="utf-8").write("\n".join(h))
    # 대리 지표: 다룬 작가 이름이 추천 논문 제목에 있는 비율
    stats = {}
    for d, title_of, universe in (("k", lambda j: km[idx["k"][j]]["title"], [km[i]["title"] for i in idx["k"]]),
                                  ("t", lambda j: tm[idx["t"][j]]["title"], [tm[idx["t"][n]]["title"] for n in tcorp])):
        hit = tot = 0; base = []; cache = {}
        for n, e in enumerate(essays):
            names = [people.get(p, "") for p in e["subjects"]]; names = [x for x in names if len(x) >= 3]
            if not names: continue
            got = [title_of(j) for j, _ in pairs(NB["e"]["to"][d][n], a.top)]
            hit += sum(any(x in t for x in names) for t in got); tot += len(got)
            for x in names:
                if x not in cache: cache[x] = sum(x in t for t in universe) / len(universe)
            base.append(min(1.0, sum(cache[x] for x in names)))
        stats["글→" + ("KCI" if d == "k" else "박사논문")] = {"다룬 작가(3자 이상)가 있는 글": len(base), "추천 상위 %d 제목에 그 작가 이름" % a.top: round(hit / max(tot, 1), 4),
                                                         "무작위 기대값": round(sum(base) / max(len(base), 1), 4)}
    json.dump(stats, open(os.path.join(a.out, "sample_stats.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(stats, ensure_ascii=False, indent=1)); print("rows", len(rows))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
