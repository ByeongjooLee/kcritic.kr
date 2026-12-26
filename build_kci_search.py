# -*- coding: utf-8 -*-
"""KCI 학술지 논문 찾기 — 공개 서지 묶음과 낱말 색인 (2026-12-05)

입력  site/data/kci-citations-public.json 의 articles (제목·저자·학술지·연도 — 이미 공개된 서지)
출력  site/data/kci/index.json           설명·규모·나눔 규칙
      site/data/kci/bib/NNN.json         논문 번호(= KCI id 를 정렬한 순서) 256편씩의 서지
                                         [id, 제목, 저자, 학술지, 연도(, 한자를 한글로 옮긴 제목)]
      site/data/kci/lex/NN.json          낱말 열쇠 → 논문 번호 목록 (FNV-1a % 256 으로 나눔)
                                         너무 흔한 열쇠(DF_CAP 편 초과)는 목록 대신 편수만 적는다

초록·본문·벡터는 쓰지 않고 싣지 않는다. 뜻으로 찾는 벡터(제목+초록)는 서버 색인(Vectorize) 안에만 둔다
(recommend/upload_kci_vectorize.py). 이 파일들은 Worker(worker/kci.mjs)가 낱말 일치 후보를 고르고
서지를 붙일 때 읽는다.

낱말 열쇠 규칙 — worker/kci.mjs 의 tokens()·keysOf() 와 같아야 한다(tests/kci-search.test.cjs 가 대조한다):
  · NFKC, 영문 소문자
  · 낱말 = 한글 연속 | 영문·숫자 연속 | 한자 연속, 2자 이상
  · 한글·한자 낱말은 앞 2·3·4자를 열쇠로(조사가 붙은 「김수영의」도 「김수영」으로 찾게)
  · 영문·숫자 낱말은 통째로(16자까지)
  · 제목은 한자를 한글로 옮긴 것(hanja_norm.h2k)도 함께 색인한다
  · 저자는 앞머리 열쇠를 만들지 않고 「@이름」 하나만 둔다(이름이 글자까지 같을 때만 찾는다)
  · kci_offfield.json(현대문학이 아니라고 판정된 논문, recommend/kci_field.py)에 든 논문은 저자 열쇠를 만들지 않는다
  · 「~낱말」: 1 = 사람 이름으로 쓰이는 낱말(모든 저자 이름 + 현장비평 people.json 의 인물 이름). 이름뿐인 질문을 가려낼 때 쓴다

실행: py -X utf8 build_kci_search.py   (표준 라이브러리 + hanja_norm, 결정적 — 두 번 돌려도 같다)
"""
import json, re, shutil, sys, unicodedata
from pathlib import Path

from hanja_norm import h2k

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "site" / "data" / "kci-citations-public.json"
OUT = ROOT / "site" / "data" / "kci"
BLOCK = 256          # 서지 묶음 하나의 논문 수
SHARDS = 256         # 낱말 색인 조각 수
DF_CAP = 500         # 이보다 많은 논문에 나오는 열쇠는 후보를 고르는 데 쓰지 않는다(뜻 검색이 맡는다)
AUTHOR_MARK = "@"    # 저자 이름 열쇠의 머리표 (worker/kci.mjs 와 같다)
NAME_MARK = "~"      # 「사람 이름으로 쓰이는 낱말」 표시의 머리표 — 값은 1, 논문 번호는 없다
PEOPLE = ROOT / "site" / "data" / "v2" / "people.json"   # 현장비평의 비평가·작가·이론가 이름(공개)
TOKEN = re.compile(r"[가-힣]+|[a-z0-9]+|[㐀-䶿一-鿿]+")


def norm(s):
    return unicodedata.normalize("NFKC", s or "").lower()


def clean(s):
    """보이지 않는 글자(연한 하이픈·폭 없는 공백·BOM)를 걷고 공백을 하나로"""
    return " ".join(re.sub(r"[\u00ad\u200b-\u200d]", "", (s or "").replace("\ufeff", " ")).split())


def tokens(s):
    return [t for t in TOKEN.findall(norm(s)) if len(t) >= 2]


def keys_of(tok):
    if re.match(r"[a-z0-9]", tok):
        return [tok[:16]]
    return [tok[:n] for n in range(2, min(len(tok), 4) + 1)]


def fnv(word):                      # worker/kci.mjs fnv() 와 같다 (UTF-16 코드 단위)
    h = 0x811C9DC5
    for ch in word:
        o = ord(ch)
        for unit in ([o] if o < 0x10000 else [0xD800 + ((o - 0x10000) >> 10), 0xDC00 + ((o - 0x10000) & 0x3FF)]):
            h ^= unit
            h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def dump(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")


def main():
    src = json.loads(SRC.read_text(encoding="utf-8"))
    # 현대문학이 아니라고 판정된 논문(recommend/kci_field.py) — 저자 이름 열쇠에만 넣지 않는다
    off_file = ROOT / "kci_offfield.json"
    off = set(json.loads(off_file.read_text(encoding="utf-8"))["ids"]) if off_file.exists() else set()
    arts = src["articles"]
    ids = sorted(arts)
    rows, postings = [], {}
    names = set()
    if PEOPLE.exists():
        for person in json.loads(PEOPLE.read_text(encoding="utf-8")):
            for tok in tokens(person.get("name") or ""):
                names.add(tok[:16])
    for n, kid in enumerate(ids):
        a = arts[kid]
        title = clean(a.get("title"))
        authors = clean(a.get("authors"))
        hangul = " ".join(h2k(unicodedata.normalize("NFKC", title)).split())
        row = [kid, title, authors, a.get("journal") or "", str(a.get("year") or "")]
        if norm(hangul) != norm(title):
            row.append(hangul)
        rows.append(row)
        seen = set()
        for text in (title, hangul):
            for tok in tokens(text):
                seen.update(keys_of(tok))
        for tok in tokens(authors):
            names.add(tok[:16])                # 분야와 상관없이 「이름으로 쓰이는 낱말」
            if kid not in off:                 # 저자는 이름 그대로만(앞머리 열쇠 없음) — 「김현」이 저자 「김현주」에 맞지 않게
                seen.add(AUTHOR_MARK + tok[:16])
        for k in seen:
            postings.setdefault(k, []).append(n)

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "bib").mkdir(parents=True)
    (OUT / "lex").mkdir()
    blocks = (len(rows) + BLOCK - 1) // BLOCK
    for b in range(blocks):
        dump(OUT / "bib" / f"{b:03d}.json", rows[b * BLOCK:(b + 1) * BLOCK])
    shards = [dict() for _ in range(SHARDS)]
    capped = 0
    for k in sorted(postings):
        docs = postings[k]
        if len(docs) > DF_CAP:
            shards[fnv(k) % SHARDS][k] = len(docs)
            capped += 1
        else:
            shards[fnv(k) % SHARDS][k] = docs
    for nm in sorted(names):
        shards[fnv(NAME_MARK + nm) % SHARDS][NAME_MARK + nm] = 1
    for i, sh in enumerate(shards):
        dump(OUT / "lex" / f"{i:02x}.json", dict(sorted(sh.items())))
    as_of = (src.get("coverage", {}).get("latest_retrieved_at") or "")[:10] or None
    dump(OUT / "index.json", {
        "version": 2,
        "as_of": as_of,
        "what": "KCI 등재 학술지의 현대문학 포함·후보 논문 공개 서지(제목·저자·학술지·연도)와 그 낱말 색인. 통합검색의 학술지 논문 칸이 쓴다.",
        "source": "site/data/kci-citations-public.json (KCI Open API 서지)",
        "not_included": "초록·본문·벡터는 싣지 않는다. 뜻 검색 벡터(제목+초록, bge-m3)는 서버 색인 안에만 있다.",
        "count": len(rows), "block": BLOCK, "blocks": blocks,
        "lex_shards": SHARDS, "df_cap": DF_CAP, "keys": len(postings), "keys_over_cap": capped, "author_mark": AUTHOR_MARK,
        "name_mark": NAME_MARK, "names": len(names),
        "author_scope": "저자 이름 열쇠는 현대문학으로 판정된 논문에만 둔다(같은 이름의 다른 분야 연구자를 거르려는 것). 제목 낱말과 뜻 검색에는 모든 논문이 들어 있다.",
        "author_indexed": len(rows) - len(off & set(ids)),
        "row": ["kci_id", "title", "authors", "journal", "year", "title_hangul(한자 제목일 때만)"],
        "kci_url_template": src.get("kci_url_template"),
    })
    size = sum(p.stat().st_size for p in OUT.rglob("*.json"))
    lex = [p.stat().st_size for p in (OUT / "lex").glob("*.json")]
    bib = [p.stat().st_size for p in (OUT / "bib").glob("*.json")]
    print(f"논문 {len(rows):,} · 서지 묶음 {blocks} (평균 {sum(bib)//len(bib):,}B, 최대 {max(bib):,}B) · "
          f"열쇠 {len(postings):,} (흔한 열쇠 {capped:,}) · 색인 조각 {SHARDS} (평균 {sum(lex)//len(lex):,}B, 최대 {max(lex):,}B) · 합계 {size/1e6:.1f}MB")


if __name__ == "__main__":
    sys.exit(main())
