# -*- coding: utf-8 -*-
"""맞춤 임베딩 — 사이트의 추천 이웃 목록에 쓸 맞춤 모델 벡터를 지금 공개 자료의 번호표에 맞춰 만든다.

recommend/build_neighbors.py --dense-dir 가 읽는 폴더를 만든다(저장소 밖):
  kci_abs.f16.npy      KCI 제목 + 초록         — 번호표가 같으면 --reuse 폴더의 것을 그대로 쓴다(다시 임베딩하면 GPU 로 약 13분)
  essay_plain.f16.npy  현장비평 글(제목 + 개념어 + 인물 + 공개 요지·해제) — 항상 다시 임베딩(글 색인이 바뀌므로)
  thesis_tags.f16.npy  박사논문 제목 + 공개 태그 — 항상 다시 임베딩(학맥 반영으로 논문 수가 바뀌므로)
  thesis_body.f16.npy  박사논문 본문 조각 평균   — --reuse 폴더의 것(embed_thesis.py, 모델당 약 50분)을 논문 id 로 옮겨 놓는다.
                       본문 색인에 새 논문이 들어왔으면 embed_thesis.py 를 다시 돌려야 한다(여기서 멈춘다).
  kci_ids.json · thesis_ids.json · essay_ids.json   번호표(build_neighbors.py 가 지금 자료와 같은지 본다)
벡터·초록은 이 폴더 밖으로 나가지 않는다. 공개되는 것은 이 벡터로 뽑은 이웃의 번호와 점수뿐이다.

실행(torch·transformers 가 있는 파이썬, GPU):
  python -X utf8 recommend/custom/embed_site.py --model <모델 폴더> --tokenizer <tokenizer.json> --priv <지금 자료의 비공개 폴더> --kci-base <KCI 자료 폴더> \
      --reuse <그 모델로 앞서 만든 벡터 폴더> --reuse-priv <그때의 비공개 폴더(번호표)> --out <새 폴더>
"""
import argparse, json, os, shutil, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import ft_encoder as F  # noqa: E402
C = B.C


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True); ap.add_argument("--tokenizer", required=True)
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True)
    ap.add_argument("--reuse", required=True); ap.add_argument("--reuse-priv", required=True); ap.add_argument("--out", required=True)
    a = ap.parse_args(); t0 = time.time()
    out = os.path.abspath(a.out)
    assert not out.startswith(os.path.abspath(C.REPO) + os.sep), "출력 폴더는 저장소 밖이어야 한다"
    os.makedirs(out, exist_ok=True)
    D = C.load(a.priv, a.kci_base, None)
    old = lambda f: json.load(open(os.path.join(a.reuse_priv, f), encoding="utf-8"))["ids"]
    E = F.Encoder(a.model, a.tokenizer)
    # KCI
    if old("kci_ids.json") == D.k_ids:
        shutil.copyfile(os.path.join(a.reuse, "kci_abs.f16.npy"), os.path.join(out, "kci_abs.f16.npy")); print("KCI: 앞서 만든 벡터 그대로", len(D.k_ids))
    else:
        np.save(os.path.join(out, "kci_abs.f16.npy"), E.embed(E.tokenize(D.text["k"], 512), log=print).astype(np.float16)); print("KCI: 다시 임베딩", len(D.k_ids))
    # 현장비평 글 · 박사논문 제목+태그
    np.save(os.path.join(out, "essay_plain.f16.npy"), E.embed(E.tokenize(D.text["e"], 512)).astype(np.float16)); print("글:", len(D.e_ids), flush=True)
    np.save(os.path.join(out, "thesis_tags.f16.npy"), E.embed(E.tokenize(D.text["t"], 512)).astype(np.float16)); print("박사논문 제목+태그:", len(D.t_ids), flush=True)
    # 박사논문 본문 평균 — id 로 옮겨 놓기
    pos = {i: n for n, i in enumerate(old("thesis_ids.json"))}
    src = np.load(os.path.join(a.reuse, "thesis_body.f16.npy")); body = np.zeros((len(D.t_ids), src.shape[1]), np.float16)
    for n, i in enumerate(D.t_ids):
        if i in pos: body[n] = src[pos[i]]
    has = np.abs(body.astype(np.float32)).sum(axis=1) > 0
    miss = [D.t_ids[n] for n in np.where(D.t_corpus & ~has)[0]]
    assert not miss, f"본문 벡터가 없는 검색 대상 박사논문 {len(miss)}편 — embed_thesis.py 를 다시 돌릴 것: {miss[:5]}"
    np.save(os.path.join(out, "thesis_body.f16.npy"), body); print("박사논문 본문 평균: 옮겨 놓음", int(has.sum()), "/ 검색 대상", int(D.t_corpus.sum()))
    for f, ids in (("kci_ids.json", D.k_ids), ("thesis_ids.json", D.t_ids), ("essay_ids.json", D.e_ids)):
        json.dump({"ids": ids}, open(os.path.join(out, f), "w", encoding="utf-8"))
    print(f"done {time.time() - t0:.0f}s → {os.path.basename(out)}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
