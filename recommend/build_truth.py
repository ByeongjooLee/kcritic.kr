# -*- coding: utf-8 -*-
"""추천 시안 2단계 — 평가에 쓸 「정답」을 인용 관계에서 모은다(사람이 만든 정답 대신).

  kci → kci        site/data/kci-citations-public.json (저장소에 있는 공개 인용 간선; 평가 스크립트가 직접 읽는다)
  thesis → kci     박사논문 참고문헌 항목 가운데 KCI 논문으로 확정된 것(비공개 인용 문맥 색인의 kci 필드)
  thesis → thesis  같은 색인의 보유 박사논문 연결(doc 필드)
  thesis → essay   참고문헌 항목의 저자·제목이 현장비평 글의 필자·제목과 글자까지 같은 것
  kci → essay      KCI 참고문헌 가운데 KCI 논문 ID 가 없는 항목의 저자·제목이 현장비평 글과 글자까지 같은 것

현장비평 글 대조 규칙: 필자 이름 같음 + 제목(또는 「 — 」 앞의 주제목)에서 글자·숫자만 남긴 것이 같음(5자 이상).
같은 열쇠에 글이 둘 이상이면 버린다. 단행본으로 분류된 항목은 버린다(평론집 제목과 글 제목이 같은 경우).

출력은 비공개 폴더의 truth.json — 인용하는 쪽 id → 인용되는 쪽 id 목록뿐이며 원문·초록은 없다.

실행:
  python -X utf8 recommend/build_truth.py --contexts <citation-contexts-v1 폴더> --thesis-index <index.json> \
         --kci-refs <참고문헌_API 폴더> --out <비공개 출력 폴더>
"""
import argparse, collections, glob, json, os, re, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)


def norm(s):
    return re.sub(r"[^0-9A-Za-z가-힣一-鿿]", "", unicodedata.normalize("NFKC", s or "")).lower()


def cloud_only(path):
    """OneDrive 등에서 아직 내려받지 않은 파일(자리 표시)인지 — Windows 에서만 본다."""
    if os.name != "nt": return False
    import ctypes
    at = ctypes.windll.kernel32.GetFileAttributesW(os.path.abspath(path))
    return at != 0xFFFFFFFF and bool(at & 0x401000)


def essay_keys():
    essays = json.load(open(os.path.join(REPO, "site/data/v2/essays.json"), encoding="utf-8"))
    key = collections.defaultdict(set)
    for e in essays:
        t = e["title"]; vs = {norm(t)}
        for sep in (" — ", " ― ", " - ", ": ", "—"):
            if sep in t: vs.add(norm(t.split(sep)[0]))
        for v in vs:
            if len(v) >= 5: key[(norm(e["critic_name"]), v)].add(e["id"])
    return {k: next(iter(v)) for k, v in key.items() if len(v) == 1}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--contexts", required=True); ap.add_argument("--thesis-index", required=True)
    ap.add_argument("--kci-refs", help="참고문헌_API 폴더(ART*.json). 없으면 kci → essay 는 건너뛴다")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    ek = essay_keys()
    modern = set(json.load(open(os.path.join(REPO, "site/data/kci-citations-public.json"), encoding="utf-8"))["articles"])
    files = sorted(f for f in glob.glob(os.path.join(a.contexts, "*.json")) if re.match(r"(DDMKL|EXT|RISS)_", os.path.basename(f)))
    docs = json.load(open(a.thesis_index, encoding="utf-8"))["docs"]
    assert len(files) == len(docs), (len(files), len(docs))
    cn = lambda u: re.search(r"control_no=([0-9a-f]+)", u).group(1)
    key_id = {os.path.basename(f)[:-5]: cn(d["riss_url"]) for f, d in zip(files, docs)}   # 색인 문서 순서 = 열쇠 정렬 순서
    t_kci, t_th, t_es = {}, {}, {}
    held = set(key_id.values())
    for f in files:
        d = json.load(open(f, encoding="utf-8")); tid = key_id[d["key"]]
        k, t, e = set(), set(), set()
        for x in d["entries"]:
            if x.get("kci") in modern: k.add(x["kci"])
            if x.get("doc") in held and x["doc"] != tid: t.add(x["doc"])
            if x.get("kind") != "단행본":
                hit = ek.get((norm(x["author"]), norm(x["title"])))
                if hit: e.add(hit)
        if k: t_kci[tid] = sorted(k)
        if t: t_th[tid] = sorted(t)
        if e: t_es[tid] = sorted(e)
    k_es = {}
    if a.kci_refs:
        n = 0; skipped = {"없음": 0, "클라우드 전용": 0}
        for aid in sorted(modern):
            p = os.path.join(a.kci_refs, aid + ".json")
            if not os.path.exists(p): skipped["없음"] += 1; continue
            if cloud_only(p): skipped["클라우드 전용"] += 1; continue      # 읽으면 내려받기가 걸려 한없이 느려진다
            try: refs = json.load(open(p, encoding="utf-8")).get("references") or []
            except Exception: continue
            e = set()
            for r in refs:
                if r.get("target_kci_id") or r.get("type_code") == "03": continue      # KCI 논문·단행본 제외
                au = norm(re.split(r"[,;·]", r.get("author") or "")[0])
                hit = ek.get((au, norm(r.get("title"))))
                if hit: e.add(hit)
            if e: k_es[aid] = sorted(e)
            n += 1
            if n % 5000 == 0: print(n, len(k_es), flush=True)
        print("KCI 참고문헌 파일", n, "건 읽음, 건너뜀", skipped, flush=True)
    out = {"thesis_kci": t_kci, "thesis_thesis": t_th, "thesis_essay": t_es, "kci_essay": k_es, "thesis_key_to_id": key_id}
    os.makedirs(a.out, exist_ok=True)
    json.dump(out, open(os.path.join(a.out, "truth.json"), "w", encoding="utf-8"), ensure_ascii=False)
    for k in ("thesis_kci", "thesis_thesis", "thesis_essay", "kci_essay"):
        print(k, "인용하는 쪽", len(out[k]), "연결", sum(len(v) for v in out[k].values()))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
