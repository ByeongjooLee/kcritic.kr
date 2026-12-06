# 맞춤 임베딩 — 1단계: bge-m3 벡터 위에 얹는 변환층 · 2단계 판별 실험: bge-m3 미세조정

2026-12-05. 추천 시안(`recommend/`)의 결과를 받아, 연구자의 자료(현장비평 글 · 박사논문 · KCI 논문)에 맞는 임베딩을 만드는 실험.
**1단계는 bge-m3 자체는 그대로 두고**, 이미 만들어 둔 문서 벡터 x 를 `f(x) = normalize(x + A·x)` 로 옮기는 1024×1024 행렬 A 하나만 배운다.
사이트 코드는 건드리지 않는다. 배포하지 않는다.

## 지킬 것

- 이 폴더에는 재현 스크립트만 둔다. 학습 쌍·행렬·벡터·성적표·보고서는 모두 **저장소 밖**에 둔다.
- 스크립트에 이 PC 의 경로를 적지 않는다. 경로는 모두 인자로 받는다.
- KCI 초록, 박사논문 본문 벡터, 인용 정답은 학습·평가 때만 읽고 어떤 출력에도 싣지 않는다.
- 지도교수 계보는 학습 신호로 쓰지 않는다. 이 모델을 학풍 분석에 쓰지 않는다(제자는 지도교수를 인용하므로 답을 미리 넣고 재는 셈이 된다).
- 생성형 LLM 재순위는 쓰지 않는다.

## 나눔 (엄격)

| 몫 | 무엇 | 쓰임 |
|---|---|---|
| test | 추천 시안이 방향마다 쓴 질의 목록의 홀수 번째. 한 글이 어느 한 방향에서라도 홀수 번째면 test | 성적표. **어떤 학습 쌍에도, 어느 쪽으로도 들어가지 않는다** |
| val | test 가 아닌 질의의 절반 | 모델·설정 고르기. 학습 쌍에 들어가지 않는다 |
| train | 나머지 | 학습 |

방향이 아홉이고 방향마다 홀수 번째가 달라, 박사논문은 인용 정보가 있는 논문의 대부분이 test 가 된다.
그래서 박사논문·현장비평 쪽 인용 쌍은 학습에 거의 남지 않는다(`pairs_stats.json`).
`relaxed_*` 쌍(그 방향의 test 질의만 뺀 판)은 「자료가 더 있으면 얼마나 오르나」를 보는 참고용이고 성적표에는 쓰지 않는다.

## 순서

| 단계 | 스크립트 | 하는 일 | 파이썬 |
|---|---|---|---|
| 1 | `build_pairs.py` | 나눔을 정하고 학습 쌍을 만든다(인용 · 같은 글의 짧은 꼴→긴 꼴 · 함께 인용 · 조합 점수 이웃) | 시스템 파이썬(numpy·scipy·scikit-learn) |
| 2 | `train_adapter.py` | 변환층 학습(대조 학습, 묶음 안 부정 예). val 에서 가장 좋은 시점의 행렬을 남긴다 | torch 가 있는 파이썬(GPU 면 1~2분) |
| 3 | `eval_custom.py` | test 성적표 — 시안과 같은 방향·질의·지표로 bge 와 나란히 | 시스템 파이썬 |
| 4 | `eval_regress.py` | 짧은 질문 검색 회귀 확인(글 찾기 46문항, 박사논문 검색 60질의) | torch·onnxruntime 이 있는 파이썬 |

```
python -X utf8 recommend/custom/build_pairs.py   --priv <시안 비공개 폴더> --kci-base <KCI 자료 폴더> --thesis-docvec <doc_vectors.json> --out <비공개 출력 폴더>
python -X utf8 recommend/custom/train_adapter.py --priv <시안 비공개 폴더> --thesis-docvec <doc_vectors.json> --pairs <비공개 출력 폴더> --name <이름> --tasks <과제 머리말,…>
python -X utf8 recommend/custom/eval_custom.py   --priv … --kci-base … --thesis-docvec … --pairs <비공개 출력 폴더> --models 이름=<이름>.npz --out <결과 폴더>
python -X utf8 recommend/custom/eval_regress.py  --model <이름>.npz --bge-tools <embed_local_bge.py 폴더> --find-proto <글 찾기 엔진 폴더> --thesis-index <색인_v3 폴더> --out <결과 폴더>
```

입력은 추천 시안과 같다(`recommend/README.md`): 시안의 비공개 폴더(벡터·`truth.json`), KCI 초록, 박사논문 비공개 색인의 `doc_vectors.json`.
`base.py` 가 기준 벡터(유형별 평균을 뺀 것)·평가 방향·나눔을 한곳에서 정한다.

## 과제(학습 신호)

| 머리말 | 내용 |
|---|---|
| `cite` | 인용 쌍(인용하는 글 → 인용되는 글) |
| `weak_k_title` 등 | 같은 글의 짧은 꼴 → 긴 꼴(KCI 제목 → 제목+초록, 현장비평 제목·개념어 → 글 전체, 박사논문 제목 → 전체, 제목+태그 → 본문 평균) |
| `weak_cocite` | 두 번 이상 함께 인용된 KCI 논문끼리(학습용 간선만) |
| `distill_<s><d>` | 시안의 조합 점수(뜻 + 낱말 + 인물·개념어)에서 가까운 이웃 — 인용 정답을 쓰지 않으므로 인용이 거의 없는 현장비평 ↔ 학술 방향에도 쓸 수 있다 |

한 묶음은 한 과제의 쌍으로만 채운다. 갈래가 섞이면 「갈래가 다르다」는 것만 배워도 풀리기 때문이다.

## 쓰는 법(사이트에 얹는다면 — 제안, 구현하지 않았다)

- 추천(미리 계산): 저장해 둔 문서 벡터에 (I + A) 를 곱해 다시 길이 1로 맞춘 뒤 이웃을 뽑는다. bge-m3 를 다시 돌릴 필요가 없다.
- 질문 검색: 질문 벡터(Workers AI bge-m3)에 (I + A)ᵀ(I + A) 를 곱하면 문서 색인을 그대로 둔 채 쓸 수 있다(「질문 쪽만」).
  효과와 부작용은 `eval_regress.py` 의 수치로 판단한다.

결과와 해석은 결과 폴더의 보고서를 볼 것.

---

## 2단계 판별 실험 — bge-m3 자체를 KCI 인용 쌍으로 미세조정 (2026-12-07)

물음은 하나다: **미세조정한 임베딩이 단독으로 지금의 조합 점수(뜻 + 낱말 + 인물·개념어)를 넘는가.** KCI 논문만 다룬다.
박사논문은 다시 임베딩하지 않는다(본문 조각 107만 개 — 본 실험의 몫).

| 단계 | 스크립트 | 하는 일 | 파이썬 |
|---|---|---|---|
| 1 | `finetune_kci.py` | 1단계의 엄격한 나눔에서 남은 KCI → KCI 인용 쌍(`pairs.npz` 의 `cite_kk`)으로 대조 학습. 기울기 캐시로 12GB GPU 에서 묶음 128쌍. 정해진 걸음마다 KCI 전체를 다시 임베딩해 val 로 재고 가장 좋은 시점의 가중치·벡터를 남긴다 | torch·transformers·safetensors (GPU, 3바퀴 약 2시간) |
| 2 | `embed_ft.py` | 그 모델로 현장비평 글과 글 찾기 46문항의 질문을 임베딩(KCI 는 1에서 남긴 것을 쓴다). 원래 bge-m3 로 질문만 임베딩할 때도 쓴다(`--only queries --out …`) | 같음 (1분 안쪽) |
| 3 | `eval_ft.py` | test 성적표 — KCI 가 낀 네 방향을 bge 만 · bge 조합 · 모델 만 · 모델 조합으로. 정답을 「인물이 겹치는가」「학습 쌍에 나온 논문인가」로 나눈 표, 글 찾기 46문항(임베딩만, 질문은 bge 인 채 글만 바꾼 경우 포함) | 시스템 파이썬(scikit-learn) |

`ft_encoder.py` 는 세 스크립트가 함께 쓰는 인코더다(XLM-RoBERTa large, 첫 토큰 벡터를 길이 1로 — ONNX 판·Workers AI 와 같은 방식).

```
python -X utf8 recommend/custom/finetune_kci.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --model <bge-m3 PyTorch 폴더> --tokenizer <tokenizer.json> --out <비공개 폴더> --name ft1 --eval-every 170
python -X utf8 recommend/custom/embed_ft.py     --model <비공개 폴더>/ft1 --tokenizer <tokenizer.json> --priv … --kci-base … --thesis-docvec … --find-proto <글 찾기 엔진 폴더>
python -X utf8 recommend/custom/embed_ft.py     --model <bge-m3 PyTorch 폴더> --tokenizer … --priv … --kci-base … --thesis-docvec … --find-proto … --only queries --out <비공개 폴더>/bge_queries
python -X utf8 recommend/custom/eval_ft.py      --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --models ft1=<비공개 폴더>/ft1 --find-proto … --bge-queries <비공개 폴더>/bge_queries/find_queries.npz --out <결과 폴더>
```

준비물과 주의

- bge-m3 PyTorch 가중치: Hugging Face `BAAI/bge-m3`(MIT)의 `config.json`·`pytorch_model.bin`(2.27GB). 저장소에는 safetensors 가 없어 피클 파일을 받는다 — `weights_only=True` 로만 읽는다. 토크나이저는 이미 쓰고 있는 ONNX 판의 `tokenizer.json`.
- 먼저 확인할 것: 이 인코더로 KCI 몇 편을 임베딩한 값이 시안의 저장 벡터와 같은가(코사인 평균 1.0). `eval_ft.py --models same=<시안 비공개 폴더> --no-tune` 이 1단계의 bge 수치를 그대로 내는가.
- OCR 용 venv 는 건드리지 않는다. 새 venv 에 transformers 만 설치하고 torch 는 `.pth` 파일로 빌려 쓴다.
- 모델 가중치(반정밀도 1.1GB)·벡터·로그는 모두 저장소 밖에 둔다. `embed_ft.py` 는 출력 폴더가 저장소 안이면 멈춘다.
- 학습 설정(첫 실행): 묶음 128쌍, 3바퀴, 학습률 1e-5, 온도 0.02, 글 길이 384토큰, 낱말 임베딩 층 얼림, 어려운 부정 예 없음(`--hard-neg` 는 만들어 두었으나 쓰지 않았다).
- 이 모델도 인용으로 배운 것이라 학풍 분석에는 쓰지 않는다.

결과와 해석은 결과 폴더의 2단계 보고서를 볼 것.
