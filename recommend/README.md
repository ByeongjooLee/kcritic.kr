# 추천 시안 — 현장비평 글 · 박사논문 · KCI 논문을 서로 추천하기

2026-12-05 시안. 세 갈래 자료를 같은 모델(bge-m3)의 문서 수준 벡터로 맞추고, 항목마다 다른 갈래를 포함한
가까운 이웃을 뽑아 인용 관계로 품질을 잰다. **사이트 코드는 건드리지 않는다. 배포하지 않는다.**

## 지킬 것

- 산출물(벡터·정답·이웃 목록·보고서)은 모두 **저장소 밖** 폴더에 둔다. 이 폴더에는 재현 스크립트만 있다.
- KCI 초록, 박사논문 본문 평균 벡터, 박사논문 참고문헌 색인은 **점수를 낼 때만** 읽는다. 어떤 출력에도 싣지 않는다.
- 공개할 수 있는 꼴은 서지(제목·저자·연도·식별자)와 이웃 목록(id·점수)뿐이다. 이웃 목록은 2026-12-05 연구자 결정으로 공개한다(`site/data/recommend/`). 화면용 묶음(`view/`, 글·박사논문 화면의 「함께 읽을 글·논문」이 읽는다 — `kc-recommend.js`)에는 이웃의 표시용 서지를 함께 넣는다. 「인용 확인」 표시(cited)도 2026-12-05 결정으로 내보낸다(검수 전 참고문헌의 자동 대조라는 한계를 화면과 자료 설명에 밝힌다).
- 스크립트에 이 PC 의 경로를 적지 않는다. 경로는 모두 인자로 받는다.
- 생성형 LLM 재순위는 쓰지 않는다.

## 순서

| 단계 | 스크립트 | 하는 일 | 파이썬 |
|---|---|---|---|
| 1 | `embed_docs.py` | KCI(제목+초록, 제목만) · 박사논문(제목+공개 태그, 제목만) · 현장비평(꼬리표 뺀 판) 임베딩 | onnxruntime-gpu 가 있는 venv (GPU, 약 13분) |
| 2 | `build_truth.py` | 인용 관계에서 평가용 정답 모으기(`truth.json`) | 시스템 파이썬 |
| 3 | `evaluate.py` | 벡터 변형·점수 조합 비교, 가중치 고르기(`results.json`) | 시스템 파이썬 (numpy·scipy·scikit-learn) |
| 3-2 | `evaluate_final.py` | 고정한 최종 설정의 성적표(`results_final.json`) | 〃 |
| 4 | `build_neighbors.py` | 항목마다 세 갈래 이웃 상위 N(`neighbors/`) | 〃 |
| 5 | `sample_table.py` | 현장비평 ↔ 학술 표본 표(HTML·CSV)와 대리 지표 | 〃 |
| 6 | `export_public.py` | 이웃 목록을 공개용 꼴로 `site/data/recommend/` 에 내보냄(번호·점수·인용 확인 표시, 화면용 묶음 `view/` 포함) → `py -X utf8 build_site_meta.py` | 〃 |

```
python -X utf8 recommend/embed_docs.py     --kci-base <KCI 자료 폴더> --bge-tools <embed_local_bge.py 폴더> --out <비공개 폴더>
python -X utf8 recommend/build_truth.py    --contexts <citation-contexts-v1 폴더> --thesis-index <index.json> --kci-refs <참고문헌_API 폴더> --out <비공개 폴더>
python -X utf8 recommend/evaluate.py       --priv <비공개 폴더> --kci-base <KCI 자료 폴더> --thesis-docvec <doc_vectors.json> --out <결과 폴더>
python -X utf8 recommend/evaluate_final.py (같은 인자)
python -X utf8 recommend/build_neighbors.py (같은 인자) --n 8
python -X utf8 recommend/sample_table.py   --neighbors <결과 폴더>/neighbors --out <결과 폴더>
```

입력 가운데 저장소에 있는 것: `site/data/v2/essays.json`·`people.json`·해제(`changbi_summaries.json`·`mhs_sum/`),
`site/data/find/`(현장비평 「글 전체」 벡터), `site/data/research-public.json`, `site/data/thesis-topics-public.json`,
`site/data/kci-citations-public.json`(KCI 서지와 인용 간선).
저장소 밖 입력: KCI `참고문헌_API/source_articles.csv`(초록)와 `ART*.json`(참고문헌), 박사논문 비공개 색인 v3 의 `doc_vectors.json`,
박사논문 인용 문맥 색인 `citation-contexts-v1/` 과 그 문서 순서를 주는 `index.json`.

## 점수

`점수 = 뜻(bge-m3 코사인, 유형별 평균을 뺀 벡터) + a·낱말(글자 2-gram TF-IDF 코사인) + t·공유 인물·개념어 + b·인용 근접`

| 쌍 | a | t | b |
|---|---|---|---|
| KCI ↔ KCI | 2.0 | 0.3 | 1.0 |
| 박사논문 ↔ KCI · 박사논문 | 0.5 | 0.2 | 0.5 |
| 현장비평 글 ↔ 학술 · 글 | 1.5 | 0.2 | — |

벡터: KCI = 제목+초록, 박사논문 = (제목+공개 태그) ⊕ 본문 조각 평균, 현장비평 = 기존 `site/data/find` 「글 전체」.
근거와 수치는 결과 폴더의 보고서를 볼 것.

## 맞춤 모델로 만든 이웃 목록 (2026-12-27 — 지금 발행본)

발행본은 **여덟 방향의 뜻 벡터를 맞춤 모델(bge-m3 를 KCI 인용 쌍으로 미세조정한 것, `custom/` 참조)로 계산한다.**
글 → 글만 bge-m3 그대로다(견줄 정답이 없다). 낱말·인물·인용 근접과 가중치는 위 표와 같다.
**이웃 목록을 다시 만들 때(학맥 반영으로 박사논문 수가 바뀔 때 등)는 아래 세 줄을 함께 돌린다** — `--dense-dir` 를 빼면
목록이 bge-m3 로 돌아가고 `tests/recommend-public.test.cjs` 가 자료 설명과 어긋난다며 멈춘다.

```
<torch 파이썬> -X utf8 recommend/custom/embed_site.py --model <맞춤 모델 폴더> --tokenizer <tokenizer.json> --priv <비공개 폴더> --kci-base <KCI 자료 폴더> \
    --reuse <그 모델로 앞서 만든 벡터 폴더> --reuse-priv <그때의 비공개 폴더> --out <비공개 폴더>/ft1_site          # 글·박사논문 제목 벡터만 다시(1분)
python -X utf8 recommend/build_neighbors.py (같은 인자) --n 8 --dense-dir <비공개 폴더>/ft1_site --dense-name "bge-m3 를 KCI 인용 쌍으로 미세조정한 모델"
python -X utf8 recommend/custom/compare_neighbors.py --old <bge-m3 로 만든 neighbors> --new <새 neighbors> --out <결과 json>   # 바뀐 규모와 --min-score-by 값
python -X utf8 recommend/export_public.py --neighbors <결과 폴더>/neighbors --as-of YYYY-MM-DD --min-score-by et=114,ek=112,te=117,tt=118,tk=116
```

- 화면 문턱(`--min-score-by`)은 「화면에 보이는 편수가 bge-m3 로 계산했을 때와 같아지는 값」이다(맞춤 모델은 점수 눈금이 조금 높다). 자료가 크게 바뀌면 `compare_neighbors.py` 가 내는 값으로 바꾼다.
- 본문 색인에 박사논문이 새로 들어오면 `custom/embed_thesis.py` 로 본문 평균 벡터를 다시 만들어야 한다(모델당 약 50분). `embed_site.py` 가 빠진 논문이 있으면 멈춘다.
- 맞춤 모델의 가중치·벡터는 저장소·사이트에 넣지 않는다. 공개되는 것은 이웃의 번호와 점수뿐이다.
- 성적(끝까지 학습에 쓰지 않은 질의, 상위 10편 적중, bge-m3 조합 → 맞춤 조합): `custom/README.md` 「사이트 반영」.

## 알아 둘 것

- `evaluate.py` 의 질의 표본은 단계별 고정 씨앗이라 어느 단계만 다시 돌려도 같다. dev/test 는 질의를 번갈아 나눈다.
- 현장비평 정답은 「참고문헌의 저자·제목이 글의 필자·제목과 글자까지 같음」으로만 잡는다(단행본 항목 제외).
  평론집 제목과 같은 글 제목은 잘못 잡힐 수 있다.
- 본문 벡터가 없는 박사논문(학맥에서 덧붙인 서지)은 질의로는 받되 후보에서는 뺀다.
- 내려받지 않은 OneDrive 자리 표시 파일은 `build_truth.py` 가 건너뛴다(읽으면 내려받기가 걸려 멈춘 듯 느려진다).

## 질문형 검색 — KCI 학술지 논문 (2026-12-05)

통합검색(`search.html`)의 셋째 칸. 질문 → `/api/kci`(메인 Worker) → 공개 서지와 점수.

| 파일 | 하는 일 |
|---|---|
| `../build_kci_search.py` | 공개 서지(`kci-citations-public.json`) → `site/data/kci/`(서지 묶음 `bib/`, 낱말 색인 `lex/`). 공개 입력만 쓴다 |
| `dev_server.mjs` | 통합검색 로컬 미리보기. `--theses <학술연구 Worker 폴더>` 를 주면 배포 전 학술연구 검색 엔진을 로컬에서 돌린다(이름뿐인 질문 규칙 확인용) |
| `kci_field.py` | 제목+초록 벡터로 「현대문학 / 그 밖」을 가려 `../kci_offfield.json`(그 밖으로 판정된 논문 id)을 낸다. 빌더가 그 논문에는 저자 이름 열쇠를 만들지 않는다 — 같은 이름의 다른 분야 연구자를 거르려는 것 |
| `../worker/kci.mjs` | 순위 계산(뜻 상위 50편 + 제목·저자 낱말 일치, 같은 이름 거르기). Cloudflare 에 기대지 않아 아래 도구들이 같은 코드를 쓴다 |
| `upload_kci_vectorize.py` | 저장소 밖의 제목+초록 벡터를 NDJSON 으로 쪼개 Vectorize 색인 `kcritic-kci-abstracts-v1` 에 올린다(`--apply` 를 붙일 때만) |
| `kci_local.mjs` | Vectorize 대역 — 벡터 파일을 통째로 훑는다 |
| `dev_server.mjs` | 로컬 미리보기 서버(정적 파일 + `/api/kci` 로컬 계산, `/api/find`·`/theses/api/search` 는 운영으로 넘김) |
| `eval_kci_search.mjs` | 평가: 제목을 질문 삼은 인용 찾기·자기 찾기, `--live` 면 표본 질문 20개의 표 |

```
py -X utf8 recommend/kci_field.py --private <추천_시안/private>     # 벡터가 바뀌었을 때만
py -X utf8 build_kci_search.py
node recommend/eval_kci_search.mjs --private <추천_시안/private> --out <결과 폴더> --live
node recommend/dev_server.mjs --private <추천_시안/private> --port 8774
```

벡터에서 평균을 빼지 않는다(한 갈래 안에서 질문과 견줄 때는 순위가 같다). 초록·벡터·NDJSON 조각은 저장소에 넣지 않는다.
