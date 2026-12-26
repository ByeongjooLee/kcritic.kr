# -*- coding: utf-8 -*-
"""persons.json 에서 같은 사람이 두 줄로 올라 있는 것을 한 줄로 합친다 (2026-12-26).

    py -X utf8 merge_person_duplicates.py            # 무엇이 바뀌는지만 보인다
    py -X utf8 merge_person_duplicates.py --apply    # persons.json 을 고친다

- 합치는 방법은 build.py 가 이미 쓰는 것과 같다: 남길 줄의 "ids" 에 없앨 줄의 id 를 넣고
  없앨 줄을 지운다. 비평문 XML 은 고치지 않는다(빌드가 ids 로 정본을 찾고, 옛 프로필 주소는
  정본 화면으로 넘기는 리다이렉트가 된다).
- 남길 줄: 연결된 글이 더 많은 쪽 → 같으면 외부 전거가 붙은 쪽 → 그것도 같으면 온전한 이름 쪽.
- 외부 전거(wikidata·nlk·isni·viaf·en 등)는 남길 줄이 비어 있을 때만 옮긴다. 두 줄에 서로 다른
  값이 있으면 멈춘다. 새 전거는 넣지 않는다(옮기는 값은 2026-12-26 Wikidata·국중 전거로 다시 확인).
- 없앤 줄의 이름은 "variant_labels" 에 남긴다(검색·다음 등록 때 같은 사람임을 알 수 있게).
- 두 번 돌려도 결과가 같다. 다른 판의 persons.json(전거 보강이 더 된 것)에 돌려도 된다.

근거는 MERGES 의 마지막 칸. 후보 23쌍 가운데 2쌍은 다른 사람이라 합치지 않았다(NOT_SAME).
"""
import json
import sys
from pathlib import Path

PERSONS = Path(__file__).resolve().parent / "persons.json"
AUTH = ("wikidata", "encykorea", "encykorea_work", "naver_munhak", "nlk", "isni", "viaf", "en")
DATE = "2026-12-26"

# (없앨 id, 남길 id, 남길 줄의 표시 이름, 근거)
MERGES = [
    ("p-ryu-sihwa", "p-an-jaechan", "류시화",
     "안재찬은 류시화의 본명. 남길 줄의 Wikidata Q12594294 한글 표제가 '류시화'"),
    ("p-yun-sanggyu", "p-yun-humyeong", "윤후명",
     "윤상규는 윤후명의 본명(시인으로 활동하던 때의 이름). 김현의 1969–1980 글에서 70년대 시인으로 나옴"),
    ("p-yi-ryung", "p-yi-sanha", "이산하",
     "이륭은 이산하가 1980년대에 쓴 필명. 김현 1984 글에서 이성복·박남철과 나란히 젊은 시인으로 나옴"),
    ("p-han-hyeonggu", "p-han-gi", "한기",
     "평론가 한기의 본명. 국중 전거 KAC201602306 이 두 이름(한기·한형구, 1959년생 문학평론가)을 한 사람으로 적음"),
    ("p-haewol", "p-choe-sihyeong", "최시형",
     "해월은 최시형의 호. 김우창 「금강」론에서 최제우·전봉준과 나란히 나옴. Wikidata Q11274270·국중 KAC201623942 가 최시형(1827–1898)"),
    ("p-cho-hyejeong", "p-jo-hanhyejeong", "조한혜정",
     "두 성을 쓰기 전 이름. 『탈식민지 시대 지식인의 글읽기와 삶읽기』의 저자로 인용됨"),
    ("p-i-ihyojae", "p-i-hyojae", "이효재",
     "같은 사회학자(1924–2020)의 두 이름. Wikidata Q12613269 한글 표제가 '이효재'"),
    ("p-hu-kuyama", "p-fukuyama", "프랜시스 후쿠야마",
     "성만 적힌 줄. 해제의 인물 설명이 '역사의 종말론'"),
    ("p-teu-reompeu", "p-doneoldeu-teureompeu", "도널드 트럼프",
     "성만 적힌 줄. 해제의 인물 설명이 미국우선주의·반이민 행정명령 등"),
    ("p-charlesfourier", "p-fourier", "샤를 푸리에",
     "성만 적힌 줄. 김우창 「자유의 논리」의 '푸리에(Fourier)식 유토피아 사회'. Wikidata Q181707 한글 표제가 '샤를 푸리에'"),
    ("p-peu-roseuteu", "p-frost", "로버트 프로스트",
     "성만 적힌 줄. 해제의 인물 설명이 '「쓰러져 있다」의 시인'(프로스트의 시 Lodged)"),
    ("p-marshall-berman-2", "p-marshall-berman", "마샬 버먼",
     "음역 차이(마샬/마셜). 지금 이 id 를 쓰는 글은 없음"),
    ("p-maurichio-racharato", "p-m-lazzarato", "마우리치오 라자라토",
     "음역 차이. 두 줄 모두 해제의 인물 설명이 부채인간론"),
    ("p-jaereodeu-daiamondeu", "p-jared-m-diamond", "재레드 다이아몬드",
     "음역 차이(재레드/재러드). 『총, 균, 쇠』·『문명의 붕괴』 저자"),
    ("p-chameoseu-jonseun", "p-chalmeoseu-jonseun", "찰머스 존슨",
     "음역 차이(찰머스/차머스). 발전국가 연구·'역풍' 개념"),
    ("p-peurangko-mankujo", "p-franco-mancuso", "프랑코 만쿠소",
     "음역 차이. 베네치아대학 교수이자 『광장』 공저자"),
    ("p-hayasi-taiseukke", "p-hayasi-taiseuke", "하야시 타이스케",
     "음역 차이. 두 줄 모두 『조선사』 저자"),
    ("p-wattaya-risa", "p-wataya-risa", "와타야 리사",
     "음역 차이. 일본 소설가"),
    ("p-nakkagami-nori", "p-nakagami-nori", "나카가미 노리",
     "음역 차이. 일본 소설가"),
    ("p-gato-syuichi", "p-kato-shuichi", "가토 슈이치",
     "음역 차이. 원문에 加藤周一 병기"),
    ("p-bogdanov", "p-alreksandeureu-bogeudanopeu", "알렉산드르 보그다노프",
     "성만 적힌 줄. 김윤식 글의 '보그다노프의 프롤레트쿨트', 해제의 인물 설명이 『붉은 별』 저자"),
]

# 후보였으나 다른 사람이라 합치지 않은 것 — 다시 후보로 올리지 않게 적어 둔다.
NOT_SAME = [
    ("p-gilles-girard", "p-girard",
     "'지라르 외 저·윤학로 역 『연극이란 무엇인가』'의 지라르는 질 지라르. 르네 지라르가 아님"),
    ("p-krisna-murti", "p-jiddu-krishnamurti",
     "'크리스나 무르티'는 인도네시아 설치 작가. 사상가 J. 크리슈나무르티가 아님"),
]


def merge(persons):
    """persons(dict)를 제자리에서 고치고 한 일의 목록을 돌려준다."""
    log = []
    for dup, canon, label, why in MERGES:
        if canon not in persons:
            raise SystemExit(f"[멈춤] 남길 줄이 없음: {canon}")
        c = persons[canon]
        ids = list(c.get("ids") or [])
        if dup not in persons:
            if dup in ids:
                continue  # 이미 합쳐 있음
            raise SystemExit(f"[멈춤] 없앨 줄도 없고 ids 에도 없음: {dup}")
        d = persons[dup]
        if d.get("not_person") or c.get("not_person"):
            raise SystemExit(f"[멈춤] 사람이 아닌 항목: {dup} / {canon}")
        moved = []
        for f in AUTH:
            dv, cv = d.get(f), c.get(f)
            if dv and cv and dv != cv:
                raise SystemExit(f"[멈춤] 두 줄의 {f} 가 다름: {dup}={dv} / {canon}={cv}")
            if dv and not cv:
                c[f] = dv
                moved.append(f)
        for x in [dup] + list(d.get("ids") or []):
            if x not in ids and x != canon:
                ids.append(x)
        c["ids"] = ids
        variants = list(c.get("variant_labels") or [])
        for nm in [c.get("label"), d.get("label")] + list(d.get("variant_labels") or []):
            if nm and nm != label and nm not in variants:
                variants.append(nm)
        old_label = c.get("label")
        c["label"] = label
        if variants:
            c["variant_labels"] = variants
        note = (f"같은 사람 두 줄을 합침({DATE}): {dup}({d.get('label')}) → 이 줄. 근거: {why}."
                + (f" 옮긴 전거: {', '.join(moved)}." if moved else "")
                + (f" 표시 이름 {old_label} → {label}." if old_label != label else ""))
        c["_memo"] = (c.get("_memo") + " " if c.get("_memo") else "") + note
        del persons[dup]
        log.append((dup, d.get("label"), canon, old_label, label, moved))
    return log


def main():
    persons = json.loads(PERSONS.read_text(encoding="utf-8"))
    before = len(persons)
    log = merge(persons)
    for dup, dl, canon, ol, label, moved in log:
        print(f"  {dup}({dl}) → {canon}({ol}{' → ' + label if ol != label else ''})"
              + (f"  전거 옮김: {','.join(moved)}" if moved else ""))
    print(f"합친 쌍 {len(log)} · 인물 {before} → {len(persons)}")
    if "--apply" in sys.argv and log:
        with open(PERSONS, "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(persons, ensure_ascii=False, indent=2) + "\n")
        print("persons.json 고침")
    elif not log:
        print("바꿀 것 없음")
    else:
        print("(보기만 함 — 고치려면 --apply)")


if __name__ == "__main__":
    main()
