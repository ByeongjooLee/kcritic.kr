# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 진단용: 학풍 표본(교수 문서 + 박사논문)을 미세조정 모델로 다시 임베딩한다.

**이 모델은 학풍 분석에 쓰지 않는다**(인용 쌍으로 다듬은 모델이고 제자는 지도교수를 인용하므로, 지도교수 효과를 재는 데 쓰면
답을 미리 넣고 재는 셈이 된다). 이 스크립트는 「어려운 오답을 넣으면 그 효과의 크기가 달라지는가」를 모델끼리 견줘 보는 진단일 뿐이다.

입력  : 학풍 표본의 texts.jsonl.gz(초록이 들어 있어 비공개 — 읽기만) · 기준 계산 폴더의 vectors.npz · vectors_meta.json
출력  : <out>/<name>/vectors.npz · vectors_meta.json (stat_review.py 형식; 문서·간선·묶음은 기준 계산과 같다). 저장소 밖에만 쓴다.
실행  : <transformers 가 있는 python> -X utf8 recommend/custom/embed_hakpung.py --texts <texts.jsonl.gz> --prelim <기준 계산 폴더> \
        --model <모델 폴더> --tokenizer <tokenizer.json> --out <비공개 폴더> --name <이름>
"""
import argparse, gzip, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--texts", required=True); ap.add_argument("--prelim", required=True); ap.add_argument("--model", required=True)
    ap.add_argument("--tokenizer", required=True); ap.add_argument("--out", required=True); ap.add_argument("--name", required=True)
    ap.add_argument("--max-len", type=int, default=512)
    a = ap.parse_args(); t0 = time.time()
    assert not os.path.abspath(a.out).startswith(REPO + os.sep), "출력은 저장소 밖이어야 한다"
    recs = [json.loads(l) for l in gzip.open(a.texts, "rt", encoding="utf-8")]
    prof = [r for r in recs if r["kind"] == "prof"]; stu = [r for r in recs if r["kind"] == "stu"]
    z = np.load(os.path.join(a.prelim, "vectors.npz"), allow_pickle=True)
    meta = json.load(open(os.path.join(a.prelim, "vectors_meta.json"), encoding="utf-8"))
    pids = list(z["pids"]); pidx = {p: i for i, p in enumerate(pids)}
    assert [r["edge_id"] for r in stu] == list(z["edge_ids"]), "간선 순서가 기준 계산과 다르다"
    docs_pid = np.array([pidx[r["pid"]] for r in prof], np.int32); assert list(docs_pid) == list(z["docs_pid"]), "교수 문서 순서가 기준 계산과 다르다"
    texts = [r["text"] for r in prof + stu]
    print(f"글 {len(texts)} (교수 문서 {len(prof)} · 박사논문 {len(stu)})", flush=True)
    from ft_encoder import Encoder
    enc = Encoder(a.model, a.tokenizer)
    seqs = enc.tokenize(texts, a.max_len)
    vec = enc.embed(seqs, log=lambda s: print(s, flush=True))
    assert np.isfinite(vec).all()
    docs_vec = vec[:len(prof)]; S = vec[len(prof):]
    P = np.zeros((len(pids), vec.shape[1]), np.float32)
    for j in range(len(pids)):
        c = docs_vec[docs_pid == j].mean(axis=0); P[j] = c / (np.linalg.norm(c) + 1e-9)
    d = os.path.join(a.out, a.name); os.makedirs(d, exist_ok=True)
    np.savez_compressed(os.path.join(d, "vectors.npz"), stu=S, prof=P, pids=z["pids"], edge_ids=z["edge_ids"], prof_ndocs=z["prof_ndocs"],
                        docs_vec=docs_vec.astype(np.float16), docs_pid=docs_pid, docs_year=z["docs_year"])
    json.dump({**meta, "variant": a.name, "note": f"맞춤 임베딩 진단용({os.path.basename(os.path.normpath(a.model))}), CLS 풀링, max_len {a.max_len}; 문서·간선·묶음은 기준 계산과 같다. 학풍 분석에는 쓰지 않는다"},
              open(os.path.join(d, "vectors_meta.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print(f"saved {a.name} {S.shape} {P.shape} {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
