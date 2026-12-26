# -*- coding: utf-8 -*-
"""KCI 논문이 현대문학 논문인지 가려내는 표 — 저자 이름 일치에만 쓴다 (2026-12-05).

통합검색에서 저자 이름으로 찾으면 같은 이름의 다른 분야 연구자(국어학·고전문학·한문학·국어교육 …)의 논문이 함께 나왔다.
수집 목록(현대문학 포함·후보 42,575편)에는 그런 논문이 많이 섞여 있고, 공개 서지의 선별 표시(selection)로는 갈리지 않는다.
그래서 제목+초록 벡터(bge-m3)로 「현대문학 / 그 밖」을 가르는 로지스틱 회귀를 만들어, 그 밖으로 판정된 논문의 id 목록을
저장소의 `kci_offfield.json` 으로 낸다. `build_kci_search.py` 는 이 목록의 논문을 **저자 이름 열쇠에만** 넣지 않는다
(제목 낱말·뜻 검색에는 그대로 남는다 — 그쪽은 질문의 주제와 맞아야 찾히므로 따로 거를 까닭이 없다).

학습 표지(학술지 이름으로만 정한다):
  현대문학  = 선별 표시가 「전문지기준포함」인 논문 + 이름에 현대문학·현대소설·현대시·근대문학·상허·구보·춘원이 든 학술지
  그 밖     = 이름에 한문·漢文·한시·시조·시가·판소리·고전·고소설·구비·구결·국어학·국어사·방언·어학·문법·한국어·국어교육·작문·독서·한자가 든 학술지
  나머지 학술지(종합지)는 표지 없이 판정만 받는다.

  py -X utf8 recommend/kci_field.py --private <추천_시안/private> [--threshold 0.5]

출력 `kci_offfield.json`: {made, model, threshold, counts, ids: [그 밖으로 판정된 KCI id …]} — 벡터·초록·점수는 싣지 않는다.
결정적이다(같은 벡터면 같은 목록). sklearn·numpy 필요.
"""
import argparse, json, re, sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

ROOT = Path(__file__).resolve().parent.parent
POS = re.compile(r"현대문학|현대소설|현대시|근대문학|상허|구보|춘원")
NEG = re.compile(r"한문|漢文|한시|시조|시가|판소리|고전|古典|고소설|구비|구결|국어학|국어사|방언|어학|문법|한국어|국어교육|작문|독서|한자|漢字")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--private", required=True)
    ap.add_argument("--threshold", type=float, default=0.3, help="이 값보다 낮으면 그 밖 — 잘못 빼는 일을 줄이려고 0.5 보다 낮게 둔다")
    ap.add_argument("--show", default="", help="확인용: 제목에 이 글자(|로 나눔)가 든 논문의 판정을 찍는다")
    a = ap.parse_args()
    arts = json.loads((ROOT / "site/data/kci-citations-public.json").read_text(encoding="utf-8"))["articles"]
    ids = json.loads((Path(a.private) / "kci_ids.json").read_text(encoding="utf-8"))["ids"]
    X = np.load(Path(a.private) / "kci_abs.f16.npy").astype(np.float32)
    assert X.shape[0] == len(ids) and set(ids) == set(arts)
    X /= np.maximum(np.linalg.norm(X, axis=1, keepdims=True), 1e-9)
    journal = np.array([arts[i]["journal"] or "" for i in ids])
    core = np.array([arts[i]["selection"] == "전문지기준포함" for i in ids])
    pos = core | np.array([bool(POS.search(j)) for j in journal])
    neg = np.array([bool(NEG.search(j)) for j in journal]) & ~pos
    lab = pos | neg
    y = pos[lab].astype(int)
    print(f"표지: 현대문학 {int(pos.sum()):,} · 그 밖 {int(neg.sum()):,} · 표지 없음 {int((~lab).sum()):,}")

    # 학술지를 통째로 떼어 놓고 맞히는지(학술지 말투를 외운 것이 아닌지) 본다
    groups = journal[lab]
    hit = np.zeros(len(y), dtype=bool)
    for tr, te in GroupKFold(n_splits=5).split(X[lab], y, groups):
        m = LogisticRegression(C=4.0, max_iter=2000).fit(X[lab][tr], y[tr])
        hit[te] = m.predict(X[lab][te]) == y[te]
    print(f"학술지 단위 교차검증 정확도 {hit.mean():.3f} (현대문학 {hit[y == 1].mean():.3f} · 그 밖 {hit[y == 0].mean():.3f})")

    model = LogisticRegression(C=4.0, max_iter=2000).fit(X[lab], y)
    p = model.predict_proba(X)[:, 1]
    off = p < a.threshold
    print(f"그 밖 판정 {int(off.sum()):,}편 / {len(ids):,} (문턱 {a.threshold}) · 전문지기준포함 가운데 {int((off & core).sum())}편 · 표지 없는 논문 가운데 {int((off & ~lab).sum()):,}편")
    for pat in [x for x in a.show.split("|") if x]:
        for i, k in enumerate(ids):
            if pat in arts[k]["title"]:
                print(f"   {p[i]:.2f} {'그 밖' if off[i] else '현대문학'} | {journal[i][:12]} | {arts[k]['authors']} | {arts[k]['title'][:46]}")
    out = {
        "made": "recommend/kci_field.py",
        "what": "통합검색의 저자 이름 일치에서 뺄 논문 — 제목+초록 벡터로 현대문학이 아니라고 판정된 KCI 논문의 id. 벡터·초록·점수는 싣지 않는다.",
        "model": "bge-m3 제목+초록 벡터 위의 로지스틱 회귀(학술지 이름으로 정한 표지로 학습)",
        "threshold": a.threshold,
        "counts": {"all": len(ids), "off_field": int(off.sum()), "labelled_modern": int(pos.sum()), "labelled_other": int(neg.sum())},
        "cv_accuracy_by_journal": round(float(hit.mean()), 3),
        "ids": sorted(k for k, o in zip(ids, off) if o),
    }
    (ROOT / "kci_offfield.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    print("쓴 파일: kci_offfield.json")


if __name__ == "__main__":
    sys.exit(main())
