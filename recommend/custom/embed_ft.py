# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 — 미세조정한 모델(또는 원래 bge-m3)로 평가에 쓸 글을 다시 임베딩한다.

만드는 것(모델 폴더 또는 --out, 저장소 밖):
  kci_abs.f16.npy     KCI 제목 + 초록 (finetune_kci.py 가 이미 남겼으면 건너뛴다)
  essay_plain.f16.npy 현장비평 글(제목 + 개념어 + 인물 + 공개 요지·해제) — 학습에 쓰지 않은 갈래로 옮겨 가는지 보려는 것
  find_queries.npz    사이트 글 찾기 46문항의 질문 벡터(meta·body) — 짧은 질문 검색이 나빠지지 않는지 보려는 것
박사논문은 다시 임베딩하지 않는다(본문 조각 107만 개 — 판별 실험의 범위 밖).

실행(torch·transformers 가 있는 파이썬, GPU):
  python -X utf8 recommend/custom/embed_ft.py --model <모델 폴더> --tokenizer <tokenizer.json> --priv … --kci-base … --thesis-docvec … \
      [--find-proto <글 찾기 엔진 폴더>] [--out <폴더>] [--only kci,essay,queries]
"""
import argparse, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import ft_encoder as F  # noqa: E402
C = B.C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True); ap.add_argument("--tokenizer", required=True)
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--find-proto"); ap.add_argument("--out"); ap.add_argument("--only", default="kci,essay,queries")
    a = ap.parse_args(); t0 = time.time()
    out = os.path.abspath(a.out or a.model)
    assert not out.startswith(os.path.abspath(C.REPO) + os.sep), "출력 폴더는 저장소 밖이어야 한다"
    os.makedirs(out, exist_ok=True)
    only = set(a.only.split(","))
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    E = F.Encoder(a.model, a.tokenizer)
    if "kci" in only and not os.path.exists(os.path.join(out, "kci_abs.f16.npy")):
        np.save(os.path.join(out, "kci_abs.f16.npy"), E.embed(E.tokenize(D.text["k"], 512), log=print).astype(np.float16))
    if "essay" in only:
        np.save(os.path.join(out, "essay_plain.f16.npy"), E.embed(E.tokenize(D.text["e"], 512)).astype(np.float16))
    if "queries" in only and a.find_proto:
        S = json.load(open(os.path.join(a.find_proto, "eval_set.json"), encoding="utf-8"))
        np.savez(os.path.join(out, "find_queries.npz"), **{s: E.embed(E.tokenize([q for q, _ in S[s]], 128)) for s in ("meta", "body")})
    print(f"done {time.time() - t0:.0f}s → {os.path.basename(out)}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
