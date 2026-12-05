# -*- coding: utf-8 -*-
"""추천 시안 1단계 — 세 갈래 문서를 bge-m3 문서 수준 벡터로 맞춘다.

갈래와 변형(모두 1024차원, L2 정규화, float16 .npy + ids .json)
  kci      KCI 현대문학 포함·후보 논문           abs   = 제목 + 국문 초록(없으면 영문 초록, 그것도 없으면 제목만)
                                               title = 제목만(공개 서지만으로 만들 수 있는 판)
  thesis   박사논문(공개 서지 research-public)   tags  = 제목 + 공개 태그(thesis-topics-public; 태그 없는 논문은 제목만)
                                               title = 제목만
  essay    현장비평 글(essays.json)             plain = 제목 + 개념어 + 다룬 작가·인용 이론가 + 공개 요지·해제
                                               (필자·연도·지면 꼬리표를 뺀 판. 기존 site/data/find 의 「글 전체」 벡터와 견주려고 만든다)

초록은 벡터를 만들 때만 읽고 어디에도 쓰지 않는다. 출력 폴더는 저장소 밖(비공개)이어야 한다.
경로는 모두 인자로 받는다 — 스크립트에 이 PC 의 경로를 적지 않는다.

실행(onnxruntime-gpu 가 있는 파이썬, GPU):
  python -X utf8 recommend/embed_docs.py --kci-base <KCI 자료 폴더> --bge-tools <embed_local_bge.py 가 있는 폴더> --out <비공개 출력 폴더>
"""
import argparse, csv, json, os, re, sys, time, glob
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
MODERN = ("전문지기준포함", "온톨로지초록일치포함", "포함후보")


def clean(s):
    return re.sub(r"\s+", " ", (s or "").replace("­", "")).strip()


def kci_texts(base):
    csv.field_size_limit(10 ** 9)
    rows = {}
    with open(os.path.join(base, "참고문헌_API", "source_articles.csv"), encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["selection"] in MODERN:
                rows[r["kci_id"]] = r
    ids = sorted(rows)
    abs_, title, src = [], [], []
    for i in ids:
        r = rows[i]
        t = clean(r["title"])
        a = clean(r.get("abstract_ko"))
        kind = "ko"
        if not a:
            a = clean(r.get("abstract_en")); kind = "en" if a else "none"
        abs_.append(t + ("\n" + a if a else "")); title.append(t); src.append(kind)
    return ids, {"abs": abs_, "title": title}, src


def thesis_texts():
    th = json.load(open(os.path.join(REPO, "site/data/research-public.json"), encoding="utf-8"))["theses"]
    tags = {t["id"]: t for t in json.load(open(os.path.join(REPO, "site/data/thesis-topics-public.json"), encoding="utf-8"))["topics"]}
    ids, a, b = [], [], []
    for t in sorted(th, key=lambda x: x["id"]):
        ids.append(t["id"]); title = clean(t["title"]); b.append(title)
        g = tags.get(t["id"])
        parts = [title]
        if g and g.get("people"): parts.append("인물: " + ", ".join(g["people"]))
        if g and g.get("concepts"): parts.append("개념어: " + ", ".join(g["concepts"]))
        a.append("\n".join(parts))
    return ids, {"tags": a, "title": b}


def essay_texts():
    essays = json.load(open(os.path.join(REPO, "site/data/v2/essays.json"), encoding="utf-8"))
    people = {p["id"]: p["name"] for p in json.load(open(os.path.join(REPO, "site/data/v2/people.json"), encoding="utf-8"))}
    sp = os.path.join(REPO, "site/data/v2/changbi_summaries.json")
    cbs = json.load(open(sp, encoding="utf-8")) if os.path.exists(sp) else {}
    mhs = {}
    for f in sorted(glob.glob(os.path.join(REPO, "site/data/v2/mhs_sum/*.json"))):
        mhs.update(json.load(open(f, encoding="utf-8")))
    ids, out = [], []
    for e in essays:
        nm = lambda xs: ", ".join(filter(None, (people.get(i, "") for i in xs)))
        parts = [clean(e["title"])]
        if e["concepts"]: parts.append(", ".join(e["concepts"]))
        who = ", ".join(filter(None, [nm(e["subjects"]), nm(e["theorists"])]))
        if who: parts.append(who)
        s = cbs.get(e["id"][2:]) if e["coll"] == "cb" else mhs.get(e["id"]) if e["coll"] == "mhs" else None
        if s: parts += [clean(s["s"]), clean(s["h"])]
        ids.append(e["id"]); out.append("\n".join(parts))
    return ids, {"plain": out}


def encode(model, texts, max_len, batch):
    """길이순으로 묶어 돌린 뒤 원래 순서로 되돌린다."""
    model.tok.enable_truncation(max_len)
    order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
    out = np.zeros((len(texts), 1024), np.float16)
    t0 = time.time()
    for k in range(0, len(order), 2048):
        idx = order[k:k + 2048]
        out[idx] = model.encode([texts[i] for i in idx], batch=batch).astype(np.float16)
        print(f"  {min(k + 2048, len(order))}/{len(order)} {time.time() - t0:.0f}s", flush=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kci-base", help="KCI 자료 폴더(참고문헌_API/source_articles.csv 가 있는 곳). 없으면 KCI 는 건너뛴다")
    ap.add_argument("--bge-tools", required=True, help="embed_local_bge.py 가 있는 폴더")
    ap.add_argument("--out", required=True, help="비공개 출력 폴더(저장소 밖)")
    ap.add_argument("--only", default="kci,thesis,essay")
    a = ap.parse_args()
    out = os.path.abspath(a.out)
    assert not out.startswith(os.path.abspath(REPO) + os.sep), "출력 폴더는 저장소 밖이어야 한다"
    os.makedirs(out, exist_ok=True)
    import torch  # noqa: F401  onnxruntime-gpu 가 CUDA 를 잡도록 먼저 불러온다
    sys.path.insert(0, a.bge_tools)
    from embed_local_bge import LocalBGE
    model = LocalBGE(max_len=512)
    print("providers", model.sess.get_providers(), flush=True)
    assert "CUDAExecutionProvider" in model.sess.get_providers(), "GPU 로 돌지 않는다"

    def save(name, ids, variants, extra=None):
        json.dump({"ids": ids, **(extra or {})}, open(os.path.join(out, f"{name}_ids.json"), "w", encoding="utf-8"), ensure_ascii=False)
        for v, texts in variants.items():
            ml, bs = (128, 128) if v == "title" else (512, 32)
            print(name, v, len(texts), flush=True)
            np.save(os.path.join(out, f"{name}_{v}.f16.npy"), encode(model, texts, ml, bs))

    only = set(a.only.split(","))
    if "thesis" in only:
        ids, var = thesis_texts(); save("thesis", ids, var)
    if "essay" in only:
        ids, var = essay_texts(); save("essay", ids, var)
    if "kci" in only and a.kci_base:
        ids, var, src = kci_texts(a.kci_base); save("kci", ids, var, {"abstract_source": src})


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
