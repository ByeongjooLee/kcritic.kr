# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 — 박사논문을 주어진 모델로 다시 임베딩한다(본문 조각 평균 + 제목·공개 태그).

박사논문 벡터는 시안과 같은 꼴로 만든다: (제목 + 공개 태그) ⊕ 본문 조각 평균.
  thesis_body.f16.npy  비공개 색인의 조각(kind = body·quote, 색인의 문서 벡터 「body」와 같은 범위)을 하나씩 임베딩해 논문마다 평균
                       (본문이 없는 논문은 0 줄). 조각 벡터 자체는 남기지 않는다.
  thesis_tags.f16.npy  제목 + 공개 태그

조각 글은 임베딩할 때만 읽는다. 출력 폴더는 저장소 밖이어야 한다.
--sample N : 논문마다 조각을 고르게 N개만 뽑아 평균한다(thesis_body_sN.f16.npy). 모델을 고를 때 쓰는 빠른 판 —
            원래 bge-m3 벡터로 견줘 보면 96개 평균은 전체 평균과 코사인 0.997 이고 val 성적이 같다.
--limit N --check : 앞 N편만 돌려 색인에 저장된 문서 벡터와 견준다(원래 bge-m3 로 돌렸을 때 코사인 1 에 가까워야 한다).

실행(torch·transformers 가 있는 파이썬, GPU):
  python -X utf8 recommend/custom/embed_thesis.py --model <모델 폴더> --tokenizer <tokenizer.json> --priv <시안 비공개 폴더> \
      --index <비공개 색인 폴더(chunks.jsonl)> [--sample 96] [--thesis-docvec <doc_vectors.json> --check --limit 12] [--out <폴더>]
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import ft_encoder as F  # noqa: E402
C = B.C

KINDS = ("body", "quote")
GROUP = 60000        # 한 번에 토큰으로 바꿔 임베딩할 조각 수


def doc_chunks(index, kinds=KINDS):
    """색인의 chunks.jsonl 을 문서 순서대로 훑어 (문서 열쇠, [조각 글…]) 을 낸다."""
    cur, buf = None, []
    with open(os.path.join(index, "chunks.jsonl"), encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            if r["doc"] != cur:
                if cur is not None: yield cur, buf
                cur, buf = r["doc"], []
            if r["kind"] in kinds: buf.append(r["text"])
    if cur is not None: yield cur, buf


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True); ap.add_argument("--tokenizer", required=True)
    ap.add_argument("--priv", required=True); ap.add_argument("--index", required=True)
    ap.add_argument("--thesis-docvec"); ap.add_argument("--out")
    ap.add_argument("--limit", type=int, default=0); ap.add_argument("--check", action="store_true"); ap.add_argument("--sample", type=int, default=0)
    a = ap.parse_args(); t0 = time.time()
    out = os.path.abspath(a.out or a.model)
    assert not out.startswith(os.path.abspath(C.REPO) + os.sep), "출력 폴더는 저장소 밖이어야 한다"
    os.makedirs(out, exist_ok=True)
    D = C.load(a.priv, None, a.thesis_docvec if a.check else None)
    key_id = D.truth["thesis_key_to_id"]
    E = F.Encoder(a.model, a.tokenizer)
    body = np.zeros((len(D.t_ids), 1024), np.float32); done = np.zeros(len(D.t_ids), bool)

    def flush(group):
        texts = [t for _, ts in group for t in ts]
        if not texts: return
        X = E.embed(E.tokenize(texts, 512)); k = 0
        for key, ts in group:
            if ts and key_id.get(key) in D.t_pos:
                r = D.t_pos[key_id[key]]; body[r] = X[k:k + len(ts)].mean(axis=0); done[r] = True
            k += len(ts)

    group, n, ndoc, nchunk = [], 0, 0, 0
    for key, ts in doc_chunks(a.index):
        if a.sample and len(ts) > a.sample: ts = [ts[i] for i in np.linspace(0, len(ts) - 1, a.sample).round().astype(int)]
        group.append((key, ts)); n += len(ts); ndoc += 1; nchunk += len(ts)
        if n >= GROUP:
            flush(group); group, n = [], 0
            print(f"  문서 {ndoc} 조각 {nchunk} {time.time() - t0:.0f}s", flush=True)
        if a.limit and ndoc >= a.limit: break
    flush(group)
    print(f"문서 {ndoc} · 조각 {nchunk} · 본문 벡터가 생긴 논문 {int(done.sum())} · {time.time() - t0:.0f}s", flush=True)
    if a.check:
        rows = np.where(done)[0]
        cos = (C.unit(body[rows]) * D.T["body"][rows]).sum(axis=1)
        print(f"색인의 문서 벡터와 코사인: 평균 {cos.mean():.5f} 최소 {cos.min():.5f} ({len(rows)}편)")
    if a.limit: return
    assert done.sum() == D.t_corpus.sum() or not a.check, (int(done.sum()), int(D.t_corpus.sum()))
    name = f"thesis_body_s{a.sample}.f16.npy" if a.sample else "thesis_body.f16.npy"
    np.save(os.path.join(out, name), C.unit(body).astype(np.float16) * done[:, None])
    if not os.path.exists(os.path.join(out, "thesis_tags.f16.npy")):
        np.save(os.path.join(out, "thesis_tags.f16.npy"), E.embed(E.tokenize(D.text["t"], 512)).astype(np.float16))
    print(f"done {time.time() - t0:.0f}s → {os.path.basename(out)}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
