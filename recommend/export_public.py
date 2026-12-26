# -*- coding: utf-8 -*-
"""추천 시안 6단계 — 이웃 목록을 공개용 꼴로 저장소에 내보낸다 (2026-12-05 연구자 결정 「이웃목록 공개」).

build_neighbors.py 가 저장소 밖에 만든 neighbors/ 를 읽어 site/data/recommend/ 에 쓴다.
  index.json   설명·계산 방법 요약·세 갈래의 id 번호표(e 현장비평 글, t 박사논문, k KCI 논문)
  e.json       현장비평 글마다 갈래별 이웃  {"to": {"e": [[번호, 점수, 번호, 점수, …], …], "t": […], "k": […]}}
  t.json       박사논문마다 갈래별 이웃
  k/NN.json    KCI 논문마다 갈래별 이웃 — 번호를 64로 나눈 나머지 NN 조각, 조각 안에서는 번호순

싣는 것은 id 와 점수(0~999 정수), 그리고 「인용 확인」 표시(cited)다. 초록·본문·벡터는 없다.
cited (2026-12-05 연구자 결정 「인용 확인 표시도 공개」) = 이웃 가운데 참고문헌에서 두 글 사이의 인용이 확인된 것의 자리(0부터).
박사논문 참고문헌(OCR, 검수 전)과 KCI 참고문헌을 자동으로 대조한 것이라 빠지거나 잘못 이어진 것이 있을 수 있다.

화면용 묶음(2026-12-05 연구자 결정 「화면에도 붙여줘」) — 글 화면·박사논문 화면이 작은 파일 하나만 받도록 표시용 서지를 함께 넣는다.
  view/e/NN.json  현장비평 글 id → {"e": [[id, 점수, 제목, 필자, 연도, 지면]…], "t": [[id, 점수, 제목, 저자, 연도, 대학]…], "k": [[KCI id, 점수, 제목, 저자, 학술지, 연도]…]}
  view/t/NN.json  박사논문 id → 같은 꼴
  NN = shard(id) — kc-recommend.js 의 같은 함수와 맞아야 한다. 갈래마다 점수 --min-score 이상이거나 인용이 확인된 이웃 가운데 상위 --top 편만 싣는다.
  인용이 확인된 줄은 끝에 1 이 하나 더 붙는다.
  KCI 서지(제목·저자·학술지·연도)는 site/data/kci-citations-public.json 에 이미 공개된 것이다.

맞춤 모델(2026-12-27) — build_neighbors.py --dense-dir 로 만든 이웃 목록이면 index.json 의 dense(모델 설명·쓴 방향)를 읽어
  method 에 사실대로 적는다. 그 모델은 점수 눈금이 조금 높으므로 화면 문턱을 방향마다 따로 준다(--min-score-by).
  값은 recommend/custom/compare_neighbors.py 가 「화면에 보이는 편수가 bge-m3 판과 같아지는 문턱」으로 계산해 준다.

실행: python -X utf8 recommend/export_public.py --neighbors <결과 폴더>/neighbors --as-of 2026-12-05 [--top 5 --min-score 100 --min-score-by et=114,ek=112,te=117,tt=118,tk=116]
"""
import argparse, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT = os.path.join(REPO, "site", "data", "recommend")
NS = 64


def shard(i):
    """id → 0~63. kc-recommend.js 의 shard() 와 같아야 한다."""
    h = 0
    for ch in i: h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % NS


def view(J, idx, top, min_of):
    R = lambda p: json.load(open(os.path.join(REPO, p), encoding="utf-8"))
    em = {e["id"]: e for e in R("site/data/v2/essays.json")}
    tm = {t["id"]: t for t in R("site/data/research-public.json")["theses"]}
    km = R("site/data/kci-citations-public.json")["articles"]
    def show(d, n):
        i = idx[d][n]
        if d == "e":
            e = em[i]; return [e["title"], e["critic_name"], str(e["year"]), e["coll_name"] if e["coll"] in ("mhs", "cb") else e["venue"]]
        if d == "t":
            t = tm[i]; return [t["title"], t.get("author") or "", str(t.get("year") or ""), t.get("university") or ""]
        k = km[i]; return [k["title"], k["authors"], k["journal"], str(k["year"])]
    total = 0; shown = {}
    for s in "et":
        src = J(s + ".json"); to, cited = src["to"], src["cited"]
        shards = [dict() for _ in range(NS)]; shown[s] = {d: 0 for d in "etk"}; items = 0; ncited = 0
        for n, i in enumerate(idx[s]):
            entry = {}
            for d in "etk":
                r = to[d][n]
                c = set(cited[d][n])
                rows = [[idx[d][r[k]], r[k + 1]] + show(d, r[k]) + ([1] if k // 2 in c else [])
                        for k in range(0, len(r), 2) if r[k + 1] >= min_of(s + d) or k // 2 in c][:top]
                ncited += sum(len(x) == 7 for x in rows)
                if rows: entry[d] = rows; shown[s][d] += 1
            if entry: shards[shard(i)][i] = entry; items += 1
        for sh, obj in enumerate(shards):
            total += dump(os.path.join(OUT, "view", s, f"{sh:02d}.json"), obj)
        shown[s]["items"] = items; shown[s]["cited"] = ncited
    return total, shown


def rows_ok(rows, n_target, n_each):
    for r in rows:
        assert len(r) == 2 * n_each and all(type(x) is int for x in r), "이웃 줄은 정수(번호, 점수)만"
        assert all(0 <= r[i] < n_target and 0 <= r[i + 1] <= 999 for i in range(0, len(r), 2))


def cited_ok(cited, n_each):
    for c in cited:
        assert all(type(x) is int and 0 <= x < n_each for x in c) and c == sorted(set(c)), "cited 는 이웃 자리 번호(오름차순)"


def dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    return os.path.getsize(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--neighbors", required=True); ap.add_argument("--as-of", required=True, help="기준일 YYYY-MM-DD")
    ap.add_argument("--top", type=int, default=5, help="화면용 묶음에 실을 갈래별 편수")
    ap.add_argument("--min-score", type=int, default=100, help="화면용 묶음에 실을 최소 점수(0~999)")
    ap.add_argument("--min-score-by", help="방향별 최소 점수 — 질의 갈래+이웃 갈래=점수, 쉼표로(예: et=114,ek=112). 적지 않은 방향은 --min-score")
    a = ap.parse_args()
    J = lambda *p: json.load(open(os.path.join(a.neighbors, *p), encoding="utf-8"))
    idx = J("index.json"); n = {s: len(idx[s]) for s in "etk"}; each = idx["n"]
    total = 0
    for s in "et":
        src = J(s + ".json"); to, cited = src["to"], src["cited"]
        for d in "etk":
            assert len(to[d]) == n[s] == len(cited[d]); rows_ok(to[d], n[d], each); cited_ok(cited[d], each)
        total += dump(os.path.join(OUT, s + ".json"), {"to": to, "cited": cited})
    for sh in range(NS):
        src = J("k", f"{sh:02d}.json"); to, cited = src["to"], src["cited"]
        want = len(range(sh, n["k"], NS))
        for d in "etk":
            assert len(to[d]) == want == len(cited[d]); rows_ok(to[d], n[d], each); cited_ok(cited[d], each)
        total += dump(os.path.join(OUT, "k", f"{sh:02d}.json"), {"to": to, "cited": cited})
    dense = idx.get("dense") or None                       # build_neighbors.py --dense-dir 로 만든 목록이면 {"name", "pairs"}
    dpairs = sorted(dense["pairs"]) if dense else []
    by_pair = {kv.split("=")[0]: int(kv.split("=")[1]) for kv in a.min_score_by.split(",")} if a.min_score_by else {}
    assert all(p[0] in "et" and p[1] in "etk" and len(p) == 2 and 0 <= v <= 999 for p, v in by_pair.items()), by_pair
    vbytes, shown = view(J, idx, a.top, lambda pair: by_pair.get(pair, a.min_score))
    total += vbytes
    head = {
        "version": 1, "as_of": a.as_of, "status": "시안",
        "what": "현장비평 글·박사논문·KCI 논문마다 세 갈래 각각에서 가까운 글·논문 상위 %d편. 번호·점수와 「인용 확인」 표시를 싣는다." % each,
        "types": {"e": "현장비평 글 (site/data/v2/essays.json 의 id)", "t": "박사논문 (site/data/research-public.json 의 id = RISS 제어번호)",
                  "k": "KCI 논문 (site/data/kci-citations-public.json 의 논문 id)"},
        "cited": "cited.<갈래>[줄] = 그 줄의 이웃 가운데 참고문헌에서 인용이 확인된 것의 자리(0부터). 글↔논문은 「논문이 그 글을 인용」, 박사논문→KCI 는 「박사논문이 그 논문을 인용」, "
                 "같은 갈래끼리(박사논문↔박사논문, KCI↔KCI)는 어느 한쪽이 다른 쪽을 인용. 자동 대조(검수 전)이며, 표시가 없다고 인용하지 않은 것은 아니다.",
        "files": {"e.json": "글마다 to.e · to.t · to.k 와 cited", "t.json": "박사논문마다 to.e · to.t · to.k 와 cited",
                  "k/NN.json": "KCI 논문 — 번호를 %d로 나눈 나머지가 NN 인 논문, 번호순(줄 번호 = 번호 // %d)" % (NS, NS)},
        "row": "[번호, 점수, 번호, 점수, …] — 번호는 아래 e·t·k 목록에서의 자리(0부터), 점수는 0~999(합성 점수 × 250), 높은 순",
        "method": {
            "model": ("bge-m3 (1024차원), 유형별 평균을 뺀 뒤 길이 1" if not dense else
                      "방향마다 다르다 — dense.pairs 에 적은 방향은 %s(1024차원), 그 밖의 방향은 bge-m3. 모두 유형별 평균을 뺀 뒤 길이 1" % dense["name"]),
            **({"dense": {"name": dense["name"], "pairs": dpairs,
                          "pairs_note": "방향 = 질의 갈래 + 이웃 갈래(e 현장비평 글, t 박사논문, k KCI 논문). 예: ke = KCI 논문의 이웃 가운데 현장비평 글",
                          "base": "bge-m3", "training": "KCI 논문끼리의 인용 쌍(인용하는 논문의 제목+초록 ↔ 인용된 논문의 제목+초록)으로 대조 학습. 박사논문·현장비평 글·지도교수 관계는 학습에 쓰지 않았다.",
                          "weights_public": False,
                          "why": "끝까지 학습에 쓰지 않은 질의로 견줬을 때 이 방향들에서 인용된 글을 더 잘 찾았다. 글 → 글은 견줄 정답이 없어 bge-m3 그대로 둔다."}} if dense else {}),
            "vectors": {"e": "제목·필자·지면·개념어·인물·공개 요지·해제", "t": "제목+공개 태그와 본문 조각 평균의 합(본문은 싣지 않는다)", "k": "제목+초록(초록은 싣지 않는다)"},
            "score": "뜻(코사인) + a·낱말(글자 2-gram TF-IDF) + t·공유 인물·개념어 + b·인용 근접",
            "weights": {"k↔k": [2.0, 0.3, 1.0], "t↔k·t↔t": [0.5, 0.2, 0.5], "e↔e·t·k": [1.5, 0.2, 0.0]},
            "notes": ["갈래별로 따로 뽑는다.", "본문 색인이 없는 박사논문은 이웃을 받기만 하고 다른 항목의 이웃으로는 나오지 않는다.",
                      "점수가 낮은 이웃은 관련이 약하다. 보여 줄 문턱은 정해지지 않았다."] +
                     (["모델이 다른 방향끼리는 점수 눈금이 조금 다르다(맞춤 모델 쪽이 높다). 방향이 다른 점수를 서로 견주지 말 것."] if dense else [])},
        "view": {"what": "화면용 묶음 view/e/NN.json · view/t/NN.json — 글·박사논문 id 마다 갈래별 상위 이웃과 표시용 서지",
                 "top": a.top, "min_score": a.min_score,
                 **({"min_score_by_pair": by_pair, "min_score_note": "방향(질의 갈래+이웃 갈래)마다 따로 둔 문턱. 맞춤 모델로 계산한 방향은 점수 눈금이 높아, 화면에 보이는 편수가 bge-m3 로 계산했을 때와 같아지는 값으로 잡았다(잠정값)."} if by_pair else {}),
                 "shards": NS, "shard": "h = (h*31 + 글자 코드) mod 2^32 를 id 글자마다, 끝에 mod 64",
                 "row": {"e": "[id, 점수, 제목, 필자, 연도, 지면]", "t": "[id, 점수, 제목, 저자, 연도, 대학]", "k": "[KCI id, 점수, 제목, 저자, 학술지, 연도]",
                         "cited": "인용이 확인된 줄은 끝에 1 이 붙는다(문턱에 못 미쳐도 싣는다)"},
                 "shown": shown},
        "n": each, "counts": n, "e": idx["e"], "t": idx["t"], "k": idx["k"]}
    total += dump(os.path.join(OUT, "index.json"), head)
    # 내보낸 것에 금지된 것이 없는지
    for root, _, files in os.walk(OUT):
        for f in files:
            t = open(os.path.join(root, f), encoding="utf-8").read()
            assert "abstract_" not in t and ":\\" not in t, f
    print("화면용 묶음", json.dumps(shown, ensure_ascii=False), f"{vbytes / 1e6:.1f}MB")
    print(f"{OUT}: 글 {n['e']} · 박사논문 {n['t']} · KCI {n['k']} · 항목마다 갈래별 {each}편 · 합계 {total / 1e6:.1f}MB")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
