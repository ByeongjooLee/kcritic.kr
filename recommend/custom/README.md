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
python -X utf8 recommend/custom/embed_ft.py --model <비공개 폴더>/ft1 --tokenizer <tokenizer.json> --priv … --kci-base … --thesis-docvec … --find-proto <글 찾기 엔진 폴더>
python -X utf8 recommend/custom/embed_ft.py --model <bge-m3 PyTorch 폴더> --tokenizer … --priv … --kci-base … --thesis-docvec … --find-proto … --only queries --out <비공개 폴더>/bge_queries
python -X utf8 recommend/custom/eval_ft.py  --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --models ft1=<비공개 폴더>/ft1 --find-proto … --bge-queries <비공개 폴더>/bge_queries/find_queries.npz --out <결과 폴더>
```

준비물과 주의

- bge-m3 PyTorch 가중치: Hugging Face `BAAI/bge-m3`(MIT)의 `config.json`·`pytorch_model.bin`(2.27GB). 저장소에는 safetensors 가 없어 피클 파일을 받는다 — `weights_only=True` 로만 읽는다. 토크나이저는 이미 쓰고 있는 ONNX 판의 `tokenizer.json`.
- 먼저 확인할 것: 이 인코더로 KCI 몇 편을 임베딩한 값이 시안의 저장 벡터와 같은가(코사인 평균 1.0). `eval_ft.py --models same=<시안 비공개 폴더> --no-tune` 이 1단계의 bge 수치를 그대로 내는가.
- OCR 용 venv 는 건드리지 않는다. 새 venv 에 transformers 만 설치하고 torch 는 `.pth` 파일로 빌려 쓴다.
- 모델 가중치(반정밀도 1.1GB)·벡터·로그는 모두 저장소 밖에 둔다. `embed_ft.py` 는 출력 폴더가 저장소 안이면 멈춘다.
- 학습 설정(첫 실행): 묶음 128쌍, 3바퀴, 학습률 1e-5, 온도 0.02, 글 길이 384토큰, 낱말 임베딩 층 얼림, 어려운 부정 예 없음(`--hard-neg` 는 만들어 두었으나 쓰지 않았다).
- 이 모델도 인용으로 배운 것이라 학풍 분석에는 쓰지 않는다.

결과와 해석은 결과 폴더의 2단계 보고서를 볼 것.

---

## 2단계 본 실험 — 세 갈래의 쌍을 섞어 다시 학습하고, 전부 다시 임베딩해 아홉 방향을 잰다 (2026-12-07)

판별 실험은 KCI 논문만 봤다. 본 실험은 ① 박사논문·현장비평이 낀 쌍과 약한 신호·어려운 부정 예를 더해 이어 학습하고
② 박사논문 본문 조각(96만 개)·KCI·현장비평 글을 모델마다 다시 임베딩해 ③ 시안의 아홉 방향(+ KCI → 박사논문)을 같은 질의로 잰다.

| 단계 | 스크립트 | 하는 일 | 파이썬 |
|---|---|---|---|
| 1 | `build_truth_kt.py` | KCI 참고문헌의 학위논문 항목을 보유 박사논문과 「저자 + 제목」 글자 일치로 잇는다(`truth_kt.json`). 새 학습 신호이자 새 평가 방향 | 시스템 파이썬 |
| 2 | `build_pairs2.py` | 그 가운데 엄격한 나눔을 지키는 쌍만 `pairs2.npz`(`cite_kt`) | 시스템 파이썬 |
| 3 | `finetune_mix.py` | 과제를 섞어 미세조정. 걸음마다 과제 하나(인용 쌍 `cite_*`, 조합 점수 이웃 `distill_*`)로 묶음을 만든다. 박사논문은 평가 때와 같은 꼴(제목·태그 ⊕ 조각 평균)로 만들고 조각은 논문마다 몇 개씩 무작위로. `--init` 으로 앞 모델에서 이어 학습 | torch·transformers (GPU, 510걸음 약 1시간) |
| 4 | `embed_thesis.py` | 박사논문을 그 모델로 다시 임베딩(조각 → 논문 평균). `--sample 96` 은 모델을 고를 때 쓰는 빠른 판(9분), 전체는 약 50분. `--check` 로 원래 bge-m3 가 색인의 문서 벡터를 그대로 내는지 먼저 본다 | 같음 |
| 5 | `eval_full.py` | 성적표. `--split val` 로 모델을 고르고, 고른 모델만 `--split test` 로 한 번 잰다. 정답을 「인물이 겹치는가」「학습 쌍에 나온 글인가」로 나눈 표, 글 찾기 46문항 포함 | 시스템 파이썬 |
| 6 | `sample_full.py` | 같은 글·논문의 추천을 bge 와 고른 모델로 나란히 놓은 표본 표(공개 서지만) | 시스템 파이썬 |

```
python -X utf8 recommend/custom/build_truth_kt.py --kci-refs <참고문헌_API 폴더> --out <비공개 폴더>
python -X utf8 recommend/custom/build_pairs2.py   --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --truth-kt <truth_kt.json> --out <비공개 폴더>
python -X utf8 recommend/custom/finetune_mix.py   --priv … --kci-base … --thesis-docvec … --index <비공개 색인 폴더> --pairs <pairs.npz 폴더> --pairs2 <pairs2.npz> --model <bge-m3 PyTorch 폴더> --init <비공개 폴더>/ft1 --tokenizer <tokenizer.json> --out <비공개 폴더> --name ft2 --lr 5e-6 --tasks "cite_kk:200,cite_kt:50,cite_tk:40,cite_tt:8,cite_ke:6,cite_te:6,distill_ke:40,distill_kt:40,distill_ek:30,distill_et:30,distill_ee:20,distill_te:15,distill_tk:15,distill_tt:10"
python -X utf8 recommend/custom/embed_thesis.py   --model <비공개 폴더>/ft2 --tokenizer … --priv … --index <비공개 색인 폴더> --sample 96
python -X utf8 recommend/custom/eval_full.py  --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --pairs2 <pairs2.npz> --truth-kt <truth_kt.json> --models "ft1=<폴더>:thesis_body_s96.f16.npy,ft2=<폴더>:thesis_body_s96.f16.npy" --bge-body <bge 로 만든 같은 표본 벡터> --split val --out <결과 폴더> --name val
python -X utf8 recommend/custom/eval_full.py      … --models "ft1=<폴더>" --split test --find-proto … --bge-queries … --out <결과 폴더> --name test
```

돌린 것(모두 ft1 에서 이어, 학습률 5e-6, 510걸음 안팎)

- `ft2` 인용 쌍 여섯 과제 + 약한 신호 여덟 과제 · `ft2b` 인용 쌍만 · `ft3` ft2 설정 + 어려운 부정 예(`--hard-neg 1`).

주의

- 모델 고르기는 val 로만 한다. test 는 고른 모델에 한 번만 쓴다.
- KCI·박사논문 방향을 뺀 val 질의는 41~222건뿐이라 2~5점 차이는 우연과 구별되지 않는다.
- 표본(조각 96개) 평균은 전체 평균과 코사인 0.997 이고 val 성적이 같다(bge 로 확인). 최종 성적표는 전체 평균으로 낸다.
- 박사논문 조각 벡터는 남기지 않는다(논문 평균만). 모든 출력은 저장소 밖.

## 태깅 시범에 앞선 확인 — `probe_keywords.py`

KCI 논문에 저자가 직접 단 키워드를 「공짜 태그」로 조합 점수에 얹어 KCI → KCI 를 다시 잰다(가중치는 val, 성적은 test).
스키마 태깅(대상 작가·이론가·개념어)을 하기 전에 태그가 추천을 얼마나 올릴 수 있는지의 아래쪽 한계를 보는 것이다.

결과와 해석은 결과 폴더의 본 실험 보고서와 태깅 시범 설계안을 볼 것.

## 태깅 시범 ⓪ — 「못 찾는 정답」 판정표 `make_judge_sheet.py`

지금 방식(맞춤 모델 조합 점수)이 100위 밖으로 밀어낸 인용 쌍이 「함께 읽을 글」로 추천할 만한 것인지 연구자가 직접 보는 표를 만든다.

- 대상: KCI → KCI test 질의의 인용 쌍 가운데 다룬 인물이 겹치지 않고 100위 밖인 것 100쌍(`--n`).
- 견줌: 같은 조건에서 10위 안에 든 20쌍(`--anchors`). 판정의 엄격함을 가늠할 기준이고, 판정표에는 구별 없이 섞여 나온다.
- 두 논문 모두 국문 초록이 있는 쌍만, 한 논문은 한 쌍에만. 씨앗 고정(`--seed`).
- 출력: 읽으면서 고르는 HTML(브라우저에 저장, CSV 내려받기) · 같은 내용의 엑셀 · `private/key.json`(묶음·순위 — 판정이 끝날 때까지 열지 않는다).

```
python -X utf8 recommend/custom/make_judge_sheet.py --priv … --kci-base … --thesis-docvec … --model <모델 폴더> --out <결과 폴더>
python -X utf8 recommend/custom/make_judge_sheet.py --summarize <채운 CSV 또는 xlsx> --out <결과 폴더>
```

판정표에는 초록이 들어 있으므로 결과 폴더는 저장소 밖에 둔다. 집계는 묶음별·순위별(1,000위 안팎)·저자 키워드 겹침별 비율과 이유 분포를 낸다.

## 판정 없이 하는 확인 — `probe_refs.py` · `tag_trial.py`

연구자 판정을 기다리는 동안 할 수 있는 두 가지. 둘 다 판정(「추천할 만한가」)을 대신하지 않는다.

**참고문헌 신호 `probe_refs.py`** — 두 논문이 같은 문헌·같은 저자를 참고문헌에 올렸는지를 조합 점수에 얹어 KCI → KCI 를 다시 잰다(가중치는 val, 성적은 test). AI 를 쓰지 않는다.

- 같은 KCI 논문 / KCI id 없는 문헌(첫 저자 + 제목 글자 일치) / 단행본 / 단행본 저자 / 전거 목록의 이론가를 따로 잰다.
- 정답이 질의의 참고문헌에 있다는 사실 자체는 점수에 넣지 않는다(질의의 참고문헌과 후보의 참고문헌을 견준다).
- 참고문헌에서 뽑은 열쇠는 `--cache`(저장소 밖)에 둔다. 읽기 6분, 평가 8분.

```
python -X utf8 recommend/custom/probe_refs.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> --model <모델 폴더> --cache <비공개 폴더> --out <결과 폴더>
```

**태그 달아 보기 `tag_trial.py`** — 판정표의 논문 240편과 견줌 글 200편에 스키마 태그(대상 인물·작품·이론가·개념어·매체·시기·갈래)를 달아, 못 찾는 인용 쌍이 태그로 이어지는 비율을 견줌 쌍과 비교한다.

- 견줌: 못 찾는 정답마다 (가) 순위가 가장 가까운 「인용하지 않은」 글, (나) 10위 안의 「인용하지 않은」 글, 그리고 무작위로 다시 짝지은 쌍.
- `prepare` 가 태깅 입력(`tag_in_NN.json`, 40편씩)과 지침(`tag_guide.md`)을 만든다. 같은 짝의 글은 다른 묶음에 들어가고, 태깅하는 쪽에는 짝·순위(`tag_key.json`)를 주지 않는다.
- 태깅 자체는 스크립트 밖에서 한다(이번에는 AI 보조 작업이 묶음마다 `tag_out_NN.json` 을 썼다). `collect` 가 틀과 이름(입력에 글자 그대로 있는가)을 검사하고, `analyze` 가 표를 낸다(`--canon` 개념어 통일 표, `--refs` 는 `probe_refs.py` 의 열쇠 파일 — 저자 키워드·참고문헌과 견준다).

```
python -X utf8 recommend/custom/tag_trial.py prepare --priv … --kci-base … --thesis-docvec … --model <모델 폴더> --sheet <판정표 폴더> --work <작업 폴더>
python -X utf8 recommend/custom/tag_trial.py collect --work <작업 폴더>
python -X utf8 recommend/custom/tag_trial.py analyze --work <작업 폴더> --canon <통일 표> --refs <ref_keys.json.gz> --out <결과 폴더>
```

작업 폴더에는 초록과 태그가 들어가므로 저장소 밖에 둔다. 태그·짝 파일은 판정표의 답과 이어지니 판정이 끝날 때까지 연구자에게 내용을 말하지 않는다.

판정이 일부라도 들어오면 `analyze --judgments <판정 CSV>` 가 판정별로 태그·키워드·참고문헌이 이어 주는 쌍 수를 낸다.

**판정표 고치기** — 판정 도중에 쌍을 빼거나 번역을 붙일 때는 `make_judge_sheet.py … --notes <json>` 으로 같은 씨앗·모델에서 다시 만든다. 쌍과 판정표 번호가 그대로라 브라우저에 저장된 판정이 이어진다(번호가 달라지면 멈춘다).

```json
{"ko": {"<논문 id>": "영문 초록의 한글 번역"}, "skip": {"<쌍 번호>": "뺀 까닭"}}
```

`skip` 의 쌍은 화면에서 숨기고(끄면 보임) 집계에서 뺀다. KCI 묶음에 현대문학이 아닌 논문이 섞여 있어 생긴 기능이다.

## KCI 묶음 거르기 — `screen_modern.py`

KCI 「현대문학 포함·후보」 42,575편에는 고전문학·한문학·어학·교육·외국문학 논문이 절반 가까이 섞여 있다(선별 때 초록의 흔한 낱말이 온톨로지 낱말로 걸림). 추천 평가를 한국 근현대문학 논문만으로 다시 재기 위한 판별기다.

1. `sample` — 무작위 3,000편(`--n`)의 학술지·제목·저자 키워드를 500편씩 표지 달 묶음(`label_in_NN.json`)으로 쓴다. 지침은 `label_guide.md`(여섯 갈래: 현대·고전·어학·교육일반·외국·기타, 기준은 연구 대상).
2. 표지는 스크립트 밖에서 단다 — `{"<code>": "<갈래>"}` 를 `label_out_NN.json` 으로.
3. `fit` — 표지의 5분의 1을 떼어 정확도를 재고, 전체에 갈래를 매겨 `modern_mask.npy`(「현대」만 True)·`class.npy`·`screen_modern.json` 을 쓴다.

```
python -X utf8 recommend/custom/screen_modern.py sample --priv … --kci-base … --thesis-docvec … --work <작업 폴더>
python -X utf8 recommend/custom/screen_modern.py fit --priv … --kci-base … --thesis-docvec … --work <작업 폴더> --out <비공개 폴더>
python -X utf8 recommend/custom/probe_refs.py … --keep <modern_mask.npy> --name probe_refs_modern
python -X utf8 recommend/custom/eval_full.py … --keep-kci <modern_mask.npy> --name test_ft1_modern
```

`--keep` · `--keep-kci` 는 KCI 논문을 질의·후보·정답 모두에서 거른다. 평균 빼기와 낱말 점수의 무게는 묶음 전체에서 계산한 것을 그대로 쓴다.
판별 결과는 저장소에 넣지 않는다. 선별 규칙 자체는 이 저장소 밖(KCI 수집 폴더)에 있다.

## 어려운 오답 시범 — 「작가는 같지만 인용하지 않은 글」 (2026-12-26) `build_hardneg.py` · `eval_hn.py`

물음: 맞춤 모델(ft1)은 다룬 인물이 겹치는 정답은 잘 찾고 겹치지 않는 정답은 절반쯤만 찾는다. 같은 작가를 다룬 글 가운데 인용하지 않은 글을 어려운 오답으로 넣어 다시 다듬으면 나아지는가.

1. `build_hardneg.py` — 학습 쌍의 질의(인용하는 train 글 17,126편)마다 오답 후보를 만든다. 작가 오답(w) = 작가 표지(초록 ∪ 참고문헌에서 뽑은 것, KCI 로 이어진 줄이 든 규칙은 쓰지 않음)가 겹치는 train 글 가운데 지금 모델로 가장 가까운 20편. 이웃 오답(n) = 작가와 무관하게 이웃 10~100위(견줄 상대). 둘 다 인용한·인용된 글, 질의보다 늦게 나온 글, 이어지지 않은 참고문헌과 「첫 저자 + 제목」이 같은 글을 뺀다. `--below-pos 0.95` 는 정답들과의 평균 유사도 × 0.95 보다 가까운 작가 후보를 뺀다(가짜 오답 줄이기).
2. `finetune_mix.py --init <ft1> --tasks cite_kk:338 --lr 5e-6 --hard-neg 1 --hard-neg-file <npz> --hard-neg-kind w|n|wn` — ft1 에서 한 바퀴 더(벌마다 약 55분). 견줄 상대로 오답 없이 같은 만큼 더 학습한 것도 만든다.
3. `eval_hn.py --models … --ref ft1 --split val|test` — KCI 가 낀 네 방향을 같은 질의로 재고, 기준 모델과 질의마다 짝지어 견준다(맥니마·부트스트랩). 정답을 「인물 겹침 / 안 겹침·질의에 인물 있음 / 질의에 인물 없음」으로 나눠서도 본다. `--grid-lex` · `--grid-term` 은 조합 가중치 격자(val 에서만 고른다), `--extra 이름=낱말:인물` 은 고른 값을 「조합*」로 더한다.
4. `embed_hakpung.py` — 진단용. 학풍 표본을 모델로 다시 임베딩해 지도교수 효과의 크기가 모델끼리 달라지는지만 본다(이 모델은 학풍 분석에 쓰지 않는다).

결과(test, KCI → KCI 4,000질의, 상위 10편 적중 %; 괄호 = ft1 과의 차이):

| 모델 | 임베딩만 전체 | 인물 겹침 | 안 겹침·질의에 인물 있음 | 조합 전체 | 조합 인물 겹침 | 조합 안 겹침·인물 있음 |
|---|---|---|---|---|---|---|
| ft1 (기준) | 86.1 | 84.2 | 43.2 | 86.8 | 86.1 | 43.8 |
| 오답 없이 더 학습 | 85.7 | 83.7 | 42.9 | 86.6 | 85.9 | 43.7 |
| 이웃 오답 | 86.0 | 84.5 | 43.2 | 86.7 | 85.9 | 43.6 |
| 작가 오답 | 85.4 (−0.6) | 82.1 (−2.2) | 45.8 (+2.6) | 86.6 (−0.2) | 85.5 (−0.6) | 44.9 (+1.1) |
| 작가 오답, 없으면 이웃 오답 | 85.8 | 82.8 (−1.5) | 45.5 (+2.3) | 86.6 | 85.8 | 45.0 (+1.2) |
| 작가 오답(정답보다 가까운 것 뺌) | 85.8 | 83.8 (−0.5) | 44.0 (+0.7) | 86.4 (−0.4) | 85.7 | 44.2 (+0.4) |

작가 오답은 겨냥한 곳을 올리는 만큼 인물이 겹치는 정답을 내린다 — 능력이 느는 것이 아니라 「같은 인물의 글을 얼마나 앞세울지」를 옮기는 맞바꿈이다. 정답보다 가까운 오답을 빼면 오르는 것도 내리는 것도 함께 사라진다. 현장비평이 낀 방향은 임베딩만으로 내려간다(KCI → 글 66.2 → 62.5). 조합 가중치를 모델마다 다시 잡아도(val) 전체 성적은 같다. 「인물이 안 겹치는 정답」의 61%는 질의에 인물 표지가 아예 없는 경우라 이 방법이 닿지 않는다. → 큰 학습은 하지 않는다.

오답 목록·모델·벡터·성적표는 저장소 밖(외장하드 연구 자료 폴더의 「맞춤임베딩_어려운오답_20261226」)에만 둔다.

## 사이트 반영 — 추천 이웃 목록의 뜻 벡터를 ft1 로 (2026-12-27)

연구자 지시 「사이트에 임베딩이나 수정된 내용도 반영해줘」(상위 세션이 전함). 맞춤 모델(ft1)을 쓸 수 있는 곳을 따져
**추천 이웃 목록(`site/data/recommend/`)에만** 넣었다. 질문을 받아 찾는 화면은 그대로 둔다(아래).

| 스크립트 | 하는 일 |
|---|---|
| `eval_site.py` | 발행본 구성(bge-m3, 글은 find 「글 전체」)과 맞춤 구성을 test 질의로 짝지어 견준다(모든 방향, 맥니마·부트스트랩) |
| `embed_site.py` | 맞춤 모델 벡터를 지금 공개 자료의 번호표에 맞춰 만든다(KCI·본문 평균은 앞서 만든 것, 글·박사논문 제목은 다시) |
| `../build_neighbors.py --dense-dir` | 뜻 벡터만 맞춤 모델 것으로 바꿔 이웃을 뽑는다(방향별로 고를 수 있다) |
| `compare_neighbors.py` | 발행본과 새 목록이 얼마나 다른가, 화면 문턱을 어디에 두면 보이는 편수가 같은가 |

test 성적(끝까지 학습에 쓰지 않은 질의, 상위 10편 적중 %, 조합 = 뜻 + 낱말 + 인물·개념어, 괄호 = 맥니마 p):

| 방향 | 질의 | 발행본 조합 | 맞춤 조합 | 차이 |
|---|---|---|---|---|
| KCI → KCI | 4,000 | 83.7 | 86.8 | +3.2 (p < .001) |
| KCI → KCI, 참고문헌 절반 가림 + 인용 근접 | 2,000 | 74.5 | 76.7 | +2.2 (p < .001) |
| KCI → 박사논문 | 772 | 65.5 | 72.8 | +7.3 (p < .001) |
| KCI → 현장비평 글 | 269 | 64.3 | 68.8 | +4.5 (p .03) |
| 박사논문 → KCI | 563 | 68.0 | 70.0 | +2.0 (p .16) |
| 박사논문 → KCI, 절반 가림 + 인용 근접 | 386 | 61.1 | 63.2 | +2.1 (p .26) |
| 박사논문 → 박사논문 | 547 | 74.6 | 75.1 | +0.5 (p .69) |
| 박사논문 → 현장비평 글 | 279 | 60.9 | 64.9 | +3.9 (p .06) |
| 현장비평 글 → 박사논문 | 224 | 60.7 | 63.8 | +3.1 (p .19) |
| 현장비평 글 → KCI | 181 | 46.4 | 48.1 | +1.7 (p .66) |

- 내려가는 방향은 없다. 뚜렷하게 오르는 것은 KCI 가 질의인 세 방향이고, 나머지 다섯은 오르는 쪽이지만 질의가 적어 우연과 가르지 못한다. 임베딩만으로는 모든 방향이 오른다(+3 ~ +14점).
- 글 → 글은 견줄 정답(인용)이 없어 bge-m3 그대로 둔다.
- 바뀌는 규모(화면에 보이는 상위 5편 가운데 그대로 남는 편수): KCI → KCI 4.2, 박사논문 → 박사논문 4.1, 박사논문 → KCI 3.5, 박사논문 → 글 2.9, KCI → 박사논문 2.8, 글 → 박사논문·KCI 2.6, KCI → 글 2.2.
- 맞춤 모델은 점수 눈금이 높다(1위 점수 중앙값이 방향마다 +14 ~ +25). 문턱 100을 그대로 두면 약한 추천이 더 많이 보이므로, 보이는 편수가 같아지는 값(112~118)을 방향마다 준다.
- 쏠림: 가장 자주 이웃으로 나오는 1%의 글이 차지하는 자리가 KCI → 글 10.3 → 14.4%, KCI → 박사논문 12.8 → 15.5%, 박사논문 → 글 11.6 → 13.4% 로 조금 늘었다(박사논문 → KCI 는 28.1 → 26.2% 로 줄었다).

넣지 않은 곳과 까닭:
- **KCI 질문 검색(`/api/kci`)**: 질문은 Workers AI 의 bge-m3, 문서만 ft1 로 바꿔 재 봤다(`../eval_kci_search.mjs --query-ids <test 논문 id>`, 제목을 질문 삼은 인용 찾기 600건).
  임베딩만 60.0 → 63.7%, 운영 구성(낱말 0.3) 65.7 → 66.7%, 상위 20편 재현율 28.6 → 31.7% — 나빠지지 않고 조금 오르지만 우연과 가르기 어렵다. 바꾸려면 Vectorize 색인 42,575줄을 다시 올려야 한다(연구자 결정).
- **현장비평 글 찾기(`/api/find`)**: 46문항 임베딩만 MRR 0.774 → 0.784(질문 bge-m3 · 글 ft1) — 차이를 말할 수 없다. 운영 구성은 층별 벡터·낱말·본문 희귀어를 함께 써서 뜻 벡터의 몫이 더 작다.
- **박사논문 문단 검색(`/theses/api/search`)**: 212만 문단을 다시 임베딩해 올려야 하고 재 본 적이 없다.
- 1단계 변환층은 짧은 질문 검색을 조금 내렸으므로(글 찾기 MRR 0.908 → 0.88) 질문 쪽에 얹지 않는다.

