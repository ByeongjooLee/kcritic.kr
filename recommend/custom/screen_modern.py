# -*- coding: utf-8 -*-
"""KCI 「현대문학 포함·후보」 묶음에서 한국 근현대문학 연구가 아닌 논문을 가려낸다.

묶음의 4분의 3은 「초록에 온톨로지 인물·개념어가 있으면 포함」 규칙으로 들어왔는데, 「이상」「장르」「텍스트」 같은 흔한 낱말이
고전문학·한문학·어학 논문을 끌어들였다(연구자 판정 메모에서 확인). 선별 규칙을 고치기 전에, 추천 평가를 걸러진 묶음에서 다시 재기 위한 판별기다.

  sample → 묶음에서 무작위로 뽑은 논문의 「학술지 · 제목 · 저자 키워드」를 표지 달 묶음(label_in_NN.json)으로 쓴다. 초록은 넣지 않는다.
           표지는 스크립트 밖에서 단다(이번에는 AI 보조 작업이 label_out_NN.json 을 썼다). 여섯 갈래 — LABELS 참조. 기준은 「연구 대상이 무엇인가」.
  fit    → 표지를 모아 초록 임베딩(bge-m3) + 제목·키워드 글자 2~3-gram 위에 로지스틱 회귀를 배우고, 표지의 5분의 1을 떼어 정확도를 잰 뒤
           전체 묶음에 매긴다. 표지를 단 논문은 그 표지를 그대로 쓴다.

학술지 이름만으로 만든 약한 표지(현대문학 전문지 대 고전·어학 전문지)로 배우는 방식은 먼저 해 봤으나, 교육·문화·비교문학 논문을 지나치게 많이 뺐다
(뺀 논문의 62%만 맞음). 그래서 표본에 직접 표지를 다는 쪽으로 바꿨다.

출력(--out, 저장소 밖): modern_mask.npy(「현대」로 매긴 논문 True, KCI 순서) · class.npy(갈래 번호) · screen_modern.json(개수·정확도).
실행: python -X utf8 recommend/custom/screen_modern.py sample --priv … --kci-base … --thesis-docvec … --work <작업 폴더> [--n 3000]
      python -X utf8 recommend/custom/screen_modern.py fit --priv … --kci-base … --thesis-docvec … --work <작업 폴더> --out <비공개 폴더>
"""
import argparse, collections, csv, glob, json, math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

LABELS = ["현대", "고전", "어학", "교육일반", "외국", "기타"]
GUIDE = """# 논문 갈래 표지 지침

한국어문학 분야 학술 논문을 **연구 대상**에 따라 여섯 갈래 가운데 하나로 나눈다. 입력은 논문마다 `code` · `journal`(학술지) · `title` · `keywords`(없을 수 있다)뿐이다.

- **현대** — 연구 대상이 한국 근현대(개화기·1890년대 이후)의 문학·비평·문학사·매체·대중문화. 근현대 작가·작품·잡지·신문·영화·드라마·웹소설, 북한 문학, 재외 한인 문학, 번역된 근대문학, 근대 전환기의 신소설·창가·애국계몽기 시가를 포함한다. 교육 논문이라도 가르치는 대상이 근현대 작가·작품이면 여기.
- **고전** — 연구 대상이 고전문학·한문학·구비문학·민속(대체로 19세기 말 이전의 작품과 작가: 한시·시조·가사·고소설·판소리·설화·무가·실학자의 글 등). 고전 작품의 현대적 변용·교육·콘텐츠화를 다뤄도 중심 대상이 고전 작품이면 여기.
- **어학** — 언어 자체가 대상(국어학·문법·음운·어휘·방언·국어사·사전·외국어로서의 한국어의 언어 항목 등).
- **교육일반** — 특정 문학 작품·작가가 아니라 교육 방법·교육과정·독서·작문·화법·문학치료 일반이 대상.
- **외국** — 외국 문학·외국 작가·외국 문화가 대상이고 한국문학이 중심이 아닌 것. 한국문학과 외국문학의 비교가 중심이면 한국 쪽 시대에 따라 현대 또는 고전.
- **기타** — 위 어디에도 넣기 어려운 것(역사·철학·종교·예술 일반 등).

판단이 갈리면: 대상 작품·작가의 시대를 먼저 본다. 근대와 고전에 걸친 통시적 연구는 무게가 실린 쪽으로. 제목만으로 알 수 없으면 학술지 성격을 참고한다.

출력: `{"<code>": "<갈래>", ...}` 꼴의 JSON 객체 하나. 갈래는 위 여섯 낱말 가운데 하나를 그대로 쓴다.
"""


def load(a):
    import base as B
    C = B.C; D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    csv.field_size_limit(10 ** 9); src = {}
    with open(os.path.join(a.kci_base, "참고문헌_API", "source_articles.csv"), encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["kci_id"] in D.k_pos: src[r["kci_id"]] = (r["journal"], r["selection"], r["selection_before_ontology"] or "-")
    return C, D, src


def sample(a):
    import make_judge_sheet as MJ
    C, D, src = load(a); rng = np.random.default_rng(20261207)
    pick = rng.choice(len(D.k_ids), size=a.n, replace=False); nb = math.ceil(a.n / a.batch)
    os.makedirs(a.work, exist_ok=True); key = {}
    for b in range(nb):
        rows = []
        for j, i in enumerate(pick[b * a.batch:(b + 1) * a.batch]):
            aid = D.k_ids[int(i)]; code = f"L{b * a.batch + j + 1:04d}"; key[code] = aid
            rows.append({"code": code, "journal": src[aid][0], "title": C.clean(D.k_meta[aid]["title"]), "keywords": MJ.raw_keywords(a.kci_base, aid)[:8]})
        json.dump(rows, open(os.path.join(a.work, f"label_in_{b + 1:02d}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    json.dump(key, open(os.path.join(a.work, "label_key.json"), "w", encoding="utf-8"))
    open(os.path.join(a.work, "label_guide.md"), "w", encoding="utf-8").write(GUIDE)
    print("표본", a.n, "편 · 묶음", nb, "개")


def fit(a):
    import scipy.sparse as sp
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    import probe_keywords as PK
    C, D, src = load(a); n = len(D.k_ids)
    key = json.load(open(os.path.join(a.work, "label_key.json"), encoding="utf-8")); lab = {}; bad = 0
    for f in sorted(glob.glob(os.path.join(a.work, "label_out_*.json"))):
        for c, v in json.load(open(f, encoding="utf-8")).items():
            if c in key and v in LABELS: lab[D.k_pos[key[c]]] = LABELS.index(v)
            else: bad += 1
    li = np.array(sorted(lab)); ly = np.array([lab[i] for i in li])
    krows, _ = PK.keywords(D, a.kci_base)
    text = [C.clean(D.k_meta[k]["title"]) + " " + " ".join(sorted(krows[i])) for i, k in enumerate(D.k_ids)]
    T = TfidfVectorizer(analyzer="char", ngram_range=(2, 3), sublinear_tf=True, min_df=3, max_df=0.3, dtype=np.float32).fit_transform(text)
    X = sp.hstack([sp.csr_matrix(C.center(D.K["abs"])), T * a.lex]).tocsr()
    rng = np.random.default_rng(0); perm = rng.permutation(len(li)); cut = len(li) // 5; te, tr = perm[:cut], perm[cut:]
    clf = LogisticRegression(C=a.C, max_iter=3000).fit(X[li[tr]], ly[tr]); pr = clf.predict(X[li[te]]); yt = ly[te]
    conf = {LABELS[t]: {LABELS[p]: int(((yt == t) & (pr == p)).sum()) for p in range(len(LABELS)) if ((yt == t) & (pr == p)).sum()} for t in range(len(LABELS)) if (yt == t).sum()}
    m, pm = yt == 0, pr == 0
    held = {"떼어 둔 표본": int(len(te)), "갈래 정확도": round(float((pr == yt).mean()), 3),
            "「현대」로 매긴 것 가운데 실제 현대": f"{int((m & pm).sum())} / {int(pm.sum())}", "실제 현대 가운데 「현대」로 매긴 것": f"{int((m & pm).sum())} / {int(m.sum())}",
            "실제 갈래 → 매긴 갈래": conf}
    clf = LogisticRegression(C=a.C, max_iter=3000).fit(X[li], ly); cls = clf.predict(X); cls[li] = ly
    path = collections.defaultdict(lambda: collections.Counter())
    for i, k in enumerate(D.k_ids): path[f"{src[k][1]} ← {src[k][2]}"][LABELS[cls[i]]] += 1
    res = {"전체": n, "표지 단 표본": int(len(li)), "버린 표지": bad, "표본의 갈래": {LABELS[c]: int((ly == c).sum()) for c in range(len(LABELS))},
           "표본의 선별 경위별 현대 비율": {}, "떼어 둔 표본으로 잰 정확도": held, "전체에 매긴 갈래": {LABELS[c]: int((cls == c).sum()) for c in range(len(LABELS))},
           "선별 경위별": {k: dict(v) for k, v in sorted(path.items(), key=lambda x: -sum(x[1].values()))}}
    sp_path = collections.defaultdict(lambda: [0, 0])
    for i, y in zip(li, ly): k = D.k_ids[i]; p = f"{src[k][1]} ← {src[k][2]}"; sp_path[p][0] += 1; sp_path[p][1] += int(y == 0)
    res["표본의 선별 경위별 현대 비율"] = {k: f"{v[1]} / {v[0]}" for k, v in sorted(sp_path.items(), key=lambda x: -x[1][0])}
    os.makedirs(a.out, exist_ok=True)
    np.save(os.path.join(a.out, "modern_mask.npy"), cls == 0); np.save(os.path.join(a.out, "class.npy"), cls.astype(np.int8))
    json.dump(res, open(os.path.join(a.out, "screen_modern.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(); ap.add_argument("cmd", choices=["sample", "fit"])
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--work", required=True); ap.add_argument("--out"); ap.add_argument("--n", type=int, default=3000); ap.add_argument("--batch", type=int, default=500)
    ap.add_argument("--lex", type=float, default=1.0); ap.add_argument("--C", type=float, default=10.0)
    a = ap.parse_args()
    {"sample": sample, "fit": fit}[a.cmd](a)
