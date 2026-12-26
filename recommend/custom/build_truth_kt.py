# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 — KCI 논문이 보유 박사논문을 인용한 관계를 모은다(학습 신호용, 새 평가 방향 하나).

KCI 참고문헌 가운데 KCI 논문 ID 가 없고 종류가 학위논문(05)인 항목을, 공개 박사논문 서지와
「저자 이름 같음 + 제목(또는 부제 앞의 주제목)에서 글자·숫자만 남긴 것이 같음(6자 이상)」으로 맞춘다.
한자 원표기(title_raw·author_raw)로도 맞춰 본다. 같은 열쇠에 논문이 둘 이상이면 버린다.

출력(비공개 폴더): truth_kt.json — {KCI 논문 id: [박사논문 id…]} 뿐이며 원문·초록은 없다.
실행: python -X utf8 recommend/custom/build_truth_kt.py --kci-refs <참고문헌_API 폴더> --out <비공개 폴더>
"""
import argparse, collections, json, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from build_truth import norm, cloud_only, REPO  # noqa: E402


def thesis_keys():
    th = json.load(open(os.path.join(REPO, "site/data/research-public.json"), encoding="utf-8"))["theses"]
    key = collections.defaultdict(set)
    for t in th:
        names = {norm(t.get("author")), norm(t.get("author_raw"))} - {""}
        titles = set()
        for s in (t.get("title"), t.get("title_raw")):
            if not s: continue
            titles.add(norm(s))
            for sep in (" : ", ": ", " - ", " — ", " ― ", "—", "="):
                if sep in s: titles.add(norm(s.split(sep)[0]))
        for n in names:
            for v in titles:
                if len(v) >= 6: key[(n, v)].add(t["id"])
    return {k: next(iter(v)) for k, v in key.items() if len(v) == 1}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kci-refs", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    tk = thesis_keys()
    modern = sorted(json.load(open(os.path.join(REPO, "site/data/kci-citations-public.json"), encoding="utf-8"))["articles"])
    out, n, skipped, nref = {}, 0, collections.Counter(), 0
    for aid in modern:
        p = os.path.join(a.kci_refs, aid + ".json")
        if not os.path.exists(p): skipped["없음"] += 1; continue
        if cloud_only(p): skipped["클라우드 전용"] += 1; continue
        try: refs = json.load(open(p, encoding="utf-8")).get("references") or []
        except Exception: skipped["읽기 실패"] += 1; continue
        hit = set()
        for r in refs:
            if r.get("target_kci_id") or r.get("type_code") != "05": continue
            nref += 1
            au = norm(re.split(r"[,;·]", r.get("author") or "")[0]); ti = r.get("title") or ""
            for v in {norm(ti)} | {norm(ti.split(sep)[0]) for sep in (" : ", ": ", " - ", " — ", "—", "=") if sep in ti}:
                t = tk.get((au, v))
                if t: hit.add(t)
        if hit: out[aid] = sorted(hit)
        n += 1
        if n % 10000 == 0: print(n, len(out), flush=True)
    os.makedirs(a.out, exist_ok=True)
    json.dump({"kci_thesis": out}, open(os.path.join(a.out, "truth_kt.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print("KCI 참고문헌 파일", n, "건 읽음 · 건너뜀", dict(skipped), "· 학위논문 항목", nref,
          "· 인용하는 논문", len(out), "· 연결", sum(len(v) for v in out.values()), "· 인용된 박사논문", len({t for v in out.values() for t in v}))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
