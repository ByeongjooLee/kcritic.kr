# CLAUDE.md — 한국 비평사 온톨로지 프로젝트 지침

AI 어시스턴트가 이 프로젝트에서 작업할 때 따를 규칙. 새로운 결정이 생기면 즉시 이 파일을 업데이트할 것.

**현재 상태 (2026-12-26 기준)** — 수치를 인용할 땐 여기를 먼저 확인하고, 다르면 재빌드 후 이 블록을 갱신할 것.

| 항목 | 값 |
|---|---|
| 수록 비평가 | 1,200인 — 전집 기반 4인(김현 136편·유종호 114편·김우창 109편·황현산 11편) + 『문학과사회』 1–73호(1988–2006) 필자 242명 609편 + 『창작과비평』 107–213호(2000–2026) 검수 해제 2,129편의 필자 (2026-11-14) |
| 수록 비평글 | 3,108편 (`essays/*.xml`) — 전집 370 + 『문학과사회』 609 (창비형 요지·해제·주장 `site/data/v2/mhs_sum/<호>.json` ← `build_mhs_summaries.py`; 작업 폴더 `../문학과사회/`, 반영 스크립트 `../문학과사회/site_prep/`) + 『창작과비평』 2,129 (본문 없는 메타데이터 XML `essays/cb<Item>.xml`, `../문학과사회/changbi_corpus/site_prep/publish_cb.py`) |
| 관계망 | 노드 8,131 / 엣지 19,405 · graph.ttl 105,520 트리플 · `_redirects` 1,998줄(인물 정적 1,996 + 동적 2) |
| 노드 구성 | essay 3,108 · theorist 2,404 · writer 1,419 · critic 1,200 |
| 엣지 구성 | uses_theory 8,966 · subject_of 7,331 · wrote 3,108 |
| 목록 데이터 | writers.json 1,633 · thinkers.json 2,745 · concepts.json 14,800(공개 2,902) |
| 인물 권위 목록 | persons.json 5,932명(2026-12-26 같은 사람 두 줄 21쌍 합침 — 맨 아래 「같은 사람이 두 줄로 올라 있던 인물 합침」) — Wikidata 1,774 · NLK 2,312 (2026-09-30 전수 판정 + 『문학과사회』 2026-10-22 498명·10-25 172명·11-08 1,049명·11-14 737명 추가: NLK 스냅샷 이름·생년·분야 일치만 연결, 11-08 묶음은 전거 비움) · 『창작과비평』 2026-11-10 2,049명 추가(해제 작업의 인물 설명으로 유형 자동 판정, 같은 이름 1명이면 기존 인물로 연결, 전거 비움) · 같은 날 국중 Person 덤프(Person_json_20261008)·Open API 로 창비 새 인물 2,049명 대조: 확정 1,105(국중 서지 제어번호 일치 768), 같은 사람 56묶음 합침, 미확정 430·없음 514(`../문학과사회/changbi_corpus/site_prep/nlk_cb_judged_20261110.tsv`) · 2026-11-14 재검수 통과분으로 204명 추가·국중 대조 확정 91·미확정 52·없음 61, 같은 사람 2묶음 합침(`nlk_cb_judged_20261114.tsv`) · 같은 날 원문 일치 재서술·재검수 통과분으로 168명 추가(전거 비움, `persons_added_cb_20261114_a2.json`) |
| 공식 온톨로지 | **v8** (`critic_v8_schema.rdf` + `critic_v8_data.rdf`) |

---

## 0. 프로젝트 목표

한국 비평사를 노드-엣지 네트워크로 구축. "김우창이 윤동주를 비평할 때 하버마스를 활용했다"는 관계를 TEI XML로 인코딩하고, 웹 시각화로 탐색 가능하게 만든다.

핵심 관계: **비평가 → 비평글 → 작가(비평 대상) / 이론가(개념 활용)**

---

## 1. 보안 규칙 (절대 위반 금지)

- `essays/*.xml` 및 `essays/*.txt` 는 `.gitignore` 에 등록 — **절대 Git 커밋/푸시 금지**
- 저작권 보호 원문. OneDrive/로컬에만 존재
- `site/essays/*.html` 은 메타데이터만 담으며 GitHub에 올라감 (원문 텍스트 없음)
- `build.py` 는 원문 본문을 HTML에 포함시키지 않음. 위반 시 즉시 수정
- **첫 번째 예외 (2026-09-15 연구자 결정) — 태도 판정 게임**: `build_interp_game.py` 가 TEI 태도 표시(`@ana` 의 affirmative/neutral/critical)가 붙은 **문장만** `site/data/interp_game.json` 으로 공개한다(현재 224문장, 김우창 17편). 각 문장에 비평문 제목·수록 단행본을 출처로 싣는다. 대상 확대(다른 비평가, 표시 없는 문장, 앞뒤 문맥 등)는 연구자의 명시적 결정 없이 하지 말 것
- **두 번째 예외 (2026-10-23 연구자 결정) — 개념어 예시 문장**: 개념어 화면에서 그 개념어를 쓴 글마다 **그 개념어가 든 문장 하나**를 연구용 인용으로 보인다. `build.py` `collect_interp_concepts()` 가 개념어마다 한 문장(220자 넘으면 개념어 둘레만)을 고르고, `site/data/v2/examples.json`({글 id: {개념어: 문장}}, 글마다 앞 12개 개념어)·`site/data/concepts.json`(예전 화면)에 싣는다. 문단 전체·앞뒤 문맥·한 개념어에 여러 문장으로 넓히지 말 것
- **문장째로 붙은 개념어 표시는 개념어로 나눠 쓴다 (2026-10-23)**: 김우창 등 42편에 `<interp type="concept">` 가 문장 전체(또는 문장 앞머리 요약 꼬리표 "머리 — 설명")를 감싼 곳이 579곳 있었다. XML은 그대로 두고 `concept_split.json`("글 stem|원래 표시 글의 sha1 앞 12자" → 개념어 1~3개, 원문 없음)으로 빌드 때 바꾼다. 문장 칸의 개념어는 그 문장 안에 글자 그대로 있어 예시 문장에 반드시 들어간다. **새로 인코딩할 때는 개념어 표시를 문장 전체가 아니라 개념어 낱말에만 붙일 것**. 이 표에 없는 새 문장째 표시가 생기면 개념어 이름이 문장이 되니 빌드 뒤 `site/data/v2/essays.json` 개념어 길이(20자 넘는 것)를 확인
- **세 번째 예외 (2026-10-23 연구자 결정) — 프로필 인용 문맥**: 작가·이론가 프로필에서 인물이 나온 자리마다 **인물이 나온 문장 하나**(그 문장이 40자보다 짧으면 다음 문장까지, **두 문장을 넘지 않음**, 300자 넘으면 인물 둘레만)를 보인다. build.py `collect_person_contexts` → `_mention_sentence`. 예전처럼 `<p>` 문단 전체를 싣지 말 것. 이번 빌드에서 만들지 않은 옛 프로필(분류 변경·not_person)은 빌드가 리다이렉트로 덮어 옛 문맥을 남기지 않는다
- 판정 수집기 `../판정수집_AppsScript.gs` 는 운영자 메일 주소를 담고 있어 **저장소 밖(부모 폴더)** 에 둔다. 저장소·사이트 코드에는 웹 앱 URL(`site/data/game_config.json`)만 들어간다
- `.env.example` 도 배포 제외 (`.assetsignore`) — 실값은 없어도 어떤 키를 쓰는지 스캐너에 알려주는 힌트가 됨
- **글 찾기 본문 색인 `worker/private/` 은 공개 금지 (2026-10-22)**: 본문 희귀어 역색인(원문에서 만든 낱말→글 번호)은 `.gitignore`·`.assetsignore` 로 막혀 있고 Worker 번들에만 들어간다. GitHub 공개 저장소에 올리거나 정적 파일로 내보내지 말 것. 본문 구간 벡터도 만들어 공개하지 않는다(임베딩 역추적으로 원문 일부 복원 가능). 공개되는 `site/data/find/` 벡터는 메타데이터(제목·개념어·인물)에서만 만든다
- **방문 통계 (2026-10-25)**: `kc-stat.js`(kc.js `shell()`·kc-shell.js 가 불러옴)가 화면을 열 때·머리말 검색 때 `POST /api/hit` 를 보내고, Worker 가 D1 `kcritic-stats` 의 `hits(day, kind, k, n)` 에 날짜(한국 시각)·항목별 건수만 +1 한다(표: `worker/stats.sql`). **IP·쿠키·방문자 식별자는 저장하지 않는다** — IP 는 분당 요청 상한을 셀 때 메모리에서만. (예외, 2026-12-12 연구자 결정: 「AI 기반 검색 켜기」를 켜고 질문한 경우에 한해, 한 사람 하루 20질문 한도를 세려고 IP 를 그날 날짜와 함께 서버 비밀값으로 HMAC 한 값(16자)과 질문 수를 D1 `tally` 에 그날 하루 두고 다음 날 지운다 — IP 자체는 저장하지 않는다. 아래 「한 사람 하루 한도」.) 방문 = 그 탭에서 처음 연 화면(sessionStorage). 봇 UA·엉뚱한 키는 버린다. 14개월 넘은 기록은 지운다. 조회는 `GET /api/stats`(Authorization: Bearer `STATS_TOKEN` 비밀값, CORS 허용) — **통계 화면은 사이트·저장소에 두지 않는다**(연구자 결정): 관리자 컴퓨터의 `../kcritic_방문통계.html`, 토큰은 `../관리자_통계_토큰.txt`. 관리자 브라우저는 `?nostat=1` 로 한 번 열면 통계에서 빠진다. 글 찾기 질문은 `/api/find` 에서 센다(`ns=1` 이면 안 셈)
- `/api/find` 응답에는 질문 벡터와 '질문에 있던 낱말 → 글 번호'만 담는다. 원문 문장을 돌려주는 경로를 만들지 말 것

### API 서버(`neo4j_api.py`) 보안 규칙 — 2026-09-07 강화

정적 사이트가 아니라 **`https://kcritic-api.onrender.com` 이 실제 공격면**이다. 아래를 되돌리지 말 것.
> 2026-10-25 현황: 이 서버는 **기여하기·관리 화면용으로만 살아 있다** — `contribute.html` 이 `POST /contribute`, `admin.html` 이 `/admin/*` 를 부른다(제출은 서버 디스크의 JSON 파일, Neo4j 안 씀). `/ask`(GraphRAG)·`/stats` 는 Neo4j 에 기대는데 Neo4j 는 구자료라(§4 「Neo4j — 구자료」) 연결이 끊겨 `/stats` 가 500 이고, `/ask` 를 부르는 페이지는 없다. 아래 규칙은 서버가 떠 있는 동안 그대로 지킨다.
> 2026-10-29 점검(Render 10-27 보안 안내 — eMudhra 중간 CA 키 유출·Node.js·PHP2Shell — 를 받고): 라이브 API 는 HEAD 와 같은 보안 코드다(CORS 가 kcritic.kr 만 허용·X-Admin-Token 헤더 = 2026-09-15 강화판). 인증서는 Render 가 관리하는 Google Trust Services 와일드카드(`*.onrender.com`, 2026-09-21 발급·12-20 만료)라 eMudhra 와 무관하고, Node.js·PHP 는 쓰지 않는다. **외부에서 확인 못 한 것**: 마지막 빌드 일시, Python 버전(`.python-version` 없음 → 서비스 생성 시점 기본값), 설치된 certifi 등 패키지 버전(`requirements.txt` 가 버전을 고정하지 않아 빌드 캐시에 따라 옛 판일 수 있음). 확인은 Render 대시보드 Deploys 페이지와 Shell `pip list`. 권장 조치: certifi ≥ 2026.10.23 을 포함해 버전 고정 + `.python-version` 추가 + 「Clear build cache & deploy」. GitHub Deployments 에 남은 `kcritic-api / production` 기록(2026-07)은 Railway 시험 배포(inactive)라 Render 와 무관.

- **`/ask` 의 Cypher 는 반드시 `assert_read_only()` 를 통과시킨 뒤 실행**한다. LLM이 만든 쿼리를 그대로 `run_cypher` 에 넘기면 프롬프트 인젝션으로 `MATCH (n) DETACH DELETE n` 이 실행돼 DB가 통째로 지워진다
- `run_cypher` 는 `default_access_mode=READ_ACCESS` 세션을 쓴다 (검증과 이중 방어)
- **CORS `allow_origins=["*"]` 금지** — `ALLOWED_ORIGINS` 목록으로만. `*` 이면 아무 사이트나 방문자 브라우저로 `/ask` 를 불러 Anthropic 사용료를 전가할 수 있음
- 유료 API를 부르는 경로(`/ask`, Gemini 배치)는 **`check_global_budget()` 필수** — IP 위조로 개별 한도를 우회해도 비용이 무한정 늘지 않게
- `/contribute` 에도 `check_rate` 적용 유지. 없으면 자동 제출로 디스크를 채우고 10건마다 Gemini 배치가 돌아 비용이 증폭됨
- Pydantic 모델 필드는 전부 `max_length` 를 갖는다
- **Gemini 로는 제안 유형과 「상세 내용」만 넘긴다 (2026-11-22)**: `gemini_normalize()` 는 `GEMINI_FIELDS`(`type`·`detail`)와 순번만 보내고, 돌려받은 것에서도 `detail` 만 원래 기록에 얹는다(`_merge_normalized` — 순번·형·길이가 맞을 때만). 제안자의 이름·전자우편·소속·접수 번호를 Google 로 보내지 말 것 — 참여하기는 사이트의 연락·정정 창구이고 화면(`contribute.html`·`data.html`)에 그렇게 적혀 있다. 그전에는 기록 전체를 보냈고 돌려받은 JSON 으로 기록을 통째로 바꿨다. 검사 `py -X utf8 -m unittest tests.test_contribute_privacy`(Gemini 를 실제로 부르지 않음). **이 수정은 Render 서버가 새 코드로 다시 배포돼야 라이브에 적용된다** — `data.html` 의 문구가 사실이 되려면 사이트보다 API 서버가 먼저(또는 함께) 올라가야 한다
- `EmailStr` 사용 금지 — `email-validator` 패키지가 `requirements.txt` 에 없어 기동이 실패한다. 정규식 검증으로 대체돼 있음
- 환경변수는 `_env()` 가 `NEO4J_*` 와 `AURA_*` 를 모두 허용한다 (과거 이름 불일치로 운영 Neo4j 연결이 끊겨 `/stats` 가 500이었음)

---

## 2. 실제 폴더 구조

```
critic-ontology/
├── essays/                  ← 로컬 전용 (gitignored)
│   ├── *.xml                ← TEI XML 원문 인코딩
│   └── *.txt                ← 원문 텍스트 (XML 작업 전 저장)
├── schema/
│   └── korean-critique-schema.xsd   ← v5 활성본 (부모 폴더에 버전 아카이브)
├── site/
│   ├── essays/              ← build.py 출력: 메타데이터 HTML (GitHub 포함)
│   │   └── *.html
│   ├── critics/             ← build.py 출력: 비평가 프로필 HTML (GitHub 포함)
│   │   └── {critic-id}.html
│   ├── writers/             ← build.py 출력: 작가 프로필 HTML (GitHub 포함)
│   │   └── {person-id}.html
│   ├── thinkers/            ← build.py 출력: 이론가 프로필 HTML (GitHub 포함)
│   │   └── {person-id}.html
│   ├── data/
│   │   ├── graph.json       ← build.py 출력: 관계망 데이터
│   │   ├── critics.json     ← build.py 출력: 비평가 목록 데이터
│   │   ├── writers.json     ← build.py 출력: 작가 목록 데이터
│   │   ├── thinkers.json    ← build.py 출력: 이론가 목록 데이터
│   │   ├── concepts.json    ← build.py 출력: 개념어 색인
│   │   ├── graph.ttl        ← build.py 출력: RDF Turtle LOD 직렬화
│   │   ├── criticism.json   ← convert_criticism.py 출력: 2000년대 비평 데이터
│   │   ├── evaluations.json ← build_evaluations.py 출력: 태도 평가 대기열·판단
│   │   ├── interp_game.json ← build_interp_game.py 출력: 판정 게임 문장 224개 (§1 예외)
│   │   ├── game_config.json ← 판정 수집 웹 앱 URL (비어 있으면 브라우저 보관 모드)
│   │   └── bibliography.json ← convert_phd.py 출력: 선행연구 데이터
│   ├── graph.html           ← 예전 주소: 루트 `graph.html`(관계망 2판)로 #id 를 넘겨준다
│   ├── graph_full.html      ← 예전 관계망(Cytoscape.js, 1,944개 점 전체) 그대로 보관
│   └── sparql-bundle.js     ← Comunica + N3 로컬 번들 (ask.html SPARQL 탭)
├── index.html               ← 비평글 목록 (메인, essay-card 수동 관리)
├── critics.html             ← 비평가 목록 탭
├── writers.html             ← 작가 목록 탭
├── thinkers.html            ← 이론가 목록 탭
├── concepts.html            ← 개념어 탭
├── research.html            ← 선행연구 탭
├── criticism.html           ← 2000년대 비평 탭
├── ask.html                 ← 질문하기 탭 (SPARQL 탭만 동작 — 브라우저 Comunica 로 graph.ttl 질의. 자연어 GraphRAG 는 「준비 중」 안내만)
├── contribute.html          ← 기여하기 탭
├── about.html               ← 소개 탭 (수치·로드맵 하드코딩 — 갱신 시 §17과 함께 고칠 것)
├── admin.html               ← 관리 화면 (네비 미노출)
├── sparql.html              ← SPARQL 단독 페이지 (네비 미노출 — ask.html 내 탭으로 대체)
├── 404.html                 ← 자체 완결형 404 (§11 참조)
├── style.css                ← 공유 스타일 (반응형 포함)
├── evaluate.html            ← 태도 평가 탭 = 문장 단위 태도 판정 게임 (순위 배너, Apps Script 로 전송)
├── evaluate-essay.html      ← (비평문×작가) 태도 평가 연구자 도구 (브라우저 저장 + 파일 내보내기, 네비 미노출)
├── build.py                 ← TEI XML → HTML + JSON + TTL 빌드 스크립트 (Neo4j 동기화는 `--neo4j` 일 때만, 구자료)
├── build_evaluations.py     ← 평가 대기열 생성 (build.py 이후 실행)
├── build_interp_game.py     ← 판정 게임 문장 추출 → site/data/interp_game.json (build.py 이후 실행)
├── paper_stats.py           ← 논문 표·질의 수치 재현 (rdflib 필요)
├── persons.json             ← 인물 권위 소스 (LOD URI, Wikidata 등) — 슬러그 키
├── id_map.json              ← 슬러그 ↔ 숫자 xml:id 매핑 (build.py가 우선 참조)
├── critic_v8_schema.rdf     ← 공식 OWL 스키마 (배포·다운로드 대상)
├── critic_v8_data.rdf       ← 공식 OWL 데이터 (파일럿 스냅샷 152 개체)
├── neo4j_api.py             ← FastAPI 서버(Render 배포). 사이트가 쓰는 건 /contribute·/admin/* 뿐, /ask·/stats 는 Neo4j 구자료라 미사용
├── neo4j_load.py            ← graph.json → Neo4j 단독 로드 스크립트 (구자료)
├── verify_lod.py            ← LOD QID 검증 (§14 워크플로우)
├── suggest_qid_fixes.py     ← QID 교정 후보 제안
├── enhanced_qid_search.py   ← 외국 인물 영문명 재검색
├── apply_qid_fixes.py       ← 교정 CSV → persons.json 반영
├── sync_xml_refs.py         ← 교정값 → essays XML ref 동기화
├── verify_encykorea.py      ← encykorea ↔ Wikidata P9475 교차검증
├── enrich_en_names.py       ← 외국 인물 영문 레이블 보강
├── essays_backup_qidfix/    ← sync_xml_refs.py 백업 (gitignored)
├── deploy.ps1               ← build + commit + push + wrangler deploy 일괄
├── .env                     ← Neo4j(구자료)/Anthropic 크레덴셜 (gitignored, 절대 커밋 금지)
├── .assetsignore            ← Cloudflare 배포 제외 목록 (§11 주의사항 필독)
├── wrangler.jsonc           ← Cloudflare Workers 배포 설정
├── .gitignore
└── CLAUDE.md                ← 이 파일
```

> `convert_phd.py` · `convert_criticism.py` 는 저장소가 아니라 **부모 폴더(`온톨로지/`)** 에 있다. 출력만 `critic-ontology/site/data/` 로 들어온다.

---

## 3-0. 사이트 2판 (2026-10-22 공개)

첫 화면·탐색·개체 페이지를 새 체계로 바꿨다. 해외 DH 포털(프린스턴 Shakespeare and Company Project, 알토대 Sampo 포털)의 '관점 + 패싯 + 결과 보기' 구조를 따랐다.

| 파일 | 역할 |
|---|---|
| `index.html` | 첫 화면 — 글 찾기 검색창, 관점 카드 4, 컬렉션, 분석·참여 |
| `explore.html?p=find\|essays\|people\|concepts\|venues` | 관점별 탐색. 왼쪽 패싯(개수는 다른 조건을 반영), 오른쪽 목록·표·분석, CSV 내려받기 |
| `entity.html?t=person\|essay\|concept\|issue&id=` | 개체 페이지 — 유형 표시, 외부 전거, 핵심 수, 탭, 오른쪽 기본 정보·IRI |
| `kc.css` `kc.js` | 디자인 체계(흰 바탕·먹색·강조색 하나·유형별 고정 색)와 공통 머리글·바닥글 |
| `kc-find.js` | 글 찾기 브라우저 엔진 (아래) |
| `list.html` | 예전 첫 화면(카드 488개). 바닥글에서만 연결. `../문학과사회/site_prep/make_cards.py` 가 여기에 『문학과사회』 카드를 넣는다 |

- **주 메뉴(모든 페이지 동일)**: 글 찾기 · 글 · 인물 · 개념어 · 지면 · 관계망 · 질문하기 · 소개. 예전 페이지(critics/writers/thinkers/concepts/research/criticism/evaluate/contribute/about/ask/sparql/admin/list, site/graph.html, build.py 템플릿 4곳)의 `<nav class="site-nav">` 도 이 8개로 맞췄다. 태도 평가·선행연구·2000년대 비평·기여하기는 2판 바닥글에서 연결
- **바닥글에서 「데이터와 출처 · 이용 조건」(`data.html`)으로 간다 (2026-11-21)** — 운영 주체·이용 조건·자료별 출처 안내. 원본은 `site/data/datasets.json`, 맨 아래 「데이터와 출처 · 이용 조건 안내」 절 참조
- 2판 페이지는 '비평글' 대신 **'글'** 이라고 부른다 (좌담·심사평 등 비평 외 글도 포함하므로)
- **잡지 원문 안내**: 원문을 제공하지 않는 대신 발행처 공식 페이지로 연결한다. 『문학과사회』 → https://moonji.com/literatureAndSociety/intro (문학과지성사 소개·구독, 호별 과월호 목록은 없음). 등록은 build.py `JOURNAL_LINKS`(현행 글 페이지 출처 칸·안내문)와 kc.js `VENUE_LINK`(2판 글·호 페이지) 두 곳을 같게
- 데이터: `site/data/v2/{essays,people,concepts,issues}.json` ← `py build_site_v2.py` (build.py 다음). 호별 목차는 `../문학과사회/encode_ledger.json` 이 있을 때 다시 만든다. 『창작과비평』 목차(목차만, 본문·요약 없음)는 `site/data/v2/issues_cb.json`(호 목록)·`issues_cb_items.json`(호별 항목) ← `py build_changbi_toc.py`(입력 `../문학과사회/changbi_corpus/data/{issues,toc}.jsonl`·`summary/plan.json` 의 창작 판정, 입력이 없으면 기존 파일 유지). 지면 화면 `explore.html?p=venues&mag=cb`, 호 화면 `entity.html?t=issue&id=cb001`(기사는 창비 웹진 Item 으로 연결). 검수 통과 해제·주장은 `changbi_summaries.json`(글 화면 `entity.html?t=essay&id=cb<Item>` — 『문학과사회』 글 화면과 같은 틀: 요지·해제·해제 키워드·주장·근거·키워드 공유 글·같은 호 해제, 원문은 창비 웹진. 호 화면 목차는 해제 있는 글을 이 화면으로 연결), 낱말 검색 색인은 `site/data/v2/cb_search.json` ← `build_changbi_search.py`(두 창비 빌더가 끝에 부름; 비평·산문 한 줄 = Item·호·연도·표제·필자·난·키워드·요지) — 상단 검색(kc.js `cbSearch`·kc-shell.js)·현장비평 글 찾기(`explore.html` 「『창작과비평』에서 찾은 글」)·통합검색(search.js — 현장비평 칸 한 목록에 인코딩 비평 뜻 검색 결과와 창비 낱말 검색 결과(문장은 낱말로 나눠 맞은 수순)를 번갈아 놓고 줄마다 지면 표기)이 읽는다(2026-11-10). 「글」 탭·첫 화면·소개의 글 수에는 검수 해제 글(kc.js `cbEssays()`, 컬렉션 `cb`, 필자 id `cb:이름`, 키워드는 `kw` 패싯)을 더하되 인물·개념어·관계망에는 넣지 않는다

### 글 찾기 (2026-10-22)
작업도구/추천 「읽을 글 찾기」 2판을 kcritic 글에 옮긴 것. **DeepSeek(질문 해석·재순위)은 쓰지 않는다**(연구자 결정).
- 점수 = 뜻 0.62 + 낱말 0.23 + 인물 관계 0.15. 뜻 = bge-m3 글 전체 0.55 + 칸별(제목·개념어·인물) 최고 0.45. 낱말 = 개념어·인물 정확 일치(idf)·부분 일치·글자 2-gram BM25·**본문 희귀어**(Worker 조회)·드문 말 가산. 인물 관계 = 질문 속 인물이 쓴/다룬/인용한 글(「~가 쓴」「~를 인용한」「~론」 규칙)
- 구성: 브라우저(`kc-find.js`)가 공개 벡터 `site/data/find/{vec.bin,vocab.bin,meta.json}`(int8, 약 15MB — 2026-11-14 글 2,909편·어휘는 개념어·인물 2편 이상; 『창작과비평』은 글 전체 벡터에 공개 해제를 더하고 본문 희귀어 색인도 해제에서 만들며 원문은 쓰지 않음, 희귀어 색인은 줄기 형태만 실어 Worker 번들을 무료 한도 안으로)로 계산. `/api/find`(Worker `worker/index.js`)는 Workers AI `@cf/baai/bge-m3` 질문 벡터 + 비공개 본문 희귀어 조각(`worker/private/bodylex/*.txt` 256개, FNV-1a)만 돌려준다. Worker CPU 를 거의 쓰지 않아 무료 한도(10ms) 안
- 색인 다시 만들기(글이 바뀌면): `py build.py` → `py build_site_v2.py` → `<ocr_train venv python> -X utf8 find/build_find.py`(GPU, 1분). 벡터와 essays.json 순서가 어긋나도 id 로 맞추며, 벡터 없는 글은 낱말·관계로만 찾힌다
- 평가: 정답 정해진 질문 46개(`../site_proto/v2/find/eval_set.json`). 운영 구성 MRR 메타 0.903 / 본문 0.852 (로컬 GPU 서버판은 본문 구간 벡터까지 써서 0.903 / 0.938, 1판 0.933 / 0.293). Node 대조: `node ../site_proto/v2/find/node_parity.js`
- 시안·로컬 서버판·평가 도구는 저장소 밖 `../site_proto/v2/` 에 있다

## 3. 사이트 구조 (네비 탭 12개)

| 탭 | 파일 | 설명 |
|---|---|---|
| 비평글 | `index.html` | 수록 비평글 카드 목록 |
| 비평가 | `critics.html` | 비평가 카드 그리드 → 클릭 시 프로필 페이지 |
| 작가 | `writers.html` | 비평 대상 작가 목록 → 클릭 시 프로필 페이지 |
| 이론가 | `thinkers.html` | 비평에서 인용된 이론가 목록 → 클릭 시 프로필 페이지 (인용 문맥 포함) |
| 관계망 | `graph.html` (루트) | 관계망 2판: 한 사람·글을 가운데 둔 1단계 이웃 SVG, 「비슷한 사람」(코사인), 세기 「글 수 / 특이도」, 구조 속 위치(`site/data/v2/graph_metrics.json`). 예전 화면은 `site/graph_full.html` |
| 개념어 | `concepts.html` | 개념어 색인 + 사용 에세이 목록 (좌우 분할 UI) |
| 선행연구 | `research.html` | 박사·KCI 논문 작가 중심 검색 |
| 2000년대 비평 | `criticism.html` | 2000년대 시 문학 비평 136건, 연대/대상/주제/논쟁 필터 |
| 질문하기 | `ask.html` | SPARQL 탭(브라우저 Comunica, `site/data/graph.ttl` — 서버 불필요). 자연어 GraphRAG 는 「준비 중」(Neo4j 구자료) |
| 태도 평가 | `evaluate.html` | 태도 표시 문장 224개 판정 게임 · 인코더 표시/참여자 분포 공개 · 판정 순위 배너 (비평문×작가 도구 `evaluate-essay.html` 로 연결) |
| 기여하기 | `contribute.html` | 참여·기여 안내 |
| 소개 | `about.html` | 프로젝트 소개·통계·기술 구성·로드맵 |

네비 미노출 페이지: `admin.html`(관리), `sparql.html`(ask.html 내 탭으로 대체), `404.html`.

### 네비게이션 경로 (파일 위치별)

**네비 항목은 build.py 템플릿에 하드코딩**되어 있다. 탭을 추가·삭제하면 루트 HTML 전부 + build.py의 네 군데 템플릿(essay·critics·writers·thinkers 프로필)을 함께 고쳐야 한다.

- 루트 페이지 — **12개 전부**: `비평글`, `비평가`, `작가`, `이론가`, `관계망`(`site/graph.html`), `개념어`, `선행연구`, `2000년대 비평`, `질문하기`, `기여하기`, `소개`
- `site/essays|critics|writers|thinkers/*.html` (build.py 생성) — **11개** (`기여하기` 제외): `../../index.html`, `../../critics.html`, `../../writers.html`, `../../thinkers.html`, `../graph.html`, `../../concepts.html`, `../../research.html`, `../../criticism.html`, `../../ask.html`, `../../evaluate.html`, `../../about.html`
- `site/graph.html` — `../index.html`, `../critics.html`, `../writers.html`, `../thinkers.html`, `graph.html`, `../concepts.html`, `../research.html`, `../criticism.html`, `../ask.html`, `../evaluate.html`

> 알려진 불일치: 하위 페이지 네비에만 `기여하기`가 빠져 있다. 의도한 것인지 확인 필요 — 맞추려면 build.py 템플릿 4곳에 `../../contribute.html` 추가.

---

## 4. 빌드 워크플로우

### TEI XML → 사이트

```powershell
cd critic-ontology
py build.py
```

build.py 출력:
- `site/essays/{stem}.html` — 메타데이터 HTML (원문 없음, 저작권 고지 포함)
- `site/critics/{critic-id}.html` — 비평가 프로필 HTML
- `site/writers/{person-id}.html` — 작가 프로필 HTML
- `site/thinkers/{person-id}.html` — 이론가 프로필 HTML (인용 문맥: 인물이 나온 문장, 두 문장 이내)
- `site/data/graph.json` — 관계망 노드/엣지 데이터
- `site/data/critics.json` — 비평가 목록 데이터
- `site/data/writers.json` — 작가 목록 데이터 (encykorea, nlk, ref 포함)
- `site/data/thinkers.json` — 이론가 목록 데이터 (context_count 포함)
- `site/data/concepts.json` — 개념어 색인 (concepts.html 전용, 관계망 노드 아님 — §5 참조)
- `site/data/graph.ttl` — RDF Turtle 직렬화 (v8 온톨로지 준거, 20,689 트리플, 끊긴 인물 IRI 0)

빌드 끝의 Neo4j 동기화는 기본으로 건너뛴다(2026-10-25, Neo4j 구자료). 로컬 DB 를 일부러 갱신할 때만 `py build.py --neo4j`.

**빌드 후 필수 검증** — `py build.py` 를 2회 연속 실행하고 `site/data/` 산출물이 바이트 단위로 동일한지 확인할 것(§13 결정성 규칙).

### 평가(태도) 대기열 생성

```powershell
cd critic-ontology
py build_graph_metrics.py    # build_site_v2.py 다음: site/data/v2/graph_metrics.json (연결·매개 중심성, Louvain 군집 seed 42, 참여 계수). networkx 필요
py build_evaluations.py      # build.py 실행 후에 돌릴 것 (graph.json 을 읽는다)
```

- 출력: `site/data/evaluations.json` (웹 UI 적재) · `../평가작업목록.xlsx` (연구자 배포용)
- 평가 단위는 **(비평문 × 대상작가) 쌍 1,624개** — `cito:discusses` 엣지 하나가 판단 항목 하나
- 기존 판단은 재생성해도 보존된다(`judgements` 배열을 읽어 되쓴다)

**평가 데이터를 본체 그래프에 병합하지 말 것.** 다른 트리플은 외부 전거로 대조 가능한 사실이라
불일치가 오류지만, 태도 판정은 외부에 정답이 없는 해석이라 **불일치 자체가 데이터**다.
같은 항목에 복수의 판단이 쌓이면 덮어쓰지 않고 판단자·일시와 함께 모두 보존한다.

**`evaluate-essay.html` 에는 원문 문장을 넣지 않는다** (§1). 서지 정보와 비평문 페이지 링크만 제공하며,
비평문을 읽은 연구자를 판단자로 전제한다.

### 태도 판정 게임 (문장 단위)

```powershell
cd critic-ontology
py build_interp_game.py      # build.py 실행 후 (graph.json 에서 제목·연도·비평가를 읽는다)
```

- 출력: `site/data/interp_game.json` — `interp`/`quote` 의 `@ana` 에 태도 값이 있는 문장. 점 표시(텍스트 없는 `<interp/>`)는 문장 전체 판정, 텍스트가 있으면 그 범위를 강조
- 항목 ID = `{stem}#{sha1(stem|span|sentence)[:10]}` — XML 순서가 바뀌어도 유지되지만 **문장·범위 텍스트를 고치면 ID가 바뀌어 기존 판정과 끊긴다**
- 줄 단위 개념어 꼬리표(`<interp type="concept">…</interp>` 뒤에 줄바꿈)는 원문이 아니므로 문장에서 뺀다
- 수집: `evaluate.html` → `game_config.json` 의 Apps Script 웹 앱에 `text/plain` POST → 운영자 Google 시트에 누적 + 매일 요약 메일. 순위는 GET(60초 캐시), 기준은 **uid별 서로 다른 문장 수**(재판정은 마지막 것만)
- 수집기 코드는 `../판정수집_AppsScript.gs` (배포 순서는 파일 머리 주석). 고친 뒤에는 Apps Script 에서 **새 버전으로 재배포**해야 반영된다
- 수집기 안전장치를 되돌리지 말 것: 항목 ID는 공개 `interp_game.json` 과 대조, 판정값 화이트리스트, uid·전체 시간당 한도, 닉네임 `= + - @` 시작 거부(시트 수식 주입), uid 비공개(순위에는 해시 태그만)
- 시트의 판정도 본체 그래프에 병합하지 않는다 — 위 원칙과 같다

### 박사논문 데이터 변환

```powershell
cd ..   # 온톨로지/ 디렉터리에서
py convert_phd.py
```

- 입력: `200805_현대문학_박사논문.xlsx` (1,528건)
- 출력: `critic-ontology/site/data/bibliography.json`
- `WRITER_NODE_MAP` 에 작가명 → 노드 ID 매핑 추가하면 노드 연결 확장

### 2000년대 비평 데이터 변환

```powershell
cd ..   # 온톨로지/ 디렉터리에서
py convert_criticism.py
```

- 입력: `2000-2020년대 시 문학 진단 비평(목록) (1).xlsx` (3 시트, 총 136건)
- 출력: `critic-ontology/site/data/criticism.json`
- 엑셀에 subject(대상), topic(주제), debate(논쟁) 컬럼 추가 후 재실행하면 필터 UI에 자동 반영
- COL 인덱스: no=0, year=1, title=2, author=3, journal=4, pages=5, note=6, subject=7, topic=8, debate=9

### Neo4j — 구자료 (2026-10-25)

**사이트는 Neo4j 를 쓰지 않는다.** 질문하기 탭은 `graph.ttl` 을 브라우저에서 SPARQL 로 질의하고(서버 불필요), 자연어 GraphRAG 는 「준비 중」 안내만 있다. Render 의 `neo4j_api.py` 는 기여하기(`/contribute`)·관리(`/admin/*`)용으로만 살아 있고 그 경로는 Neo4j 를 쓰지 않는다. Aura·로컬 Neo4j 의 데이터는 예전 빌드의 스냅샷이다.
- `py build.py` 는 Neo4j 동기화를 하지 않는다. `sync_neo4j()` 는 `MATCH (n) DETACH DELETE n` 후 다시 넣으므로, 로컬 DB 를 일부러 갱신할 때만 `py build.py --neo4j`
- 비평글을 추가·공개할 때 Neo4j 재적재는 필요 없다(사이트 반영 = build.py → build_site_v2.py → 배포)
- GraphRAG 를 다시 살리려면 Neo4j(Aura) 재적재, `/stats` 복구, `ask.html` 연결이 함께 필요하다 — 그때 이 절을 고칠 것

수동 로드가 필요할 때(구자료 갱신):
```powershell
cd critic-ontology
py neo4j_load.py
```

### GraphRAG API 서버 실행 (구자료 — 사이트 미사용)

```powershell
cd critic-ontology
py -m uvicorn neo4j_api:app --reload
```

- 포트: 8000. ask.html이 `http://127.0.0.1:8000/ask`에 POST 요청
- Neo4j Desktop이 실행 중이어야 함
- `.env` 파일에 `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `ANTHROPIC_API_KEY` 필요
- 엔드포인트: `GET /` (헬스체크), `POST /ask` (GraphRAG 질의), `GET /stats`

### 새 비평가 추가 절차

비평집·전집을 새로 인코딩하기 전에 반드시 먼저 수행.

1. **NLK Person RDF 조회** (`온톨로지/Person_rdf_20260401/*.rdf`)
   - 이름 검색 → `schema:jobTitle` / `nlon:fieldOfActivity` 로 문학 관련 항목 필터
   - 해당 블록의 `rdf:about` → NLK URI 추출
   - `owl:sameAs` 에서 Wikidata QID, VIAF, ISNI 추출
2. **persons.json 등록** — 슬러그 키(`p-{slug}`)로 추가:
   ```json
   "p-hwang-hyonsan": {
     "label": "황현산",
     "role": "critic",
     "wikidata": "Q12625944",
     "encykorea": null,
     "nlk": "http://lod.nl.go.kr/resource/KAC201208718",
     "isni": "000000004542828X",
     "viaf": "http://viaf.org/viaf/12101125",
     "encykorea_work": null
   }
   ```
3. **Git commit** — persons.json만 단독 커밋 후 push
4. 이후 TEI XML에서 `ref="#p-{slug}"` 로 참조 → build.py가 자동으로 LOD 링크 연결

> 작가(writer)·이론가(theorist) 신규 등록도 동일한 절차. 외국 인물은 NLK RDF 대신 Wikidata API 사용 (섹션 13 참조).

### 새 비평글 추가 절차

1. 원문 텍스트를 `essays/{stem}.txt` 저장
2. `essays/{stem}.xml` 생성 및 TEI 인코딩
3. `py build.py` 실행 (사이트 데이터 갱신. Neo4j 는 구자료라 동기화 안 함)
4. build 결과 확인: graph.json 노드·엣지, concepts.json 개념어·excerpt
5. `index.html` 에 essay-card 추가
6. Git diff 확인 (essays/, .env 제외) → push

### 파일명 규칙

`{비평가-슬러그}_{대상-슬러그}_{연도}.xml`

- 특정 작가 없는 에세이(시평·사회비평 등): `{비평가-슬러그}_{주제-슬러그}_{연도}.xml`
  예: `yu-jongho_freedom-name_1960.xml`

### sourceDesc 출처 기재 규칙

**초출지 있는 경우:**
```xml
<bibl>
  <title>에세이 제목</title>
  <date when="1960">1960</date>
  <note>《현대문학》, 1960년 9월호. 수록: 『비순수의 선언 — 유종호 전집 1』, 민음사, 1995</note>
</bibl>
```

**초출지 미상인 경우:**
```xml
<bibl>
  <title>에세이 제목</title>
  <date when="1960">1960</date>
  <note>초출지 미상 (1960). 수록: 『비순수의 선언 — 유종호 전집 1』, 민음사, 1995</note>
</bibl>
```

**전집 수록 시 대체·편집 사항은 note에 추가:**
```
전집 편집 시 「원래 글 제목」을 대체하여 수록.
```

### 특정 작가 없는 에세이 처리

정치·사회 시평, 문학론, 비평론 등 비평 대상 작가가 없는 에세이:
- `subject` 없이 비평가 단독 에세이로 처리
- 이론가로 인용된 인물은 `role="foreigner scholar"` 또는 `role="scholar"`로 마크업 → `uses_theory` 엣지 생성
- graph.json에서 `wrote` 엣지만 생성 (subject_of 없음)

---

## 5. graph.json 형식

```json
{
  "nodes": [
    { "id": "p-kim-uchang", "label": "김우창", "type": "critic",
      "ref": "https://www.wikidata.org/wiki/Q17129594", "degree": 4 },
    { "id": "kim-uchang_yun-dongju_1985", "label": "윤동주의 시와 근대적 자아",
      "type": "essay", "year": "1985", "degree": 3 },
    { "id": "p-yun-dongju", "label": "윤동주", "type": "writer", "degree": 3 }
  ],
  "edges": [
    { "source": "p-kim-uchang", "target": "kim-uchang_yun-dongju_1985",
      "type": "wrote", "weight": 1 },
    { "source": "kim-uchang_yun-dongju_1985", "target": "p-yun-dongju",
      "type": "subject_of", "weight": 1 }
  ]
}
```

- `node.degree` — 연결 엣지 수 합산 (weight 반영). 노드 크기에 반영
- `edge.weight` — 같은 source→target 쌍 반복 횟수. 엣지 굵기에 반영
- `node.type`: `critic` | `writer` | `theorist` | `essay`
- `edge.type`: `wrote` | `subject_of` | `uses_theory`

> **개념어는 관계망 노드가 아니다.** 과거에는 `concept` 노드와 `uses_concept` 엣지를 만들었으나 현재 build.py는 생성하지 않는다. 개념어가 사는 곳은 두 군데다:
> - `concepts.json` → `concepts.html` 색인 (UI)
> - `graph.ttl` 의 에세이별 `dcterms:subject "개념어"@ko` **리터럴** (RDF·SPARQL, 현재 4,258건)
>
> 즉 SPARQL로는 개념어를 조회할 수 있지만 Cytoscape 관계망에는 그려지지 않는다. graph.json에 개념어 노드를 되살리려면 build.py 신규 구현 + `site/graph.html` 필터·색상표 수정이 함께 필요하다.

---

## 6. concepts.json 형식

```json
[
  {
    "name": "인간모멸",
    "slug": "인간모멸",
    "essay_count": 2,
    "essays": [
      { "stem": "yu-jongho_son-changsub_1959", "title": "모멸과 연민 — 손창섭론", "year": "1959",
        "excerpt": "손창섭의 작업은 인간의 추태를 집요하게 폭로하는..." },
      { "stem": "yu-jongho_confession_1961", "title": "고백이라는 것", "year": "1961",
        "excerpt": "이상이나 꿈을 치몽으로 부정하는 작가에게..." }
    ]
  }
]
```

- `concepts.html`에서 fetch해 좌측 목록 / 우측 에세이 상세 UI로 표시
- 빈도(essay_count) 내림차순 정렬
- `interp[type='concept']` 텍스트가 그대로 `name`. 같은 개념이 여러 에세이에 반복 출현 시 essay_count 증가
- `excerpt`: build.py가 해당 interp의 부모 `<p>`/`<s>` 텍스트에서 자동 추출 (최대 150자)
- **concepts.html 표시 기준: `essay_count >= 2`인 개념어만 공개** — 1편만 등장한 개념어는 JSON에는 있지만 UI에서 숨김

## 6-1. writers.json / thinkers.json 형식

```json
[
  {
    "id": "p-00247",
    "name": "윤동주",
    "ref": "https://www.wikidata.org/wiki/Q625089",
    "encykorea": "https://encykorea.aks.ac.kr/Article/E0042294",
    "encykorea_work": null,
    "nlk": "http://lod.nl.go.kr/resource/KAC201110203",
    "essay_count": 3,
    "critics": ["p-00117", "p-00246"]
  }
]
```

thinkers.json 추가 필드:
- `context_count`: 인용 문맥(sentence) 개수
- 인용 문맥 출처 표기 순서: `— 비평가 · 에세이 제목`

---

## 7. bibliography.json 형식 (선행연구)

```json
{
  "id": 1,
  "type": "phd",
  "title": "윤동주 시의 자아 연구",
  "title_full": "윤동주 시의 자아 연구 = A Study on...",
  "author": "김용주",
  "institution": "국민대학교",
  "year": 2004,
  "genre": "시",
  "subject1": "시인론",
  "subject2": null,
  "major": "작가론",
  "period": "일제강점기",
  "writer": "윤동주",
  "writer_node_id": "p-yun-dongju",
  "keywords": ["자아", "저항", "식민지"]
}
```

- `type`: `"phd"` | `"kci"` — KCI 논문 추가 시 같은 구조로 합류
- `writer_node_id`: 온톨로지 노드와 연결점. `convert_phd.py`의 `WRITER_NODE_MAP` 에서 관리

---

## 8. 시각화 (site/graph.html)

Cytoscape.js 3.28 기반.

- 노드 크기: `degree` 비례 (56~120px). essay 노드 고정 110×56
- 엣지 굵기: `weight` 비례 (1.5~6px)
- 노드 클릭: 사이드패널 (데스크탑) / 하단 드로어 슬라이드업 (모바일 768px 이하)
- 비평가 노드 클릭 시 → "비평가 프로필 보기" 링크 포함
- 에세이 노드 클릭 시 → "구조화 데이터 페이지 보기" 링크 포함
- 노드 hover: 연결 강조, 나머지 페이드
- 필터: 비평가/작가/이론가/비평글 유형별 토글 (개념어는 관계망에 없음 — §5 참조)
- 검색: 왼쪽 상단 검색창 — 한글 포함 노드 이름 실시간 검색, 클릭 시 해당 노드로 줌·포커스
- URL hash: `site/graph.html#essay-stem` 형태로 진입 시 해당 노드 자동 포커스 (index.html "관계망에서 보기" 버튼 연동)

### 색상 시스템
| 유형 | 색상 | 모양 |
|---|---|---|
| 비평가 (critic) | #c9986a | 원 |
| 작가 (writer) | #6a9bc9 | 원 |
| 이론가 (theorist) | #9a7ac9 | 원 |
| 비평글 (essay) | #c8c8a8 | 둥근 직사각형 |

---

## 9. 선행연구 탭 (research.html)

- 데이터: `site/data/bibliography.json` fetch
- 작가 중심 검색: 좌측 목록에서 작가 클릭 → 우측에 논문 목록
- 연도별 막대 차트 (클릭 시 해당 연도 필터)
- 장르 필터 (시/소설/비평/희곡 등)
- ● 표시 = 관계망 노드와 연결된 작가
- KCI 논문 추가 시: `type: "kci"` 레코드를 bibliography.json에 추가하면 자동 포함

---

## 10. 반응형 (768px 기준)

- 768px 이하: 모바일 레이아웃 자동 전환
- graph.html: 사이드패널 숨김 → 하단 드로어
- index/essay: 여백·폰트 축소
- critics.html: 카드 그리드 1열
- research.html: 좌우 분할 → 상하 분할

---

## 11. 배포

Cloudflare Workers (무료 티어). `wrangler.jsonc`의 `assets.directory = "."`.

```
py build.py → py build_site_v2.py → git push → npx wrangler deploy   (.\deploy.ps1 "메시지" 가 모두 수행. wrangler deploy 는 worker/private 을 번들에 넣으므로 이 PC 에서만 배포)
```

**⚠️ git push만으로는 라이브 반영 안 됨.** GitHub Actions/자동배포 없음 → 반드시 `npx wrangler deploy` 실행해야 Cloudflare에 반영. `deploy.ps1`이 build+add -A+commit+push+deploy를 한 번에 처리.

> 2026-11-22 확인: GitHub 저장소에 Cloudflare 「Workers Builds: kcritic」 검사가 연결돼 있어 **main 에 push 할 때마다 Cloudflare 쪽 빌드가 시도된다**. 확인한 push(11-14·11-15·11-21·11-22)는 모두 실패로 끝났고 라이브 사이트는 바뀌지 않았다(11-22 push 뒤 `/data.html` 404 그대로). 실패 원인은 밖에서 볼 수 없다 — `worker/index.js` 가 저장소에 없는 `./private/shards.js` 를 불러오기 때문으로 추정하며, 확인은 Cloudflare 대시보드의 Builds. 이 빌드가 성공하게 되면 push 만으로 배포되므로, 그 연결을 고치거나 끊을 때는 이 절을 함께 고칠 것.

**배포 검증:** `curl -s -o /dev/null -w "%{http_code}" https://kcritic.kr/site/essays/{stem}.html` 로 200/307 확인. 보안 재확인: `/.env`·`/essays/*.xml`·`/build.py`·`/CLAUDE.md`가 **404**여야 함(노출 금지). 공개되어야 하는 것: `/critic_v8_schema.rdf`·`/critic_v8_data.rdf`·`/site/data/graph.ttl` 이 **200**.

### `.assetsignore` 주의 (배포 자산 제외)

`assets.directory="."` 라 폴더 전체가 업로드 대상 → `.assetsignore`가 원문·크레덴셜·스크립트를 막는다. **gitignore 문법이라 슬래시 없는 패턴은 모든 깊이에 매칭**된다.
- ❌ `essays` → 로컬 원문 `essays/` 뿐 아니라 **배포해야 할 `site/essays/`까지 제외**(과거 essay 전부 404 버그의 원인)
- ✅ `/essays`, `/schema` 처럼 **루트 앵커링**. 원문은 `/essays` + `*.xml` + `*.txt`로 보호, `.env`는 명시.
- 새 작업 산출물(*.bak·*.csv·결과 json)도 `.assetsignore`에 추가해 공개 배포 방지.

현재 제외 목록: `.git`, `node_modules`, `/essays`, `.env`, `*.py`, `*.xml`, `*.txt`, `*.jsonl`, `/schema`, `CLAUDE.md`, `wrangler.jsonc`, `package.json`, `package-lock.json`, `.wrangler`, `*.bak`, `*.csv`, `verify_lod_result.json`, `essays_backup_qidfix`, `.gitignore`, `.assetsignore`, `.vscode`, `.dev.vars*`, `id_map.json`

> **`.rdf`는 제외 대상이 아니다** — `critic_v8_schema.rdf`·`critic_v8_data.rdf` 는 의도적으로 배포되어 `about.html` 에서 내려받게 되어 있다. `*.xml` 패턴에 걸리지 않으니 확장자를 `.xml`로 바꾸지 말 것.

### 학술연구(`/theses/*`) 는 별도 Worker — 데이터 파일은 이 저장소가 공급 (2026-10-28)

`/theses/*` 화면(박사논문 찾기·글·인물·개념어·학위수여기관·지도교수 탭)은 **다른 Worker `kcritic-theses-search`**(route `kcritic.kr/theses*`, 소스 `Documents/Codex/2026-10-23/…ddmkl…/work/public_search`)가 서빙한다. 그 화면이 쓰는 `/thesis-browse.js`·`/study.html`·`/site/data/research-public.json`·`/site/data/thesis-topics-public.json`·`/site/data/thesis-citations-public.json` 은 **이 저장소(메인 `kcritic` Worker)의 자산**이다.

- `site/data/thesis-topics-public.json` 은 theses-search 쪽 `export_browse.mjs` 가 만든다(논문별 공개 인물·개념어 태그 + 대학명 정규화 표, 1,593편). 2026-10-27 까지 git 에 없이 작업 폴더에서만 배포돼 있었고, 저장소 체크아웃에서 배포하자 404 → 글·인물·개념어·학위수여기관·지도교수 탭이 "서지정보를 불러오지 못했습니다" 로 멈췄다. 2026-10-28 저장소에 넣어 복구. **새로 export 하면 반드시 커밋한다.**
- 배포 전 확인: `curl -s -o /dev/null -w "%{http_code}" https://kcritic.kr/site/data/thesis-topics-public.json` 이 200 이어야 한다. `thesis-browse.js` 는 두 파일 중 하나라도 실패하면 탭 전체를 비운다.
- **박사논문 「주로 다룬 작가」 태그 — 따로 둔 파일 (2026-12-27, 연구자 「사이트에 임베딩이나 수정된 내용도 반영해줘」 가운데 「이름 정정·작가 태그」; 브랜치 `feat/thesis-writer-tags-20261227`)**: 주제 태깅(외장하드 `E:\kcritic_연구자료\주제태깅_전체_20261224\`, 이름 정정 네 차례 반영본)의 박사논문 작가 태그를 `site/data/thesis-writers-public.json`({id, writers, counts} — 문장·낱말 조각·경로 없음)으로 싣는다. **기존 인물 태그(`thesis-topics-public.json` 의 people)를 바꿔 끼우지 않았다** — 그쪽은 이론가·비평가까지 든 「주요 인물」이고 이름 추세(`build_name_trends.py`)·추천 벡터(`recommend/`)가 읽으며, theses-search 의 `export_browse.mjs` 가 다시 만들면 덮인다(학풍 영역 이름은 개념어만 읽어 어느 쪽이든 영향 없음). 만들기: `py -X utf8 export_thesis_writers.py --tagging <주제태깅 폴더> [--review <저장소 밖 csv>]`(먼저 그 폴더의 `scripts/site_writer_features.py` 로 센 자리의 꼴을 논문별로 훑어 둔다) → `py -X utf8 build_site_meta.py`. 기준: 작가 이름 5회 이상 + 그 논문 작가 언급의 10% 이상(각주 제외)에, 공개용으로 더 좁힘 — 섞이는 호(구보·백화·가인·이백·김삿갓)로 센 자리 제외, 성명 표기에서 상·기념관 이름과 엮은이·옮긴이·연구자 자리를 뺀 수가 5회 이상(제목에 있으면 넣음), 사람이 섞이는 이름·작가가 아닌 역사 인물(김정숙·김준수·전봉준·김유신·김개남) 제외, 동명 표시 이름·작중 인물과 겹치는 이름·주로 엮은이·연구자로 불리는 이름은 제목·목차에 있거나 작가로 불린 자리 3번 이상일 때만, 제목·목차에 없는 이름은 10회 이상. 결과: 본문 색인 1,792편 가운데 1,610편·태그 3,048·작가 이름 530(후보 3,281 중 233 제외). 대상 작가가 분류된 669편 대조: 분류된 작가 갈래 이름 901 중 97.9% 를 잡고 붙은 태그의 91.1% 가 분류와 같음(기존 인물 태그는 86.7%·95.5%). **모두 자동이고 연구자 검수 전** — 화면(`thesis-browse.js`: 글 카드의 「주로 다룬 작가」 줄, 인물 탭 「인물 구분」의 「주로 다룬 작가(검수 전)」)과 `datasets.json` 한계 칸에 그렇게 적었다. 이름은 글자일 뿐 사이트 인물 id 에 잇지 않는다(같은 이름의 다른 사람을 합치지 않기 위해). `thesis-browse.js` 는 이 파일이 없거나 못 받아도 다른 탭을 그대로 띄운다. 넣지 않은 것: KCI 초록 쪽 작가 태그, 비평 용어 태그, 글 상세(`study.html`). 테스트 `tests/thesis-writers.test.cjs`.
- `research-public.json` 의 `works`(참고문헌 집계)는 저장소 판이 12종(김기림 관련 일부)이고, theses-search 의 `menu_release` 판은 236종(전체)이다. 어느 쪽을 공개할지는 연구자 결정 사항(2026-10-28 현재 12종 유지).
- **지도교수 탭은 학맥 데이터로 맞춘다 (2026-10-28)**: 학술연구 글·인물·학위수여기관·지도교수 탭은 `research-public.json` 의 `theses` 만 읽고, 학맥(`lineage.html`)은 `genealogy-library.json` 을 읽는다. 둘은 출처가 달라(전자는 RISS 통합목록 → 본문 색인 1,593편, 후자는 도서관·통합목록 검수) 양승국·권영민 지도학생을 학맥에 넣어도 지도교수 탭에는 안 보였다. `py enrich_research_public.py` 가 genealogy-library.json 의 지도교수를 research-public.json 에 되비춘다 — 공통 논문은 `advisor` 를 학맥의 한글 이름으로 통일(원 표기는 `advisor_raw`, 한자 지도교수명으로 갈라지던 항목 219건 통합), 학맥에만 있는 논문 295편(서울대 도서관 `snu:` 포함)은 서지만 `in_search_corpus: false` 로 덧붙인다. **genealogy-library.json 을 바꾸거나 theses-search 가 research-public.json 을 새로 내보낸 뒤에는 이 스크립트를 다시 돌린다**(두 번 실행해도 같음). 덧붙인 논문은 글 찾기(뜻 검색)·인용 관계·인물/개념어 태그에는 없고, `corpus_size`·"1,593편" 안내는 뜻 검색 범위라 그대로 둔다. 통합검색(`search.html`)의 박사논문 결과는 `/theses/api/search`(본문 뜻 검색)라 지도교수 이름으로는 찾히지 않는다.

- **학술연구 문단 색인 v2 (2026-10-29)**: `/theses/` 검색의 Vectorize 색인(`kcritic-theses-paragraphs-v2`, 문단 1,883,458)과 참고문헌 평가용 R2 벡터(`kcritic-theses-private/full-body-v2/`)는 KMMOCR 띄어쓰기본(`spaced`)으로 다시 임베딩한 것이다(이전 v1 은 OCR 문단 29% 가 공백 없이 들어가 있었음; v1 R2 객체는 그대로 남아 있음). Worker 소스·배포는 Codex `work/full_body_release`(R2 접두사 = `private/paragraph-manifest.json` 의 `version`), 재구축·업로드 스크립트와 기록은 `work/public_search/README.md` 「Full-body v2」. 비공개 본문 색인 v3(`kmmocr/색인_v3/`)와 함께 **문단 텍스트·벡터는 이 저장소에 넣지 않는다**.

- **학술연구 검색의 질문 해석 (2026-11-28, 연구자 보고 「한국학중앙연구원박사학위논문찾아줘 하면 이상한 게 나온다」→「유사한 사례도 검토」→「전부 고쳐줘」)**: `/theses/api/search` 는 질문에서 학교·지도교수·학위 연도를 떼고 남은 말을 주제로 삼아 뜻 검색을 한다. 그 해석을 Codex `work/full_body_release/query-parse.mjs`(`createQueryParser` → `parse`·`matches`·`selectTermIds`) 한 곳으로 모아 다섯 갈래를 고쳤다. ① 요청 낱말(논문·연구·찾아줘·알려줘·있나요)은 낱말 경계에서만 뗀다 — 예전에는 「연구원」의 「연구」, 「낭만주의 연구」의 「의 연구」까지 지워 「한국학중앙 원」「낭만주」로 검색했다. ② 기관: 「…대학교」가 아닌 한국학중앙연구원(9편), 「○○여대」, 국립·옛 교명 묶음(공주대=국립공주대, 가천대=경원대, 강릉원주대=강릉대, 경국대=안동대), 한자 교명, 준말(고대·연대는 「박사논문」 앞에서만; 「조선대중」「고려대장경」은 학교 아님). 색인에 없는 대학교는 안내문(`notice`)과 함께 0건. ③ 연도는 질문이 학위 연도라고 표시할 때만 조건(「2010년 이후」「2020년 논문」「2010년대에 나온」「최근 5년」) — 예전에는 주제 속 연도(「1945~1950년 한국소설」「1950년 전쟁문학」)를 학위 연도로 읽어 0건이었고, 제목에 연도가 든 논문 38편 중 34편이 제 제목으로 안 찾혔다. 표시 없는 색인 범위 안 연도는 약한 조건(0건이면 주제로 다시 검색). ④ 지도교수: Worker 메타데이터의 지도교수를 공개 서지의 한글 이름으로 맞춤(`work/public_search/refresh_metadata_advisors.py <research-public.json> --apply`, 바꿈 219·채움 20, 한자 표기는 `advisor_raw` 로 남아 한자로 물어도 찾힘; **`build_sentence_index.py` 로 메타데이터를 다시 만들면 이 스크립트를 다시 돌린다**), 「지도하신·제자」 꼴 추가, 모르는 이름은 안내문. ⑤ 색인 용어는 가장 긴 이름 우선(「이상화」가 「이상」까지 고르지 않음), 저자 이름 속 인물 용어(김현주 ⊃ 김현)는 가린다. 문단 색인(Vectorize)은 논문마다 첫 「…대학교」 문자열을 `school` 로 저장하므로, 묶인 학교는 저장된 문자열 전부로 `$in` 필터를 걸고 저장 문자열이 없는 기관은 필터 없이 받아 문서 단계에서 거른다. 테스트 `query-parse.test.mjs`(실제 색인으로 제목 1,593편이 모두 조건 없이 읽히는지, 저장 학교 문자열이 `vector-metadata.json` 과 같은지), 백업 `work/full_body_release_backup_20261128/`, 검토 기록은 공유 노트 `thesis_search_query_parse_review_20261128.md`, Worker 쪽 기록은 `work/public_search/README.md` 「Query parsing review」. 남긴 것: 「2010년대 김수영 논문」처럼 표시 없는 연대(「2000년대 시」가 연구 대상이기도 해서 주제로 둠), 올해·작년, 저자 이름으로 찾기. **이 Worker 는 Git 으로 관리되지 않는다**(`work/` 가 .gitignore) — 고치기 전에 폴더를 통째로 백업하고, 배포는 `npx wrangler deploy --config work/full_body_release/wrangler.jsonc`(Codex 저장소 뿌리에서), 되돌리기는 직전 버전(2026-10-29 d348c0ec) 재배포. **배포 (2026-11-28, 연구자 「배포」)**: 학술연구 Worker 버전 97d94b7a(직전 d348c0ec). 라이브 확인: 「한국학중앙연구원박사학위논문찾아줘」 9편(조건 일치), 「성신여대 박사논문」 11편, 「경원대 박사논문」 19편, 「경원대 김소월 논문」「공주대 김수영」 뜻 검색 정상(묶인 학교 `$in` 필터), 「1945~1950년 한국소설의 담론 양상 연구」 2위에 그 논문(예전 0건), 「1950년 전쟁문학」 468편, 「최동호 교수 제자 김수영」 최동호 지도 논문 안에서, 「지도교수 송기섭」 22편, 「이상화 시 연구」 상위가 이상화 논문, 「한국교원대학교 박사논문」 안내문과 0건, 기존 질문(「김기림의 모더니티」「2010년 이후 서울대에서 김기림을 다룬 논문」) 결과 그대로.
- **학술연구 본문 검색 대상 1,593 → 1,792편 (2026-11-28, 연구자 「공개 검색 반영」)**: RISS 에서 새로 받은 박사논문 199편(1978~2026년, 스캔 84·텍스트층 115)을 OCR 해 비공개 색인 v3(`kmmocr/색인_v3/`, 1,792편·조각 1,065,257)와 공개 검색 모든 층에 덧붙였다 — 태그 DB(`비공개_검색DB_v5` = v4 사본 + 새 문서), 문단 벡터(R2 `full-body-v2/` 199개·Vectorize 문단 2,123,090), 인용 문맥 색인(311,722항목), Worker 묶음(index·메타데이터·문서 벡터). 기존 1,593편의 순서·벡터·id 는 그대로이고 새 문서는 `RISS_<제어번호>` 로 맨 뒤에 붙는다. 절차·스크립트는 Codex `work/public_search/expand_20261128/`(a_catalog → b_full_body → c1·c3·c2 → d_upload → e_bibliography → 인용 문맥 재구축 → f_public → g_citations)와 `work/public_search/README.md` 「Corpus expansion」. 이 저장소에서 바뀐 것: `site/data/research-public.json`(본문 검색 대상 1,792 + 학맥에서 덧붙인 423 = 2,215편, `corpus_size` 1,792 — 그 199편 중 191편은 `in_search_corpus:false` 였던 레코드를 바꾼 것, 8편은 새로 넣음; `f_public.py site` 뒤 `enrich_research_public.py`), `thesis-topics-public.json`(1,792편; 문서 수가 늘어 가중치가 달라지며 기존 201편의 표시 태그 순서·한 개가 바뀜), `thesis-citations-public.json`(새 논문이 낀 박사논문 간 연결 425건 추가 — 저자·연도·전체 제목 정확 일치만), `search.html` 문구, `build_site_meta.py` 재실행. **질문 해석**: 색인이 1978년까지 내려가도 표시 없는 연도(「1987년 이후 소설」)는 논문이 많아지는 2000년부터만 학위 연도로 읽는다(`plainMin`), 「1990년대 박사논문」처럼 표시가 있으면 전 범위. 알려진 한계: 1980년대 논문은 한자 이름이 많아 인물 태그·중심성이 덜 잡힌다(사전에 한자 별칭이 세 사람뿐), 영어 논문 2편, 참고문헌 면 미검출 6편, RISS 학위사항이 「석사」로 잘못 적힌 4편은 속표지·국중 기록으로 박사 확인 후 (박사)로 적음. **기존 논문 7편 재판독 (2026-11-29, 연구자 「7편 재판독」)**: 텍스트층 글꼴이 깨져 본문이 거의 없던 3편(구자연 2025·김은하 2024·박구비 2022)과 스캔 그림이 뒤집혀 전 면이 쓰레기 글자였던 차영한 2008 을 KMMOCR 로 다시 읽어 비공개 색인 v3·태그 DB v5·문단 벡터(R2 덮어쓰기, Vectorize 는 옛 문단 id 2,674개 삭제 후 새 문단 upsert)·인용 문맥·공개 태그를 바꿨다(문단 2,123,090 → 2,124,952). 함께 표시됐던 정학진 2014·용석인 2003·서재원 2001 은 다시 읽어 보니 해당 면이 빈 면·참고문헌 면이거나 원래도 정상 판독이어서 본문은 사실상 그대로다(뒤집힘 판정 기준 `get_image_rects(transform=True)` 의 d<0 은 강남주·차영한에서는 맞았지만 항상 뒤집힌 판독을 뜻하지는 않는다). 스크립트 Codex `work/public_search/reocr_20261129/`(r_catalog → r_full_body → c1_index → r_bundle → r_upload → r_bibliography → 인용 문맥 재구축), 옛 파일은 `_pre_reocr_20261129/` 들에 보관. theses Worker 3214f993.

- **학술연구 상세의 「이 논문이 참고한 ‘질문’ 선행연구」 = 그 논문의 참고문헌·각주 전체와 대조 (2026-10-29 재설계)**: 예전에는 "서지가 대조된 참고문헌"(보유 박사논문 간 정확 일치 연결 + 김기림 참고문헌 236종)에만 질문을 적용해 권경아 2011 처럼 연결 0건인 논문은 무엇을 물어도 0편이었고, 파서가 "연구·논문"을 먼저 지워 질문이 깨진 채 임베딩됐다. 지금은 theses-search Worker(`work/full_body_release/{query-topic,citation-context}.mjs`)가 논문별 비공개 색인 `kcritic-theses-private/citation-contexts-v1/<key>.json`(`work/public_search/build_citation_contexts.py`: 참고문헌 항목 + 각주 인용, 항목마다 인용된 본문·각주 문단 번호와 그 문단의 인물·개념 용어 id, 원문 없음)과 문단 벡터를 읽어 **제목 일치 / 질문 인물·개념이 나온 인용 문맥 수 / 질문–인용 문맥 뜻 유사도** 로 항목을 고르고, 질문 인물 본인의 글은 「1차 자료」로 뒤에 둔다. 질문 틀("~을 연구한 논문이 뭐있지?")은 용어 추출 전에 벗긴다. **순서는 같은 주제의 보유 논문이 함께 인용한 수(연구자 요청 2026-10-29)**: 색인의 `cb`(같은 저작을 인용한 다른 논문, `build_citation_crosslinks.py`)와 주제 논문 집합(인물 중심성 상위 100 교집합 · 개념 가중치 상위 100 합집합 · residual 제목 포함, 자기 제외)의 교집합 크기 → 근거 점수 → 전체 인용 수 순. 공동 인용 논문의 정체는 응답에 넣지 않는다(수만). **참고문헌 재검토(2026-10-29, 연구자 "이런 사례가 많다")**: 예전 `references_raw` 는 OCR 줄 단위라 두 줄 항목의 꼬리(발행처·연도)가 잘려 연도 없는 행이 22,550, 제목 속 "1950년대"를 연도로 집은 항목이 5,202건이었다. 지금은 `resegment_bibliography.py` 가 참고문헌 면의 줄을 들여쓰기·종결 표지로 다시 묶고(`private/bibliography-v2/`, 1,501편; 면 검출 실패 92편은 옛 행), 빌더가 넓힌 파서(괄호 변형·기관 저자·외국 이름·반복 표시·한 줄 두 항목)와 `pick_year()`(제목 속 연도 제외)를 쓰며, KCI 82,344편 서지와 제목·저자로 대조해 맞는 소논문은 연도·학술지(`venue`)·`kci` id 를 확정한다. 종류는 석사학위논문·박사학위논문·소논문·단행본·기타. 결과 283,468항목(연도 있음 87%, KCI 확정 9,964, 보유 논문 연결 2,899). 감사: `audit_citation_rebuild.py` → `_audit.json`. **외부 전거 검증(같은 날, 연구자 "배포 + 검증 시작")**: `verify_works.py`(보유 논문 간 표기 합의 — 같은 제목의 저자 오기·공저 붙음·잘림, 같은 저자의 제목 오자(유사도 ≥ .88), 단일 연도 저작의 연도 다수결, 띄어쓰기 변형 중 가장 온전한 표기; KCI 근사 대조 ≥ .9) + `nlk_books_lookup.py`(국중 LOD `https://lod.nl.go.kr/sparql`, `dc:creator` 리터럴 질의 + `format=` 파라미터 필수, 2편 이상 인용 단행본 저자 2,743명 → 저작 3,910종 확정, 발행처·판 연도, 제목은 같은 길이 치환형 오자만) → `private/works-verify/{corrections,nlk_corrections}.json` 을 빌더가 적용하고 항목에 `verified`(consensus/kci-fuzzy/nlk)와 원표기(`orig_*`)를 남긴다(재실행 멱등). 검토표 `review.csv`·`nlk_review.csv`. OCR 이 『』를 뺷뺸 으로 읽은 것(3,000여 건)도 걷어낸다. `study.js` 는 응답 `mode: citation-context` 를 받아 저자·제목·연도·종류·근거만 보이며(쪽·원문 없음) "OCR 자동 추출 서지(검수 전)" 라고 밝히고 보유 논문과 대조된 항목만 링크한다. 색인이 없는 논문은 예전 방식으로 떨어진다. 연구자 확인 사항: 검수 전 참고문헌 항목을 질문별 후보로 공개하는 범위(2026-10-26 "검수 안 된 후보는 확정 연결로 공개하지 않음" 결정을 넓힘).

### 개체 IRI 역참조 (`_redirects`)

graph.ttl 의 개체 IRI(`kc:` = `https://kcritic.kr/resource/{id}`, `kce:` = `…/resource/essay/{stem}`)와 인물의 `schema:url` 은 실제 파일이 없는 주소다. `build.py` 가 루트 `_redirects` 를 생성해 이 주소를 프로필·비평문 페이지로 **303** 리다이렉트한다. 인물은 한 줄씩, 비평글은 `/resource/essay/* /site/essays/:splat 303` 한 줄(2026-10-25). Cloudflare 한도는 정적 2,000 + 동적 100 — 2026-11-08 인물이 2,288명이 되어 정적 줄을 1,995명(이미 정적 줄이 있던 인물 → 비평가 → 작가 → 이론가, 각각 글 수 많은 순)으로 자르고, 나머지는 맨 끝 동적 규칙 `/resource/* /entity.html?t=person&id=:splat 303` 이 2판 개체 화면으로 보낸다(현재 1,997줄). 정적 줄이 2,000을 넘으면 빌드 로그에 경고가 뜬다. 손으로 고치지 말 것. 검증: `curl -sI https://kcritic.kr/resource/p-00078` 이 303.

### not_found_handling

`wrangler.jsonc` `not_found_handling: "404-page"` (정적 다중페이지 사이트). 루트 `404.html`은 **자체 완결형**(인라인 CSS + 절대경로 `/style.css`·`/index.html`)이어야 깊은 경로(`/site/essays/...`)에서 404 나도 스타일이 안 깨진다. (`single-page-application`은 모든 404를 깨진 index로 보여줘 부적절.)

---

### 속도 — 한국 접속은 LAX (2026-11-10)
- Cloudflare 무료 등급이라 한국 접속이 로스앤젤레스(LAX)로 간다(`/cdn-cgi/trace` 의 colo). 파일마다 첫 응답 약 0.9초·전송 초당 0.05~0.2MB — 코드로는 못 고침(유료 등급·국내 호스팅 문제).
- 그래서 `_headers` 로 `/site/data/*`·`*.js`·`*.css` 를 10분 캐시 + 일주일 stale-while-revalidate(HTML 은 매번 확인). 데이터 파일을 새로 만들 때 화면이 필요한 것만 받게 쪼갤 것(예: 창비 해제는 호별 `site/data/v2/cb_sum/<호>.json`, 글·호 화면은 그 호만).
- 큰 정적 파일 대조: 이 PC 에서 curl 은 큰 응답이 2~4MB 에서 끊김 → JSON 은 `--compressed`, .bin 은 PowerShell `Invoke-WebRequest`.

## 12. TEI XML 인코딩 패턴

### 파일명 규칙
`비평가-슬러그_대상-슬러그_연도.xml` (동일 이름 `.txt` 병행)

예: `kim-uchang_yun-dongju_1985.xml` + `kim-uchang_yun-dongju_1985.txt`

### 인물 최초 정의
```xml
<persName xml:id="p-habermas"
          ref="https://www.wikidata.org/wiki/Q76509"
          role="foreigner scholar">위르겐 하버마스</persName>
```

### 이후 참조
```xml
<persName ref="#p-habermas">하버마스</persName>
```

### role 속성 → build.py 분류
| role 값 | 분류 |
|---|---|
| `critic` | 비평가 (비평글 저자) |
| `poet`, `novelist`, `writer` | 작가 (비평 대상) |
| `scholar`, `foreigner scholar` | 이론가 (이론 활용) |

### build.py 이론가 추출 로직
`role`에 `scholar` 포함 + 비평 대상(`subjects`)에 없음 + 비평가 본인 아님 → `theorist`

### 개념어 인코딩

**개념어는 teiHeader의 `<interpGrp type="concept">` 블록에 선언하고, 본문 `<p>`/`<s>` 안에서 `<interp type="concept">핵심어</interp>` 로 직접 텍스트를 포함한다.**

```xml
<!-- teiHeader > encodingDesc > interpGrp (선언부) -->
<interpGrp type="concept">
  <interp xml:id="c-slug" type="concept">핵심어</interp>
</interpGrp>

<!-- 본문: 핵심어를 텍스트로 직접 포함 (excerpt 자동 추출) -->
<interp type="concept">핵심어</interp>
```

- `interp[type='concept']` **텍스트**가 `concepts.json` 의 개념어 항목으로 자동 추출
- slug = 특수문자 제거 후 최대 40자
- 같은 개념 표기가 여러 에세이에 반복 출현하면 `essay_count` 증가 → 비평 언어의 공유·전파 추적 가능
- **관계망(graph.json)에는 개념어 노드가 없다** — concepts.html 색인 전용 (§5 참조)

**금지 패턴 — 개념어가 추출되지 않음:**
- `<interp type="concept" corresp="#c-slug"/>` — 텍스트 없이 corresp 속성만 사용하면 build.py가 빈 문자열을 읽어 무시함
- `classDecl > taxonomy > category` 구조 — build.py가 처리하지 않음. 현재 61편의 essay에 `<taxonomy>` 선언이 들어 있으나 빌드는 이를 읽지 않는다(Phase 2 개념어 계층화의 준비 데이터, §17 참조)

**interpGrp type 구분:**
- `type="concept"` — 개념어용 (build.py가 concept 노드로 추출)
- `type="stance"` — 인용 태도 분류용 (긍정/비판/중립). build.py에서 무시됨. 현재 사용 중단 권장

**개념어 추출 기준 (엄수)**
- 에세이당 **8~12개** 이내
- 포함: 반복 등장하는 비평 핵심어, 이론가에게서 차용한 이론 개념, 논지의 중심이 되는 해석 개념
- 제외: 요약 문장, 서술적 단언, 결론 진술, 특정 작품 묘사에만 쓰이는 표현
- 표기: **짧은 명사구** (2~8자 내외). 문장 전체를 개념어로 쓰지 말 것
  - 나쁜 예: "손창섭의 작업은 인간의 추태를 집요하게 폭로하는 인간존재에 대한 근본적 모멸이다."
  - 좋은 예: "인간모멸"

### 운문·날짜 인코딩 (스키마 v5)

태깅 기준 스키마는 **korean-critique-schema (v5 기준)** — `schema/korean-critique-schema.xsd` (부모 폴더 `korean-critique-schema-v5.xsd`가 버전 아카이브). v5는 이전 활성본의 **순수 상위호환(superset)** — 기존 essay 그대로 유효. 추가 기능:

**운문(시) 인용 — `<quote>` 안에 행·연 구조:**
```xml
<quote type="direct">
  <lg>                          <!-- 연(stanza) -->
    <l>괴로웠던 사나이</l>        <!-- 행(line), 인라인 요소·persName 포함 가능 -->
    <l>행복한 예수 그리스도에게</l>
  </lg>
</quote>
```
- `<l>` = 운문 한 행(LineType, mixed content — 텍스트+인라인 요소), `<lg>` = 연(LineGroupType, `l` 또는 중첩 `lg` 포함). 산문 인용은 기존대로 `<quote>` 직접 텍스트.

**불확실/범위 날짜 — `notBefore`/`notAfter`:**
```xml
<date notBefore="1950" notAfter="1959">1950년대</date>
```
- 초출 연도가 범위·추정일 때 `when` 대신 `notBefore`/`notAfter` 사용.

> 주의: build.py는 XSD 검증을 하지 않고 XML을 직접 파싱하므로, 스키마 변경은 **에디터(VS Code Red Hat XML) 검증·자동완성에만** 영향. 사이트/그래프엔 영향 없음.

---

## 13. AI 행동 규칙

- **원문 텍스트를 HTML에 포함하는 코드 작성 금지**
- **essays/*.xml, *.txt 를 git staging에 추가하는 명령 실행 금지**
- **`.env` 파일을 git staging에 추가하는 명령 실행 금지** (크레덴셜 포함)
- 인물 xml:id 는 한 번 정해지면 변경 금지 (예외 기록: 2026-10-12 한 id 가 두 사람을 가리키던 `p-kim-jongchul` 을 시인 쪽 비평문 2편(김현 1984 황지우론·1990 곽재구론)에서 기존 시인 id `p-kim-jongcheol` 로 교체. 백업 `essays_backup_review_20261012/`)
- Wikidata ref 추측 채우기 금지 — 모르면 빈값
- build.py 수정 후 반드시 `py build.py` 테스트
- convert_phd.py 수정 후 반드시 `py convert_phd.py` 테스트
- PowerShell에서 한글 포함 git commit 메시지는 here-string 파싱 오류 발생 → ASCII 메시지 사용 (Bash 툴도 안전하게 ASCII 권장)
- (구자료) Neo4j 를 다룰 때 URI는 반드시 `bolt://127.0.0.1:7687` 사용 — `neo4j://` 프로토콜은 라우팅 오류 발생
- **빌드 결정성 유지**: set을 출력/직렬화할 땐 항상 `sorted()`, count 기준 정렬엔 `key=lambda x: (-x[1], x[0])` 같은 안정적 tiebreaker 사용. (검증: `py build.py` 2회 연속 실행 후 `git diff`가 비어야 함.) 위반 시 빌드마다 칩·노드 순서가 바뀌어 무의미한 diff가 쏟아짐
- **graph.ttl 의 인물 id 는 반드시 정본 id 로**: `build_graph_data()` 가 같은 라벨의 인물 노드를 병합하며 `_CANON_ID`(병합 id → 정본 id)를 채우고, `build_turtle()` 은 이 표로 비평문의 `dcterms:creator`·`cito:discusses`·`cito:citesAsAuthority` 를 정본에 맞춘다. 이를 빼면 병합돼 사라진 id 를 가리키는 **끊긴 IRI**(이름·클래스·전거 없음)가 생겨 이름으로 조인하는 SPARQL 결과가 줄어든다(2026-09-15 수정 전 252개·622트리플). 빌드 로그에 `[경고] graph.ttl 끊긴 인물 IRI` 가 나오면 원인을 찾을 것
- **인물 id 정본화 (2026-09-30 해결)**: 비평문 XML 의 모든 인물 id 는 persons.json 레코드의 `ids` 목록으로 정본 키에 묶인다. `process()` 가 `_canon_pid()` 로 persons/subjects/theorists/author/문맥을 정본으로 바꾸므로 목록·프로필·관계망·graph.ttl 이 같은 id 를 쓴다. 병합된 옛 id 의 프로필 주소는 정본 페이지로 넘기는 리다이렉트 HTML 로 남는다(`_redirect_html`). 라벨 병합(`build_graph_data`)은 미등록 id 에만 쓰는 안전망이며, 같은 이름의 등록 정본이 둘 이상이면 동명이인으로 보고 합치지 않는다(예: 김종철 시인/사상가, 유진오)
- **LOD 외부링크 추가는 build.py `LOD_SOURCES` 한 곳만**: 새 식별자(예: 새 사전) 추가 = 레지스트리 1줄 + persons.json 필드. 프로필·칩·카드3종·관계망 패널 6곳이 자동 반영. 개별 HTML/JS를 손대지 말 것 (§14 참조)
- 커밋 전 `git status`로 변경 파일 확인 — site/* 빌드 산출물은 커밋 OK, `essays/*.xml`·`.env`·`*.bak`·`essays_backup*/`·`qid_fix_*.csv`는 절대 staging 금지(.gitignore 등록됨)

---

## 14. 외부 연결 데이터 (LOD)

- 한국 인물: 국립중앙도서관 LOD (https://lod.nl.go.kr) → Wikidata → ISNI
- 외국 이론가: Wikidata (https://wikidata.org) 우선
- `ref` 속성에 전체 URI. 여러 URI는 공백 구분

### persons.json — 인물 권위 소스

`persons.json` 파일이 LOD 링크의 권위 소스이자 **비평문에 나오는 모든 인물의 정본 목록**(2026-09-30부터).
- 키 = 정본 id. 숫자 id(`p-00247`)가 있으면 그것(관계망 정본과 같음), 없으면 기존 슬러그.
- `ids` = 같은 인물을 가리키는 다른 XML id·옛 슬러그 목록 (예: `p-chae-mansik`·`p-chaemansik`·`p-chae-manshik`). 새 비평문에서 기존 인물을 다른 id 로 인코딩했다면 여기에 추가하면 된다.
- `wikidata: null` 은 "확인된 연결 없음" 판정이다. build.py 는 등록 인물에 대해 XML ref 의 Q번호로 보완하지 않는다(XML ref 에 엉뚱한 Q번호가 많았음 — 김승옥→노르웨이 지자체, 벤야민→독일 코미디언 등).
- `not_person: true` = 사람이 아닌 항목(학파·작중인물 등). 2026-10-12부터 `process()` 가 이 항목을 인물 집합에서 빼므로 목록·관계망·graph.ttl 어디에도 인물로 나오지 않는다.
- graph.ttl 의 `foaf:name`·`rdfs:label` 은 비평문 표기가 아니라 persons.json 정본 표시명이다(질의가 표기 변형으로 갈리지 않게).
- **논문 수치 재현**: `py paper_stats.py --json` → `site/data/paper_stats.json`. 논문 표·질의 결과는 이 스크립트 출력과 같은 시점이어야 한다.
- 2026-09-30 전수 판정: 근대잡지 열람사이트 인물 전거(`../../../../스캔/인물카드/people_ids/`)·Wikidata 검색·국중 LOD 스냅샷(QID→KAC)을 대조해 판정. 판정 원칙은 "확실할 때만 연결". 변경 내역은 부모 폴더 `인물_갱신결과_20260930.csv`.
- 국중(nlk)은 국중 LOD 스냅샷의 owl:sameAs(QID→KAC 유일) > Wikidata P5034 > 근대잡지 판정 순으로 채웠다. encykorea 는 Wikidata P9475 가 권위.

```json
"p-yun-dongju": {
  "label": "윤동주",
  "role": "poet",
  "wikidata": "Q625089",
  "wikidata_aliases": ["Q다른Q번호"],
  "encykorea": "https://encykorea.aks.ac.kr/Article/E0042294",
  "nlk": "http://lod.nl.go.kr/resource/KAC201110203",
  "isni": "0000000081384480",
  "viaf": "http://viaf.org/viaf/59228311",
  "encykorea_work": null
}
```

**build.py 연결 메커니즘:**
- `_WIKIDATA_TO_SLUG`: Wikidata Q번호 → 슬러그 역방향 인덱스 (빌드 시 자동 구축)
- `wikidata_aliases`: 같은 인물이 에세이마다 다른 Q번호로 정의된 경우 별칭 등록
- `_persons_record(xml_id, fallback_ref)`: xml_id 직접 조회 → XML ref의 Q번호로 역방향 조회 순

**LOD 배지 표시 우선순위:** encykorea → encykorea_work → 한국현대문학대사전(naver_munhak) → NLK → Wikidata → ISNI → VIAF

**`naver_munhak` 필드:** 네이버 지식백과 「한국현대문학대사전」 항목의 전체 URL (terms.naver.com/entry.naver?docId=...&cid=41708&...). 2000년대 이후 활동 비평가(김우창·유종호·백낙청·김병익 등)에 추가. 황현산은 사전범위(1895~1994)상 항목 없음.

**`en` 필드 (외국 인물 영문 병기):** Wikidata 영문 레이블. `enrich_en_names.py`가 P27(국적)로 외국/한국 분류 — 외국 인물에만 `en` 기록(한국 인물 미표시). 카드·프로필 heading·관계망 패널에서 한글 옆 작은 괄호로 표시(`_name_en_html`, `_en_of`, CSS `.name-en`/`.card-name-en`/`.panel-name-en`). 에세이 칩은 한자 병기 충돌로 제외. 재실행: `py enrich_en_names.py --apply`.

**LOD 배지 단일 레지스트리 (build.py `LOD_SOURCES`):** 모든 외부 식별자 배지는 build.py 상단 `LOD_SOURCES` 리스트 한 곳에서 정의(field·url·full/chip/card 라벨·색·title). 표시 위치별 렌더가 모두 이 정의를 따름:
- 프로필 페이지: `_lod_links_html` 이 `LOD_SOURCES` 순회 → "{full} ↗" 배지
- 에세이 칩: `person_chip` 이 순회 → chip 라벨(None이면 미표시)
- 카드(critics/writers/thinkers): build.py가 `_lod_card_badges`로 **`lod` 배열**(href·label·bg·fg)을 각 JSON에 넣고, HTML의 JS는 `c.lod`를 그대로 렌더(ref 문자열 파싱 제거)
- **새 LOD 소스 추가 = `LOD_SOURCES`에 1줄 + persons.json 필드.** 5곳(프로필·칩·카드3개)이 자동 반영. 개별 카드 JS 수정 불필요.

**숫자 xml:id → persons.json 연결 (id_map):** build.py는 id_map(슬러그→숫자)을 역인덱스(`_NUM_TO_SLUG`)로 로드한다. 경로는 **저장소 안 `id_map.json` 우선, 없으면 부모 폴더 `../id_map.json`(레거시)** — 현재는 저장소 사본이 쓰인다. 부모 폴더 사본만 고치면 반영되지 않으니 주의. 에세이가 숫자 xml:id(p-00117 등)로 인물을 참조해도 `_persons_record`/`_registry_ref`가 슬러그로 해석해 persons.json 권위 레코드(올바른 wikidata·encykorea·naver_munhak 등)를 사용. author_ref·TTL 노드 ref도 이 경로로 persons.json 우선. → XML ref가 낡아도 persons.json만 고치면 사이트 전체에 반영됨.

**persons.json 수정 시 주의:**
- encykorea URL은 반드시 실제 해당 인물 항목인지 확인 (동명이인 오류 빈번)
  - 서정주: `E0028180`(무형문화재 동명) → 올바른 `E0071543`(시인)
  - 심훈: `E0033978`(조선 승려 동명) → 올바른 `E0033979`(소설가)
- 같은 인물이 에세이마다 Q번호가 다르면 `wikidata_aliases`에 추가
- 인물 이름 표시: `_strip_parens()` 함수가 `（漢字）` `(English)` 괄호 표기 자동 제거 → XML에 한자 병기해도 카드/페이지에는 한글만 표시됨

### 신규 인물 추가 시 Wikidata 검증 절차

persons.json에 새 인물을 추가하거나 기존 Q번호가 의심될 때 반드시 검증.

#### 한국 인물 — NLK Person RDF 우선 (권장)

**비평가(critic)·작가(writer) 구분 없이 한국 인물은 모두 이 절차를 따른다.**

국립중앙도서관 LOD RDF 파일(`온톨로지/Person_rdf_20260401/*.rdf`, 744,496건)에는
이미 검증된 `owl:sameAs → Wikidata QID`가 포함되어 있다.
이 데이터를 먼저 조회하면 동명이인 오류를 크게 줄일 수 있다.

**흐름:**
1. 이름으로 RDF 인덱스 검색 → 문학 관련 `nlon:fieldOfActivity` / `schema:jobTitle` 항목 필터
2. 해당 항목의 `owl:sameAs` Wikidata URL에서 QID 추출
3. QID가 없거나 외국 인물이면 아래 Wikidata API 방식으로 진행

**문학 관련 fieldOfActivity 키워드 (필터 기준):**
`한국 문학`, `한국 소설`, `한국 시`, `한국 희곡`, `한국 수필`, `문학(예술)`, `아동 문학`,
`한국 현대 문학`, `비교 문학`, `영미 문학`, `프랑스 문학`, `철학(사상)`, `미학`, `언어학` 등

**문학 관련 jobTitle 키워드 (필터 기준):**
`시인`, `소설가`, `작가`, `수필가`, `극작가`, `문학비평가`, `평론가`, `철학자`, `번역가` 등

**주의사항:**
- 동명이인 처리: 같은 이름에 QID가 다른 항목 여러 개 → 필드/직업 기준 수동 선택
- NLK에 없는 경우(외국 인물 다수): Wikidata API 방식으로 전환
- 일괄 매칭이 필요하면 Claude에게 `match_from_nlk_rdf.py` 재생성 요청

```python
# match_from_nlk_rdf.py — 온톨로지/ 디렉터리에서 실행
# NLK RDF 전체 파싱(약 30초) → persons.json 자동 업데이트
# (스크립트가 없으면 Claude에게 재생성 요청)
```

#### 외국 인물 — Wikidata API 검색

NLK RDF에 한글 이름이 없는 외국 인물에 한해 Wikidata API를 사용한다.

**1. Wikidata API로 후보 확인**

```python
import urllib.request, urllib.parse, json

def search_wikidata(name, lang='ko'):
    params = {'action':'wbsearchentities','search':name,'language':lang,
              'limit':5,'type':'item','format':'json'}
    url = 'https://www.wikidata.org/w/api.php?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={'User-Agent':'kcritic/1.0'})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())['search']

# 사용: search_wikidata('하이데거') 또는 search_wikidata('Heidegger', 'en')
```

**2. 직업(P106) 우선순위 — 문학·철학 관련 항목 선택**

| 우선순위 | 직업 QID 예시 |
|---|---|
| 높음 ✅ | Q4964182(철학자), Q36180(작가), Q49757(시인), Q6625963(소설가), Q4853732(문학비평가) |
| 중간 | Q201788(역사학자), Q2306091(사회학자), Q2478141(사상가) |
| 낮음 ❌ | Q937857(축구선수), Q82955(정치인) — 동명이인 오류 |

**판단 기준:**
- 현재 QID보다 명확히 높은 직업 점수의 후보 있음 → 교체
- 모든 후보의 직업 불명확(Wikidata에 P106 미등록) → 기존 QID 유지 (변경 근거 없음)
- 기존 QID 자체가 존재하지 않거나 무관한 항목 → 교체 필수

**3. Q번호 확정 후 검증**

`https://www.wikidata.org/wiki/{Q번호}` 직접 접속해서 한글 레이블·직업·설명 확인.

**4. encykorea 동명이인 확인**

`https://encykorea.aks.ac.kr/Article/{E번호}` 접속 → 페이지 상단 인물 설명이 해당 인물인지 직접 확인. 동명이인이 많으므로 생년·직업 반드시 대조.

### LOD QID 일괄 검증·교정 워크플로우 (스크립트)

persons.json의 잘못된 Wikidata QID를 찾아 고치는 4단계 도구 (critic-ontology/). **검색(wbsearchentities)이 아니라 저장된 QID 직접 역조회(wbgetentities)로 검증** — 동명이인·미발견 오류를 피하는 핵심 원칙.

1. `py verify_lod.py` — 저장 QID 역조회 → 이름·직업(P106)·인간(Q5)·NLK교차 검증. 결과 verify_lod_result.{csv,json}
2. `py suggest_qid_fixes.py` — 깨진 QID에 올바른 후보 제안. 엄격필터: Q5 + 문학/학술직업 + 이름유사도 + **role대조(동명이인 차단)** + 언어판수(유명도). 결과 qid_fix_proposals.csv
3. `py enhanced_qid_search.py` — 1차에서 못 찾은 외국 인물을 영문명으로 재검색 (HINTS 딕셔너리에 영문명 제공, QID는 라이브 검증)
4. `py apply_qid_fixes.py <csv> [등급]` — 지정 CSV의 해당 등급만 persons.json 반영(persons.json.bak 백업)
5. `py sync_xml_refs.py <csv>` — essays XML의 persName ref QID를 교정값에 동기화(essays_backup_qidfix/ 백업). xml:id→슬러그(id_map) 해석으로 한 인물의 여러 잘못 QID 통합

**검증 도구 사각지대:** 한글 레이블 없는 외국인(NO_KO_LABEL)은 이름 대조를 못 해 직업만 맞으면 통과 → 엉뚱한 인물(흄→화학자 등)을 놓침. NO_KO_LABEL은 자동 정상 아니라 **en_label 수동 확인 필요**.

### encykorea(한국민족문화대백과) 검증 — Wikidata P9475 (중요)

**encykorea E번호는 절대 이름 검색·추측으로 채우지 말 것.** 동명이인 오류가 빈발(김우창→의병, 이상→이상희, 영랑→동명이인). **검증된 QID의 Wikidata P9475("Encyclopedia of Korean Culture ID")가 권위 소스** — 그 인물의 정확한 E번호를 줌(동명이인 불가).
- `py verify_encykorea.py [--apply]` — 저장 encykorea ↔ Wikidata P9475 교차검증·교정.
- **한계:** Wikidata에 P9475가 없는 인물(생존 비평가·일부 작가 등)은 교차검증 불가 → encykorea 페이지(`encykorea.aks.ac.kr/Article/{E}`, fetch 가능)에서 생년·직업을 직접 대조해야 함. encykorea 신규 추가 시에도 이 절차로 검증.

### multi-URI href 주의

persons.json의 `ref`/`_registry_ref()`는 여러 URI를 **공백으로 이어 붙인 문자열**이다. `href="{ref}"` 처럼 통째로 넣으면 링크가 깨진다. 반드시 wikidata 등 **단일 URI만 추출**해서 href에 사용 (`next((u for u in ref.split() if "wikidata" in u), "")`). 카드/패널은 `lod` 배열의 개별 `href`를 쓰므로 안전.

### 중복 슬러그 처리

같은 인물이 persons.json에 두 슬러그로 존재할 수 있다(예: 음역 차이). 병합 절차: ① essay에서 실제 쓰이는 숫자 xml:id 확인(`id_map.json`) ② 한쪽이 다른 숫자면 그래프 노드가 분리되므로 essay에서 숫자 id를 통일(리네임) ③ 중복 슬러그를 persons.json·id_map에서 삭제 ④ 데이터(필드) 손실 없는지 확인 후 재빌드. (essays·id_map은 git 미추적/parent라 로컬 변경)

### 환경 제약 (외부 접근)

- **terms.naver.com** (네이버 지식백과): WebFetch 차단 + 미국기반 WebSearch 미인덱싱 → 개별 항목 URL(docId)은 **사용자가 직접 복사 제공**해야 함
- **lod.nl.go.kr** (NLK LOD): `http://` 는 연결 거부지만 **`https://lod.nl.go.kr/sparql` 은 열려 있다**(2026-10-29 확인, 「저자 식별」 절 참조). 로컬 RDF 스냅샷(`온톨로지/Person_rdf_20260401/`, 744,500건)은 오프라인 보조
- **wikidata.org API**: 정상. 단 429(rate limit) 주의 — 호출 사이 sleep + 재시도 백오프

---

## 15. 스택 요약

| 목적 | 도구 |
|---|---|
| 인코딩 | VS Code + Red Hat XML + `korean-critique-schema.xsd` (v5 — 운문 `l`/`lg`·날짜범위 `notBefore`/`notAfter` 지원, §12 참조) |
| 빌드 | `build.py` (Python 표준 라이브러리만. neo4j driver 는 `--neo4j` 때만) |
| 데이터 변환 | `convert_phd.py` (openpyxl), `convert_criticism.py` (openpyxl) |
| 관계망 시각화 | Cytoscape.js 3.28 |
| 그래프 DB | (구자료, 사이트 미사용) Neo4j Desktop·Aura — §4 「Neo4j — 구자료」 |
| API 서버 | FastAPI (`neo4j_api.py`, Render) — 사이트는 기여하기·관리 경로만 사용. GraphRAG `/ask` 는 미사용 |
| AI 답변 | (구자료) Anthropic Claude API (`neo4j_api.py` `/ask`) — Cypher 생성 + 학술 답변, 현재 호출하는 페이지 없음 |
| 공식 온톨로지 | OWL v8 — `critic_v8_schema.rdf`(스키마) + `critic_v8_data.rdf`(데이터) (§16 참조) |
| SPARQL | Comunica + N3 로컬 번들 (site/sparql-bundle.js, ask.html SPARQL 탭에 통합) — 질문하기 탭의 실제 질의 수단 |
| 호스팅 | Cloudflare Workers (무료) |
| 비용 | 도메인 갱신비 + Anthropic API 사용료 |
| LOD | Wikidata + 국립중앙도서관 LOD |

---

## 16. 공식 OWL 온톨로지 (v8 — 현행)

**현행 버전: v8 (`8.0-kcritic`).** 스키마와 데이터가 분리되어 있고, 저장소 사본이 사이트 배포·다운로드 대상이다.

| 파일 | 저장소 사본 (배포됨) | 원본 |
|---|---|---|
| 스키마 | `critic-ontology/critic_v8_schema.rdf` | `온톨로지/critic_v8_schema.rdf` |
| 데이터 | `critic-ontology/critic_v8_data.rdf` | `온톨로지/critic_v8_data.rdf` |

`about.html` 의 "OWL 온톨로지 (v8)" 항목에서 두 파일을 내려받는다. **원본을 고치면 저장소 사본에도 복사할 것** — 사이트가 배포하는 건 저장소 사본이다.

### 버전 이력 (원본은 모두 `온톨로지/` 폴더)
- `critic_v5_kcritic.rdf`
- `critic_v6_kcritic.rdf` — v5 대비 `critic:Thinker` 클래스, `cito:citesAsAuthority` 프로퍼티 추가
- `critic_v7_kcritic.rdf` — v6 대비 `critic:Writer` 클래스, 한국 작가 40명 NamedIndividual + owl:sameAs 추가
- `critic_v7_kcritic_archive_20260608_withRole.rdf` — 폐기된 `critic:Role` 개체 11개가 남아 있는 구버전 아카이브. 사용 금지
- **`critic_v8_schema.rdf` + `critic_v8_data.rdf` (현행)** — v7에서 미사용 `critic:Role` 클래스·`critic:hasRole` 프로퍼티를 제거하고 스키마/데이터로 분리. **NamedIndividual 152개는 v7과 동일**(비평가 2 · 이론가 69 · 작가 40 · 비평문 41)

> v8 데이터는 김우창·유종호 시절의 **파일럿 스냅샷**이며 사이트 전체(370편)와 다르다. 사이트의 전체 RDF는 매 빌드마다 생성되는 `site/data/graph.ttl`(20,689 트리플)이다. 둘의 역할을 혼동하지 말 것.

`build.py`의 `build_turtle()`은 v8 스키마를 준거로 삼아 `graph.ttl`을 생성한다.

### 온톨로지 URI
- Base: `http://kcritic.kr/ontology/`
- 접두사: `critic: <http://kcritic.kr/ontology/critic#>`

### 클래스 매핑 (2026-09-07 v8 정합화)
| build.py 내부 타입 | graph.ttl 클래스 | 비고 |
|---|---|---|
| `critic` | `critic:Critic, foaf:Person` | |
| `writer` | `critic:Writer, foaf:Person` | **기존 foaf:Person 단독에서 변경** |
| `theorist` | `critic:Thinker, foaf:Person` | **기존 foaf:Person 단독에서 변경** |
| `essay` | `critic:CriticalEssay` | |

v8은 `critic:Writer`/`critic:Thinker`/`critic:Critic` 을 `critic:Person`(≡ `foaf:Person`)의 하위 클래스로 정의한다. `foaf:Person` 을 함께 부여하는 이유는 **기존 SPARQL 예제(`sparql.html` 의 `VALUES ?class { critic:Critic foaf:Person }`)를 깨뜨리지 않기 위해서**다. 이 두 줄은 함께 유지할 것.

### 핵심 프로퍼티 매핑 (2026-05-22 수정)
| 관계 | TTL 프로퍼티 | 온톨로지 준거 | 비고 |
|---|---|---|---|
| 에세이 저자 | `dcterms:creator` | Dublin Core | |
| 비평 대상 (작가) | `cito:discusses` | CiTO | 비평적 분석의 직접 대상 |
| 이론 인용 (이론가) | `cito:citesAsAuthority` | CiTO | 작가와 이론가 구별 — **기존 cito:discusses에서 변경** |
| 비평가 → 대상 직접 관계 | `critic:analyzes` | 이 온톨로지의 핵심 관계 | |
| 인물 이름 | `foaf:name` | FOAF | |
| 에세이 제목 | `dcterms:title` | Dublin Core | |
| 발표 연도 | `dcterms:date` | Dublin Core | 타입: `xsd:gYear` (**기존 xsd:decimal에서 수정**) |
| 개념어 | `dcterms:subject` | Dublin Core | |

### 통제어휘 규칙 (concept interp 정규화)
같은 개념을 에세이마다 다르게 표기하지 않는다. **표기가 다르면 concepts.json에서 별개 항목으로 분리되어 essay_count가 늘지 않고, `dcterms:subject` 리터럴도 갈라져 SPARQL 집계가 어긋난다.**

기존 통합 결정:
- `심미 감각` → `심미적 감각` (기준어)
- `정돈된 언어` → `균제된 언어` (기준어)
- `농촌적 삶의 긍정` / `농경적 삶` → `농촌적 삶` (기준어)
- `자의식 있는 낭만주의` → `현실적 낭만주의` (기준어)
- 다층 개념(원초적 생명력/마적 힘/원시적 낭만주의 등)은 개념 계층 관계로 처리 — 무분별한 통합 금지

새 에세이에 개념어를 추가할 때, 기존 XML의 개념어 목록을 먼저 확인하고 동일 개념이 있으면 표기를 맞춰야 한다. 확인 방법:
```powershell
py -c "import json,sys; sys.stdout.reconfigure(encoding='utf-8'); [print(c['name']) for c in json.load(open('site/data/concepts.json',encoding='utf-8'))]"
```

### 온톨로지 인물 연결

> **폐지된 규칙 주의** — 예전 지침에 있던 `_ONTOLOGY_WIKIDATA` 딕셔너리는 build.py에서 제거되었다(현재 코드에 존재하지 않음). "새 인물을 이 딕셔너리에 등록하라"는 지시를 따르지 말 것.

현재 인물의 외부 연결은 **`persons.json` 단일 권위 소스**로 처리된다:
- `graph.ttl` 의 `owl:sameAs` 는 `_registry_ref()`(persons.json 우선, 없으면 TEI ref) → Wikidata URI 순으로 생성
- TEI ref에 Wikidata URI가 없는 인물은 build.py의 `_WIKIDATA_FALLBACK`(이름 → URI)이 보완
- 즉 **새 인물 추가 시 손댈 곳은 persons.json 하나** (§14 절차 참조). 코드 내 딕셔너리 등록은 불필요
- 김우창 Wikidata: `Q17129594` (검증 완료)

---

## 17. 프로젝트 단계 로드맵

### 완료 (Phase 0 — 파일럿)
- 김우창·유종호 비평 48편 TEI 인코딩
- RDF Turtle 생성, Cytoscape.js 관계망, SPARQL 인터페이스
- 공식 OWL 온톨로지 v5 → v8

### 완료 (Phase 1 — 비교 관계망)
학술적 의미 확보에 필요한 "비평가 복수" 조건 달성. **김윤식 대신 김현·황현산으로 확장**했다.
- 비평가 4인 370편 — 김현 136 · 유종호 114 · 김우창 109 · 황현산 11
- 관계망 노드 1,451 / 엣지 4,111, graph.ttl 20,689 트리플 (2026-10-12 기준)
- 미완: **`critic:respondsTo`(에세이 → 에세이 응답 관계) 미구현** — 스키마·build.py 어디에도 없음. 기교주의 논쟁 같은 논쟁 구조를 표현하려면 이게 필요

### 진행 중 (잡지 확장 — 『문학과사회』)
- 2026-10-22: 1–13호(1988–1991) 비평 118편 공개. 원본 초안·OCR·기사 분할·인코딩 대장은 `../문학과사회/` (README 참조)
- 2026-10-25: 14–28호(1991–1994) 101편 추가 공개 → 비평글 589 · 비평가 109 · 노드 2,203 · 엣지 6,377. 반영은 `publish_mhs.py --batch 20261025`(README §6-1). 좌담·심사평은 별도 컬렉션(`../문학과사회/site_prep/jwadam_simsa_collection.tsv`), 편집 동인·발행처 명의 글과 번역 글은 제외. 인물 전거 보강 지침 `../문학과사회/site_prep/NLK_ENRICH_GUIDE.md`
- 2026-11-08: 29–55호(1995–2001) 242편 추가 → 비평글 831 · 비평가 191 · 노드 3,119 · 엣지 9,251 · 트리플 44,072. 반영은 `../문학과사회/site_prep/publish_mhs_20261108.py`(대상 `pending_stems_20261108.txt` 363편, 제외 121편 `exclude_20261108.tsv` — 단체 명의 93·복수 저자 26·번역 2, 10-25 와 같은 규칙) → `py build.py` → `py build_site_v2.py --max-issue 055`(56호 인코딩 중이라 호 목차는 55호까지) → `PYTHONHASHSEED=0 py build_graph_metrics.py` → `make_cards.py --stems site_prep/published_stems.pending_20261108.txt`. 새 인물 1,049명은 NLK 자동 대조 없이 전거를 비워 등록(보강은 따로). 기록 `../문학과사회/site_prep/report_20261108.md`
- 2026-11-14: 56–73호(2001 겨울–2006 봄) 148편 추가(대상 235, 제외 87 `exclude_20261114.tsv` — 단체 명의 63·복수 저자 21·번역 3), 새 인물 737명(전거 비움). `publish_mhs_20261114.py --apply` → `py build.py` → `py build_site_v2.py --max-issue 073`(74–76호 인코딩 중) → `PYTHONHASHSEED=0 py build_graph_metrics.py` → `make_cards.py`. 같은 날 **『창작과비평』 형태로 전환**(연구자 「창작과비평 형태로 수정해서 전체적으로 재배포」): 공개 609편마다 요지(한 문장)·해제(200~400자)·주장·근거 2~5개(주장/논거/비판/제언)를 창비 지침(`../문학과사회/changbi_corpus/summary/지침_창비요약.md`)대로 **TEI 구조화 요약에서** AI 보조로 작성 — `../문학과사회/site_prep/mhs_summary_input.py`(입력, 〔인용〕 가림) → `save_mhs_summary.py`(형식·길이·원문 TXT 20자 연속 일치·전자우편 차단, sha 기록) → `mhs_summary/<stem>.json` → `py build_mhs_summaries.py`(build_site_v2 다음, 같은 점검을 다시 하고 sha 가 바뀐 글은 뺌) → `site/data/v2/mhs_sum/<호>.json`(필드 u t a y l s h kw c — 창비 cb_sum 과 같음, kw = TEI 개념어 앞 7개). 글 화면(entity.html 글 갈래)이 요지·해제·주장·근거 구조를, 호 화면이 「해제」 표시를 한다. `find/build_find.py` 도 『문학과사회』 요지·해제를 글 벡터 문장에 더함. 기록 `../문학과사회/site_prep/report_20261114.md` 같은 날 **원문 대조 검수**(연구자 「원문대조 한번 니가돌려봐」): 609편 모두 원문 TXT 를 끝까지 읽고 대조 — pass 474 · fixed 135(왜곡·원문유사·귀속·사실 등, 검수자가 고쳐 다시 저장) · hold 0. 기록 `../문학과사회/site_prep/mhs_review/<stem>.json`(`save_mhs_review.py`, 요약·원문 해시) · 목록 `review_20261114.tsv`. `build_mhs_summaries.py` 는 검수 pass/fixed 이고 해시가 그대로인 글만 공개한다(요약·원문이 바뀌면 재검수).
- 반영 절차: `../문학과사회/site_prep/census.py`(점검) → `publish_mhs.py --apply`(개념어 통일·persons.json 등록·XML 복사) → `py build.py` → `make_cards.py`(index.html 카드 섹션 `MHS-START`~`MHS-END` 자동 생성)
- 심사평(복수 심사위원)은 build.py 가 titleStmt 첫 저자만 비평가로 잡아 오귀속되므로 **사이트에서 제외**(작업 폴더에만 있음). 복수 저자 지원은 미구현
- 역할이 `critic` 뿐인 언급 인물(다른 비평가를 논하는 경우)은 build.py 분류상 관계망 엣지가 생기지 않는다. 비평가 간 논쟁 관계는 `critic:respondsTo` 구현과 함께 다룰 것
- 이 확장으로 사이트 수치는 논문(4인 370편) 시점과 달라졌다. 논문 수치 재현은 그 시점 스냅샷 기준
- 수록지면(2026-10-22): 『문학과사회』 XML 의 sourceDesc 는 가이드 §2-1 의 `<biblStruct type="journal">` 구조다 — analytic=비평글, monogr=`문학과사회`·문학과지성사·발행 계절 + `biblScope unit="issue"`·`unit="page"`, 비고 note 는 biblStruct 안. 변환은 `../문학과사회/site_prep/convert_sourcedesc.py`(이미 바뀐 파일은 건너뜀). 스키마는 monogr/author 선택화·`biblScope`·biblStruct/`note` 를 추가한 상위호환
- build.py 수정(2026-10-22): biblStruct 의 호수·쪽·비고를 읽어 비평글 페이지에 표시하고, 프로필 카드 출처 줄(`_source_short`)은 비평글 제목이 아니라 수록지면(수록 단행본 → 비고의 《잡지》)을 쓴다. critics.json 은 글 수 내림차순(동수는 이름순)

### 진행 중 (잡지 확장 — 『창작과비평』)
- **반영 지침·기록의 정본은 `../문학과사회/changbi_corpus/site_prep/SITE_GUIDE.md`**(2026-11-09 제정, 『문학과사회』 site_prep 관례를 옮김). 날짜별 `report_*`·`exclude_*`·`commit_message_*`·`verbatim_*` 도 그 폴더에 둔다. 점검 `python -X utf8 site_prep/check_public.py [--summaries]`(changbi_corpus 에서)
- **코퍼스는 비공개**: `changbi_corpus` 는 원격 없는 로컬 git — 원격 생성·push 금지, `data/`·`ocr/`(웹진 본문·웹북 OCR) 커밋 금지. 사이트에는 원문 문장을 싣지 않고 창비 웹진 기사로 연결. §1 원문 공개 예외 셋은 창비에 적용하지 않음
- 공개 층: ① 목차(213호 7,401항목·비평·산문 4,558, `build_changbi_toc.py`) ② 해제·요지·키워드 ③ 주장·근거 — 본문 대조 검수 통과 2,157편(2026-11-10 1,748 + 11-14 보류 사유 수정·재검수 207 + 11-14 원문 20자 일치 재서술·재검수 202, `changbi_summaries.json`, `build_changbi_reviewed.py`) ④ 인물·개념어 관계(2026-11-10, 연구자 "제대로 진행"): 검수 통과 글의 필자·인물(관계 대상·근거·인용·비판·옹호, '언급' 제외)·해제 키워드를 `publish_cb.py` 가 본문 없는 메타데이터 XML `essays/cb<Item>.xml` 로 옮겨 build.py 가 다른 컬렉션과 똑같이 처리(2,129편 — 11-14 판정으로 2,106편 + 11-10 에 들어간 뒤 『문학과사회』 11-14 인물 등록으로 필자 이름이 2명이 되어 보류로 바뀐 23편은 그때 XML 을 그대로 둠; 그 17이름(이장욱·이기호 등 `p-i-…`↔`p-lee-…`)은 같은 사람인지 사람 확인 필요). 인물 대조는 `cb_persons.py`(같은 이름 1명 → 기존 id, 없으면 새 id·전거 비움, 같은 이름 2명 이상·알려진 동명이인 → 보류, 유형 '기타'는 관계망 밖이라 등록 안 함), 관계 검수는 이름이 본문에 있는지 자동 확인만(99.6%). 기록·판정표는 `../문학과사회/changbi_corpus/site_prep/`(report_20261110_persons.md · cb_persons_20261110.tsv · exclude_cb_20261110.tsv). 창비 글 화면은 entity.html 의 `cb<Item>` 갈래(해제 + 관계)
- 배포는 연구자 지시 때만 `git push origin main` + `npx wrangler deploy --config <이 폴더>/wrangler.jsonc`(deploy.ps1·`git add -A` 쓰지 않음 — `--max-issue` 없는 빌드와 .bak 커밋)

### 진행 중 (Phase 2 — 개념어 계층)
- 현황: 370편 중 **61편에 `<taxonomy>` 선언이 이미 들어가 있으나 build.py가 읽지 않는다** (§12 금지 패턴 항목 참조)
- 개념어 `encodingDesc` 계층 선언: `<taxonomy>` 요소로 상위-하위 개념 관계 명시
- 예: `명징성` > `언어적 명징화` > `명징한 간결성`
- SKOS 어휘 활용 (`skos:broader`, `skos:narrower`) → concepts.json·graph.ttl에 계층 반영. 현재 build.py·v8 스키마 모두 SKOS 미사용

### 예정 (Phase 3)
- SPARQL 공개 엔드포인트 제공 (현재는 브라우저 내 Comunica로 `graph.ttl` 질의)

> 로드맵을 고칠 땐 `about.html` 의 "로드맵"·통계 섹션도 **함께** 갱신할 것 — 하드코딩되어 있어 자동 반영되지 않는다.


## 수록지면 메타데이터 필수 (2026-10-22)
- 매 글에 수록지명·통권 호수·발행 연도/계절·난 이름·실제 인쇄쪽 범위를 기록한다. PDF 파일의 면 번호와 인쇄쪽을 혼동하지 않는다. 발행 월/일은 확인된 경우에만 적는다.
- TXT 2행, XML sourceDesc, encode_ledger.json의 publication_metadata를 대조한다. 기존 대장의 추정 범위보다 실제 기사 끝·각주까지 대조한 범위를 우선한다. 불연속 수록면은 구간을 각각 보존한다.
- 기존 초출 비고를 보존하고 같은 bibl 안에 별도 note를 반드시 추가한다: `<note>수록: 『문학과사회』 14호, 1991년 여름, 오늘의 한국 문학 1, 522–539면.</note>`.
- 글 제목과 수록지명은 별개이다. 서평 대상 책을 수록지로 기록하지 않는다. build.py의 extract_sources/collected_in으로 수록지명이 문학과사회로 추출되는지 확인한다.
- 근거가 충돌하거나 확인되지 않은 항목은 추측하지 않고 대장에 보류 이유와 근거를 남긴다. 서지 보완 완료는 원문 정밀교감·연구자 검토 완료를 뜻하지 않는다.
- 완료 보고에는 수록지명·호수·발행시기·난·인쇄쪽과 메타데이터 대조 결과를 포함한다.


## 학맥 탭 (2026-10-26)
- `lineage.html` / `lineage.js` / `lineage.css`: 공통 박사 지도교수 → 교수가 된 연구자 → 이후 지도 학위자의 3단계 곡선 네트워크.
- 학술연구 `thesis-browse.js` 탭에서 연결. 왼쪽은 수록 자료 내 교수가 된 지도학생 수 내림차순, 동률은 이름순. 인물 자유 검색 대신 지도교수 선택. → **2026-11-27 바뀜**: 학맥은 「학맥·학풍」 묶음의 탭이고, 왼쪽 검색은 교수와 제자(학위자)를 함께 찾는다(아래 「학맥·학풍 묶음과 제자 검색」).
- `site/data/lineage-public.json`은 서지 및 연결 상태만 포함. 원본 PDF, OCR, 로컬 경로, 검수 메모, 사용자 대화는 포함하지 않음.
- 학위논문 ID로 동명이인을 분리. 상위 지도교수는 이름 표기 정규화와 학위수여대학을 함께 사용. 서강대 김현주는 요청에 따라 제외.
- 확인 관계 164건 기본 표시, 동일인 지정 후 시점 확인이 필요한 6건은 선택 시 점선. 실선과 점선은 구별 유지.
- 공개 논문 데이터는 수집 범위의 부분 관계망이며 전체 학계 또는 실제 교수 배출 총수로 해석하지 않음.

- 2026-10-26 PDF 추가 점검: 표언복의 표지 지도교수 표기를 직접 확인하여 조남현 → 표언복 반영. 나머지 미확인은 원문 미확보 또는 직접 표기 미확인 상태 유지. 검수 근거는 별도 비공개 작업 기록에 보존.

- 학맥 탭은 개념어 바로 뒤에 표시. 연구자 아래의 지도 대학은 연결된 지도논문의 학위수여기관을 정규화한 값이며, 현재 재직 대학 또는 본인 박사학위 대학과 구분한다.


## 학교·소속·사제관계 탐색 (2026-10-27)
- `academic-network.html/js/css`를 기존 `lineage.html` 안내 및 인물 상세에서 연결한다.
- `site/data/academic-network-public.json`: 논문 레코드 2189건, 별도 학맥 보완 서지 2건, 웹 소속 확인 교수 52명, 기존 검증 박사 지도 164건, 제공 정보에 따른 일반 사제관계 5건.
- 학위 수여 대학과 재직 소속, 일반 사제관계와 박사 지도를 구분한다. 명예교수 이력을 현직이나 생존 여부로 해석하지 않는다.
- 이름만 일치하는 학위 저자를 교수와 합치지 않는다. 일반 사제관계로 논문의 지도교수 빈칸을 채우지 않는다.
- 공개 데이터는 `export_academic_network.py INPUT_JSON`의 명시적 필드 허용 목록으로 재생성한다. 비공개 입력·검수 메모·원문·OCR·로컬 경로·대화 원문은 복사하지 않는다.
- 검증: `node --test tests/academic-network.test.cjs`. 일반 재빌드나 배포 스크립트는 이 공개 JSON을 생성하지 않는다.
- **교수 소속을 연구자 정리 소속표로 (2026-12-26, 연구자 「학교소속 정보 내가 업데이트한 게 있는데 그거 사이트에 반영」 → 「학교·소속 탭에 반영」)**: 입력은 연구자가 만든 `학맥_전체교수_소속학교_20261226.csv`(다운로드 폴더, 1,330줄: 이름·소속학교·기관·재직·신분 표기·근거 URL·학맥 ID; 저장소에 넣지 않음). `py -X utf8 export_faculty_affiliations.py <CSV> [--as-of]` → `site/data/faculty-affiliations-public.json`(1,332명 = 표 1,330 + 표에 없는 예전 웹 확인 교수 2; 두 번 돌려도 같음). 학교명은 `uni_norm` 으로 「OO대」(원표기 함께), 재직·신분 표기는 범주로만(현직·명예교수·퇴임·전직·작고·과거 재직·지도 당시 소속·국중 전거 기재 소속·제공 정보) — 겸임·객원·조교수 같은 직급 문구는 싣지 않는다(2026-11-04 「비전임을 표기하진 말자」; 스크립트와 테스트가 막는다). 「前」 소속은 퇴임·전직. 예전 웹 확인 교수 58명의 학과·작고 연도·저서는 이름 + 대학으로 붙인다. 학맥 공개 자료에 오른 862명은 「학맥에서 보기 →」 링크. 근거 주소는 https 만. 화면(`academic-network.js`): 이 파일을 받으면 「교수 소속과 재직 이력」이 이 목록(80명씩 「더 보기」, 한글 이름순)을 쓰고 확인 상태 선택지를 새 범주로 바꾸며 통계 칸이 「소속 확인 교수 1,332」; 못 받으면 예전 목록 그대로. 학맥 862명의 소속은 학맥 자료와 이미 같았고(대학명 표기만 다름), 새로 보이는 것은 간선이 없어 학맥에 오르지 않은 468명. `datasets.json` 학교·소속 묶음에 출처·파일·한계 한 줄을 더하고 `build_site_meta.py` 가 「소속을 확인한 교수」를 이 파일 인원으로 센다. 판 번호 `?v=20261226fac`(네 화면). **배포 (2026-12-27 새벽, 상위 세션이 전한 연구자 지시 「학교·소속 교수 명단」 올리기)**: main 4e7bb205(a9d404d6 위) → 임시 사본을 main 전체와 대조(불일치 0) → 배포 직전 따로 확인(바꾸지 않은 파일은 라이브 = a9d404d6) → Version d9285e4e. 라이브: `faculty-affiliations-public.json` 등이 main 과 같고 학교·소속 탭 「교수 1,332명」·통계 「소속 확인 교수 1,332」·콘솔 오류 없음, 비공개 경로 404.

### 운영 상단 복구 및 배포 기준 (2026-10-27)
- 상단 메뉴는 통합검색·현장비평·학술연구·학맥·학풍 4개다(네 번째는 2026-11-27 추가, 아래 「학맥·학풍 묶음과 제자 검색」). kc.js와 kc-shell.js의 `NAV`·바닥글을 함께 유지한다(`tests/production-navigation.test.cjs` 가 두 파일이 같은지 본다).
- **현장비평 탭 줄에 관계망 (2026-11-28, 연구자 「현장비평에 관계망 탭이 빠져있네 추가해줄래」)**: 탭 줄은 글 찾기 · 글 · 인물 · 개념어 · 지면 · **관계망** 여섯 개다. 정의는 kc.js 한 곳(`PERSP`·`perspHref`·`perspTabs`·`showPerspTabs`)이고 `explore.html` 과 루트 `graph.html` 이 같이 쓴다 — 두 화면에서 `const PERSP` 를 다시 선언하지 말 것(같은 전역 이름이라 스크립트가 통째로 멈춘다). 관계망은 화면이 따로라 탭 주소만 `/graph.html` 이고(`explore.html?p=graph` 로 들어오면 그리로 넘긴다), `graph.html` 은 머리에 같은 「탐색」 제목과 탭 줄을 두고 예전 큰 제목 「관계망」은 작은 제목으로 내렸다. 좁은 화면에서는 켜진 탭이 보이도록 탭 줄을 옆으로 민다. 3판 상단 메뉴로 바꾸면서(2026-10-27) 관계망이 바닥글과 개체 화면의 「이 인물 중심으로」 링크로만 남아 있었다. 테스트 `tests/criticism-tabs.test.cjs`. **배포 (2026-11-28, 연구자 「올리고 배포」)**: main 32739287, OneDrive 체크아웃 fast-forward 뒤 `npx wrangler deploy`(Version b52378b0, 올라간 자산 kc.js·graph.html·explore.html 3개). 라이브 확인: kc.js 해시 일치, 두 화면의 탭 줄 여섯 개·관계망 화면에서 관계망 탭 켜짐·콘솔 오류 없음, `/.env`·`/CLAUDE.md`·`/build.py`·`/worker/private/…`·`/tests/…`·원문 XML 404. **배포 뒤 탭 줄이 안 보인 문제(같은 날, 연구자 「현장비평아래 탭안보이네」)**: `_headers` 가 화면(HTML)은 매번 새로 받게 하고 `*.js` 는 10분 + 일주일 stale-while-revalidate 로 두어, 다시 들른 사람의 브라우저가 새 `explore.html`·`graph.html` 에 **예전 kc.js** 를 붙였다 → `showPerspTabs is not defined` 로 탭 줄과 목록이 통째로 비었다. 두 화면이 `kc.js?v=20261128` 로 부르게 고쳤다. **화면이 공용 스크립트(kc.js·kc-find.js 등)의 새 함수·새 이름에 기대게 바꿀 때는 그 화면의 `<script src>` 판 번호를 함께 올린다**(학맥·학풍 화면의 `?v=20261127b` 와 같은 방식). 테스트가 두 화면의 판 번호 유무를 본다.
- 이전 별도 배포본의 상단·통합검색·연구 상세·공개 서지 데이터를 저장소에 포함한다. academic-network와 기존 학맥 연결을 유지한다.
- Git 미커밋 파일이라도 이미 운영 중일 수 있다. 배포 전 운영 자산과 직전 배포본을 대조하고, 커밋 추출만으로 기존 운영 기능이 보존된다고 판단하지 않는다.

- 지도교수 정정(2026-10-27): 천정환 본인 학위논문 `eeea758c003fa8ac`의 지도교수는 미확인. 김윤식으로 확정하지 않는다. 공개 내보내기는 advisor_raw를 비우고 advisor_status=unconfirmed로 표시한다. 천정환이 지도한 제자 관계에는 적용하지 않는다.
  - **2026-10-27 밤 확정**: 서울대 중앙도서관 학위논문 레코드(Primo 82SNU_INST21422400670002591)의 지도교수 항목이 "조남현."이고 연구자도 "천정환은 조남현 제자"로 확인 → 학맥 계보(`genealogy-library.json`)에서는 조남현→천정환을 확정 간선으로 두고 김윤식→천정환(사용자 지정)은 철회해 `advisor_correction_history`에 보존(Codex `work/advisor_confirm_patch.py` + `advisor-confirmed-20261027.json`). `academic-network-public.json` 쪽도 **2026-10-28 확정으로 맞췄다**: `export_academic_network.py` 의 `CHUN` 블록이 입력(Codex 2026-10-26 `ddmkl-1970s-expansion/outputs/학교_소속_학맥정리/site-relationships.json`, 아직 미확인 상태)을 내보낼 때 논문의 `advisor_raw`=조남현·`advisor_status`=`library_confirmed` 로 바꾸고, `faculty:ea3257552dd98526`(조남현, 서울대 국어국문학과 명예교수)→`person:2d1ff3affe546ada`(천정환, 성균관대) 박사 지도 간선(status `library_confirmed`, 출처 Primo·RISS)을 더한다(요약 `library_confirmed_supervision_edges` 1). 화면은 「박사 지도 · 도서관 기록·연구자 확인」으로 표시하고 테스트도 이를 단언한다. 입력 JSON 쪽이 고쳐지면 `CHUN` 블록을 지운다(입력에 같은 간선이 있으면 assert 로 멈춘다).

- 김인환→오형엽: 사용자 확인에 따라 고려대학교 사제관계로 표시한다. 관계의 institution_id를 사용하며 박사 지도관계로 자동 승격하지 않는다.


## 학맥·학풍 묶음과 제자 검색 (2026-11-27, 연구자 요청 「학풍 학맥을 현장비평학술연구처럼 따로 사이트 챕터로 구성하자 그리고 학맥에 교수만 검색되는 게 아니라 제자 검색도 할 수 있게 하자」)

- **네 번째 상단 묶음 「학맥·학풍」** (연구자 결정: 이름 「학맥·학풍」 · 묶음을 누르면 안내 면 없이 학맥으로 바로 · 주소는 기존 그대로 · 학술연구 탭 줄에는 끝에 링크 하나만). `NAV` 넷째 항목 `["lineage", "학맥·학풍", "/lineage.html"]`(kc.js·kc-shell.js), 묶음 화면 세 개(`lineage.html`·`school.html`·`academic-network.html`)는 `shell('lineage')` 로 메뉴를 켜고 같은 머리(`<h1>학맥·학풍</h1>`)와 탭 줄 「학맥(學脈) · 학풍(學風) · 학교·소속 · (끝) 학술연구 →」를 쓴다. 탭 줄은 세 HTML 에 정적으로 들어 있으니 **탭을 바꾸면 세 파일을 함께 고친다**(`tests/lineage-chapter.test.cjs` 가 세 파일이 같은지 본다).
- 주소는 바꾸지 않았다: `/lineage.html`·`/school.html`·`/academic-network.html` 과 쿼리(`?view=`·`?person=`·`?prof=`·`?name=`)가 그대로 열리고 `wrangler.jsonc` `run_worker_first`·`_redirects` 도 그대로다. 새 안내 면은 만들지 않았다.
- 학술연구 탭 줄(`thesis-browse.js` `tabs()` — `/theses/*` 는 다른 Worker 가 서빙하지만 탭 줄은 이 파일이 그린다): 가운데 있던 학맥·학풍 탭을 빼고 끝에 `학맥·학풍 →`(class `out`, `/lineage.html`) 하나만 둔다. 반대쪽 끝 링크 `학술연구 →` 는 `/theses/?p=advisors`. 끝 링크 모양은 kc.css `.tabs a.out`(오른쪽 끝, 옅은 색; 좁은 화면에서는 탭 줄이 가로로 밀린다).
- 함께 맞춘 곳: 두 머리글의 바닥글 「참고 데이터」에 `학맥·학풍 · 지도교수와 제자`, `index.html` 「제공 중인 데이터」에 셋째 판(학맥·학풍·학교·소속 세 링크; 숫자는 싣지 않는다 — 학맥 데이터가 4MB 라 첫 화면에서 받지 않는다), `about.html` 수록 범위 문단·둘러보기. `worker/admin.html` 의 통계 경로 이름표(`/lineage` 「계보」·`/school` 「학교·학맥」)는 그대로 두었다.
- **학맥 이름 검색 = 교수 + 제자**(2026-10-26 「인물 자유 검색 대신 지도교수 선택」을 연구자 요청으로 바꿈). `lineage.js` `searchPeople()`: 검색어가 없으면 예전처럼 지도교수 목록(학맥 인원 순), 있으면 「지도교수」(지도논문이 있는 교수 — 이름·별칭·소속 대학으로 찾음) 와 「제자(학위자)」(그 밖의 모든 노드 = 학위자 + 지도논문이 없는 교수 — **이름·별칭으로만** 찾음, 띄어쓰기 무시, 완전 일치 → 앞 일치 → 포함 순, 60명까지) 두 묶음. 제자 줄에는 학위 연도·학위 대학·지도교수(공동지도는 모두)·논문 제목을 붙인다. **같은 이름이라도 노드가 다르면 한 줄씩 따로 보이고 합치지 않는다.** 새 데이터 파일은 없다(`genealogy-library.json` 의 노드와 들어오는 간선만 쓴다).
- 고르면: 지도논문이 있는 교수는 예전처럼 시작점으로(`setRoot`). 제자는 `goPerson()` 이 그 사람의 지도교수(간선이 여럿이면 연도가 이른 것, 같은 해는 학맥이 큰 쪽)를 시작점으로 열고 `reveal()` 이 길 위의 교수를 펼친 뒤(「클릭해 펼치기」가 켜져 있어도) 그 사람을 선택·강조하고 지도교수와 함께 화면에 잡는다(`flyTo(id, true)`). 「교수가 된 제자만」·「추론 포함」 거르기에 가려 있으면 그 거르기를 푼다. 좁은 화면에서는 그림이 보이게 내려 준다(`toStage`). Enter = 첫 결과.
- **주소**: `?person=<시작 교수 id>&focus=<선택한 인물 id>&view=…`. 인물을 누르거나 고를 때마다 `syncUrl()` 이 `focus` 를 갱신한다(시작 교수 자신이면 지움). 주소로 들어오면 `focus` 까지 펼치고, `person` 이 제자 id 이면 지도교수를 시작점으로 바꿔 연다. 이름 자리·대학 색(`PALETTE`)·원형/간단/시간축 보기·클릭해 펼치기 동작은 건드리지 않았다.
- 시험용 고리: `window.lineageSearch(q)`(검색 결과를 평범한 객체로) · `window.lineageGo(id)` · `genealogyState()` 에 `selected`·`visible[].id`. `tests/lineage-chapter.test.cjs` 가 가짜 DOM 에서 `lineage.js` 를 돌려 검색·이동·주소를 확인한다. 테스트 실행은 `node --test "tests/*.test.cjs"`(Node 24 는 `node --test tests/` 를 폴더로 받지 않는다).
- 하지 않은 것(제안): 상단 통합 검색(`globalSearch()`·`search()`)에 학맥 인물을 넣는 일 — 학맥 데이터가 4MB 라 머리글에서 받기엔 무겁다. 넣으려면 이름·학위 연도·대학·지도교수만 담은 작은 색인 파일을 `export_genealogy_public.py` 가 함께 내도록 하는 것이 맞다(연구자 결정).
- 미리보기: `.claude/launch.json` 의 `static` 은 주 체크아웃(`C:\Users\hgohg\kcritic.kr`)을 서빙한다. 워크트리를 보려면 `--directory <워크트리>` 를 준 설정을 주 체크아웃의 launch.json 에 더한다(이번에는 `static-hakmaek`, 8771).
- **병합·배포 (2026-11-27, 연구자 「병합하고배포」)**: 브랜치 `feat/hakmaek-chapter` 에 origin/main(같은 날 학맥 데이터 4커밋)을 병합해 main 으로 push(caa3eb3f, 테스트 38 통과) → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version e3b8fb19, 올라간 자산 12개). 배포 전 라이브 12개 파일이 배포용 체크아웃과 같음을 확인(차이는 Cloudflare 가 HTML 끝에 넣는 스크립트뿐). 라이브 확인: 상단 메뉴 4개, 실제 `/theses/?p=advisors` 탭 줄 끝 `학맥·학풍 →`, 학맥 「김현주」 검색 = 지도교수 1 + 제자 4(연세대 2003·숙명여대 2005·홍익대 2010·영남대 2011), 제자를 고르면 `?person=…&focus=…`, 콘솔 오류 없음; `/.env`·`/CLAUDE.md`·`/build.py`·원문 XML·`/worker/private/`·`/tests/` 404.
- **배포 뒤 「안 나온다」 두 번 (2026-11-27 밤, 연구자 「아직 메뉴 누르면 학맥학풍 없는데」·「이병주 검색하면 지도교수의 학맥이 나와야지 안 나오잖아」)**: 라이브는 정상이었고(이병주 → 오형엽의 학맥) 원인은 `_headers` 의 스크립트·스타일 캐시(10분 + 일주일 동안 옛 것을 먼저 보임)였다 — HTML 은 매번 새로 받으므로 **새 화면 + 옛 스크립트**가 한 번 섞인다. 고친 것 둘: ① 묶음 화면 셋(`lineage.html`·`school.html`·`academic-network.html`)의 스크립트·스타일 주소에 `?v=20261127b` 를 붙였다 — **이 화면들이 쓰는 js·css(`lineage.*`·`school.*`·`academic-network.*`·`kc.js`·`kc.css`)를 고쳐 배포할 때는 세 파일의 `?v=` 값을 함께 올린다**(테스트가 셋이 같은 값인지 본다). `_headers` 규칙(2026-11-10 결정)은 그대로이고, 다른 화면의 `kc.js`·`/theses/` 화면(다른 Worker)의 스크립트는 여전히 한 번은 옛 것이 보일 수 있다. ② 이름 검색에서 **찾은 사람이 딱 한 명이면 0.6초 뒤 누르지 않아도 연다**(`autoOpen()`·`soleMatch()`; 제자면 지도교수의 학맥, 화면은 내리지 않음). 여럿이면(동명이인) 고르게 둔다. 같은 밤 연구자 「올리고 배포」로 main 4f67ccad → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 4de8555c, 자산 4개), 라이브에서 「이병주」만 입력해 「오형엽의 학맥」이 열리는 것과 `?v=20261127b` 스크립트가 불리는 것을 확인.

## 학맥 세대별 계보 트리 (2026-10-27, 원형 보기 대체)

- `lineage.html`(껍데기) / `lineage.js`(배치·탐색) / `lineage.css`(스타일)로 분리. 데이터는 `/site/data/genealogy-library.json`을 fetch 하며 HTML에 더 이상 내장하지 않는다. 데이터 빌드(Codex `build_genealogy.py`)는 JSON만 갱신하면 되고, HTML 템플릿 치환은 쓰지 않는다.
- 배치(시간축, 2026-10-27 저녁 개편): **가로축 = 박사학위 연도**(1년 32px, 5년마다 눈금·세로 보조선). 시작 교수는 상위 지도 간선에 연도가 있으면 그 해, 없으면 첫 제자보다 4년 앞. 연도 없는 간선은 부모 +3년에 두고 "연도 미상" 표기. 같은 지도교수의 제자는 연도순으로 세로로 쌓는 정돈 트리(말단 24px, 교수 56px, 시작 교수 76px 행, 교수 묶음 사이 12px). 제자를 둔 사람마다 첫 제자~마지막 제자 사이에 대학 색의 옅은 "지도 기간" 띠. 상위 지도교수는 왼쪽 "지도교수" 구역(연도 미상)에 점선으로.
- 이름 자리: 시작 교수·상위 지도교수는 점 왼쪽, 제자를 둔 교수는 점 위(이름 → 소속·지도 편수 순), 말단은 점 오른쪽. 들어오는 선·나가는 선과 겹치지 않게 하려는 규칙이니 바꾸지 말 것.
- 색 = **학위 수여 대학**(간선의 university 를 `affiliationName` 으로 정규화, 한자 교명은 `HANJA` 표로 한글화). 전체 지도논문 수 상위 8개 대학에 dataviz 검증 범주형 8색(`PALETTE`)을 고정 배정, 나머지는 회색 '기타'. 역할은 모양으로: 시작 교수 = 큰 점 + 강조색 테두리, 교수가 된 제자 = 중간 점 + 먹색 테두리, 동일인 추론 = 점선 테두리, 학위자 = 작은 점. 범례의 대학 칩을 누르면 그 대학 학위자만 강조. 이름 옆 작은 숫자는 학위 연도.
- 지표(`metrics()`, Rossi 외 2018 계보 지표를 자료에 맞게 축약): 직접 제자(저자 수, 공동지도 1명), 지도논문, 교수가 된 제자(수·비율), 후손, 세대, 지도 기간(첫~마지막 제자 연도), 다음 세대까지(교수가 된 제자가 첫 제자를 내기까지 평균 연수), 모교 잔류(교수 제자 중 학위 대학 재직), 학위 대학 수. 시작 교수의 지표 타일 7개가 화면 위, 교수 상세에 한 줄, 아래 "학맥 비교" 표(교수 170명, 열 정렬, 행 클릭 = 시작점 이동, 중앙값 행, CSV 내려받기). "추론 포함" 토글은 지표에도 반영되고 "교수가 된 제자만"은 배치에만 반영된다.
- 모든 수치는 수집 자료 안의 연결만 센 값이라는 안내를 타일·표·바닥글에 유지한다.
- **공개 데이터 생성 (2026-10-27 밤)**: `py export_genealogy_public.py <Codex outputs/학맥_계보탐색/학맥_그래프.json> --roster <교수 명단 checkpoint-*-advisors*.json>` → `site/data/genealogy-library.json`. 근거 충돌 간선과 검수용 필드(alias_evidence·advisor_conflict·formal_dissertation_advisor_confirmed·previous_advisor_evidence)를 빼고, 간선에 연결되지 않은 교수 노드를 빼고, summary 를 다시 센다. `--roster` 는 명단 행의 본인 박사논문 지도교수 표기 가운데 `advisor_status` 가 `확인:` 으로 시작하는 행만 지도교수→교수 간선으로 더한다(후보·보류·제외 행은 넣지 않음, 동명 후보가 여럿이면 건너뜀, 새 지도교수는 `professor:roster-advisor:대학:이름` 노드). `--check 기존파일` 로 규칙이 같은지 대조할 수 있다. 로컬 경로가 섞이면 assert 로 멈춘다.
- 파이프라인(Codex `C:\Users\hgohg\Documents\Codex\2026-10-27\c-users-hgohg-documents-codex-2026\work\`): `build_linked_roster.py`(명단 경로가 `checkpoint-614.json` 으로 박혀 있음 → 2026-10-27 밤에는 `checkpoint-705-advisors-r2.json` 으로 바꿔 실행) → `advisor_first.py`(`len(profiles)==614` 단언을 명단 행 수로) → `build_genealogy.py`(사용자 확인·도서관 검수 패치 12개 적용). 인물 id `person:roster614:NNNN` 은 명단 행 번호라 **명단은 뒤에만 덧붙이고 앞 행 순서를 바꾸지 말 것**(614→705 은 앞 614행이 그대로였음). 스크립트의 `C:/onedrive/.../critic-ontology` 경로는 OneDrive 쪽 체크아웃이며, 두 체크아웃(OneDrive·`C:\Users\hgohg\kcritic.kr`)의 사이트 파일이 같은지 확인한 뒤 배포한다. 배포용 `worker/private/` 은 OneDrive 체크아웃에만 있다.
- **저자-교수 동일인 판정 (2026-10-27 밤)**: Codex `work/build_author_review.py` 가 명단 705행 중 박사논문 목록에 같은 이름이 있으나 미연결인 교수를 근거 등급(A 제목/대학+연도 일치, B 박사대학 일치·유일, C 이름만·유일, D 후보 여럿, E 박사대학 불일치)으로 나눠 `outputs/저자_교수_연결검토/*.xlsx` 로 내보낸다(데이터 변경 없음). 연구자가 판정한 결과는 `work/author-review-confirmed-*.json`(decision '확인')에 두고, `work/author_review_patch.py` 가 `build_genealogy.py` 패치 체인 마지막에서 학위자 노드(또는 기존 professor:legacy 노드)를 명단 교수 노드에 합친다(근거 '사용자 확인', 같은 사람의 명단 두 행은 한 노드로). 2026-10-27 1차: 세대 고리가 이어지는 37명을 채팅으로 전원 확인 → 교수 간선 95→115건, 본인 논문이 연결된 교수 128→147명. **이름만 같은 저자를 자동으로 합치지 않는다**는 원칙은 그대로다.
- **2차·3차 판정 (2026-10-27~28)**: 나머지 미연결 92명을 웹 교차검증(알라딘·예스24·대학 교수소개·위키백과·RISS)으로 일치 37·불일치 48·미확인 30 → 연구자 승인으로 37명 병합(`author-review-confirmed-20261027b.json`). 이어 미확인·불일치 78건을 RISS 상세·대학 도서관 기록으로 재조사(핵심 기법: RISS 저자검색으로 **교수 본인의 다른 박사논문**을 찾아 동명이인 확정) → 일치 15·불일치 56·미확인 7 → 15명 병합(`author-review-confirmed-20261028.json`). 도서관 기록에서 확보한 지도교수 4건(오세영→김윤정 2004, 방민호→송민호 2012, 조남현→김민정 2000, 이형권→김영희 2022)은 `work/library-advisors-20261028.json` + `library_advisor_patch.py`(체인 마지막)로 간선 추가. 검토표 `outputs/저자_교수_연결검토/*.xlsx`에 교차검증·도서관 열이 있고, 남은 미확인 7건(김미라·최민지·김병욱·김윤영·김민수 2건·김소연)은 교수 측 학력 자료가 없어 보류. dCollection 은 대부분 WebFetch 로 읽히지 않고(검색 폼·인증서 오류), 서울대 Primo 는 브라우저로 직접 열어야 한다.
- **양승국 지도학생 전수 반영 (2026-10-28)**: 양승국(서울대 국문과, 현대희곡)은 교수 명단 705행에 없어 계보에는 도서관 지도교수 노드 `professor:library:서울대학교:양승국`으로만 있었고 간선이 2건뿐이었다(명단 밖 지도교수의 지도논문은 기본 빌드가 만들지 않는다 — 교수 명단 행 + 기존 검수 행만 간선이 된다). 서울대 Primo에서 "양승국" 학위논문 49건을 API(`/primo_library/libweb/webservices/rest/primo-explore/v1/pnxs`, 브라우저 세션 JWT)로 받아 학위논문주기가 박사인 16건만 채택(석사 30건 제외, 본인 논문 3건 제외 — 그중 1990 지질학 석사는 동명이인) → `work/library-advisors-20261028-yang.json`(16행, 신규 5건 RISS 번호는 RISS 제목 검색으로 확인: 이영석·김사량·이진주·서민수·손봉금, 모두 협동과정 공연예술학 박사라 현대문학 통합목록에 없음). 본인 박사논문(1992)은 Primo 레코드에 지도교수 항목이 없어 상위 간선 없음(석사 1988 지도교수는 권영민). 결과: 양승국 지도논문 2→16건. **명단 밖 교수의 지도학생을 채울 때는 이 방식(도서관 전수 조회 → library-advisors 행)을 쓴다.**
- **명단 밖 지도교수 전원 반영 (2026-10-28)**: 양승국 방식을 확장했다. ① 서울대: Primo API(`primo_pull2.py` 방식 — 지도교수 이름 한글·한자로 검색, lds47 이 그 이름이고 학위논문주기가 박사이며 국문과·한국학·비교문학·공연예술학인 레코드만)로 권영민·신범순·조남현·김윤식·오세영·박성창·방민호·손유경·김종욱·김유중·김대중·전광용·정한모·김용직 14명 227건 → `work/library-advisors-20261028-snu.json`. 통합목록과 제목으로 대조해 RISS 번호를 맞추고, 없는 42건은 RISS 제목 검색(브라우저 fetch)으로 29건 확보, RISS 에 없거나 2026년 신규인 13건은 `snu:<Primo docid>` 를 논문 ID 로 썼다. 동명이인(전기공학 박민호, 지리 김종욱 등)은 학과로 걸러냈고 김대중의 고전산문 2건은 뺐다. ② 타 대학: 통합 박사논문목록(2,189편)에서 지도교수가 적혀 있으나 간선이 없던 761건을 `work/library-advisors-20261028-catalog.json` 으로 연결(지도교수 263명, 한자 이름·교명은 `hanja` 패키지 + 두음법칙으로 한글화, 같은 대학에 이미 쓰인 한글 표기 우선; "권두 국문요지"·"서지적" 같은 비이름 토막은 제외; 공동지도는 `co_advisor` 로 둘 다 간선). `library_advisor_patch.py` 는 소속 대학을 정규화해(경상국립대=경상대, 강원대(강릉)=강릉원주대, 경원대=가천대 등) 기존 교수·legacy 노드에 붙이고, 없으면 `professor:library:<대학>:<이름>` 노드를 만든다. **같은 이름이라도 대학이 다르면 합치지 않는다**(정한모·전광용 서울대/단국대, 김종욱 서울대/세종대 등은 별도 노드 — 연구자 확인 후 합칠 것). 결과: 간선 1,046→1,865, 교수 248→508, 지도논문 있는 교수 171→421. 상위 간선 후보(전광용→권영민 1983, 정한모→오세영 1979·김용직 1977, 김윤식→... )는 학위자 노드로만 들어가 있고 교수 노드와 자동으로 합치지 않았다.
- **미확인 동일인 반영 (2026-10-28, 연구자 지시 "확인되지않은것들도 반영해줘")**: 학위자 노드와 이름이 같은 교수 노드 후보 125건을 `work/finalize_unconfirmed.py` 규칙으로 걸러 66건을 합쳤다(`work/unconfirmed-merges-20261028.json` + `unconfirmed_merge_patch.py`, 체인 마지막). 받아들인 근거 등급: 학위 대학 = 소속 대학(11) · 명단에 박사 정보 없음(미확인) · 도서관·기존 노드(미확인). 제외 규칙: 같은 이름의 학위논문이 여럿(김영희 5·김현주 4 등 14명), 명단 박사 대학·연도 모순, 명단 전공이 국어학·고전·한문(김성규·서철원·임경순 등), 명예·전직 교수인데 2005년 이후 학위, 교수 노드의 첫 지도논문이 본인 학위보다 앞섬(김재홍·이혜순). 동명 교수 노드 7쌍도 합쳤다(정한모·전광용 서울대←단국대, 권성우 숙명여대←동덕여대, 남길임·김종욱·서대석·김영민). 박동규(전주대 명단은 중앙대 1992 박사)는 서울대 박동규와 다른 사람이라 두었고, 이화진·김윤정은 후보가 여럿이라 보류. 간선의 `student_identity.status` 와 교수 노드의 `own_thesis_identity.status` 가 `사용자 지시(미확인 반영)` 이므로 되돌리기·재검토 대상을 골라낼 수 있다. 결과: 정한모 후손 148→285명(4세대), 전광용 7명→후손 149명(5세대: 전광용→권영민→…), 본인 박사논문이 연결된 교수 186→262명.
- **金 씨 성 표기 정정 (2026-10-28 낮)**: 통합목록 한자 지도교수명을 한글화할 때 `金` 을 두음법칙 없이 "금"으로 옮겨 김병욱·김승희·김상태 등 교수 21명(26행, 호환 한자 U+F90A `金` 3행 포함)이 "금○○" 노드로 들어가 있었다. `work/library-advisors-20261028-catalog.json` 의 `advisor_name` 을 고쳐 재빌드(김승희 서강대 13편 등이 제 이름으로, 같은 대학의 기존 노드와 합쳐져 교수 515→509). `advisor_raw` 는 그대로. 금동철(오세영 제자, 琴씨)은 실제 성이라 둔다. 서강대 김현주(金賢柱, 김지영 2009 지도 1편)는 이 정정으로 처음 이름이 드러난 노드였는데 **고전문학 전공이라 학맥에서 제외**(연구자 결정 2026-10-28, 2026-10-26 결정과 같음): `work/library-advisors-20261028-catalog.json` 에서 그 행을 뺐다(760행, 교수 509→508·간선 1,864→1,863). 연세대 김현주(명단 0129)는 그대로. `enrich_research_public.py` 는 학맥에서 빠진 논문의 `advisor` 를 원 표기(金賢柱)로 되돌리므로 지도교수 탭에는 통합목록 표기대로 남는다. build_genealogy.py 끝의 간선 무결성 단언은 패치 전 지역 변수를 보던 것이라 최종 `data` 를 보게 고쳤다. `export_genealogy_public.py --as-of YYYY-MM-DD` 로 화면 머리의 기준일을 바꿀 수 있다(없으면 build_genealogy.py 의 `as_of` 상수 2026-10-27 그대로). build_genealogy.py 끝의 `choi_direct_theses==37` 단언은 패치 뒤 수가 달라져 알림 출력으로 바꿨다(출력 파일은 단언 앞에서 이미 저장된다).
- **왼쪽 교수 목록 순서 = 학맥 인원(모든 세대 후손 수) 내림차순 (2026-10-28, 연구자 지시 "노드가 많은 순")**: `options()` 가 `metrics(id).descendants` 로 정렬(동수는 직접 제자 수 → 이름), 이름 옆 숫자도 후손 수(툴팁에 직접 제자 수). 정한모 286 · 전광용 176 · 조남현 76 · 권영민 67 순. 목록 자체는 지도논문이 1편 이상인 교수만.
- 보기 전환(2026-10-27 밤): 툴바의 「원형 / 간단 / 시간축」 세그먼트(`?view=radial|simple|time`, 마지막 선택은 localStorage `kc-lineage-view`). **기본은 원형 보기**: 시작 교수를 가운데, 세대를 고리로. 세로 트리에서 계산한 겹치지 않는 행 간격(학위자 27px·교수 56px)을 그대로 각도로 옮기고(첫 제자가 12시, 시계 방향, 12시에는 90px 상당의 빈 쐐기 → 고리 이름 자리), 고리 간격은 1세대 고리에서 학위자 행의 호 길이가 24px 이상 되도록 `max(170, H·24/(2π·27))` 로 정한다 — 이름이 서로 겹치지 않는 근거. 글자는 반지름 방향 바깥쪽에 눕히고 왼쪽 반은 180° 뒤집는다(안쪽은 부모의 선 다발이 모여 쓰지 않음). 시작 교수 이름은 수평. 상위 지도교수는 원형에서는 그리지 않고 버튼(mentorNav)으로만. 색은 역할 색(간단 보기와 같음). 기본 보기는 100% 배율로 시작 교수를 화면 가운데에. 큰 학맥(정한모 4세대)은 지름 3,400px 이므로 전체 보기는 축소본이고 기본 보기에서 끌어 본다. 간단 보기는 세대마다 250px 열, 역할 색(시작 교수 `--accent`, 교수 `--ln-prof`, 추론 흰 바탕 점선, 학위자 회청색 — `svg.simple` CSS 가 대학 색 인라인 fill 을 덮음), 지도 기간 띠·대학 범례 없음, 제자를 둔 교수 이름도 오른쪽. 열 머리글(시작 교수·제자 n세대)은 시간축의 연도 눈금과 같은 고정 눈금자에 표시. 지표 타일·비교표는 두 보기에서 같다.
- **클릭해 펼치기 (2026-10-28, 연구자 요청 "인물 클릭하면 하위 속성이 점차 확대되는 인터랙티브")**: 툴바의 「클릭해 펼치기」 체크(기본 켬, 마지막 선택은 localStorage `kc-lineage-stepwise`)가 켜져 있으면 처음에는 시작 교수와 직접 제자만 그리고, 제자를 둔 교수는 접힌 채(`collapsed`: 점선 겉고리 `circle.more`, 부제 「▸ 제자 n명」) 보인다. 클릭 한 번 = 접힌 교수면 그 아래 세대를 펼치고(`expanded` 집합) 카메라가 그 교수와 새 제자들을 감싸도록 부드럽게 확대·이동(`flyTo` → `animateZ`, 배율 0.4~1.6, 520ms), 이미 펼친 교수를 다시 클릭하면 그 아래를 모두 접고 부모 쪽으로 물러남, 그 밖의 인물은 계보 강조·상세와 함께 그쪽으로 확대. 더블클릭(시작점 이동)·Shift+Enter 는 그대로. 「한 세대 더」는 보이는 접힌 교수를 모두 펼치고 전체를 맞추며, 「모두 접기」는 직접 제자만 남긴다. 상세 패널에도 「다음 세대 펼치기 (n명)」/「접기」 버튼. 새 시작 교수를 고르면 `expanded` 는 비운다. 체크를 끄면 예전처럼 모든 세대를 한 번에 펼친다. 새로 나타난 인물은 점이 자라고 글자·선이 떠오르며(CSS `ln-grow`/`ln-fade`, `prefers-reduced-motion` 이면 없음), 자리가 바뀐 인물은 직전 자리에서 미끄러진다(Web Animations `g.animate`, 450ms; 뒤집힘 각도 차가 180° 넘으면 그냥 옮김). 지표 타일·비교표·왼쪽 목록은 펼친 범위와 무관하게 전체 자료 기준이다. `genealogyState()` 에 `stepwise`·`expanded`·`visible[].hidden` 이 추가됐다.
- 이름은 어느 보기에서든 그룹으로 접지 않는다(기존 원칙 유지). 「클릭해 펼치기」를 끄면 모든 세대를 한 번에 펼친다.
- **한자 → 한글, 대학명 「OO대」 통일 (2026-10-28, 연구자 결정 "모든 대학교 명칭은 학교 빼고 OO대로, 한자는 한글로, 박사논문 제목·이름·소속도 한글로, 그전 데이터는 유지")**: `hanja_norm.py`(`h2k`·`uni_norm`, `hanja` 패키지 + 보정: 낱말 가운데 두음법칙 사전 MID_WORDS(女性·歷史·理論·浪漫·韻律 …), 성씨 金=김, 세 글자 인명은 이름 첫 글자에도 두음법칙(韓龍雲 한용운; 끝 글자가 道·論·史 같은 꼬리면 낱말로 봄), 「이상(李箱)」의 괄호 제거, 一九三〇年代→1930년대, 호환 한자 NFKC). 세 공개 파일이 모두 이것을 쓴다 — `export_genealogy_public.py`(간선 title·university, 노드 name·display_name·affiliations → *_raw 보존), `enrich_research_public.py`(theses title·author·university·advisor → *_raw; 재실행은 *_raw 에서 다시 계산하므로 멱등), `export_academic_network.py`(theses title→title_raw 보존·`author` 표시 필드 추가, institutions name→name_raw). 대학명은 「대학교」→「대」·「여자대」→「여대」, 대학원·학과 제거, 캠퍼스 유지, 별칭(경상국립대=경상대·강원대(강릉)=강릉원주대·경원대=가천대·OCR 오류 慶경희대=경희대). 한국학중앙연구원·육군사관학교는 그대로. lineage.js 상세의 「원표기」 줄은 title_raw·university_raw 를 보인다. 변환 전수 목록(연구자 검토용)은 `../한자_한글_변환_20261028.csv`(OneDrive 온톨로지 폴더, 4,780행). **새 논문·인물을 넣을 때 한자 표기는 데이터 원본에 두고 공개 파일 생성 때만 바꾼다** — 공개 JSON 의 *_raw 를 손으로 고치지 말 것. 학술연구 「글 찾기」 결과(`/theses/api/search`, 별도 Worker)의 제목·대학 표기는 이 저장소 밖이라 아직 원표기다.
- 기본 보기: 배율 0.8~1로 시작 교수를 세로 중앙에. 전체 보기: 트리 전체를 맞춤. 휠 확대·드래그 이동. 클릭은 그 인물의 계보(조상+후손) 강조와 상세, 더블클릭·Shift+Enter는 시작점 이동.
- `tests/academic-network.test.cjs`가 `lineage.html`의 `/academic-network.html` 링크와 `lineage.js`의 `encodeURIComponent(t.name)`을 검사하므로 유지한다. `site/data/lineage-public.json`은 더 이상 화면에서 쓰지 않는다(데이터 파일은 그대로 둠).

### 이전 원형 보기 기록 (2026-10-27, 대체됨)

- lineage.html은 선택 교수를 중심으로 세대별 동심원에 제자를 배치한다. 모든 세대를 펼치며 말단 이름을 그룹으로 접지 않는다.
- 교수 색상·소속, 교수만 보기, 동일인 추론 필터, 클릭 관계 강조, 더블클릭 중심 이동, 지도교수 이동 버튼을 유지한다.
- 학맥 데이터와 표시 배치를 분리한다. 이번 변경은 데이터 수정 없이 배치와 탐색 UI만 변경했다.

- 2026-10-27: 원형 학맥 이름은 회전하지 않는 수평 표시, 화면 기준 최소 17px. 소속 표시에서 대학원·학과·전공을 제거하고 캠퍼스는 유지한다. 서지 근거의 원표기는 보존한다.

- 2026-10-27 후속 수정: 수평 라벨안을 철회하고 최초 원형 회전 라벨을 복원했다. 고리 간격 360, 최소 각도 간격 기준 62, 이름 시작 간격 36으로 확장. 대학명·캠퍼스 정규화는 유지. 곽효환(경남대), 신용목(계명대), 김행숙(강남대), 신철규(명지전문대학)는 사용자 확인 교수 정보로 반영.

- 같은 날 추가 사용자 확인: 임곤택·이찬·문혜윤은 고려대학교 세종캠퍼스 교수로 반영.

- 같은 날 추가 사용자 확인: 주영중은 대구대학교 교수로 반영.

### 학맥 전수 감사와 상태 3단계 (2026-10-29, 브랜치 `feat/lineage-audit` — main 미병합·미배포)

- **감사 도구** `py -X utf8 audit_genealogy.py --roster <checkpoint-705-advisors-r2.json> --catalog <통합논문목록_지도교수보완.json> --merges <unconfirmed-merges-20261028.json> --out <폴더>` (읽기 전용, openpyxl). 결과는 OneDrive `온톨로지/학맥_감사_20261029/`(반영 전 = 2026-10-28 커밋 데이터)와 그 아래 `반영후/`: `학맥_감사_20261029.xlsx`(1a 동일인 후보 · 1b 세 파일 대조 · 1c 상태 분포·재분류표 · 1d 전공 범위 후보 · 1e 결측 · 1f 동명·보류) + 같은 이름의 csv, `학맥_감사_보고서_20261029.md`, **연구자 검토표 `연구자_검토표_20261029.xlsx`**(후보·근거·추천 판정·결정란). 등급 A = 명단 박사 대학·연도·제목 모두 일치 … E = 모순.
- **판정 상태 3단계** `lineage_status.py`: 공개 파일의 간선 `student_identity.status`, 노드 `identity_status`·`own_thesis_identity.status` 는 「확정 / 추론 / 미확인」이고 원래 값(사용자 확인·교수 명단·추론 연결·사용자 지시(미확인 반영) …)은 `status_raw`·`identity_status_raw` 에 있다. `summary.identity_levels` 에 단계별 건수. 계보 그래프(Codex 출력)는 세분 값 그대로이며 `export_genealogy_public.py` 가 publish 때 묶는다. 화면(`lineage.js`)은 상세에 「동일인 판정 확정 (사용자 확인)」처럼 단계+경위를 보이고, 미확인 병합으로 교수가 된 제자는 촘촘한 점선 테두리(`.unconfirmed`, 범례 「동일인 미확인(연구자 지시 반영)」), 범례 아래 `#levelNote` 에 단계별 건수. 「추론 포함」 토글의 뜻은 바꾸지 않았다.
- **규칙으로 반영한 것(패치 체인 끝, Codex `work/`)**: ① `library-advisors-20261029-audit.json`(`make_audit_rows_20261029.py` 가 통합목록에서 생성, `library_advisor_patch` 가 glob 으로 읽음) — 학교·소속 데이터에는 지도교수가 있는데 학맥 간선이 없던 논문 6편(이상경→김윤식 1992, 김성리·김참→엄국현 인제대, 김일산→임승빈 청주대, 이정인→손병희 안동대, 실비안→박민호 서울대 2022)과 공동지도 둘 중 하나만 들어가 있던 3편의 두 번째 지도교수(김학면 이승복 홍익대, 조정현 김종회 경희대, 김보현 송재일 공주대). 후이잉=Liu, Huiying 2015·김정현 2017 은 다른 id 로 이미 있어 제외, 서강대 金賢柱 는 연구자 결정으로 제외, 「김영미, 유리」의 "유리" 는 검토표. ② `audit_fix_patch.py` + `audit-fixes-20261029.json`: 통합목록 한자 이름의 두음법칙 누락 노드 정정 — 조륭희→조융희(趙隆熙, id 도 바꿈), 이룡남 노드를 같은 명지대 이용남 노드에 병합(李龍男). 노드에 `name_correction`, 그래프에 `audit_corrections`. 결과: 노드 2,134→2,144 · 교수 508→512 · 지도논문 있는 교수 410→414 · 간선 1,863→1,872. **1a 의 명단 대조 병합은 0건** — 명단(checkpoint-705)에 박사 제목·연도가 적힌 행이 거의 없어 「모두 일치」가 성립하는 후보가 없었다(82건 모두 D·C 등급).
- **전파 수정**: `export_academic_network.py` 는 입력에 지도교수가 비어 있으나 학맥에 있는 논문 127편의 화면 표기 `advisor` 를 `genealogy-library.json` 에서 채우고 `advisor_status: "genealogy_library"` 로 표시한다(`advisor_raw` 는 그대로 빈칸, 관계 165건 불변). `enrich_research_public.py` 는 RISS 제어번호 꼴(16~32자 hex)이 아닌 id(`snu:`·`DDMKL_UNMATCHED_`)에는 `riss_url` 을 만들지 않고, 원표기와 학맥 지도교수가 같을 때 `advisor` 를 바로 맞춰 한 번 실행으로 수렴한다(전에는 두 번째 실행에서야 같아졌다). 테스트 `tests/academic-network.test.cjs` 에 채움·3단계 검사 추가(10 pass).
- **연구자 결정 반영 (2026-10-29 "확정권고는 확정해주고 현대문학만")** — `work/audit_decision_patch.py` + `audit-decisions-20261029.json`(`make_audit_decisions_20261029.py` 가 검토표 CSV 에서 생성, 체인 맨 끝): ① 「확정 권고」 18건(권영민·오세영·김용직·조남현·박동규·김윤식·한계전·윤대석·원종찬·송하섭·김진기·손종호·이동희·김예림·김정자·박유희·허윤·허정)의 본인 논문을 `사용자 확인`(확정)으로 올림 — 이전 상태는 `own_thesis_identity.previous_status`·`identity_confirmation_history`. ② **학맥은 현대문학만**: 명단 전공·학과가 고전문학·국어학·한문학·어학인 교수 24명(구사회·김대중·김대행·김상일·김정숙·남길임·민긍기·박애경·박재민·서대석·송원용·엄태웅·이돈주·이정원·장효현·전일환·정대림·정병설·정우봉·조경순·조광국·조태린·조현설·최귀묵)과 그 간선 전부, 제목이 고전·구비인 논문 3편(권두환 조선후기 시조가단·박종섭 거창 구비문학·이걸 전기소설)의 간선을 뺐다(서강대 김현주와 같은 처리; 임유경은 '남북한문학사'의 '한문' 오탐이라 유지). 뺀 노드·간선 36건은 그래프 `scope_exclusions` 에 보존. 빠진 교수가 지도한 현대문학 논문(정대림의 1920년대 모더니즘·정지용·오장환, 전일환의 영랑·신석정, 민긍기·송원용·이돈주 지도 등 약 15편)은 학맥에서 지도 간선이 사라지고 학술연구 탭에는 통합목록 원표기 지도교수로 남는다. 결과: 노드 2,083 · 교수 486 · 지도논문 있는 교수 389 · 간선 1,836 · 본인 논문 확정 100 / 추론 0 / 미확인 52. 명단 밖(도서관 노드) 교수의 전공은 명단이 없어 걸러지지 않았다 — 이혜순(이화여대, 명단 전공 미확인)은 dCollection 지도논문이 한문학이라 후보(검토표).
- **연구자 결정 대기(검토표, 위 반영 뒤 남은 것)**: ① 미확인 병합 52건 + 추론 0 — 현 상태; 같은 이름 학위자 노드 23건 중 3건은 명단 박사 정보와 모순(김지윤·박진영·임경순, 별개 인물). ② 전공 범위: 명단 밖 교수(이혜순 등)와 제목만 걸린 논문 24편은 유지 — 추가 제외는 연구자 결정. ③ 동명 교수 노드 3쌍(김용성 인하대/전북대, 김윤정 강릉원주대/울산대, 이화진 서울대/경국대)과 같은 이름 학위논문이 여럿인 저자 66명(146편), 보류 10명 현황. ④ 1b 잔여: G≠AN 지도교수 불일치 8건(모두 AN 쪽 "서지적·권두 국문요지" 같은 비이름 토막), 학맥에 없음 3건(서강대 金賢柱·후이잉 중복 id·김정현 중복 id), 연도 불일치 1건(박근예 2006/2005), 학교·소속 논문목록에 없는 학맥 논문 44편(`snu:`·신규 RISS id). ⑤ 타 대학 도서관 전수 조회 순서: 명단 지도교수 미조사 행이 많은 연세대 55 · 이화여대 46 · 고려대 38 부터(OPAC 가능 여부는 감사 보고서 끝 절).
- **교수 본인 박사논문 연결 전수 재검토 (2026-11-04, 연구자 「오류가 있을 수 있겠네 전체 재검토하자」)**: 지방대 질문에 답하다 교수 6명에 다른 대학 논문 2편이 붙은 것을 발견 → `py -X utf8 audit_own_thesis.py --roster <checkpoint-705> --catalog <통합논문목록_지도교수보완.json> --authority <KCI_현대문학_2000-2026/참고문헌_구축/저자전거> --out <폴더>`(읽기 전용, openpyxl). 공개 그래프의 본인 논문 261명·268건을 명단 박사 대학·연도·제목·지도교수, 같은 이름 논문 수, 지도 시작 vs 학위 연도, **국중 전거(`prof_kac_A.csv` 의 KAC 가운데 소속 표기에 노드 소속 대학이 든 것만) → 그 전거에 매인 NLK 박사논문(`nlk_phd_theses.csv`)** 과 대조(제목은 주제목 접두 일치 또는 같은 해·같은 대학 + 글자열 ≥ .5). 결과 OneDrive `온톨로지/학맥_감사_20261104/`(`재검토_요약_20261104.md` · `본인논문_재검토.xlsx` 「연구자 결정표」 · csv). **오류 11명**: 김주현(중앙대 2006 해제)·김현주 연세대(2003 대중소설 → 2002 「이광수의 문화 이념 연구」로 바꿈)·박정선(고려대 2011 해제)·신지연(조선대 2017 해제)·윤석진(한양대 2000 확정, 전남대 2009 해제 — 충남대 지도논문 9편이 모두 드라마·연극)·이동순 영남대(전남대 2008 → 경북대 1988 「일제시대 저항시가」; 10-26 사용자 정정과 모순, 전거 생년 1950)·이동희 단국대(1985 단국대·1996 조선대 둘 다 해제 — 전거 생년 1938 소설가, 박사는 1987 경희대 「이무영 연구」; **10-29 확정 권고 18건 중 유일한 오류**)·이승은 고려대(2011 연세대 해제, 전거는 고전문학 1985년생 → 범위 제외 후보)·전은주 부산대 국교과(2019 연세대 해제)·최현주(서강대 2004 해제)·허윤(서울대 2020 해제). 임경순은 학교·소속 데이터의 2003 서울대 논문과 일치(이상 없음). 의심 4(최승호 숭실대 = 시인 최승호, 1994 서울대 논문 해제 권고; 양명학 61세 학위; 이혜령 국중 중복 전거; 김윤영). **국중 전거 일치 195건 중 미확인·추론 79건은 확정으로 올릴 근거가 생김.** **반영(같은 날, 연구자 「반영해줘」)**: Codex `work/own_thesis_patch.py` + `own-thesis-decisions-20261104.json`(`make_own_thesis_decisions_20261104.py` 가 감사 CSV 에서 생성, 체인 맨 끝 audit_decision 다음) — detach 10(간선은 지우지 않고 대상을 학위자 노드 `student:<id>` 로 되돌림, 없으면 다시 만듦; 본인 논문이 안 남으면 `own_thesis_identity` 없앰) · replace 2(김현주 → 13f67ac02425733d, 이동순 → af46565fb4202754 경북대 1988, 지도 간선 없어 thesis_ids 만) · confirm 80(79 + 윤석진 한양대 2000; identity_status 가 추론·미확인이던 노드는 '사용자 확인'으로). 변경 기록은 그래프 `own_thesis_review`. 결과: 공개 노드 2,083→2,092 · 교수 486→484(이승은·전은주는 지도논문도 본인 논문도 없어 공개 파일에서 빠짐) · 간선 1,836 그대로 · 본인 논문 확정 177 / 미확인 10. 재감사(`학맥_감사_20261104/반영후/`) 오류 0 · 의심 4(최승호·양명학·이혜령·김윤영 — 미반영, 연구자 결정 대기). research-public·academic-network 는 바뀌지 않았다(지도교수만 쓰므로). **2차 교차검증(같은 날, 연구자 「나한테 묻지 말고 국중·ISNI·KCI 다 교차검증해」)**: 남은 의심·약함을 국중 전거의 **논문 저자 KAC 레코드**(`sparql/nlk_sparql_matches.jsonl` 의 소속·생년 — 감사 스크립트에 「논문 저자 전거 소속」 열·「논문 저자 전거의 소속에 이 교수의 소속 대학 있음」 표지로 넣음; 소속이 다르게 적힌 것은 전거 작성 시점의 강사·전임지일 수 있어 등급에 안 넣음)·명단 비고·KCI 저자 ID·RISS·위키백과로 대조 → `own-thesis-decisions-20261104b.json`(패치에 `attach` 동작 추가): 해제 3 — 최승호(명단은 숭실대 문창과 시창작 전직교수 = 1954년생 시인 전거; 1994 서울대 논문 저자는 1956년생 [前]서울과기대 문창과 교수 전거), 김윤희(순천대 외래교수, 명단 비고 "명지대 박사 수료"; 2014 경희대 논문 저자는 동명대 교수 전거), 김윤영(경희사이버대, 한예종 극작과 석사; 2004 수원대 북한소설 저자는 경찰대 치안정책연구소 전거) · 붙임 1 — 이동희 단국대에 경희대 1987 「李無影 硏究」(국중 전거 KAC201114958 의 박사논문 레코드, RISS 제목 검색 control_no 570033573ce75a19; 통합목록 밖이라 thesis_ids 만). 양명학(아주대 2003, 저자 전거에 소속 없음)·이혜령(국중 중복 전거, 리디북스 저자 소개 "성균관대 국문학 박사"+2007 저서로 정합)·김미라·김소연·최민지(2021~2026 학위, 전거 미등록)는 그대로. 신지연=신해욱(위키백과: 1974년생, 고려대 국문과 박사)으로 고려대 2006 유지 확인. 결과: 교수 484→481(최승호·김윤희·김윤영은 간선이 없어 공개 파일에서 빠짐), 본인 논문 확정 178 / 미확인 7, 재감사 오류 0·의심 2(양명학·이혜령). 스크립트·공개 파일은 워크트리 브랜치 `feat/own-thesis-audit`(main 547a6637 기준)에 커밋.
- **명단 직급은 표기하지 않는다 (2026-11-04, 연구자 「비전임을 표기하진 말자」)**: 같은 날 외래·초빙·출강 등 비전임 직급을 소속 옆에 적는 기능(공개 파일 `position`·`position_kind`·`summary.position_kinds`, lineage.js 직급 열·기울임 표시)을 만들었다가(커밋 e33652e6) 연구자 결정으로 되돌렸다(revert 7670403b). 공개 파일·화면에 직급 필드가 없어야 정상이며, 명단의 rank/status 는 OneDrive 명단에만 남는다. 다시 넣으려면 연구자의 명시적 지시가 필요하다.
- **박사논문 지도교수 미기재 → 석사논문 지도교수로 보완 (2026-11-06, 연구자 「권성우는 김윤식의 제자야」·「박사학위논문의 지도교수가 검색이 안 되는 경우 석사학위논문 지도교수를 각 대학 도서관에서 찾아보자」)**: 본인 박사논문은 붙어 있으나 상위 지도 간선이 없는 교수 48명(학위 대학: 고려대 7·연세대 8·이화여대 5·서강대 4·서울대 4·충남대 2·경희대 2 …)을 대상으로, 같은 대학 도서관에서 그 사람의 **석사학위논문** 레코드를 찾아 지도교수 항목을 간접 근거로 쓴다. 행은 Codex `work/library-advisors-20261106-masters.json`(`library_advisor_patch` 가 glob 으로 읽음; `evidence_kind` 를 간선 `advisor_evidence.kind` 로 넘기도록 패치 수정). 간선 `basis` 는 「석사학위논문 지도교수 도서관 기록(간접, 연구자 확인 전)」, 연구자가 사제관계를 직접 확인한 경우 「연구자 확인 + …」. 서울대 4명 완료(Primo 저자 검색 `query=creator,contains,이름` + 학위논문 facet, 레코드의 「지도교수」 행): 권성우 ← 김윤식(석사 1989, 연구자 확인) · 김승환(충북대) ← 김윤식(석사 1983, 간접) · 최병우(강릉원주대) ← 전광용(석사 1982, 간접) · 임경순(한국외대) ← 우한용(**박사 레코드 자체에 기재**, 국어교육과 — 10-28 전수 조회가 국문과 등 4개 학과만 봐서 빠졌던 것; 석사 1995 지도교수는 구인환, 참고만). 국중 KDM 레코드(권성우 KDM199430228 등)에도 지도교수 주기 없음. 결과: 교수 482 · 지도논문 있는 교수 390 · 간선 1,840(우한용 노드 신설). 간접 간선은 사제관계를 뜻하는 추정이므로 화면 상세의 「관계 연결」 문구로 구별되며, 연구자가 아니라고 하면 행을 지우고 재빌드한다. **나머지 44명 전수 조회 (2026-11-07, 연구자 「계속 찾기」)**: 연세대(8)·고려대(7)·이화여대(5)·서강대(4)·경희대(4)·충남대(2)·성균관대(2)·건국대(2)·중앙대·한양대·동국대·국민대·전북대·계명대·숙명여대 도서관 OPAC 에서 박사·석사 레코드(MARC)를 모두 열어 봤으나, **이 연대(1978~2004) 레코드에는 500 지도교수 주기가 없다**(연세·충남 등은 2000년대 레코드부터 있음; 고려대는 '지도교수' 검색 자체가 0건). 국중 LOD 학위논문 레코드(이름·문학 분야 KAC 로 4,352건 조회)도 이 연대에는 지도교수 노트가 없다. 유일한 예외 **송기섭(충남대) ← 김병욱**(충남대 석사 1989 「韓雪野 小說 硏究」 MARC 500 '지도교수: 김병욱', 간접·연구자 확인 전; 기존 노드 `professor:library:충남대학교:김병욱` 에 붙음) → 간선 1,841. 상지대(김종호)·영남대(오양호)는 접속 거부, 경북대(이동순)는 Summon 만이라 미조회. 조회 요령: 연세·이화·경희·충남·전북·계명·숙명(ctz) 은 `/search/tot/result?st=KWRD&si=TOTAL&q=` + 상세의 `toggleMarcView(id)`; 건국·중앙·한양·동국·성균관·국민(Pyxis)은 사이트 안에서 `/pyxis-api/1/collections/1/search?all=1|k|a|<q>` → `/pyxis-api/1/biblios/<id>` 의 `content`(MARC JSON); 고려대는 `/datause/advanced-search/…/advanced-search-result/?…&q1=` 뒤 상세로 **클릭 이동**(직접 URL 은 403); 서강대는 `/search/tot/result` 가 500 이라 `/searchTotal/result` 로. 남은 43명의 지도교수는 도서관 기록으로는 못 채우며, 다른 근거(학위논문 서문·교수 소개·연구자 확인)가 필요하다. **국중 레코드 URL 표 (2026-11-07 밤, 연구자 「국립중앙도서관 기준으로 url 찾아둬줘 내가 직접 열어보고 처리」)**: 44명 각자의 국중 박사·석사 레코드 165건(본인 박사논문 대조 43명 — 손종업 중앙대 1998 은 국중에 레코드 없음 — + 같은 전거(KAC) 석사 A·같은 대학 문학 학과 석사 B·같은 대학 C·타교 문학 석사 D)을 OneDrive `온톨로지/학맥_감사_20261107_국중URL/`(`국중_학위논문_URL_44명.html`·`.csv`·`README_20261107.md`, 스크립트 `nlk_urls.py`)에 두었다. 국중 소장자료 상세는 `search.do?srchTarget=total&kwd=<KDM제어번호>#viewKey=<viewKey>&viewType=AH1&category=학위논문&pageIdx=1` 로 바로 열린다(viewKey 는 제어번호 검색 결과의 `fn_setDetailLog` 첫 인자). 연구자가 열어 보고 지도교수가 확인되면 `library-advisors-*.json` 행으로 넣는다. **국중 학위논문 LOD 덤프 점검 (2026-11-10, 연구자 「thesis_rdf 압축파일로 학맥 보강할 수 있겠어?」)**: `thesis_rdf_20261008.zip`(2,184,592건; 최상위 요소가 bibo:Thesis·nlon:Book·OfflineMaterial·ElectronicBook·OnlineMaterial 로 갈리고, 온라인 원문 CNTS 레코드가 `dcterms:hasFormat` 으로 KDM 을 가리킴 — 온라인 쪽에 2000년대 논문의 「지도교수:」 주기가 있다)에서 문학 계열 94,540 레코드를 뽑아 대조했다. 결과 OneDrive `온톨로지/학맥_감사_20261110_국중덤프/`(README_20261110.md·검토표 5종·`lit_theses.jsonl.gz`·스크립트). 기존 간선 1,127건 중 1,117 일치(실제 불일치 3: 후웨이·호미 서울대 2009 권영민↔조남현, 김보현 공주대 2024 송재일↔김영미), 상위 지도교수 보완 후보 5(표언복←조남현·여태천←최동호·김경연←김중하·박형준←김석환·함정임←전영태), 범위 안 새 지도 간선 후보 283(현대문학 176 + 국문학 일반 107), 본인 박사논문을 KAC 로 새로 찾은 교수 147(그중 32명은 고전·국어학 → 범위 점검). 1990년대 이전 박사논문은 지도교수 주기가 거의 없어(964편 중 17) 남은 44명 문제는 대부분 그대로다. 인물식별표_A 의 「학위논문A」 KAC 는 11-04 재검토 전 연결에서 와 오염돼 있으니 「전거A」 만 쓸 것. 데이터 반영은 연구자 결정 대기. **반영 1차 (2026-11-10, 연구자 「상위 5명 + 세대연결부터」)**: 새 지도 간선 5 — 조남현 → 표언복(2004 건국대; 옛 공개 파일처럼 별도 노드 `professor:library:건국대학교:조남현`, 서울대 조남현과 동일인일 수 있으나 대학이 달라 합치지 않음) · 최동호 → 여태천(2005 고려대) · 김중하 → 김경연(2010 부산대; RISS 는 「석사」로 적었으나 국중 두 레코드가 박사이고 같은 전거의 석사논문 1999 이 따로 있어 박사로 봄) · 김석환 → 박형준(2010 명지대, 새 노드) · 전영태 → 함정임(2009 중앙대, 새 노드). 근거는 국중 온라인 원문 레코드의 「지도교수:」 주기 + 논문 저자 전거 = 교수 전거(현재 소속 기재). Codex `work/library-advisors-20261110-nlkdump.json`(간선 5 + 허정 ← 신진·김한성 ← 박성창 기존 간선 근거 덧붙임 2)과 `own-thesis-decisions-20261110.json`(여태천·김경연·박형준·함정임 본인 논문 attach). 세대 연결 후보 4건 중 허정·김한성은 이미 있던 간선이었다(제목이 짧거나 연도 1년 차이로 「새 후보」로 잘못 잡힘). 결과: 노드 2,096 · 교수 485 · 지도논문 있는 교수 393 · 간선 1,846 · 본인 논문 확정 182 / 미확인 7 · research-public 1,897편. 남은 범위 안 후보 278건·교수 본인 논문 143명·범위 점검 32명은 연구자 결정 대기. **남은 후보 검토표 (2026-11-10, 연구자 「278건 검토표로」)**: OneDrive `온톨로지/학맥_감사_20261110_국중덤프/새지도간선후보_검토표_20261110.xlsx`(후보 222행 — 「이미 있음」 판정을 저자·대학·학위연도로 보강해 34건, 제목 기준 범위 밖 20건, 중복 2건을 더 뺌; 추천 A 111 · B 88 · C 23; 지도교수 112명; RISS 제어번호 185; 통합목록 지도교수 빈칸 논문 72). 연구자가 결정 칸(반영/보류/제외)을 채우면 반영 행을 `library-advisors-*.json` 으로 만든다(지도교수 노드는 이름 + 대학, 학생이 우리 교수면 전거 일치 확인 후 attach). 스크립트 `thesis_dump_review.py` → `review_enrich.py` → `review_xlsx.py`(같은 폴더). 이 PC 에는 LibreOffice 가 없어 skill 의 recalc.py 대신 Excel(COM)로 다시 계산했다(수식 오류 0). **반영 2차 — 추천 A 111건 (2026-11-10, 연구자 「A등급만 바로 반영」)**: Codex `work/library-advisors-20261110-nlkdump-A.json`(지도교수 노드는 이름 + 소속으로 전부 유일, 논문 ID 는 통합목록 ID 55 · RISS 제어번호 56). 결과: 공개 간선 1,957 · 노드 2,207 · 교수 486(조건상 → 이명원 2005 성균관대로 이명원 경희대가 처음 연결) · research-public 2,008편 · 학교·소속 지도교수 빈칸 채움 186. 새 학위자 110명은 동일인 판정 「미확인」. 검토표 A 행 결정 칸은 「반영」으로 표시, B 88 · C 23 은 결정 대기. **병합·배포 (2026-11-10, 연구자 「커밋해서 배포해」)**: 브랜치 `feat/own-thesis-audit`(11-04 본인 논문 재검토 ~ 국중 덤프 A 111건)에 origin/main(창비 공개 29커밋)을 병합해 main 으로 push(183f55d3, 테스트 23 통과), OneDrive 체크아웃을 fast-forward 한 뒤 `npx wrangler deploy`(Version b175f1d8, 올라간 자산은 genealogy-library·research-public·academic-network-public 3개뿐). 라이브 확인: 세 파일 해시 일치, 기준일 2026-11-10 · 교수 486 · 간선 1,957, `/.env`·`/CLAUDE.md`·`*.py`·원문 XML 404. 배포 전 라이브는 origin/main(10-29 학맥 데이터)과 같았다. **석사·박사 지도교수 교체와 정년 (2026-11-10, 연구자 요청)**: 국중 덤프에서 석사·박사 논문을 저자 전거 또는 이름 + 대학으로 이어 두 지도교수를 비교했다(OneDrive `온톨로지/학맥_감사_20261110_국중덤프/석사박사_지도교수교체_정년비교_20261110.xlsx`). 같은 대학·현대문학 범위에서 같은 지도교수 149쌍, 바뀐 쌍 43(석사도 같은 분야 29). 같은 분야 29쌍 중 23쌍은 석사 지도교수가 박사 학위 이전에 만 65세(국중 인물 전거 생년, 소속 대학 기재 전거만)로 정년으로 설명되고, 재직 중 교체 4쌍은 이직(나희덕 조선대)·주제 전환(서울대 김유중·박성창). 부임 기간은 전거에 없어 국중 주기상 그 대학 첫·마지막 지도 연도로 대신했다. 데이터 변경 없음. **정한숙 → 지도 학생 7명 (2026-11-21, 연구자 지시 「정한숙도 학맥 계보로 만들자」, 논문 집필 세션 요청)**: 근거는 베리타스알파 2022-11-01 기사의 '지도 학생' 명단(간접, 학위 과정 미상). Codex `work/library-advisors-20261121-jeonghansuk.json`(송하춘·김인환·최동호·오탁번·김춘미·김명인·이남호, 고려대 박사 1980–1986) + `own-thesis-decisions-20261121.json`(오탁번·김춘미·이남호 본인 논문 attach, 판정 「사용자 지시(미확인 반영)」 — `own_thesis_patch.py` attach 가 항목의 `status` 를 받게 고침, 없으면 예전대로 「사용자 확인」). 정한숙은 원 그래프의 명단 노드 `person:roster614:0073` 에 붙었고(지도논문 0편이라 공개 파일에 없던 노드), 김명인은 학위자 노드(인하대 김명인과 합치지 않음). 결과: 공개 교수 487 · 간선 1,964 · 정한숙 후손 152명(3세대, 정한모 300·전광용 182 다음 셋째). 기록 OneDrive `온톨로지/학맥_감사_20261121_정한숙/반영결과_20261121.md`. **세 곳 일치 지도교수 9건 (2026-11-21, 연구자 「35건 반영」, 논문 집필 세션 요청)**: 대학 dCollection·국중 학위논문 기록·RISS 일반주기의 지도교수가 모두 같은 박사논문 35건(대학명 정정 뒤 37건) 가운데 현대문학 범위가 분명한 9건만 — 이남호 → 유준(2013 고려대) · 최동호 → 송민규(2015)·김남규(2017 고려대) · 조동길 → 조훈성(2013 공주대) · 권명아 → 장수희(2022 동아대) · 김철 → 하신애(2016 연세대) · 백문임 → 송다금(2023 연세대) · 정명교 → 장철문(2017 연세대) · 이상호 → 진우파(2014 한양대). 나머지 28건(고전·국어학·교육·작문 등)은 보류. Codex `work/library-advisors-20261121-dcollection-3src.json`(evidence_kind 「박사논문 레코드 지도교수」), 입력·대조표 원본은 OneDrive `온톨로지/학맥_감사_20261121_dCollection/`. 지도교수는 모두 기존 노드에 붙고 학위자 9명은 새 학위자 노드. 장철문은 교수 명단에 같은 이름(순천대, `person:roster614:0646`, 본인 논문 없음)이 있으나 합치지 않았다(연구자 확인 대상). 결과: 공개 교수 487 · 간선 1,973 · research-public 2,024편. **배포 (2026-11-22, 연구자 「커밋해서 배포」)**: 정한숙 반영과 함께 main 49ca83ea → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 37865ed9, 올라간 자산 3개). 라이브 세 파일 해시 일치, `/.env`·`/CLAUDE.md`·`/build.py`·원문 XML·`worker/private` 404. **판단 목록 결정 + 범위 제외 30명 (2026-11-22, 연구자 「'판단목록' 전체 내가 갱신해서 보냈어」·「본인박사논문 고전국어학 파일은 아래 두작품만 현대문학이야」)**: ① 판단 목록 144행 결정(반영 124·이름 6·인하대·박사학위논문·석사 2·미반영 10) → Codex `work/library-advisors-20261122-judgelist.json`(112행; 이미 있는 12행·석사·미반영 제외; RISS 번호 없는 7편은 대학 저장소 번호 `dcoll:<기관코드>:<번호>`; 「금시태」→김시태). ② `own-thesis-decisions-20261122.json`: 「교수 본인 논문 후보」 행 중 국중 학위논문 저자 KAC = 교수 KAC 인 4명(김명인 인하대·김종회 경희대·조두섭 대구대·차한수 동아대) 확정 attach; 김화경(영남대)은 저자 전거가 달라 다른 사람. ③ `audit-decisions-20261122-scope.json`: 국중 덤프 「범위점검」 32명 중 최태호·신주철만 현대문학 → 30명(조동일·송효섭·조혜란·문복희 등) 노드·간선 46건 제외(10-29 방식). 같은 날 연구자 확인: 최동호는 경희대→고려대로 옮긴 같은 사람이라 신덕룡 1989 간선을 고려대 최동호 노드에 붙임. 신희교(우석대)는 오탁번 지도 고려대 2013 박사라 제외에서 빼고(29명) 본인 논문 확정 attach. 정대림(세종대)은 연구자 결정(「김득신만 빼고는 다 넣어도 돼」)으로 되살림 — `audit_decision_patch.py` 에 `reinstate_professors`(앞 파일이 뺀 교수의 노드 + 지정 논문 간선만 복원) 추가, 2000 정지용 2편 + 판단 목록 4편(강희안 포함) 복원, 김득신(김광수 2010)·박인로(2003) 는 계속 제외. ④ 국중 덤프 검토표 B·C 결정(B 반영 66·C 반영 5) → `library-advisors-20261122-nlkdump-BC.json` 42행(이미 있는 29행 제외, 같은 제목·연도·다른 표기 포함; RISS 제목 검색으로 9편 ID, 김완성 2012 는 `nlk:KDM201221271`; 조융희 행은 패치 단계 옛 표기 조륭희로). 결과: 공개 교수 469 · 지도논문 있는 교수 379 · 간선 2,089 · 본인 논문 확정 187 / 미확인 10 · research-public 2,169편. 기록 OneDrive `온톨로지/학맥_감사_20261121_dCollection/반영결과_20261121.md`. **배포 (2026-11-22 저녁, 연구자 「커밋해서 배포」)**: main 3a67e45c → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 2244d200, 자산 3개). 라이브 세 파일 해시 일치, 비공개 경로 404. **정한숙 제자 7명 확정 (2026-11-22 밤, 연구자 「오탁번, 송하춘, 김인환, 김명인, 최동호, 김춘미, 이남호 정한숙의 제자이자 고려대학교 교수들이 확정이야」·「김명인은 고려대학교 문예창작학과 교수고, 인하대 김명인과는 다른 사람이야」)**: Codex `work/own-thesis-decisions-20261122b.json` — 오탁번·김춘미·이남호 본인 논문과 정한숙 간선을 확정으로(confirm), 김명인(1985 고려대)은 고려대 문예창작학과 교수 노드 `professor:library:고려대학교:김명인` 을 새로 만들어 본인 논문 확정 attach(`own_thesis_patch.py` attach 에 `create_node` 추가; 인하대 김명인과 별개). 결과: 공개 교수 470 · 간선 2,089 · 교수→교수 간선 확정 223 / 추론 8 / 미확인 3 · 본인 논문 확정 191 / 미확인 7. 배포: main a6bed358 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version be3afe05, 자산 1개). 라이브 해시 일치, 비공개 경로 404. **속표지 지도교수 30건 (2026-11-27, 연구자 「현대문학 학맥만 반영하고」, 네트워크 구성 세션 전달)**: 1980년대 현대문학 박사논문 39편의 학위논문 속표지(RISS 원문보기 PDF)에 인쇄된 지도교수 → Codex `work/library-advisors-20261127-titlepage.json`(새 간선 30 + 기존 간선 재확인 9; 고전·구비 34편·미구분 2편 제외). 새 지도교수 노드 5(노재찬 부산대·김영탁 성균관대·김재홍 인하대 — 경희대 김재홍과 별개·황패강 단국대 — 고전 전공, 범위 확인 대상·박홍원 조선대). 학위자 동일인 후보 8(이건청·곽근·엄창섭·정재완·이어령·손광은·강우식·한상수)은 합치지 않음. 결과: 공개 교수 475 · 지도논문 있는 교수 384 · 간선 2,119 · research-public 2,199편. 같은 날 연구자 지정 2편(「둘 다 넣기」, 속표지 표기 없음 — 인준지 서명·감사의 말씀 간접 근거, `library-advisors-20261127b-designated.json`): 정창범 → 신경득(1983 건국대, 이미 경상국립대 신경득의 본인 논문이라 교수→교수 확정 224) · 김남조(명단 행 0461) → 강인숙(1985 숙명여대, 학위자 노드; 국중 저자 전거 KAC201232425 의 소속이 건국대 국문과 교수라 건국대 강인숙과 동일인 후보). 결과: 교수 476 · 간선 2,121 · research-public 2,201편. 이어서 연구자 「합치고배포해주고」로 학위자 강인숙을 건국대 교수 강인숙의 본인 논문으로 붙임(`own-thesis-decisions-20261127.json`, 확정; 교수→교수 간선 확정 225). 기록 OneDrive `온톨로지/학맥_감사_20261122_RISS목록/반영결과_20261127.md`. **배포 (2026-11-27, 연구자 「Yes, push and deploy」)**: main da551960 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version aa597e26, 자산 3개). 라이브 세 파일 해시 일치(기준일 2026-11-27 · 교수 476 · 간선 2,121), 비공개 경로 404. 기록 OneDrive `온톨로지/학맥_감사_20261122_RISS목록/반영결과_20261127.md`. 미배포.
- **남기택 지도교수 · 허준행·전성규 교수 소속 (2026-11-27 밤, 연구자 「이거 확인해서 반영해 남기택 지도교수」·「황호덕의 제자 허준행은 건국대교수고, 전성규는 가천대교수야 근거찾아서 링크추가하고 학맥바꾸자」)**: ① 남기택(충남대 2002 「김수영과 신동엽 시의 모더니티 연구」, RISS bbcdea978ecb2e08): RISS 상세에는 지도교수 항목이 없어 보유 원문 PDF(본문 색인 1,593편에 든 논문) 속표지를 읽음 — 1면 「指導教授 孫鍾浩」, 2면 인준지 委員 서명에 손종호. Codex `work/library-advisors-20261127c-titlepage-nam.json`(1행) → 간선 `professor:library:충남대학교:손종호` → `student:bbcdea978ecb2e08`(남기택은 새 학위자 노드, 동일인 「미확인」 — 교수 여부는 확인하지 않음). **보유 원문이 있는 1,593편은 RISS·도서관에 지도교수 주기가 없어도 속표지를 직접 읽어 채울 수 있다.** ② 허준행(성균관대 2022, 지도 황호덕)·전성규(성균관대 2018, 지도 황호덕): 대학 공식 교수 소개에서 확인 — 건국대 국어국문학과 교수소개 「허준행 (HEO JUNHAENG) 조교수」(`https://www.konkuk.ac.kr/korea/3827/subview.do`), 가천대 한국어문학과 교수진 「전성규 교수 · 조교수 · 학위전공 현대문학」(`https://www.gachon.ac.kr/kukmun/5195/subview.do`). 두 페이지에 학위 정보는 없어 학위논문 저자와의 동일인 판정은 연구자 확인에 기댄다. 새 패치 Codex `work/user_faculty_patch.py` + `user-faculty-20261127.json`(체인 맨 끝, own_thesis 다음; `user-faculty-*.json` 을 glob 으로 읽음 — **연구자가 알려 준 교수 소속은 앞으로 이 파일 행으로 넣는다**: node_id·name·affiliation·faculty_status·url·note): 노드 id 는 그대로 두고 kind=professor·소속·`identity_status` 「사용자 확인」(공개 3단계 「확정」)·`urls` 에 교수 소개 주소를 더하고, 들어오는 간선의 `student_identity` 를 「사용자 확인」으로. 명단(checkpoint-705)에는 두 사람 행이 없다. 결과(공개, 기준일 2026-11-27): 노드 2,348 · 교수 478 · 지도논문 있는 교수 385 · 간선 2,122 · 교수→교수 간선 확정 227, research-public 2,201편 그대로(남기택 지도교수 빈칸 → 손종호), academic-network 남기택 `advisor` 손종호(`genealogy_library`). 반영 전 그래프를 그대로 내보내면 커밋된 공개 파일과 바이트까지 같음을 먼저 확인했고, 재생성은 두 번 돌려 같았다. 테스트 40 통과. 연구자 「올리고 배포」로 main 2496cc01 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 1eaeaaf0, 자산 3개); 라이브 세 파일 해시가 빌드와 같고(교수 478 · 간선 2,122) 비공개 경로는 404.
- **보유 원문 속표지로 지도교수 검증 — S 10건 반영 (2026-11-28, 연구자 「이전에 지도교수 규명 안 된 것들 내려받은 박사학위논문에서 지도교수 검증해봐. 조건은 1. 지도교수 이름 2. 우리가 조사한 임용대학 3. 근무시기, 유사한 이름까지는 A, 똑같은 건 S」→「S 10건 반영」)**: OneDrive `온톨로지/학맥_감사_20261128_속표지/`(`titlepage_advisors.py` · `속표지_전체_1593편.csv` · `검증표_간선없는_논문.csv` · README). 보유 원문 1,593편의 면별 OCR 글(`kmmocr/OCR결과/pages/<파일>/pNNNNN.json`, 줄은 `spaced` 우선) 앞 10면·뒤 10면에서 「指導敎授 ○○○」·「지도 : ○○○ 교수」·영문 초록 「Advisor/Supervised by/Directed by Professor」를 뽑아 교수 자료와 대조한다. **S** = 이름이 글자까지 같고 + 교수 소속이 학위 수여 대학과 같고 + 시기가 어긋나지 않음, **A** = 같은 대학에 한 글자 다른 이름의 교수 한 명(OCR·한자 읽기 차이; 통합목록 지도교수와 글자까지 같으면 A 를 주지 않는다), B = 이름 같으나 대학 다름, C = 시기 어긋남, N = 교수 자료에 없는 이름, X = 원문에 표기 없음. **근무 시기**는 명단에 재직 기간이 없어 「그 교수가 그 대학에서 지도한 논문 연도 범위 ±10년」으로 보고, 지도 기록이 없을 때만 박사 연도를 쓴다(`prof_phd_years.csv` 에 오연결이 있음: 김승희 2015·구명숙 2023). 추출기 검증: 간선이 있는 논문 중 이름이 읽힌 1,228편이 일치 1,204 · 비슷 20 · 다름 4(모두 OCR 오독) — 기존 학맥 지도교수와 어긋나는 논문 없음. 간선이 없던 보유 94편 중 공개 지도교수 빈칸 29편: S 7 · N 2(이상민·장현 ← 류양선 가톨릭대) · B 1(김정화 ← 任侑炅 임유경 대구가톨릭대; 자료의 임유경은 연세대) · **X 19(고려대 7·부산대 4·건국대 3 등 — 2000년대 고려대·부산대 속표지와 건국대 인준지에는 지도교수가 인쇄돼 있지 않다)**. 반영 10건 = Codex `work/library-advisors-20261128-titlepage.json`: 오길주 ← 문병욱(가톨릭대 2004) · 김용주 ← 신대철 · 서연주 ← 주종연(국민대 2004) · 이진우 ← 윤병로(성균관대 2000, 속표지가 PDF 끝) · 이세재 ← 송하선(우석대 2000, OCR 은 宋河雅 로 읽었으나 그림은 宋河璇) · 이상신 ← 윤홍로(단국대 2002)·황선열 ← 이동순(영남대 2004) — 이 둘은 **영문 초록의 지도교수 표기**(간선 basis 「학위논문 영문 초록 지도교수 표기(원문 판독)」) · **박중렬 ← 김춘섭(전남대 2000; 통합목록은 이돈주였으나 속표지는 김춘섭 — 목록 오류 정정. 행에 `co_advisor: true` 를 둔 것은 공동지도가 아니라, library_advisor_patch 시점에 아직 남아 있는 이돈주 간선(뒤의 범위 결정 패치가 뺌)과의 충돌 검사를 건너뛰기 위해서다)** · 새로 받은 원문 2편 조건상 ← 윤병로(성균관대 1984) · 이경영 ← 강우식(성균관대 1994). 학위자와 같은 이름의 교수 노드(조건상 성균관대, 이경영 경기대)는 합치지 않았다(연구자 결정). 미반영·결정 대기: 류양선(가톨릭대, 2편)·김시업(성균관대, 정우택 1998 「指導敎授 金時鄴」 — 한문학 전공으로 알려져 범위 판단 필요)을 새 교수로 넣을지. 결과(공개, 기준일 2026-11-28): 노드 2,358 · 교수 478 · 간선 2,132 · research-public 2,203편. `hanja_norm.py` `MID_WORDS` 에 `滑稽` → 「골계」 추가(조건상 논문 제목; 다른 공개 제목은 바뀌지 않음). 테스트 40 통과.
- **새로 받은 원문의 속표지 — S 4건 추가 반영 (2026-11-28, 연구자 「니 추천대로 해」 = 권고 「새 S 5건도 넣고 배포」)**: 임베딩 확대 조사(`온톨로지/임베딩_확대조사_20261127/`, A 분류 231편 중 199편 받음 — 저장 제한 뷰어 23·접속 실패 9, OCR·색인은 아직)에서 받은 원문 가운데 학맥 간선이 없던 12편의 속표지를 읽어 S 5건이 나왔고, 그중 4건을 Codex `work/library-advisors-20261128b-titlepage.json` 으로 넣었다: 홍기삼 → 황종연(동국대 1992; 황종연은 본인 논문이 붙은 교수 노드라 교수→교수 간선, 황종연 학맥이 한 세대 올라감) · 홍기삼 → 이종대(동국대 1994) · 송하선 → 조창환(우석대 1994, 당시 교명 전주우석대) · 김중하 → 박훈하(부산대 1997). **이강현 ← 정대림(세종대 1994)은 넣지 않았다** — 정대림은 2026-10-29 「현대문학만」 결정으로 뺀 교수라 간선을 넣어도 범위 패치가 지운다(속표지 검증표의 S 판정은 범위 제외 교수를 거르지 않으니 반영 전에 `scope_exclusions` 를 볼 것). 같은 이름 교수 노드(이종대 동국대·박훈하 경성대·조창환 아주대)와는 합치지 않았다. 결과: 노드 2,361 · 교수 478 · 간선 2,136 · research-public 2,207편(기준일 2026-11-28). **배포(같은 날)**: 앞의 S 10건(444abda8)과 함께 main 560efe3b 로 올리고 `npx wrangler deploy`(Version fc752dd5, 올라간 자산 3개 = 공개 JSON 세 파일), 라이브 해시 일치·비공개 경로 404 확인. 결정 대기: 한용환 ← 홍기삼(동국대 1983, 시기 확인 필요) · 교수 자료에 없는 이름 류양선(가톨릭대 2편)·김장호(동국대 2편)·이봉채(경기대 1편)·김시업(성균관대 1편).
- **장수경 교수 소속 (2026-11-29, 연구자 「장수경은 목원대교수야」)**: 학위자 장수경(고려대 2010 「『학원』의 문학사적 위상 연구」, 지도 강헌국, `student:6bddc0692917f8fdffe0bdc3ef48d419`)을 목원대 교수 노드로 — Codex `work/user-faculty-20261129.json`(허준행·전성규와 같은 `user_faculty_patch`). 목원대 학과 교수 소개(국어교육과 `mokwon.ac.kr/koredu/html/sub02/0201.html` 등)에서는 찾지 못해, 근거 주소는 KCI 연구자 정보 CRT000481492(논문 소속 고려대 7편 → 목원대 33편). 결과: 교수 478 → 479 · 교수→교수 간선 확정 228 → 229 · 간선 2,136 그대로(기준일 2026-11-29).
- **학위자 중 교수 전수 조사 + S·A 358명 반영 (2026-11-29, 연구자 「이런사례가많을것같아 전수조사가필요해교양대학 포함해서」→「Apply S and A」)**: 학위자 노드 1,882명의 박사논문을 국중 학위논문 덤프(`lit_theses.jsonl.gz`)와 맞춰 저자 전거(KAC, 1,328명)를 얻고, 전거 소속(nlon:corporateName)에서 대학 전임 직위(교수·부교수·조교수·전임강사·명예교수, [前] 포함; 강사·겸임·초빙·연구교수 등 제외; 교양대학·교양교육원·학부대학 포함)를 읽고, KCI 연구자 ID 논문 소속 이력과 대조했다. 등급 S 140(국중 직위 대학 = KCI 최근 소속) · A 219(국중 직위만) · B 57(KCI 최근 소속이 다른 대학) · C 204(학위 대학 그대로, 참고). S·A 를 반영: Codex `work/user-faculty-20261129b-survey.json`(344명 학위자 → 교수 노드, 근거 주소 = 국중 인물 전거 URI) + `own-thesis-decisions-20261129.json`(같은 대학 같은 이름 교수 노드 14명에 본인 논문 attach — 이건청·강우식·조건상·장철문·이어령·손광은 등). 배한봉(동리목월문예창작대학)은 제외. 국중 전거 소속은 전거 작성 시점 기준이라 허준행·전성규처럼 강사로만 적힌 현직 교수는 안 잡힌다(B·C 에 있을 수 있음). 검토표·방법 OneDrive `온톨로지/학맥_감사_20261129_교수전수/`(README · 검토표 xlsx · `grade.py`). 결과: 공개 교수 479 → 826 · 교수→교수 간선 확정 229 → 589 · 본인 논문 확정 206 · 간선 2,136 그대로. **배포(같은 날, 연구자 「Yes, push and deploy」)**: 장수경 건(37c05853)과 함께 main 11058244 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 92ef29be, 자산 1개). 라이브 해시 일치(기준일 2026-11-29 · 교수 826), 비공개 경로 404, `/lineage` 정상 표시. 이어서 B 57명을 대학 공식 교수 소개로 확인(전임 8 · 비전임 8 · 다른 사람 5 — KCI 저자 ID 가 같은 이름 다른 연구자와 섞인 경우 · 확인 안 됨 36; 검토표 「B 교수소개 확인」 시트)하고, 연구자 「All 8」로 8명(표정옥 숙명여대·오현화 성공회대·이미정 중부대·홍덕구 충남대·이소영 덕성여대·이양숙 서울시립대 인문학연구소·오혜진 남서울대·권유성 제주대)을 `user-faculty-20261129c-bcheck.json`(근거 = 교수 소개 페이지)으로 교수 노드로. 결과: 교수 834 · 교수→교수 간선 확정 597. **배포(같은 날, 연구자 「Yes, push and deploy」)**: main fb230aa3 + 다른 세션의 8955f40e(학술연구 검색 데이터·datasets.json·void.ttl) → `npx wrangler deploy`(Version 0b3ffdce, 자산 4개). 라이브 해시 일치(교수 834), 비공개 경로 404. datasets.json 의 학맥 수치는 8955f40e 시점(교수 826)이라 다음 갱신 때 맞출 것.
- **교수 노드의 소속·재직 표기 갱신 15명 (2026-12-24, 연구자 「확인된 15명 반영」 → 같은 날 「올리고 배포」 — 끝의 「배포」)**: 2026-11-29 국중 인물 전거의 소속 표기로 교수 노드가 된 사람들은 전거 작성 시점의 소속이라 지금과 다를 수 있다. 2026-12-23 현직 교수 누리집 조회(OneDrive `KCI_현대문학_2000-2026/참고문헌_구축/연결정리_20261223/누리집_조회/`)에서 나온 이직·퇴임 메모 가운데 **대학 쪽을 직접 열어 이름과 표기를 읽은 15명만** 반영했다(12-24 에 15쪽 모두 다시 열어 봄; 배하은의 DGIST 쪽은 12-23 브라우저 확인). ① 이직 5명(새 소속 · `faculty_statuses` 「대학 교수 소개 등재」): 배하은 광주과학기술원 → 대구경북과학기술원 · 김명석 명지대 → 성신여대 · 최호영 안동대 → 강원대 · 전지니 한국항공대 → 한경국립대 · 안상원 부산외국어대 → 이화여대. ② 재직 표기 10명(소속 그대로): 명예교수 = 구인환(서울대)·서준섭(강원대)·신승희(가천대)·신헌재(한국교원대), 퇴임교수 = 이문재(경희대, 2025 정년)·정철(동신대, 2017 정년퇴임)·박근영(상명대, 1996 퇴임)·권혁준(한중대; 근거는 성균관대 총동창회 명단의 「한중대학교 (퇴임)」)·이상우(한남대 — 고려대 이상우와 다른 노드 `student:f27a86c10726dabf`), 전직교수 = 주철환(아주대 2014–2020). 새 패치 Codex `work/affiliation_update_patch.py` + `affiliation-updates-20261224.json`(체인 맨 끝, user_faculty 다음; `affiliation-updates-*.json` 을 glob 으로 읽음 — **이미 교수 노드인 사람의 소속·재직 표기를 바꿀 때는 이 파일 행으로 넣는다**: node_id·name·previous_affiliation(그래프의 지금 값, 어긋나면 멈춤)·affiliation·faculty_status·url·note): `affiliations`·`faculty_statuses` 를 바꾸고 `urls` 에 확인한 쪽을 더하고 `identity_note` 와 들어오는 간선의 `student_identity.note` 끝에 근거를 덧붙인다. 같은 사람이라는 판정(`identity_status`)·`thesis_ids`·간선은 건드리지 않는다. 직급(부교수 등)은 근거 글에만 있고 필드로 만들지 않았다(2026-11-04 「비전임을 표기하진 말자」 그대로). 결과(공개, 기준일 2026-12-24): 노드 2,350 · 교수 834 · 간선 2,136 그대로, 바뀐 것은 15명 노드와 그 노드로 들어오는 간선 15개의 근거 글뿐; `research-public.json`·`academic-network-public.json` 은 다시 만들어도 바이트까지 같다. 테스트 73 통과. **이 브랜치의 공개 파일에는 2026-12-04 연구자 확인 속표지 지도교수 11건(브랜치 `feat/own-thesis-audit` a30af0da, 미배포)이 들어 있지 않다** — Codex 그래프에는 11건과 이번 15명이 모두 들어 있으나, 11건을 공개하면 `research-public.json` 이 2,215 → 2,226편이 되어 추천 이웃 목록의 번호표(`site/data/recommend/index.json`, 2,215편 기준)와 어긋나 `tests/recommend-public.test.cjs` 가 떨어진다. 그래서 공개 파일은 Codex `work/`·`outputs/` 를 저장소 밖 임시 폴더에 복사하고 `library-advisors-20261204-researcher-titlepage.json` 만 뺀 채 `build_genealogy.py` 를 돌린 그래프에서 내보냈다(같은 사본에서 이번 패치까지 빼면 발행본과 바이트까지 같음을 먼저 확인). **11건을 올릴 때는 추천 이웃 목록을 다시 내보내는 일(`recommend/export_public.py`)과 함께 할 것.** (→ 같은 날 공개: 바로 아래 항목) 미반영(연구자 결정 대기): KCI 최근 소속으로만 짐작되는 이직 11명, 검색·서점 근거뿐인 퇴임 14명, 별세로 보이는 4명(부고 미확인), 동명이인·전거 오연결 의심 8명 — 목록은 연결표 엑셀의 「남은 확인」 열. 연결표 엑셀은 `LINK_GENEALOGY_JSON=<이 브랜치의 genealogy-library.json>` 으로 다시 만들어(현직 시트 488 → 478, 전직·명예 시트 346 → 356) `소속갱신_20261224.json` 의 15명은 확인 방법을 「2026-12-24 학맥 자료에 반영」으로 적는다. **배포(같은 날)**: main bdde5f52(자료 931f8191 + 기록) → `npx wrangler deploy`(Version 5ed3fe6a, 올라간 자산 1개 = `site/data/genealogy-library.json`). 라이브 확인: 학맥 파일 해시가 빌드와 같고(기준일 2026-12-24 · 교수 834 · 간선 2,136, 15명 값), 학맥 화면에서 최호영이 「강원대 · 대학 교수 소개 등재」와 새 근거 주소로 보이며, `/api/find`·`/api/kci` 응답 정상, `/persons.json` 은 발행본 그대로, `/.env`·`/CLAUDE.md`·`/AGENTS.md`·`*.py`·원문 XML·`/worker/private/*`·`/docs/encoding_v6.md` 404. **이번 배포는 OneDrive 체크아웃에서 바로 하지 않았다** — 그 폴더에 2026-12-13 의 미커밋 작업(스키마 v6: `persons.json`·`docs/encoding_guide.md`·새 `docs/encoding_v6.md`·AGENTS.md·CLAUDE.md·build.py·schema)이 있어 그대로 배포하면 커밋되지 않은 `persons.json` 등이 사이트에 나간다(이 셋은 `.assetsignore` 에 걸리지 않는다). 그래서 OneDrive 체크아웃을 자료 커밋(931f8191)까지만 fast-forward 하고(CLAUDE.md 가 그쪽에서 고쳐져 있어 기록 커밋은 못 당김 — **OneDrive 체크아웃은 main 보다 기록 커밋만큼 뒤에 있다**), 그 폴더를 로컬 임시 폴더로 복사해(`.git`·`node_modules`·`.wrangler`·원문 `essays/`·백업 폴더·`.env`·`.dev.vars` 제외, `worker/private`·`sitemap.xml` 포함) `persons.json`·`docs/encoding_guide.md` 를 `git show HEAD:` 판으로 되돌리고 `docs/encoding_v6.md` 를 뺀 뒤, 비HTML 자산 233개를 라이브와 해시로 대조해(다른 것은 학맥 파일뿐) 거기서 배포했다. 임시 폴더는 배포 뒤 지웠다. HTML 은 호스트가 응답에 일정한 조각을 덧붙여 해시 대조가 안 된다. **배포 전에 OneDrive 체크아웃의 `git status` 를 보고, 자산으로 나가는 미커밋 파일이 있으면 이 방법을 쓰거나 그 작업을 먼저 정리할 것.** 워크트리에서 바로 배포하면 줄바꿈(CRLF)이 달라 글 파일 수천 개가 다시 올라가고 `sitemap.xml`·`worker/private` 이 없다.
- **2026-12-04 속표지 지도교수 11건 공개 + 추천 이웃 목록 다시 내보냄 (2026-12-24, 연구자 「11건 올리기」)**: 연구자가 국중 원문 속표지에서 직접 확인한 지도교수 11건(Codex `work/library-advisors-20261204-researcher-titlepage.json` — 이재선 → 김경수(서강대 1993) · 김은철 → 김종호(상지대 2001) · 서연호 → 이상우(고려대 1995) · 송민호 → 서연호(고려대 1981)·김춘섭(고려대 1991) · 송하춘 → 강헌국(고려대 1996) · 주종연 → 유민영(국민대 1986) · 황순원 → 이동희(경희대 1987)·김준(경희대 1990) · 조해룡 → 서덕순(경희대 1996) · 박이도 → 박주택(경희대 1999); 송민호는 교수 명단의 고려대 퇴직교수 `person:roster614:0074`, 황순원은 새 노드 `professor:library:경희대학교:황순원` = 소설가 황순원(연구자 확인))은 12-04 에 브랜치 `feat/own-thesis-audit`(a30af0da)에 커밋만 되고 공개되지 않았다. 이번에 Codex 그래프(11건 + 위의 15명)를 그대로 내보내 공개했다 — 그 브랜치의 공개 파일·CLAUDE.md 줄은 이 항목으로 대신하며 병합하지 않는다(12-04 기록은 OneDrive `온톨로지/학맥_감사_20261107_국중URL/반영결과_20261204.md`). 결과(공개, 기준일 2026-12-24): 노드 2,352 · 교수 836 · 지도논문 있는 교수 387 · 간선 2,147 · 교수→교수 간선 확정 608 · 본인 논문 확정 207, `research-public.json` 2,215 → 2,226편(새 11편은 서지만, `in_search_corpus: false`), `academic-network-public.json` 지도교수 빈칸 10편 채움(`genealogy_library`). **추천 이웃 목록(`site/data/recommend/`)**: 번호표가 공개 서지와 같아야 하므로(`tests/recommend-public.test.cjs`) 같은 방법으로 다시 만들었다 — 새 결과 폴더 OneDrive `KCI_현대문학_2000-2026/참고문헌_구축/추천_시안_20261224/`(12-05 폴더는 그대로 둠; `private/` 의 KCI·현장비평 벡터와 `truth.json` 은 12-05 것을 복사, 박사논문 제목 벡터만 `embed_docs.py --only thesis` 로 2,226편 다시 — 기존 2,215편과 코사인 0.9999 이상, `terms.npz` 는 새로 계산) → `build_neighbors.py`(본문 평균 벡터 `kmmocr/색인_v3/doc_vectors.json` 은 12-05 때와 같은 파일) → `export_public.py --as-of 2026-12-24` → `build_site_meta.py`. 발행본과 견주면 기존 항목의 이웃은 거의 그대로다(점수 차는 최대 1; 이웃 한 편이 바뀐 줄은 글 12 · 박사논문 15 · KCI 119줄 — 문서 수가 11 늘어 낱말 가중치가 조금 움직인 탓). 새 11편은 본문 색인이 없어 이웃을 받기만 한다(화면에 이웃이 보이는 박사논문 2,213 → 2,224). **박사논문 수가 바뀌는 학맥 반영은 추천 이웃 목록 다시 내보내기와 한 묶음이다.** 테스트 73 통과. **배포(같은 날)**: main df6c7db8 → `npx wrangler deploy`(Version 3a3e0adf, 올라간 자산 158개 = 학맥·박사논문 서지·학교 소속 3 + 추천 152 + datasets.json·void.ttl·data.html). OneDrive 체크아웃은 CLAUDE.md 가 고쳐져 있어 fast-forward 가 안 되므로 `git checkout origin/main -- <바뀐 자료 파일들>` 로 자료 파일만 main 과 같게 맞췄다(그 폴더의 HEAD 는 931f8191 그대로이고 그 파일들은 「스테이징된 변경」으로 보인다 — main 과 같은 내용이라 나중에 당겨 올 때 막히지 않는다; 다른 작업의 미커밋 파일은 건드리지 않음). 배포는 앞의 15명 때와 같은 임시 복사본 방법(복사 → `persons.json`·`docs/encoding_guide.md` 를 발행본으로 → 비HTML 자산을 라이브와 대조: 안 바뀐 표본 223개 같음, 바뀐 157개만 다름). 라이브 확인: 바뀐 비HTML 파일 157개 해시 일치, 학맥 836 · 2,147, 박사논문 2,226, 추천 번호표 2,226, 학맥 화면에서 황순원 → 이동희 1987·김준 1990, 박사논문 화면(이동희 「이무영 연구」)에 「함께 읽을 글·논문」 탭, `/api/find`·`/api/kci` 정상, `/persons.json` 발행본 그대로, 비공개 경로 404. 학맥 파일은 브라우저가 10분 동안 옛 판을 다시 쓸 수 있다(`cache-control: max-age=600`) — 배포 직후 화면이 그대로면 새로 고칠 것.
- **연구자 원문사진 대조 지도교수 102건 (2026-12-26, 연구자 「구글드라이브에 내가220명 조사해야하는거 추가로작업해둿거든 학맥이어서만들어줄래」)**: 연구자가 「지도교수 미확인 교수 220명」의 학위논문 원문 사진을 대조한 Google Drive 표(`지도교수_220명_국어국문학_원문대조.csv`, 비공개) 가운데 근거 상태 「기존 확인」·「원문 판독」인 박사논문 지도교수 102건 → Codex `work/library-advisors-20261226-researcher-photos.json`(논문 ID 는 본인 논문·보유 목록 ID, 없으면 `nlk:<KDM>` — RISS 검색은 「브라우저 확인」 화면이라 쓰지 않음) + `own-thesis-decisions-20261226.json`(본인 논문 attach 82, 「A 같은 전거(KAC)」 판정) + `audit-decisions-20261226-jeongdaerim.json`(정대림 → 이강현 1994; `audit_decision_patch` reinstate 에 `also` 추가) + `user-faculty-20261226-merge.json`(영남대 이동희 같은 이름·같은 대학 노드 합침; `user_faculty_patch` 에 `absorb` 추가). `library_advisor_patch` 에 `advisor_node_id`(지도교수 노드 직접 지정) 추가 — 체인 뒤에서 교수가 되는 학위자 노드를 가리킬 때(구인환 서울대). 석사 지도 5·고전·국어학·해외 4·이화진(서울대 노드에 이미 같은 간선)·판독 보류·저자 대조·기존 후보는 넣지 않음. 새 지도교수 노드 23(조병화 인하대/경희대, 김시태 동국대/한양대, 김영수 청주대/단국대는 같은 이름 다른 대학이라 따로). 결과(기준일 2026-12-26): 교수 862 · 지도논문 있는 교수 415 · 간선 2,249 · 교수→교수 확정 710 · 본인 논문 확정 289 · 「본인 논문 있고 지도교수 없음」 26 → 6 · `research-public.json` 2,226 → 2,324편. **추천 이웃 목록 다시 내보냄(같은 날, 연구자 「Rebuild and deploy」)**: 새 결과 폴더 OneDrive `KCI_현대문학_2000-2026/참고문헌_구축/추천_시안_20261226/`(`private/` 의 KCI·현장비평 벡터와 `truth.json` 은 12-24 것 복사, 박사논문 벡터만 `embed_docs.py --only thesis` 로 2,324편 — 기존 2,226편과 코사인 0.9999 이상, `terms.npz` 새로 계산; GPU 파이썬·`embed_local_bge.py` 는 `C:\Users\hgohg\Downloads\drive-download-20260918T092441Z-1-002\작업도구\` 아래) → `build_neighbors.py --n 8`(본문 평균 벡터 `kmmocr/색인_v3/doc_vectors.json`) → `export_public.py --as-of 2026-12-26` → `build_site_meta.py`. 테스트 73 통과. **배포(같은 날)**: main ecdf9d30 + 9ad3e976 → OneDrive 체크아웃(HEAD 931f8191, 12-13 미커밋 작업 그대로)을 임시 폴더로 robocopy 한 뒤 추적 파일을 `git show origin/main:` 판으로 맞추고(줄바꿈은 기존 꼴; `persons.json`·`docs/encoding_guide.md` 도 발행본으로, `docs/encoding_v6.md` 뺌) 비HTML 표본 9개가 라이브와 같음을 확인하고 배포(Version 8415701b, 자산 200개). 라이브 학맥·박사논문·학교 소속·추천 파일 해시가 main 과 같고(datasets.json 은 줄바꿈만 다름) 학맥 화면 「415명 · 2,249건 · 2026-12-26」, 비공개 경로 404. 임시 폴더는 지움. **이화진 두 사람(같은 날 연구자 「서울대 이화진은 희곡연구자고 경국대 이화진은 소설연구자야 다른사람이야」)**: 서울대 이화진(`person:roster614:0022`, 2011 연세대 극장·소리 논문, 최유찬 지도)과 경국대 이화진(`professor:library:경국대학교:이화진`)은 다른 사람 — 합치지 말 것. 경국대 이화진의 본인 논문 후보는 1999 성균관대 「1930년대 후반기 소설 연구」(KDM199934837, 지도 후보 윤병로; 이름만 같은 근거였으나 연구자 「Yes, add it」로 반영 — Codex `work/library-advisors-20261226b-leehwajin.json`(윤병로 → 이화진, `nlk:KDM199934837`) + `own-thesis-decisions-20261226b.json`; 간선 2,250 · research-public 2,325편 · 추천 이웃 목록 다시 내보냄(같은 결과 폴더 `추천_시안_20261226`), 테스트 73 통과; **배포(같은 날, 연구자 「Yes, push and deploy」)**: main 7b9e6875 → 같은 임시 복사본 방법(OneDrive 체크아웃과 main 이 다른 추적 파일 206개만 `git show origin/main:` 판으로 맞춤) → Version 45db3172, 자산 87개; 라이브 학맥·박사논문·추천 해시가 main 과 같고 비공개 경로 404). 기록 OneDrive `온톨로지/학맥_감사_20261107_국중URL/반영결과_20261226.md`.


## KCI 학술지 참고문헌 → 인용관계 (2026-10-29)

- 자료: KCI 국어국문학·문학 학술지 124종 82,344편(2000–2026)의 참고문헌을 KCI Open API `articleDetail` 로 받는다. 수집기 `KCI_현대문학_2000-2026\수집도구\kci_references.py`(OneDrive, 2초 간격, 키는 환경변수 `KCI_API_KEY` 만 — 파일·로그·저장소에 적지 말 것)가 `참고문헌_API\ART*.json/xml` 에 쌓는다. 2026-10-29 새벽 34,000편 처리, 완료까지 하루 남짓. 잠금 `참고문헌_API\.running.lock`. 수집 중인 폴더는 읽기만.
- 구축: `py -X utf8 build_kci_citations.py --public site/data/kci-citations-public.json`(표준 라이브러리, 결정적, `--as-of` 로 시각 고정) → OneDrive `참고문헌_구축\`(논문_노드·인용_간선·미연결_참고문헌·미연결_서지_집계·피인용_집계(+현대문학)·피인용_목록.json·coverage.json) + 공개 초안. 스크립트는 브랜치 `feat/kci-citations`(main 미병합). **전체 수집이 끝나면 같은 명령을 한 번 더 돌린 뒤 공개 JSON 을 커밋한다** — 수집 중 부분 자료는 커밋하지 않는다.
- 검수 확정(`참고문헌_구축\검수_20261029.md`): `reference/@arti-id` = **인용되는 논문**(KOAJ 화면 28편 128링크 전부 일치). `empty_referenceInfo` 는 KCI 미구축이지 「인용 0」이 아니다(2000–2003년 전부 빈 응답, 스캔 PDF 에는 참고문헌 인쇄). KCI 자체 오연결(같은 호 이웃 논문)이 있어 간선표 `title_check` 가 mismatch 인 간선은 공개본에서 뺀다.
- **연구자 결정 (2026-10-29 「그대로 확정」)**: ① 빈 응답 논문은 **재조회하지 않는다**(2026년 발행분 `referenceInfo_absent` 992편만 KCI 구축이 끝난 뒤 — 이듬해 — 다시 받을 수 있음). ② 공개 범위는 **현대문학 포함·후보 논문(selection 전문지기준포함·온톨로지초록일치포함·포함후보)끼리의 인용 간선만**, 자기인용·제목 불일치 제외, 초록·본문·로컬 경로 없음. 미연결 참고문헌(단행본·학위논문 등 KCI ID 없는 항목)은 비공개 CSV 에만 두고, RISS·NLK 서지 대조는 미구현.
- 공개 JSON 을 사이트 화면에 붙이는 일은 별도 결정 사항(아직 없음). `site/data/kci-citations-public.json` 은 `.assetsignore` 에 걸리지 않으므로 커밋하면 배포된다.
- **수집기 중단·재개 (2026-10-29)**: 04:33 연구자 요청으로 `참고문헌_API\STOP` 이 만들어져 36,698편에서 멈췄다. 재개는 `수집도구\resume_references.ps1` 을 연구자가 직접 실행(키를 가려진 입력으로 받아 자식 프로세스 환경변수로만 넘김; 키는 어디에도 저장되지 않으므로 세션이 대신 띄울 수 없다).
- **수집 완료·재구축 (2026-10-30 13:01 UTC 완료, 10-31 재구축)**: 82,344편 전부 처리(참고문헌 행 1,970,465, 빈 응답 6,163·구축 중 2,635). `build_kci_citations.py` 재실행 → 간선 438,200(제목 불일치 1,572 제외), 공개본 `site/data/kci-citations-public.json` 논문 42,575·간선 97,027·`coverage.collection_complete: true`. 공개본 `scope` 문구는 이제 수집 완료 여부에 따라 바뀐다(예전 "부분 자료다" 고정 문구 제거). 스크립트·공개 JSON 은 아직 **미커밋**(main 에 미추적 파일) — 커밋 여부는 연구자 결정.

## 저자 식별 — KCI 연구자 ID · 국중 전거(KAC/ISNI) · NLK 학위논문 LOD (2026-10-29)

학위자 1,787명 + 학맥 교수 483명 = 이름 2,045개(`참고문헌_구축\저자전거\names.csv`)를 외부 전거에 잇는 작업. **이름만 같은 저자를 자동 병합하지 않는다** — 모두 후보 등급표로 연구자 검토. 스크립트는 OneDrive `KCI_현대문학_2000-2026\수집도구\`, 결과는 `참고문헌_구축\`. 자격증명 없음(API 키는 환경변수로만).

- **KCI 연구자 ID(cretId)**: Open API 응답에는 없고 논문 웹페이지 저자 링크(`poCretDetail.kci?citationBean.cretId=CRT…`)에 공개. `kci_author_ids.py` 가 이름 겹치는 논문 23,512편(`저자ID\targets.csv`)을 2초 간격으로 읽어 `저자ID\author_ids.csv`(kci_id, 순번, cret_id, 표기, 소속)에 쌓는다(약 15시간). 첫 저자 링크 글자에 저자 전원이 든 행(ART000888601)이 있어 name_ko 는 걸러 쓸 것. 연구자 상세·KRI 는 로그인 필요(학위 항목 공개 여부 미확인).
- **국중 LOD SPARQL 은 열려 있다**: `https://lod.nl.go.kr/sparql`(https 만, http 는 거부; §14 「직접 연결 차단」은 http 얘기). SELECT 는 100행에서 잘리고(OFFSET 가능) CONSTRUCT 는 안 잘린다. **이름 조건을 `?s a nlon:Author ; ?p ?o` 보다 앞에 둘 것**(뒤에 두면 전체 스캔으로 이름 하나에 150초). `nlk_sparql_lookup.py` → `저자전거\sparql\nlk_sparql_matches.{jsonl,csv}`(2026-10-08 갱신 데이터, 인물 전거 2.18M). 오프라인 스냅샷(`온톨로지\Person_rdf_20260401`, 744,500건)은 `nlk_snapshot_scan.py`(58초)로 같은 스키마 → `저자전거\nlk_snapshot_matches.*`.
- **등급표** `grade_authority_candidates.py` → `저자전거\전거연결후보.{csv,xlsx}`(A 문학 분야+소속/논문제목 일치 · B 문학+생년 또는 학위대학 일치·후보 유일 · C 문학이나 동명 여럿 · D 비문학 · — 없음). 현행 SPARQL 데이터(`저자전거\sparql\`, 63,308건) 기준 이름별 최고 등급 **A 722 · B 445 · C 767 · D 54 · 없음 57; 교수 483명 중 A 434**(스냅샷판은 A 360). 전거 레코드의 99%에 ISNI 가 있다. names.csv 는 공백·쉼표를 뗀 이름이라 로마자 이름은 원표기로 다시 조회해야 한다(2026-10-29 보완 49건).
- **박사논문 대응 결과(2026-10-29)**: 우리 1,888편 중 **A 1,529 · A* 84(논문은 같은데 저자 표기가 다름 — 개명·필명·음역·오기, 검토) · B 5 · C 1 · X 173 · 없음 96**(없음은 2020년대 미정리가 65). A+A* 가운데 KAC 링크 1,387. 지도교수 노트 534건 중 **일치 531 · 일부 1 · 불일치 2**(김은정 제주대 허남춘↔임화순, 유미애 가천대 장현숙↔張賢淅) → 우리 학맥 지도교수 데이터의 외부 검증. 연구자 검토표 `저자전거\연구자_검토표_저자식별_20261029.xlsx`(시트: 지도교수불일치·저자표기상이·미대응·전거A충돌·전거없음). 연구 설계 문서 `참고문헌_구축\연구설계_학풍_20261029.md`.
- **NLK 학위논문 LOD 가 핵심 연결 고리**: 박사논문 레코드(`bibo:Thesis`, `bibo:degree <http://purl.org/ontology/bibo/degrees/phd>`)에 `dc:creator` 표기·`dcterms:creator` **KAC 전거 링크**·`nlon:degreeYear`·`dc:publisher`(대학)·`nlon:department`·`dcterms:description` "지도교수: ○○○"(2015년 박사 13,363편 중 6,586편). `nlk_thesis_lookup.py` 가 이름(→ 2차 `--kac-from` 으로 KAC)별 박사논문을 받아 우리 박사논문과 연도·대학·제목으로 대응(`저자전거\thesis\thesis_matches.csv`, 등급 A/B/C/X/—)하고 지도교수 노트를 우리 학맥 지도교수와 대조한다(`advisor_agree`). 제목은 주제목(`dcterms:title`)과 부제(`nlon:remainderOfTitle`)가 나뉘고 옛 논문은 한자 표기라 `hanja_norm.h2k` 로 맞춘다. **이 대응이 A 면 학위자 ↔ KAC ↔ ISNI 가 이름이 아닌 논문 레코드로 확정**된다.
- **공공데이터포털 「국립중앙도서관_저자 정보 제공 서비스」**(`apis.data.go.kr/1371029/AuthorInformationService`, 연구자 개발계정 키 — 환경변수로만): `getPersonList`(`label`=이름 검색, `authorId`=KAC, `type=json`, 한 쪽 최대 20건, 일 10,000건) · `getPersonBiblioList`(KAC → 저작 URI). 전거 2,179,710건. SPARQL 이 있어 보조 수단.
- **ISNI 공개 SRU**(`isni.oclc.org/sru`, `pica.nw="이름"`, isni-b): 레코드에 KAC·K-Scholar(scholarKR P번호)·**KRI/NTIS 번호**·저작 제목이 있어 KCI 쪽과 잇는 다리가 되지만, 익명 조회는 **약 90개 이름(수백 요청) 뒤 recordData 가 빈 채로 온다**(쿼터). `isni_sru_harvest.py` 는 `저자전거\isni\STOP` 으로 멈춰 있고 빈 응답 raw 는 지웠다 — 재개는 하루쯤 뒤 소량씩. 국중 쪽 ISNI 는 SPARQL 전거 레코드(`nlon:isni`)로 이미 확보되므로 SRU 는 KRI 번호 용도.
- **국중 LOD 데이터셋 전체 내려받기**(`lod.nl.go.kr/home/dataset/datasetdownload.do?fileName=…`, 설문 팝업 뒤): 개인명 `Person_ttl_20261008.zip` 353MB, 학위논문 `thesis_ttl_20261008.zip` 462MB(2,225,440건). SPARQL 로 필요한 만큼 받고 있어 아직 내려받지 않았다 — 전수 분석(전체 박사논문 지도교수 네트워크)을 하려면 학위논문 TTL 을 받는 것이 맞다(연구자 결정).
- 국중 Open API 목록에는 전거·ISNI API 가 없고 ISNI-Korea 포털(`nl.go.kr/isni`)은 검색 화면만 있다.
- **학풍 예비 분석 (2026-10-29, 연구자 지시 「예비 분석 시작」)**: `수집도구\prelim_similarity.py`(ocr_train venv python — bge-m3 로컬 ONNX GPU, `작업도구\추천\embed_local_bge.py`) → `참고문헌_구축\학풍_예비분석\`(예비분석_보고서.md·edges_similarity·professors_summary·universities_summary·university_distance·decade_summary·permutation.json·prof_docs). 교수 묶음 = 전거 A급 KAC 의 국중 저작 제목(`nlk_works_fetch.py` → `저자전거\works\`, 447명 24,000여 건) + 이름·소속 대학이 모두 맞는 KCI 논문(ART*.xml author-group institution). 결과: 간선 1,759건·교수 351명, 제자 논문↔지도교수 묶음 코사인 0.586 vs 대학×연대 안 지도교수 순열 0.574(z 27, p<.001), 같은 대학 교수 중 지도교수 1위 맞힘 28.3%(우연 12.6%). **대학 센트로이드 코사인(0.97~0.99)은 변별력이 없으니 학풍은 within/between·혼합모형·식별 가능성으로 볼 것**(보고서 해석 메모). 연구 설계 `참고문헌_구축\연구설계_학풍_20261029.md`.
- **학풍 검증 (2026-10-29, 「학풍 검증 이어서」)**: `수집도구\school_effect.py --prelim <학풍_예비분석> --repo <kcritic.kr> --out <학풍_검증>`(예비 분석이 저장한 `vectors.npz`·`vectors_meta.json` 사용; `--raw` 는 원값 보고). **원 코사인은 교수 묶음이 '일반적'일수록 모든 논문과 가까워 편향되므로 논문·교수 고정효과를 뺀 잔차로 분석한다**(원값에서는 옛 교수의 한자 단행본 묶음 때문에 조부 교수가 남보다 멀게 나오는 가짜 결과가 생겼다). 결과(`참고문헌_구축\학풍_검증\학풍검증_보고서.md`): 고정효과 회귀 같은 지도교수 +0.018(t 28) vs 같은 대학 다른 교수 +0.0013(t 6.4) → **대학 효과는 지도교수 효과의 약 7%**; 교수 프로필끼리 같은 대학 쌍이 더 닮음(z 4.1); 제자 논문으로 대학 맞히기 3.0% vs 우연 2.6%; 세대 전승 조부 교수 0.0049 > 같은 대학 타 교수 0.0011 > 전체 −0.0001(지도교수 0.020). 서울대 계보가 표본을 지배해 세대 전승과 대학 효과가 아직 분리되지 않음 — 다음 단계는 대학×계보 분리, KCI 연구자 ID 기반 묶음, 지도 시점 창.
- **대학×계보 분리 (2026-10-29, 「대학×계보 분리」)**: `수집도구\lineage_vs_school.py`(같은 입력; 교수 간 지도 간선으로 뿌리 교수를 구해 계보를 만들고, 논문별 다른 교수를 지도교수·조부·형제(같은 지도교수의 제자 교수)·삼촌(조부의 다른 제자)·같은 계보 기타·계보 밖으로 나눠 잔차 회귀) → `참고문헌_구축\학풍_검증\계보분리_보고서.md`. **결과: 앞의 "대학 효과"는 대부분 계보 효과였다** — 계보 밖 같은 대학 +0.0007(t 3.2, 지도교수의 4%) vs 형제 교수 +0.0164(t 20)·삼촌 +0.0082(t 12)·조부 +0.0055(t 5.5)·계보 기타 0. **학풍은 대학이 아니라 지도교수 단위 학파**로 정의하는 것이 자료에 맞다. 같은 대학×계보 안 추가분은 음(−0.0016): 다른 대학으로 나간 계보 교수가 조부 주제를 더 지킨다(정한모 계보 주도, 사례 확인 필요). 서울대는 같은 대학 교수 쌍의 30%가 계보 안.
- **코호트 분리 (2026-10-29, 「코호트 분리 이어서」)**: `수집도구\cohort_vs_lineage.py`(교수 박사학위 연도 = 학맥 간선 target 연도 → research-public; 419명 중 186명 확보) → `학풍_검증\코호트분리_보고서.md`. **형제 교수 효과는 학위 연도 차 ≤5·6–15·>15년에서 +0.0169·+0.0145·+0.0163 로 같다 → 코호트가 아니라 계보**. 순수 코호트(계보 밖 같은 대학·연도 차 ≤5) −0.0006(0). 시대 거리(>15년) −0.001. 종합 정의: **학풍 = 지도교수를 뿌리로 하는 2세대 학파(지도교수·형제·삼촌·조부)**; 대학·코호트 자체는 주제를 닮게 하지 않는다.
- **학위 연도 보강 (2026-10-29, 「학위 연도 보강」)**: `수집도구\fill_prof_phd_years.py` → `저자전거\prof_phd_years.csv`(교수 486명 중 442명: 학맥 간선 216 · research-public 2 · **NLK 박사논문 KAC 확정 205** · 이름+국문학 학과 유일 19; 애매 4·없음 40). `cohort_vs_lineage.py --phd-years … --suffix _보강` → `코호트분리_보고서_보강.md`. **186명 판의 "지도교수 효과는 경력 초기 최대" 는 표본 편향이었다**(연도가 있던 교수 = 학맥 안의 젊은 교수): 390명으로는 학위 후 ≤10년 +0.0174 → >30년 +0.0202 로 경력과 무관(약간 증가). 형제(계보)·순수 코호트(0) 결론은 그대로. 같은 대학 10년 선배 교수와 +0.0021(t 4.8)이 유일한 대학 쪽 효과. 분석 수치를 인용할 때는 보강판을 쓸 것.
- **cretId ↔ 우리 인물 식별기 (2026-10-29 16시)**: `수집도구\match_cret_ids.py --base … --repo … --out 참고문헌_구축\저자ID\식별` → cret_candidates.csv(인물×cretId)·cret_best.csv·요약.json·`연구자_검토표_KCI저자ID.xlsx`. 근거 순서: 국중·ISNI 저작 제목 일치(인물의 A/B KAC 경유 — `저자전거\works\nlk_works.csv` 를 A/B KAC 1,796 전체로 넓혔다) > 소속 일치(교수 소속 / 학위자의 학위 대학, `uni_norm`) > 학위논문 제목 2-gram 겹침; 학위 10년 전부터 활동한 cretId 는 의심(D). **KCI 는 한 사람에게 cretId 를 여럿 준다**(소속·시기별 분리, 같은 소속·같은 저작 제목이 두 ID 에서 맞는 교수 50명+) — 인물의 KCI 식별자는 A 등급 cretId **집합**(`cret_ids_A`)이고, KCI 논문을 인물에 붙이는 분석은 KAC(우리 인물) 단위로 한다. 소속 근거의 약점: 교수가 되기 전 시간강사 시절 논문은 소속이 달라 D 로 남는다(이경재 숭실대 ← 육군사관학교·서울대·아주대) → 제목 근거로 보완. 'orcid 바로가기'·저자 묶음 행은 식별기가 거른다. 저자 ID 수집은 2.6초/편으로 2026-10-30 새벽, 참고문헌 수집은 10-30 저녁 완료 예상 — **둘 다 끝난 뒤 같은 명령으로 다시 만들고**, 이름만 같은 저자를 자동 병합하지 않는다는 원칙은 그대로.
- **A 등급만 자료 갱신 (2026-10-29 17시, 연구자 지시 「확정되어있는 A만 먼저」)**: ① `수집도구\build_identity_table.py` → `저자전거\인물식별표_A.{csv,json}` — 인물 ↔ KAC(전거A·학위논문A/A*)·ISNI·KRI·A 등급 cretId 집합, B·C·D 제외. 교수 486: KAC 454·cretId 250 / 학위자 1,665: KAC 1,220·cretId 365. `kac_shared_with`(동명 인물이 같은 KAC 를 받은 행 — 교수 21·학위자 84, 등급표가 이름 단위라 생김)와 `review` 열은 연구자 판정 전까지 어느 쪽에도 주지 않는다. ② `prelim_similarity.py --cret-ids <cret_best.csv> --abstract --prof-source both|kci|nlk`: KCI 논문을 이름·소속 대신 A 등급 cretId 집합으로만 모으고 국문 초록(600자, max_len 512)을 붙인다(prof_docs.csv 에는 제목만). 결과 `참고문헌_구축\학풍_A기준\`(국중 저작+KCI) · `학풍_A기준_KCI만\`, 비교 메모 `학풍_A기준\A기준_비교_보고서.md`. **핵심 결론 불변**(지도교수 +0.0182 > 형제 +0.0169 > 삼촌 > 조부 > 계보 기타 0, 코호트 0, 경력 무관). 계보 밖 같은 대학 효과는 +0.0007(t 3.2) → +0.0003(t 1.6). **재검토(「다시검토」, 같은 날 17:40)에서 "동명 오염이 빠진 탓"이라는 첫 해석은 철회** — 두 판의 차이는 z 1.1 로 우연 범위이고, 예전 묶음에서 다른 cretId 로 간 논문 113편은 대부분 같은 교수의 **B 등급(같은 소속, 경합) cretId**(KCI 의 ID 분할)였다. 즉 A 만 쓰면 같은 사람의 논문을 빼먹는다(교수 60명·cretId 105개·논문 242편 = KCI 묶음의 13%). 국중 저작만 쓴 네 번째 판(`학풍_A기준_국중만`)까지 네 판에서 계보 밖 같은 대학 효과는 +0.0001~+0.0011(지도교수의 1~5%, t<3.2) — "있다면 약한 동료 효과"; 같은 대학 6–15년 선배 효과(+0.0013~+0.0021, t 3.0~4.8)만 일관되게 양. 지도교수 ≈ 형제 > 삼촌 > 조부 > 기타 0·코호트 0·경력 무관은 네 판 모두 재현. KCI 논문+초록만 쓴 묶음은 신호가 또렷(지도교수 +0.0237, 같은 대학 안 1위 맞힘 55% vs 우연 29%)하나 교수 166명·간선 761건의 부분 자료(수집 40%)라 수치 인용은 수집 완료 뒤 재실행판으로. ~~연구자 결정 대기~~ → **2026-10-30 06:50 연구자 「적용」**: `match_cret_ids.py` 에 "소속 일치 후보가 모두 같은 한 대학이면 A"(rule `inst_same_uni_split`; 서로 다른 대학에 걸치면 B 유지, 학위자 논문 1편·주제 무관은 B) 규칙을 넣었다. `cret_candidates.csv` 의 `rule` 열(title / inst_unique / inst_same_uni_split)로 어느 규칙으로 A 가 됐는지 본다. 저자 ID 수집은 10-30 04:10 완료(23,512편 전부, 오류 0, 저자 행 25,106, cretId 묶음 5,852). **완료 자료 + 새 규칙 결과**: 교수 486명 중 A 396(제목 394행·유일 소속 79·같은 소속 분할 302) · B 6 · D 15 · 이름 없음 69(전문수·홍일식·정현종 등 2000년 이전 세대); 학위자 1,665명 중 A 1,007 · B 160 · C 68 · D 116 · 없음 314. A 교수의 KCI 논문 6,600편(중앙값 13, cretId 1개 183·2개 118·3개 58·4개+ 37), A 학위자 10,448편. `인물식별표_A.csv` 교수 cretId 396(KAC 와 둘 다 383), 학위자 1,007(755). 남은 D 는 교수 되기 전 다른 기관 시절(김유중 서울대 ← 한국항공대 12편, 이경재 숭실대 ← 육사·서울대) — 소속이 달라 규칙에 안 걸림, 연구자 판정 또는 시기 규칙 필요. 분석 재실행 결과 `학풍_A기준_전체\`(국중 저작+KCI 초록, 교수 446·간선 1,802) · `학풍_A기준_KCI만_전체\`(KCI 논문·초록만, 교수 324·간선 1,334) — **수치 인용은 이 두 판, 본 분석은 KCI만 판**(학술 논문만이라 묶음 성격이 같고 지도교수 1위 맞힘 40.3% vs 우연 16.9%). KCI만: 지도교수 +0.0263(t 27) · 형제 +0.0166 · 삼촌 +0.0123 · **조부 +0.0152(t 6.6, 쌍 190) = 지도교수의 58%** · 계보 기타 0 · 계보 밖 같은 대학 +0.0005(t 1.4) · 순수 코호트 0 · 경력 무관. 국중 저작을 섞은 판의 조부 1/4 은 옛 교수의 한자 단행본 묶음이 주제를 흐린 탓 → **3세대 전승은 앞서 보고한 것보다 강하다**. 핵심 결론(지도교수 뿌리의 학파, 대학·코호트 효과 없음) 유지. 표 전체는 `학풍_A기준\A기준_비교_보고서.md` 「전체 자료」 절.
- **통계 재검토 (2026-10-30 09:20, 연구자 「총체적으로 재검토, 유의성 검정 포함」「시계열 검증」)**: `수집도구\stat_review.py --prelim <학풍 폴더> --repo … --out <폴더>/검증 [--boot 300 --perm 300]` → `통계검증_보고서.md`·`stat_review.json`; 종합은 `학풍_A기준\통계재검토_종합_20261030.md`. `prelim_similarity.py` 가 이제 `vectors.npz` 에 문서 벡터(`docs_vec` float16·`docs_pid`·`docs_year`)도 저장한다(시계열 창용). **앞 보고서들의 t 는 논문 클러스터만 잡아 과대였다** — 논문+교수 **양방향 클러스터 SE** 로 지도교수 t 27→14.6, 형제 16→10.3, 삼촌 11→7.0, 조부 6.6→**2.6**. Holm 보정·교수/논문 부트스트랩·같은 대학 안 순열 검정 모두 같은 결론: 지도교수(+0.026, 0.9 SD)·형제·삼촌은 p<0.001 로 확고, **계보 밖 같은 대학은 모든 검정에서 0**(t 0.9, 순열 p 1.0), **조부는 KCI 판에서만 유의(Holm p 0.039, 순열 p 0.003)이고 국중+KCI 판에서는 비유의 → "3세대 전승 증거는 있으나 보통 수준"으로 낮춰 쓸 것**(어제 "지도교수의 58%, 안정적"은 과장). 시계열(지도교수 묶음을 학위 연도 기준 창으로): 제자 논문은 지도교수의 **학위 전 10년** 연구와 가장 닮고(+0.029) 학위 후 10년 +0.022, 11년 이상 뒤 +0.012(부트스트랩 구간 분리) → **전승 방향은 지도교수→제자**(공동 진화·역방향 아님); 11~30년 전 위약 창도 +0.024 라 교수 전공은 오래전에 자리 잡힌 것. 연대별 "최근일수록 강함"은 KCI 2000년 이후 범위 효과이니 쓰지 말 것. 남은 한계: 계보(뿌리) 클러스터 SE, 다른 임베딩 모델 재현. 수치 인용은 이 재검토 표로.
- **제자 쪽 시계열 (2026-10-30 09:50, 「이어서 하자」)**: `수집도구\student_trajectory.py --prelim <학풍_A기준_KCI만_전체> --repo … --base … --out <…>/제자궤적` → `제자궤적_보고서.md`·`trajectory.json`·`student_articles.csv`(초록 없음)·`student_vecs.npz`(임베딩 캐시). 학위자 896명의 본인 KCI 논문 9,834편(학위 후 7,598)을 교수 묶음과 잔차 비교(본인 교수 열은 결측; 물려받은 주제 열은 모든 교수를 같은 '학위 전 10년' 창으로 맞춘 이원 잔차 — 처음 판은 행 평균만 빼서 분야 전체의 시간 이동과 섞였음, 고침). **결과**: 지도교수 각인은 경력 내내 남음(학위 직후 +0.023 → 16년 뒤 +0.020, 기울기 −0.0006/년), 물려받은 옛 주제에서는 16년에 절반으로(+0.031 → +0.013); 형제 교수와는 갈수록 더 닮음(+0.012 → +0.022); **재직 대학 동료 효과는 학위 후 7~10년 +0.003(t 3.1)뿐, 11년 뒤 0, 옮긴 사람은 새 대학 쪽으로 가지 않음** → 대학 효과는 경력 뒤에도 없고 학풍 단위는 끝까지 계보. venv 에 `hanja` 가 없어 소속 정규화는 스크립트 안 간단 판(대학교→대) 사용. 종합 `학풍_A기준\통계재검토_종합_20261030.md` §6.
- **어휘 기반 재현 — TF-IDF · LSA · LDA, 박사논문 본문 포함 (2026-10-31, 연구자 「tf idf나 빈도 토픽모델링을 활용해서 같이 진행, 박사논문도 포함」)**: `수집도구\tfidf_topic_replication.py`(시스템 `py` — sklearn·kiwipiepy·hanja; venv 에는 없음) → `참고문헌_구축\학풍_TFIDF_토픽\`. 말뭉치 = KCI 82,344편(제목+국문 초록 72,042편) + 박사논문 본문 1,593편(색인 v3 `text_sp`, body·abstract·heading 문단, 문단 단위로 kiwipiepy 명사 추출 — 본문 통째로 넘기면 느리고 segfault). 어휘 = 한글 명사(한자는 h2k, 숫자+년대 유지, 상투어 불용어) min_df 5·max_df 0.4·상위 30,000. 변형 `tfidf`(sublinear) · `lsa300` · `lda50`(online LDA, 문서 벡터 = sqrt θ, 내적 = Bhattacharyya) · `bge_subset`(대조) 를 각각 `stat_review.py` 형식으로 저장해 같은 검정을 돌림. 표본 = bge 간선 1,334 중 본문 있는 **1,177편 × 교수 324명**, 제자 문서 = 박사논문 본문 전체(bge 판은 제목+태그). **결과(표준화 효과, bge / tfidf / lsa / lda)**: 지도교수 +0.85 / +1.30 / +1.11 / +0.90 · 형제 +0.55 / +0.81 / +0.67 / +0.71 · 삼촌 +0.45 / +0.62 / +0.60 / +0.74 · 조부 +0.48 / +0.30 / +0.43 / +0.69(양방향 t 2.4~3.1, Holm 유의, 순열 p 는 tfidf 0.23 비유의) · 계보 기타 0 · **계보 밖 같은 대학 +0.01 / +0.09(t 3.5) / +0.07(t 2.5) / +0.02** — 어휘 표현에서만 작게 잡히고 지도교수의 7% 이하. 시계열(학위 전 10년 창 최대)도 lsa·lda 에서 재현. 토픽 η²(sqrt θ, K=50, 순열 귀무 평균을 뺀 초과): 지도교수 +0.22 · 계보 뿌리 +0.16 · 학위 대학 +0.06; 중첩 「대학 위에 계보」 +0.13 vs 「계보 위에 대학」 +0.04 — 후자는 2세대 지도교수 정체와 뒤섞이므로(한 교수 = 한 대학) 대학 자체 효과는 회귀의 같은-대학 항으로 판단. 계보 특이 토픽: 정한모 시·생명, 전광용 소설·여성·가족, 최동호·김인환·정명교 언어·시학, 최원규 생명·불교. **결론은 표현(임베딩 vs 어휘)에 기대지 않는다.** 순열 검정은 같은 대학 안에서 섞으므로 같은-대학 항에는 정보가 없다(p=1.0). 캐시 `cache/*.jsonl.gz`(낱말 빈도)·θ 는 비공개; `topics_k50.csv` 상위 낱말 표는 공개 가능.
- **계보 판정 민감도 (2026-10-31 21시, 연구자 「돌려」)**: 형제·삼촌·조부 관계는 교수→교수 동일인 간선 223건(확정 139 · 추론 30 · 미확인 54)에 기댄다. `stat_review.py --edge-status 확정|확정,추론`(새 옵션; 지도교수→논문 간선은 건드리지 않음) 을 `수집도구\lineage_sensitivity.py` 가 다섯 표현(bge KCI만 본 분석·bge_subset·tfidf·lsa300·lda50)에 돌려 `학풍_TFIDF_토픽\계보민감도_보고서_20261031.md`(+ `계보민감도_20261031.json`, 각 폴더 `검증_확정\`·`검증_확정추론\`). **결과**: 지도교수 계수는 세 열에서 동일(확인). 형제·삼촌은 확정만 139건으로도 전체와 같은 크기·Holm 유의(본 분석 형제 +0.0168 vs +0.0166, 삼촌 +0.0114 vs +0.0123) → 미확인·추론 간선에 기대지 않음. **조부는 민감**: 본 분석 +0.0152(t 2.6, 유의) → 확정만 +0.0112(t 2.4, Holm 비유의), 쌍 179→136; tfidf 도 비유의로, lsa·lda 는 유의 유지 → 「3세대 전승 증거는 보통 수준이고 판정 상태에 민감」으로 쓴다. 「계보 밖 같은 대학」은 세 열에서 넷째 자리까지 같아(+0.0005) 대학 효과 0 결론은 판정과 무관. 그림 1 포레스트 플롯에는 확정만 추정치를 작은 표지로 겹쳐 그릴 것.
- **공개 파생표 (2026-10-31 22시, 연구자 「파생표 먼저」)**: `수집도구\export_derived_tables.py --base <KCI_현대문학_2000-2026> --repo <kcritic.kr> [--as-of YYYY-MM-DD]`(시스템 py, 17초) → OneDrive `참고문헌_구축\공개_파생표_20261031\`(19 파일, 약 22MB). theses(1,334: RISS control_no·riss_url·학위 대학·지도교수·동일인 판정 3단계+원 판정·어휘 표본 여부·간선 단계별 계보 뿌리) · professors(324: 소속·본인 논문·박사 연도와 출처·KAC·ISNI·A 등급 cretId 집합과 규칙·묶음 수·단계별 지도교수/뿌리) · professor_articles(6,435: KCI ART id·kci_url·cretId·학술지·제목·현대문학 선별 상태 — A 등급 cretId×author_ids 에서 제목 중복 제거로 다시 만들어 324명 전원 n_docs 일치) · lineage_professor_edges(223, 3단계) · **pair_relations_similarity.csv.gz**(논문×교수 432,216쌍: same_university, 간선 단계 3개(all/confirmed/confirmed_inferred)의 관계 부호와 같은 대학×계보 표지, 다섯 표현(bge·bge_subset·tfidf·lsa300·lda50)의 잔차·원 유사도; 어휘 표본 밖 157편은 어휘 열 빈칸) · thesis/professor_topics_k50(θ = 저장 벡터의 제곱, 합 1) · topics/lineage_topics/university_topics_k50·eta2_k50 복사 · regression_results(5표현×3단계×7항 = 105행, SE 세 종·Holm·순열·부트스트랩 구간·표준화) · decade·window·trajectory_bins/regression·student_articles(9,834, 초록 없음) · methods.json · README.md(재계산 요령 포함). **검증**: 쌍 표에서 relation 더미 OLS 를 다시 돌리면 regression_results 계수가 1e-7 안에서 재현(bge all/confirmed·tfidf all·lda50 confirmed_inferred 확인), 관계 행렬 쌍 수는 stat_review.json 과 일치(assert). **넣지 않은 것**: 원문·초록·임베딩·토큰/θ 캐시·로컬 경로(스크립트 끝 정규식 점검이 assert 로 막음). 동명 인물과 KAC 를 공유하는 교수 13명은 kac·isni 를 비우고 `kac_shared_with_namesake` 로 표시(묶음은 cretId 기반이라 분석 불변). **저장소·사이트에는 넣지 않았다** — 공개 장소(논문 부록·Zenodo 등)·라이선스는 연구자 결정. 교수 이름·KCI 식별자 공개 범위도 결정 사항(현재는 전부 포함).
- **계보 강건성 — 서울대 계보 지배 검토 (2026-11-01, 연구자 「돌려」)**: `수집도구\lineage_robustness.py --tables <공개_파생표_20261031> --repo <kcritic.kr> --out <폴더>`(시스템 py, 4분; **입력은 공개 파생표만** — 파생표만으로 재계산되는지 확인하는 뜻) → OneDrive `참고문헌_구축\학풍_계보강건성_20261101\`(계보강건성_보고서.md · lineage_robustness.json · lineage_robustness_results.csv). 쌍 분포: 서울대 뿌리 계보(정한모·전광용·신범순·박성창·조동일)가 논문 25%·형제 41%·삼촌 82%·조부 56%(정한모 91/179). 세 분석: A 논문·교수·뿌리 삼방향 클러스터 SE(논문이 뿌리에 중첩돼 V(교수)+V(뿌리)−V(교수×뿌리)로 줄어 삼촌 t 가 7.0→13.9 처럼 커질 수 있음 — 두 SE 중 큰 쪽을 쓸 것) + 뿌리 단위 와일드 클러스터 부트스트랩 499회 · B 정한모/전광용/둘/최동호/서울대 뿌리 전부 빼기(빼고 다시 잔차화) · C 서울대 안/밖 층화 + 상호작용 차이 검정. **결과**: 지도교수·형제·삼촌은 어느 계보를 빼도 같거나 커지고(서울대 전부 제외: +0.0255·+0.0170·+0.0138, 삼촌 쌍 354) 층화 차이 |t|≤1.5, 다섯 표현 모두 → 서울대 계보에 기대지 않음. 계보 밖 같은 대학 0 도 불변. **조부는 bge 에서 정한모 계보에 집중**: 정한모 제외 +0.0152→+0.0070(88쌍, t 1.9), 서울대 밖 +0.0073(78쌍), 와일드 p 0.15; lsa300(+0.0128, t 2.6)·lda50(+0.0696, t 3.4)은 서울대 밖에서도 남음 → 「3세대 전승은 어휘·토픽 표현에서는 계보를 가리지 않으나 임베딩에서는 정한모 계보가 이끄는 보통 수준 증거」로 쓴다(민감도 분석의 「판정 상태에 민감」과 합쳐 가장 약한 결론). 임베딩 다양화(다국어 e5 + 한국어 특화 모델, ONNX 또는 새 venv)는 아직 안 함.
- **임베딩 모델 다양화 (2026-11-01, 연구자 「임베딩 시작」)**: bge-m3 와 계열이 다른 세 모델로 **같은 문서·간선·묶음**을 다시 임베딩해 같은 검정을 돌렸다. 모델은 HF ONNX 변환본을 저장소·OneDrive 밖 로컬 `C:\Users\hgohg\models\` 에 둠: jhgan/ko-sroberta-multitask(한국어 특화, 768d, 학습 길이 128 이지만 512 로 넣음) · Xenova/multilingual-e5-large(1024d, 대칭 비교라 모두 'query: ' 접두사) · Xenova/paraphrase-multilingual-mpnet-base-v2(768d); 모두 마스크 평균 풀링 + L2. 스크립트 `수집도구\embed_variants.py`: `build-texts`(시스템 py — hanja 필요; prelim_similarity.py 규칙으로 문서를 다시 만들고 원본 vectors.npz 의 prof_ndocs·docs_year·prof_docs.csv 제목과 **assert 로 일치 확인**, 교수 문서 6,435·논문 1,334·초록 5,352; 출력 texts.jsonl.gz 는 초록 포함 **비공개**) → `embed`(ocr_train venv `…\작업도구\ocr_train\venv\Scripts\python.exe`, onnxruntime-gpu 1.22 — **`import torch` 를 onnxruntime 보다 먼저 해야 CUDAExecutionProvider 가 뜬다**, 안 하면 조용히 CPU 로 떨어짐; GPU 로 모델당 35~103초) → stat_review 전체·확정 → `report`. 결과 OneDrive `참고문헌_구축\학풍_임베딩다양화_20261101\`(임베딩다양화_보고서.md 「결과 요약」, 모델별 vectors.npz·검증·검증_확정). **결과**: 일곱 표현(bge·e5·ko-sroberta·MPNet·tfidf·lsa·lda) 모두 지도교수 > 형제 ≳ 삼촌 > 조부 ≫ 계보 기타 0, 계보 밖 같은 대학 ≈ 0 (임베딩 넷은 표준화 +0.01~+0.03·Holm ≥ 0.14; tfidf·lsa 만 +0.07~+0.09 유의). 표준화 지도교수 bge +0.89 · e5 +0.91 · ko-sroberta +0.90 · MPNet +0.43(패러프레이즈용이라 전반적으로 약하나 순서 같음). **조부**: 간선 전체 7개 중 6개 Holm 유의(MPNet 만 ×), 확정만 4개(e5·ko-sroberta·lsa·lda ○, bge·MPNet·tfidf ×); ko-sroberta 가 가장 강함(+0.67 SD, 확정만 t 4.8) → 「있으되 표현·판정 상태에 민감한 보통 수준 증거」, bge 의 「정한모 계보 주도」는 8표현 강건성 재실행(`lineage_robustness.py --tables 공개_파생표_20261101 --reps …8개` → `학풍_계보강건성_20261101/8표현/`)으로 재검토했다: 지도교수·형제·삼촌·같은 대학 0 은 여덟 표현 모두 서울대 계보를 빼도 불변(층화 차이 |t| ≤ 1.8); **조부는 서울대 밖 78쌍에서 ko-sroberta(t 2.7)·lsa·lda 유의, bge·e5·tfidf·MPNet 비유의** → 「3세대 전승은 7표현 중 3개에서 서울대 밖에서도 유의, 전체적으로 보통 수준」으로 쓴다. 전승 방향(학위 전 10년 창 > 후 10년 > 위약 +11년)도 모델 무관. 절대 계수는 공간마다 달라(e5 는 1/4) 표준화·t 로만 비교. 공개 파생표는 세 표현을 더해 `공개_파생표_20261101\` 로 다시 냈다(`export_derived_tables.py --extra 이름=폴더,…`, regression_results 147행, 쌍 표에 resid_/raw_ 열 6개 추가; 기존 표현 수치는 20261031판과 같음). 논문 초안은 별도 세션 paper-draft(2026-11-01 시작)가 쓰고 있다 — 산출물 `참고문헌_구축\논문초안_20261101\`.
- **논문 그림 (2026-11-01, 연구자 「그림 시작」)**: `수집도구\make_figures.py --base <KCI_현대문학_2000-2026> [--tables 공개_파생표_20261101] [--out 그림_YYYYMMDD]`(시스템 py, matplotlib 3.11, 글꼴 Malgun Gothic — Noto Sans KR 은 이 PC 에 Thin 만 있어 가늘고, Malgun 에는 U+2212 가 없어 라벨은 하이픈) → OneDrive `참고문헌_구축\그림_20261101\`: 그림 1 관계별 표준화 효과 포레스트(7표현×5관계, 교수 부트스트랩 95%, 확정 간선만 = 빈 마름모) · 그림 2 전승 방향(창별 평균 잔차, 학위 전 10년 창=100 지수, bge 강조+띠, 다른 6표현 회색) · 그림 3 제자 궤적(지도교수 각인·학위 전 주제·재직 대학 동료, 95%) · 그림 4 지도교수 식별(같은 대학 교수 중 순위 분포 vs 우연 기대선; 1위 40.3% vs 16.9%, 1,311편) · 그림 7 계보×토픽 히트맵(뿌리 10×토픽 11, 파랑 순차 램프). 각 그림 SVG+PNG(300dpi)+`_data.csv` 표 쌍둥이, `그림_캡션.md` 에 캡션·출처. 색은 dataviz 기본 범주형 1~3(파랑=임베딩/본 분석, 주황=어휘/둘째, 청록=셋째; 검증기 통과, 청록은 대비 경고라 표 쌍둥이로 보완). 그림 5(교수 블록)·6 은 만들지 않음. 입력은 공개 파생표 20261101판 + edges_similarity.csv(순위) + lineage_topics_k50.csv.
- **학풍(學風) 탭 (2026-11-02, 연구자 「만들기 시작」)**: (2026-11-27 부터 학맥·학풍은 학술연구 탭이 아니라 별도 상단 묶음 — 「학맥·학풍 묶음과 제자 검색」 절) 학술연구 탭 줄에 「학맥」 다음 「학풍」(`school.html` / `school.js` / `school.css`, `lineage.html` 정적 탭·`thesis-browse.js` `tabs()`·`lineage.js` 상세의 「학풍(연구 주제) →」 링크). 데이터 `site/data/school-style-public.json`(0.9MB) ← `수집도구\export_school_style.py --base <KCI_현대문학_2000-2026> --repo <kcritic.kr> [--tables 공개_파생표_20261101]`(시스템 py, sklearn). 담은 것: 교수 324명(KCI 묶음, 소속·계보 뿌리·박사 연도·토픽 상위 5·2차원 좌표·표본 안 지도논문 수·지도교수 묶음 1위 비율·잔차 유사도 4종) + 표본 밖 상위 지도교수 32명 가상 노드(`source: descendants`, 표본 안 제자 교수 평균 위치, 토픽은 계보 논문 평균) · 박사논문 1,334편(제목·연도·대학·지도교수·RISS 번호·좌표·토픽·지도교수 묶음 순위) · 교수 간 간선 178(3단계) · 계보 27(θ 50) · 토픽 50 상위 낱말 · 관계 효과(7표현 전체 + bge 확정만). **넣지 않은 것**: 벡터·초록·본문·cretId·KAC(정규식 assert). 좌표 = 교수·논문 벡터에서 **유형별 평균을 뺀 뒤** PCA 50 → t-SNE(코사인, seed 42) — 빼지 않으면 교수 묶음과 논문이 유형만으로 갈라진다. 투영 점검 `projection_check`: 2차원 최근접 교수 = 지도교수 1.0%(우연 0.3%), 순위 중앙값 94/324 — 원 공간에서도 지도교수 1위는 4%뿐이라 지도교수 효과는 '최근접'이 아니라 평균적 쏠림이고 화면 안내문에 그렇게 적었다(교수를 누르면 제자 논문으로 선). 화면: 색 기준(주제 묶음 = 교수 주된 토픽 상위 7 + 기타 / 계보 뿌리 상위 7 / 대학 상위 7, dataviz 8색 = lineage.js PALETTE) · 교수·논문 지도(휠·드래그, 점 클릭 → 상세: 토픽 막대·학풍 지표 타일·지도논문 목록·교수 간 간선·학맥/학교·소속 링크) · 계보×토픽 히트맵(파랑 순차, 행 클릭 = 지도 강조) · 관계 효과 표(표준화, n.s. 표시) · CSV. 테스트 `tests/school-style.test.cjs`(허용 필드 목록·금지 문자열·참조 무결성·탭 링크). 미리보기는 `.claude/launch.json` `static`(python http.server 8765); `/theses/` 탭 줄은 다른 Worker 라 로컬에서 안 보인다. **아직 미커밋·미배포**.
- **학풍 지도의 영역 이름표·영역 고르기 (2026-12-26, 연구자 「교수 논문 지도있잖아 일정 군집이 어느 영역인지 표시할 수 있는 기능 추가해줄래?」)**: 「지도·표로 보기」 왼쪽 「표시」에 「영역 이름 보이기」(영역 수 6·10·16) — 교수(가상 교수 제외)·박사논문의 t-SNE 좌표를 k-평균(k-평균++, 씨앗 42 고정)으로 나누고, 영역마다 평균 토픽 비중이 지도 전체 평균보다 가장 크게 앞서는 주제의 낱말을 이름으로 단다(앞섬이 큰 영역부터 아직 안 쓴 주제를 골라 이름이 겹치지 않게, 겹치면 두 주제의 첫 낱말). 떨어진 점 15%를 뺀 볼록 껍질을 점선 테두리로, 이름표는 화면에서 늘 같은 크기(`--kr`). 이름표를 누르거나 위 「영역 고르기」(또는 Shift+끌기)로 네모를 그리면 아래 상세에 그 영역의 두드러진 주제(전체 평균의 몇 배)·계보·대학·박사논문 연대·교수(지도논문 많은 순 12명)·그 주제 비중이 큰 박사논문 8편을 보이고 지도에서 그 점들만 남긴다. 공개 JSON 의 좌표·토픽만 쓴다. 학맥·학풍 세 화면의 자산 판 번호를 `20261226a` 로 함께 올림(`tests/lineage-chapter.test.cjs` 가 한 판 번호를 요구). **배포(같은 날, 연구자 「Yes, push and deploy」)**: main f7b18925 → 임시 복사본 방법(OneDrive 체크아웃과 main 이 다른 추적 파일만 맞춤) → Version 50518b97, 자산 5개(학풍·학맥·학교 소속 화면); 라이브 school.js·css 는 main 과 줄바꿈만 다르고 영역 이름표가 그려짐.
- **학풍 지도의 영역 다시 설계 — 좌표 보정 · 층이 이어지는 지도 조각 · 확인한 이름 (2026-12-26, 연구자와 다시 설계; 브랜치 `claude/school-areas-redo-5d0d28` → main 2610ba09, 같은 날 배포 — 끝의 「배포」)**: 바로 위 k-평균 영역은 앞 세션의 여러 번 수정 끝에 연구자가 「다 없던 걸로」 해 그 브랜치(`feat/school-map-regions2`)는 쓰지 않고 다시 짰다. ① **지도 좌표 보정(연구자 결정 「보정해 다시 계산」)**: 예전 좌표는 박사논문 벡터에서 평균을 한 번만 빼서, 본문이 없어 제목만으로 벡터가 만들어진 논문 251편(인물·개념어 태그 없음)이 그것만으로 한데 뭉쳤다(지도에서 이웃 10개 중 같은 부류 67%, 임베딩 공간에서는 100%; 전체 비율 13%) — 「소년소설·로컬리티」 같은 가짜 영역의 원인. `export_school_style_current.py` 의 좌표 계산을 `map_coords()` 로 빼고 교수·본문 있는 논문·제목만 있는 논문의 평균을 따로 뺀다(같은 설정의 t-SNE; 고치기 전 함수는 공개 좌표를 차이 2e-5 로 재현했다). 보정 뒤 뭉침 26%, 지도교수 최근접 0.62%→0.48%(둘 다 우연 수준), 지도교수 순위 중앙값 155.5→136.5. **점 배치가 전체적으로 바뀐다.** ② **영역 = 지도 조각, 층이 이어짐(연구자 결정)**: 새 좌표에 Ward 계층 군집 → 6·10·16개에서 자른다(16개를 합치면 10개, 10개를 합치면 6개; 구성이 같은 영역은 층이 달라도 같은 이름). 시범에서 지도 조각은 임베딩 공간 Ward 묶음과 임베딩 실루엣이 같은 수준(0.025 대 0.031)이면서 지도 위 연속성은 0.94 대 0.65 — 임베딩 자체에 뚜렷한 덩어리가 없어 어느 쪽이든 의미 차이는 작고, 지도에 그리기는 지도 조각이 낫다. 공동지도 논문 10편은 id 로 한 번만 센다. 가상 교수(제자 평균 위치)는 넣지 않는다. ③ **이름 = 제목 + 본문 개념어 태그(`thesis-topics-public.json`, 1,205/1,438편)에서 그 영역에 두드러지는 낱말 둘, 연구자 확인(「시안대로 진행」)**: 제목 낱말만으로는 시 영역 근거가 약해(「○○ 시 연구」) 태그를 함께 쓴다. 규칙: 한 층 안에서 같은 낱말을 두 이름에 쓰지 않음, 갈래 낱말(소설·시)·글쓰기·작가 이름·한 글자·「+」·「여러 주제 섞임」 없음, 연구자가 뺀 낱말(욕망·타자·환상·풍자·중국) 없음. 이름은 `export_school_style_areas.py` 의 `NAMES` 표에 (이름, 박사논문 수)로 적어 두고, 다시 돌려 영역 구성이 바뀌면(박사논문 수가 다르면) 멈춘다 — **표본·벡터가 바뀌면 `--show` 로 영역을 보고 이름을 다시 확인받는다**. 가운데 한 영역(6개 「전쟁·현실」, 10·16개 「현실·실존」)은 희곡·비평·작가론이 섞여 있다(연구자 결정 「가장 나은 두 낱말로 이름」; 요약에 근거 비율을 그대로 보인다). 「1980년대·여성시」와 「여성문학·젠더」(16개)는 낱말은 다르나 뿌리 「여성」이 같다. 6개: 근대·번역 / 1930년대·1980년대 / 이미지·자연 / 식민지·젠더 / 전쟁·현실 / 주체·윤리. 10개: 근대·번역 / 1930년대·1980년대 / 언어·무의식 / 자연·서정 / 여성문학·젠더 / 식민지·조선 / 전쟁·서사 / 현실·실존 / 해방·민족 / 주체·윤리. 16개: 근대·번역 / 1930년대·모더니즘 / 1980년대·여성시 / 시론·이미지즘 / 언어·무의식 / 리듬·전통 / 자연·서정 / 여성문학·젠더 / 식민지·조선 / 만주·이주 / 서사·영화 / 전쟁·폭력 / 현실·실존 / 해방·민족 / 주체·윤리 / 분단·1960년대. **연구자의 연구경향 10갈래와 맞춘 이름(같은 날, 「겹치는 이름만 맞추기」)**: 연구자가 국문학 연구경향을 1 젠더 · 2 근대성/모더니즘/언어 · 3 문체(언술구조·리듬) · 4 주체·윤리·정신분석·트라우마·죽음 · 5 종교 · 6 서사·텍스트·정동 · 7 해방·정치·냉전(문화사) · 8 탈식민·조선·일본 · 9 자연·서정·이미지 · 10 영화·연극·드라마로 들었다. 갈래마다 낱말을 정해 10개 영역에서 세어 보니 1·4·8·9 는 한 영역에 뚜렷이 모이고(젠더 3.7배, 주체·윤리 1.8배, 식민지 4.7배, 자연 3.0배), 2·7 은 두세 영역에 걸치며, 3 문체·5 종교(30편)·6 서사·10 영화/연극은 영역이 따로 생기지 않는다(지도는 대상·시기로 갈리고 방법론으로는 갈리지 않음). 그래서 근거가 있는 곳만 그 말로 바꿨다: 자연·생태→자연·서정, 식민지·만주(10)·식민지·일제말기(16)→식민지·조선, 전쟁·매체→전쟁·서사, 매체·영화→서사·영화. 이어서 연구자가 고른 이름: 무의미시·참여시→언어·무의식(30%→20%), 리얼리즘·고향→현실·실존(14%→30%), 6개 층 전쟁·리얼리즘→전쟁·현실(14%→27%). 6·10개 층 「모더니즘·1980년대」는 연구자 「다른 네이밍 추천」 뒤 「1930년대·1980년대」(근거 26%→29%; 다른 후보 모더니즘·수용 25% · 모더니즘·전통 23% · 모더니즘·낭만 20% · 모더니즘·여성시 18%)로, 16개 층은 이미 둘로 나뉘어 그대로. 해방·민족은 한때 해방·냉전으로 바꿨으나 근거율이 22%→12%로 떨어져 연구자 결정으로 되돌렸다. ④ **자료**: `py -X utf8 export_school_style_areas.py --prelim <학풍_재계산_20261212/학풍_A기준_KCI만_v2>`(순서: current → profsim → 이 스크립트 → build_site_meta; 두 번 돌려도 바이트까지 같음)가 좌표·`projection_check`·`method.embedding` 을 고치고, 점마다 `area` = [6·10·16 층 영역 번호], `areas.levels[K][i]` = {name, parent, n_theses, n_professors, ev(이름 낱말마다 [낱말, 그 영역 비율, 전체와 견준 배수]), any, rep(이름 낱말이 든 논문, 영역 임베딩 평균에 가까운 순 8편), anchors(이름표 자리 후보)}를 싣는다. 벡터는 싣지 않는다. ⑤ **화면(`school.js`)**: k-평균을 없애고 `D.areas` 를 그린다. 「영역 이름 보이기」 기본 켬(10개). 이름 아래 「000편」. 이름표 놓기(`placeLabels`, 배율이 바뀔 때마다): 큰 영역부터, 이름표 전체가 제 영역 테두리(점 90% 볼록 껍질) 안이고 가운데가 다른 영역 테두리 밖이며 다른 이름표와 겹치지 않는 자리 — 한 줄+편수 → 두 줄로 쌓은 이름+편수 → 한 줄 → 두 줄 → 작은 글자 한 줄 → 작은 글자 두 줄 순으로 찾고, 없으면 숨긴다(안내 문구 `#regionNote`). 미리보기(1440×1000, 기본 배율 59%)에서 6·10·16개 × 배율 35~371% 를 실제 글자 상자로 검사해 겹침 0·테두리 밖 0; 숨김은 6개 0, 10개 59% 이상 0, 16개 59~100% 에서 「분단·1960년대」 하나(테두리가 82×108 이라 169% 부터 나옴). **이후 바꿈(같은 날 밤, 연구자 「16개 할 때 분단이랑 1960년대 글자가 안 보이네 확대하지 않아도 보이게」)**: 테두리 안 자리가 없으면 숨기던 것을, 마지막 단계(⑦~⑩)로 가운데는 제 테두리 안·귀퉁이는 다른 영역 테두리에 닿지 않는 조건에서 빈자리로 조금 나가도 놓게 했다 — 이제 6·10·16개 × 배율 35~371% 에서 숨는 이름이 없다(「분단·1960년대」는 기본 배율에서 두 줄로 지도 아래 끝에). 이름표끼리 겹침은 여전히 0. 판 번호 `?v=20261226lbl`(네 화면). **기본 화면 = 지도·영역 16개 (같은 날 밤, 연구자 「학풍 눌렀을 때 16개가 기본페이지로 보여야해」)**: `school.html` 을 그냥 열면 「지도·표로 보기」에 영역 16개로 시작한다(`regionK = 16`, 선택 상자 16 선택, HTML 에서 지도 보기가 처음부터 보이고 주제 보기는 숨김). 2026-11-22 의 「주제로 보기가 기본 + 마지막 보기를 localStorage `kc-school-view` 로 기억」은 없앴다 — 기억된 보기가 기본 화면을 덮지 않게. `?view=topic` 이나 `?topic=` 으로 들어오면 주제 보기. 판 번호 `?v=20261226def`. **지도 범례 숨김 (같은 날, 연구자 「교수·논문 지도 아래 정한모 계보·정한숙 계보 … 그 설명 다 숨겨줘」)**: 지도 위 범례(`#legend` — 계보 색·박사논문 점·간선 표시)에 `data-guide` 를 달아, 묶음의 「설명 펼치기」를 눌렀을 때만 보이게 했다. 색 기준이 「연구 분야 군집」일 때는 범례가 군집 고르기 단추라 늘 보인다(`renderLegend` 가 속성을 켜고 끈다). 판 번호 `?v=20261226leg`. **교수 이름은 점 위 층 (같은 날, 연구자 「노드 때문에 교수 이름이 가리지 않게」)**: 교수 점 옆 이름(지도논문 8편 이상·가상 교수)을 점 묶음 안에서 빼 모든 점 다음에 그리는 층(`nameG`, `.sc-pname`, 글자 굵게 + 흰 테두리)으로 옮겼다 — 뒤에 그린 점이 이름을 덮지 않는다. 흐림·큰 이름표 상태는 `paint()` 가 점과 같게 맞춘다. 영역 이름표는 여전히 그 위다. 판 번호 `?v=20261226nm`(다른 세션의 052a0c50 `20261226pair` 다음). **배포 (2026-12-26 밤, 연구자 「올리고 배포」 두 번)**: ① 16개 기본·작은 영역 이름·범례 숨김 = main 7b9a709a, Version b5352d7e ② 교수 이름 층 = main b295e0e7(다른 세션의 052a0c50 — 그쪽이 먼저 배포함 — 위), Version 8204d69b. 두 번 모두 배포 직전 main 을 다시 받아 사본 전체를 대조(불일치 0)하고, 바꾸지 않은 파일이 라이브와 같은지 따로 본 뒤 배포했다. 라이브: 학풍을 열면 지도·16개, 숨은 영역 이름 0, 범례 숨김, 교수 이름 119개가 점 위 층, 네 화면 `?v=20261226nm`, 비공개 경로 404. 점 설명·점 상세(「영역 「…」」 링크)·영역 요약이 같은 이름을 쓰고, 요약은 이름 근거 → 위·아래 층 영역 → 토픽 막대 → 계보·대학·연대·교수 → 이름 낱말이 든 박사논문 순. 「영역 고르기」 네모는 예전처럼 토픽으로 요약한다. 판 번호 `?v=20261226b`(세 화면). 테스트 75 통과(영역 층 이어짐·이름 낱말 중복 없음·금지 낱말·편수 = 서로 다른 논문 id 수·공동지도 논문 같은 자리). 하지 않은 것: 토픽 17번(집·소리·돈)의 이름 「풍자」 — 앞 세션에서 나온 말이나 「다 없던 걸로」에 함께 들어갔는지 분명하지 않아 넣지 않았다(토픽 이름은 2026-11-22 결정대로 비워 둠). **배포 (2026-12-26, 연구자 「올리고 배포」)**: main 2610ba09(직전 e3408b3c 에서 fast-forward) → OneDrive 체크아웃(HEAD 931f8191, 12-13 미커밋 작업 그대로)을 임시 폴더로 robocopy 한 뒤 main 과 다른 추적 파일 221개를 임시 인덱스(`GIT_INDEX_FILE`)로 `checkout origin/main` 해 맞추고(불일치 0) `docs/encoding_v6.md` 를 지워 배포(Version da91c652, 올라간 자산 7개). 배포 전 바뀌지 않은 자산 6개가 라이브와 같음을 확인. 라이브 확인: school.js·school.css·공개 자료 해시가 main 과 같고 세 화면이 `?v=20261226b` 를 부름, 라이브 지도 보기에서 영역 10개 이름이 모두 보이고 콘솔 오류 없음, `/persons.json` 은 main 판, `/.env`·`/CLAUDE.md`·`/build.py`·`/export_school_style_areas.py`·`/worker/*`·`/tests/*`·`/docs/encoding_v6.md`·`/wrangler.jsonc` 404. 임시 폴더는 지웠다. OneDrive 체크아웃에서는 이번에 바뀐 파일 9개만 `git checkout origin/main --` 로 main 과 같게 했다(HEAD 는 그대로). 되돌리기는 직전 버전(2026-12-26 de2ae6cf 이후 Version — 만든 사람 되살림 배포) 재배포.
- **학풍 지도에 학교 겹쳐 보기 · 학교별 주제 분포 표 (2026-12-26, 연구자 「학풍이니까 주제별로 학교의 군집도 겹쳐 보여줄 수 있으면 좋겠어」 → 시범을 보고 「이 방식으로 넣기」; main 805923b2, 같은 날 배포 — 끝의 「배포」)**: 학교 = **박사논문의 학위 대학**(교수의 재직 소속은 섞지 않는다 — 「학교·소속 탐색」 절의 학위 대학/재직 소속 구분). 새 자료 없이 공개 자료의 좌표·`uni`·`area` 만 쓴다(`school.js` 「학교 겹쳐 보기」 블록). ① 지도 왼쪽 「표시」의 「학교 겹쳐 보기」(박사논문 20편 이상 학교 19곳, 편수 순): 고르면 그 학교 박사논문 점이 진해지고(나머지는 흐리게) 「몰린 자리」를 빨간 선으로 긋는다 — 10단위 격자(100×100)에 점을 세어 가우스 흐림(σ 40단위) 한 그 학교 밀도가 지도 전체 박사논문 밀도의 1.8배 이상이고(`SCH_LIFT`) 학교 밀도 상위 70% 안(`SCH_MASS`)인 칸, 이어진 덩어리 가운데 그 학교 논문이 3편 이상(`SCH_MIN`)인 것만; 경계는 행진 사각형. 안내 줄(`#schoolNote`)에 지금 영역 수 기준 1.2배 넘게 두드러진 영역 셋. ② 지도 아래 새 절 「학교별 주제 분포」(`#schools`): 박사논문 20편 이상 학교 × 지금 고른 영역 수(6·10·16)의 영역, 칸 = 그 학교 박사논문 중 그 영역 비율 ÷ 지도 전체 비율(1보다 크면 짙게, 3배 이상 가장 짙게; 칸에 마우스를 올리면 편수). 학교 이름을 누르면 지도에 겹쳐 그리고, 영역 이름을 누르면 영역 요약. 안내문에 「같은 대학이라도 계보가 다르면 주제가 닮지 않았으므로(계보 밖 같은 대학끼리의 닮음은 거의 0) 학교의 쏠림은 그 학교 큰 계보의 쏠림일 수 있다」를 적었다 — 빼지 말 것. 시범(10개 영역): 경희대 해방·민족 2.5배, 충남대 자연·서정 2.3배, 동국대 식민지·조선·여성문학·젠더 2.3배, 중앙대 언어·무의식 2.3배, 연세대 근대·번역 2.2배, 이화여대 여성문학·젠더 2.1배; 고려대·서울대는 한쪽에 크게 쏠리지 않음(최대 1.5~1.7배). 20편 안팎 학교는 칸 하나가 몇 편이라 배수가 크게 튄다(성균관대 여성문학·젠더 7.7배 = 26편 중 몇 편). 판 번호 `?v=20261226c`(세 화면). 테스트 76 통과. **교수 이름을 누르면 지도에서 크게 (같은 날, 연구자 요청)**: 점 상세·영역 요약·닮은 교수 목록의 교수 이름을 누르면 `goProf()` 가 그 교수를 고르고 지도를 그 자리로 확대(최소 220%)한 뒤 지도가 보이게 내린다. 고른 교수에게는 사이트 강조색(`--accent` 주황 — 연구자 「주제랑 이름색이 겹쳐」 뒤 「KCRITIC의 전체적인 이미지랑 맞춰줘」; 영역 이름은 먹색) 고리(세 번 퍼지는 고리, 움직임 줄이기 설정이면 없음)와 큰 이름표(22px)·소속을 화면에서 늘 같은 크기로 붙이고(`focusG`), 점 옆 작은 이름은 감춘다. 지도에서 교수 점을 눌러도 같은 표시가 붙는다. 판 번호 `?v=20261226f`. **판 번호 정리**: 같은 날 다른 세션이 main 에 학맥 연표 화면(`lineage-timeline.html`)과 설명 문단 접기(`data-guide`, 판 번호 `20261226guide`)를 올려, 병합하면서 묶음 네 화면(lineage-timeline·lineage·school·academic-network)의 판 번호를 `?v=20261226sch` 하나로 맞췄다(테스트가 네 화면이 같은 값인지 본다). 새로 넣은 설명 문단도 `data-guide` 를 달았다. **배포 (2026-12-26 밤, 연구자 「올리고 배포」)**: 영역 이름 「1930년대·1980년대」·교수 이름 확대(주황)와 함께 main 805923b2(다른 세션의 학맥 연표·설명 접기 커밋과 병합)로 올리고 임시 사본에서 배포(Version 9b167256). **사고**: 그 사이 다른 세션이 72c36f49(연표 화면 맞춤, 805923b2 위)를 올리고 라이브에 배포해 두었는데, 제 배포가 한 단계 앞선 805923b2 판으로 연표 등 7개 파일을 덮었다(약 15분). 배포 직전 대조에서 lineage-timeline.js 가 라이브와 다르다고 나왔으나 배포를 같은 묶음으로 돌려 막지 못했다. main 을 다시 받아 사본 전체(추적 파일 10,743개)를 `git cat-file --batch` 로 main 과 대조해 맞추고(불일치 0) 다시 배포(Version 924d0bff). 라이브 확인: lineage-timeline.js·css·school.js·css·학풍 자료·kc.js·chapter-guide.css 가 main(72c36f49)과 같고 네 화면이 `?v=20261226fit`, 학풍 지도에서 영역 10개·학교 겹쳐 보기 정상, 비공개 경로 404. **배포 규칙으로 남긴다**: ① 배포 직전에 `git fetch` 로 main 이 움직였는지 다시 보고, 움직였으면 사본을 새 main 으로 맞춘다. ② 바뀌지 않은 파일이 라이브와 다르면(다른 세션이 먼저 배포한 것) 배포하지 말고 원인을 본다 — 대조와 배포를 한 명령으로 묶지 말 것. ③ 사본 대조는 바뀐 파일 목록만이 아니라 추적 파일 전체를 main 과 견준다(스크래치의 fullcmp.py 방식).
- **학풍 화면에 논문 표본의 보충 분석 (2026-12-27, 연구자 「사이트에 임베딩이나 수정된 내용도 반영해줘」 → 범위 「논문 수정 때 한 분석」; 브랜치 `feat/school-paper-checks`)**: 학풍 논문 심사 수정(2026-12-23) 때 만든 보충 분석 표를 학풍 화면 「관계별 주제 닮음의 크기」 아래 새 절 「논문 표본에서 따로 확인한 분석」(`#checksSec`)에 싣는다. 자료 `site/data/school-paper-checks-public.json` ← `py -X utf8 export_school_paper_checks.py <표 폴더> [--as-of]`(표 폴더 = OneDrive `KCI_현대문학_2000-2026/참고문헌_구축/논문초안_20261101/심사수정_20261223/표`, `_작업도구/` 의 school_analysis·embed_analysis·ddmkl_checks 산출 CSV; 두 번 돌려도 같음). 세 묶음 14개 표: ① 대학을 따로 떼어 본 분석(권역별 닮음 · 계보 안 교수의 같은 대학/다른 대학 · 박사논문 20편 이상 20개 대학 · 대학 안 계보 구성 · 주제로 학위 대학 알아맞히기) ② 유사도 측정을 따로 살핀 분석(유사도 차이의 출처 · 지도교수 알아맞히기 · 계산 방법 사이의 상관 · 관계별 분포 · 지도교수별 분포의 분위수 · 학위 연도·논문 수별) ③ 김병준·천정환(2020) 서지와 견준 분석(대학 분포 · 두 연구자가 붙인 분류가 같은 비율 · 제목의 문인별 집중). **표본은 투고 논문의 것(2026-11-22 학맥, 박사논문 1,434편 × 교수 298명)이라 위쪽 지도·관계 효과 표(12-12 표본)와 수치가 다르다 — 화면 머리에 그렇게 밝혔으니 빼지 말 것.** 싣는 것은 집계값뿐: 논문·교수 한 건씩의 값, 벡터, 초록, 저자 식별자 없음. 지도교수별 값은 분위수 다섯 줄만(익명 줄 단위 표도 싣지 않음). 교수 이름은 학맥에 이미 공개된 계보 뿌리·지도교수 이름만 편수와 함께. 대학별 표에는 「순위로 읽지 말 것」 안내를 둔다. 요약 문장의 수치는 스크립트가 표에서 확인한다(assert) — 표가 바뀌어 어긋나면 멈춘다. 화면(`school.js` `renderChecks`)은 자료가 정해 온 열의 꼴(text·int·sim·pct·share·x·num·num1·corr)대로 그리기만 하고, 자료를 못 받으면 절을 감춘 채 둔다. 표는 묶음마다 첫 표만 펼쳐 두고 나머지는 「표 보기」. 이 사이트 전역의 `overflow-wrap: anywhere` 때문에 좁은 화면에서 한글이 글자 단위로 끊기므로 이 표의 머리·글자 칸에는 `word-break: keep-all; overflow-wrap: normal`. 자료 목록은 학풍 묶음(`school-style`)의 파일로 올렸다(`build_site_meta.py` 규모 「논문 표본 분석 표」). 판 번호 `?v=20261227chk`(묶음 네 화면). 테스트 `tests/school-paper-checks.test.cjs`(전체 82 통과). 김병준(2025, 『상허학보』 74)의 2000~2024년 후속 분석은 이 표들에 쓰지 않았다(자료를 받지 않음). **배포 (2026-12-27 새벽)**: main 63543686(cc2efe70 위) → OneDrive 체크아웃(HEAD 931f8191, main 보다 256개 파일 뒤처짐)을 로컬 임시 폴더로 복사해 main 의 추적 파일 10,748개와 같게 맞추고(줄바꿈 무시 불일치 0, 다른 작업의 새 파일 8개 삭제, 옛 원문 백업 폴더 삭제), OneDrive 와 달랐던 256개 가운데 라이브와 줄바꿈만 다른 12개는 라이브 바이트로 맞춘 뒤 `npx wrangler deploy` — 올라간 자산 10개(묶음 네 화면·data.html·school.js·school.css·datasets.json·void.ttl·school-paper-checks-public.json), Version 44ce0c52. 배포 전: 바꾸지 않은 자산 표본 35개 + 달랐던 파일 198개가 라이브와 바이트 일치. 배포 뒤: 다섯 자산 해시 일치, 네 화면 판 번호 `20261227chk`, 라이브 학풍 화면에 세 묶음 14개 표·콘솔 오류 없음, `/.env`·`/CLAUDE.md`·`/build.py`·`/export_school_paper_checks.py`·`/essays/…xml`·`/worker/private/…`·`/tests/…`·`/wrangler.jsonc` 404, RDF·graph.ttl·sitemap 200. 임시 폴더는 지웠다. OneDrive 체크아웃은 건드리지 않았다. 임시 사본을 main 과 맞출 때는 파일마다 `git show` 를 부르지 말고 `git archive origin/main` 을 한 번 받아 견줄 것(1만 파일에 7초 대 10분 이상).
- **맞춤 임베딩 추천 목록 · 「주로 다룬 작가」 태그 합쳐 배포 (2026-12-27 새벽, 연구자 「사이트에 임베딩이나 수정된 내용도 반영해줘」 → 범위 네 가지 모두)**: 두 세션이 준비한 브랜치 `claude/custom-embedding-440253`(추천 이웃 목록의 여덟 방향을 bge-m3 미세조정 모델로 다시 계산 — 자세한 것은 그 브랜치가 더한 추천 절 기록과 `recommend/README.md`)와 `feat/thesis-writer-tags-20261227`(`site/data/thesis-writers-public.json`, 학술연구 글 카드·인물 탭의 「주로 다룬 작가(검수 전)」 — 그 브랜치가 더한 기록 참조)를 main 572630f8 위에 차례로 합쳤다(충돌 없음, `build_site_meta.py --check` 바뀔 것 없음, 테스트 88 통과) → main c7959df0. 합친 뒤 따로 확인한 것: 두 공개 자료에 로컬 경로·가중치 파일 이름·본문 없음, 작가 태그 논문 id 1,610개가 모두 `research-public.json` 에 있음, 추천 번호표 박사논문 2,326편 = 공개 서지, 글·박사논문 상세의 「함께 읽을」 목록이 로컬 미리보기에서 정상. **배포**: 위와 같은 임시 사본 방식 → 올라간 자산 200개(추천 자료 195 + thesis-browse.js · thesis-writers-public.json · datasets.json · void.ttl · data.html), Version 499318e9. 배포 뒤: 표본 12개 해시 일치, 라이브 학술연구 인물 탭의 인물 구분 「주로 다룬 작가(검수 전)」 530개 항목, 박사논문 상세의 추천 목록 표시, 비공개 경로(`/recommend/…`·`/export_thesis_writers.py`·`/tests/…` 포함) 404. `/thesis-browse.js` 는 `/theses/` 화면이 판 번호 없이 부르고 캐시가 `max-age=600, stale-while-revalidate` 라, 전에 들른 브라우저는 한 번은 옛 스크립트로 뜬 뒤 다음 방문에 바뀐다. 두 세션은 상위 세션의 전언만으로는 올리지 않고 준비까지만 했고, 올리기·배포는 연구자에게 직접 지시받은 상위 세션이 했다.
- **학풍 탭 정리 — 「주제로 보기」가 기본 (2026-11-22, 연구자 「더 깔끔하게… 토픽을 선택할 수 있게… 기존 건 선택으로 남기고」; 브랜치 `claude/school-tab-topic-select-71e6aa` → 같은 날 연구자 지시 「main 에 올리기」「함께 배포」로 main `362499e8` push + OneDrive 체크아웃 fast-forward 뒤 `npx wrangler deploy`, Version 4c792358, 올라간 자산 18개; 라이브 school.js·school.css·school-style-public.json·datasets.json 해시 일치, `/.env`·`/CLAUDE.md`·`*.py`·`/worker/*`·`/tests/*` 404)**: 보기가 둘이다. ① **주제로 보기**(기본): 왼쪽 주제 목록(되풀이되는 주제 5 / 그 밖의 주제 15 — 평균 비중 3% 미만 7개는 「작은 주제 더 보기」로 접음; 좁은 화면은 `<select>`) → 오른쪽에 그 주제의 낱말 10개, 수치 타일 3개, 「이 주제를 많이 다루는 계보」 막대(토픽이 붙은 논문 10편 이상인 계보 중 상위 10, 세로선 = 전체 평균, 누르면 아래 목록을 그 계보로 좁힘), 박사논문 목록(그 주제 비중 10% 이상, 큰 순, 20편씩 더 보기, 제목 = RISS). **교수 개인을 주제별로 줄 세운 목록은 두지 않는다**(연구자 결정 「계보와 박사논문만」 — 논문 줄의 지도교수 이름은 그대로). ② **지도·표로 보기**: 11-02 화면 그대로(지도·상세·계보별 주제 분포·관계 효과 표). 「지도에서 이 주제 보기」는 지도 보기로 넘어가 그 주제가 가장 큰 교수·논문만 진하게 한다(`topicFocus`). 보기는 `?view=topic|map` 과 localStorage `kc-school-view` 로 기억하고, `?topic=<번호>` 로 주제를 가리킨다. `?prof=`·`?root=` 로 들어오면(학맥 상세의 링크) 지도 보기가 열린다. **토픽은 정식 20개 모형으로 바꿨다**(연구자 결정 「새 20개로」; 지도 보기의 색 묶음·히트맵도 20개 기준): `export_school_style.py` 다음에 `수집도구\export_school_style_k20.py --base <KCI_현대문학_2000-2026> --repo <체크아웃>` 을 돌린다(정식_조각20 의 대표 실행에서 교수·논문 상위 5개 토픽, 계보 평균 20개, 토픽별 되풀이 횟수, 효과 표의 `lda20` 행을 옮김; t-SNE 는 다시 돌리지 않아 좌표·잔차·순위는 그대로; 두 번 돌려도 같음). 토픽이 붙는 표본은 교수 295/324명·논문 1,115/1,334편(분야 거름) — 김인환 계보는 35편 중 5편만 붙어 계보 막대·히트맵(10편 이상)에서 빠진다. `lineages[].n_theses` 는 이제 표본 안 전체 논문 수이고(전에는 토픽이 붙은 수였다) 토픽이 붙은 수는 `n_topic`. **토픽에 이름을 붙이지 않는다**(연구자 결정 「낱말만」): 화면은 `t2` 같은 번호 대신 상위 낱말 셋을 쓰고, 데이터의 `topics[].name` 은 null 로 비워 둔 자리다 — 연구자가 이름을 정하면 내보내기 스크립트에서 채운다. **「근대·타자·개인·담론」(t0)은 `review` 표시가 있어 화면이 「검토 중」과 안내문을 붙인다** — 다른 방식의 모형에서 나오지 않는 토픽이라 주제로 단정하지 않는다(연구자 검토 결과가 나오면 스크립트의 `REVIEW` 를 고친다). 효과 표의 「토픽 20개」 열은 토픽 표본(295명·1,115편)에서 계산한 값이라 다른 열과 표본이 다르다고 화면에 적었고, 옛 열은 「토픽 50개(옛 모형)」으로 남겼다. 주제 화면의 막대는 크기만 나타내므로 한 가지 색(`--sc-bar` #2a78d6)만 쓴다. `datasets.json` 의 학풍 `processing` 문구도 20개로 고쳤다(`build_site_meta.py --check` 바뀔 파일 없음). **지도 보기의 색 기준 기본값은 계보**(연구자 결정 2026-11-22 「지도색 기준 계보로」, 같은 날 「올리고 배포」로 main `af2920d0` push + 배포 Version 0c3524ef, 올라간 자산 4개 = school.html·school.js·data.html·datasets.json; 라이브 해시 일치 — HTML 은 Cloudflare 가 끝에 덧붙이는 스크립트 한 줄만 다름 — 20개 모형에서는 주제 색이 지도 위에서 덜 뭉치고 가장 큰 색 묶음이 검토 중 토픽이라서; 「색 기준」에서 주제·대학으로 바꿀 수 있다). 계보 이름은 `rootName()` 으로 찾는다 — 뿌리 교수가 교수 목록에 없는 계보(전광용)가 범례에 id 로 찍히던 것을 고쳤다. 테스트 `tests/school-style.test.cjs`(허용 필드·토픽 20개 정합·이름 비움·검토 표시·보기 전환·번호 미표시·색 기본값) — **실행은 `node --test tests/*.test.cjs`**(Node 24 는 `node --test tests/` 를 폴더로 받지 않는다).
- **학풍 지도의 가중치 보기 (2026-12-12, 연구자 「학풍 보면 주제별로 군집 네트워크를 그렸잖아? 거기 가중치 부여해서 볼 수도 있나」→「주제 비중·닮음 넣기」; 같은 날 「올리고 배포」 — 끝의 「배포」)**: 지도 보기 왼쪽에 「가중치」 칸을 더했다. 새 자료는 없고 `school-style-public.json` 에 이미 있는 값만 쓴다. ① **교수 점 크기**(`sizeBy`): 표본 안 지도논문 수(기본, 예전과 같음) / KCI 논문 수 / 제자 논문과의 닮음(`resid.advisees`, 0.07 이상이면 가장 큼; 값이 없는 교수는 가장 작게). ② **주제 비중으로 보기**(`topicWeight` 선택 → `topicFocus`, 주소 `?tw=<토픽 번호>`): 고른 주제의 비중만큼 점이 크고 진하다(`topicW()` — 비중 50% 이상이면 가장 진하게; 논문 반지름 1.8~6, 진하기 0.1~1). 점마다 상위 5개 토픽만 실려 있어 그 밖의 비중은 0 으로 보이고 토픽이 붙지 않은 점(논문 219·교수 29)은 흐리다 — 화면 안내문에 적었다. 「비중만큼 크고 진하게」를 끄면 예전의 「그 주제가 가장 큰 점만 진하게」(11-22 동작)로 돌아간다. 주제 보기의 「지도에서 이 주제 보기」도 이제 비중 보기로 열린다. 검토 중 토픽(t0)은 선택 목록과 안내문에 「검토 중」이 붙는다. ③ **지도교수→논문 선 굵기 = 닮음 순위**(`lineWeight`, 기본 켬): 그 논문과 닮은 순서로 교수 전체를 줄 세웠을 때 지도교수 묶음의 순위(`rank_all`)를 `lineW() = 1 − log(순위)/log(교수 수)` 로 바꿔 굵기·진하기에 쓴다(1위 = 1, 꼴찌 = 0). 원 코사인(`sim_advisor`)을 쓰지 않은 까닭: 묶음이 '일반적'인 교수는 누구와도 가깝게 나온다. ④ **지도교수→논문 선 모두 보이기**(`allLines`, 기본 끔): 선택이 없을 때 1,334개 선을 모두 그린다(계보·검색·주제 거르기를 따르고, 주제 비중 보기와 함께 쓰면 논문의 주제 비중을 곱한다). **교수 사이의 지도 간선 178건에는 가중치가 없다**(자료에 값이 없음 — 화면에 그렇게 적었다). 교수–교수 잔차 유사도 연결망은 새 내보내기가 필요해 하지 않았다. `schoolState()` 에 `sizeBy`·`topicGrade`·`lineWeight`·`allLines`·`lines`. 묶음 세 화면의 판 번호를 `?v=20261212a` 로 함께 올렸다. 테스트 `tests/school-style.test.cjs` 에 가중치 검사 추가(61 통과). 미리보기 확인: 유성호 지도논문 41편 선 굵기 0.58~1.94, `?tw=13` 로 열면 지도 보기 + 비중 보기, 콘솔 오류 없음. **배포 (2026-12-12, 연구자 「올리고 배포」)**: main 62d55d78(직전 8f9d276d 에서 이 커밋 하나) → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 707cec80, 올라간 자산 5개 = school.js·school.css·school.html·lineage.html·academic-network.html; Worker 코드는 그대로). 라이브 확인: school.js·school.css 해시 일치, 세 화면이 `?v=20261212a` 를 부름, 라이브 `school.html?tw=13` 이 지도 보기 + 비중 보기로 열리고(논문 점 반지름 1.8~6) 「선 모두 보이기」에 1,334개 선, 콘솔 오류 없음; `/.env`·`/CLAUDE.md`·`/build.py`·`/worker/index.js`·`/worker/private/…`·`/tests/…`·`/wrangler.jsonc` 404. 되돌리기는 직전 버전(2026-12-06 41d32047) 재배포.
- **교수 사이 유사도 (2026-12-12, 연구자 「교수 사이 유사도도 만들자」; 같은 날 군집과 함께 배포 — 다음 항목 끝의 「배포」)**: `py -X utf8 export_school_style_profsim.py --prelim <KCI_현대문학_2000-2026/참고문헌_구축/학풍_A기준_KCI만_전체> --as-of YYYY-MM-DD`(저장소 뿌리, numpy; **`export_school_style.py` → `export_school_style_k20.py` → 이 스크립트 순서**, 두 번 돌려도 같음; `--dry` 는 점검 수치만)가 `vectors.npz` 의 교수 KCI 묶음 벡터(324명)끼리 코사인을 구해 **두 교수 각각의 평균을 뺀 이원 잔차를 표준편차로 나눈 값(z)** 을 만들고, 공개 파일에 `professors[].near`(닮은 교수 8명과 z) · `edges[].w`(교수→교수 지도 간선 두 끝의 z — 둘 다 KCI 묶음이 있는 112건만; 가상 교수가 낀 66건은 값 없음) · `prof_sim`(방법·표준편차·점검 수치)을 덧붙인다. 코사인 원값을 쓰지 않는 까닭은 논문×교수 분석과 같다(묶음이 일반적인 교수는 누구와도 가깝다). 벡터·원 코사인·논문 목록은 싣지 않는다. **점검**: 지도 관계인 교수 쌍 평균 +0.96 · 동문 +0.97 · 같은 계보의 그 밖 +0.07 · 계보 밖 같은 대학 +0.04 · 그 밖 −0.01(쌍 52,326) — 논문의 결론(지도교수 ≈ 동문, 대학 효과 0)과 같은 모양이다. 가장 닮은 교수가 같은 계보인 비율 7.1%(우연 3.0%). 화면(`school.js`): 「가중치」 칸에 「교수 간 지도 간선 굵기 = 두 교수의 닮음」(`edgeWeight`, 기본 켬)·「닮은 교수끼리 잇기 (점선)」(`simLinks`, 기본 끔 — 서로 상위 3명 안에 들고 z ≥ 2 인 146쌍), 교수를 누르면 닮은 교수 8명으로 점선이 그어지고 상세에 「연구 주제가 닮은 교수 8명」 목록(z·소속·계보·관계 꼬리표 지도교수/제자/동문/같은 계보/같은 대학; 이름을 누르면 그 교수로), 지도 간선 줄에 「닮음 n」, 교수 CSV 에 `similar_professors` 열, 지도 아래 안내문에 점검 수치(`#simNote`). 2026-11-22 의 「교수 개인을 주제별로 줄 세운 목록은 두지 않는다」는 그대로다 — 이것은 한 교수의 이웃이지 주제별 순위가 아니다. `datasets.json` 학풍 묶음의 설명·한계에 한 줄씩 더하고 `build_site_meta.py` 재실행. 판 번호 `?v=20261212b`. 테스트 62 통과. 한계: 논문이 적은 교수는 값이 출렁인다(묶음 크기 보정 없음) · 2000년 이전 세대(가상 교수 32명)는 빠져 있다 · 지도 위 거리(t-SNE)와 닮음이 어긋나는 쌍은 긴 점선으로 보인다. **교수 벡터나 표본이 바뀌면 이 스크립트를 다시 돌린다.**
- **연구 분야 군집 (2026-12-12, 연구자 「클러스터링이 가능해?」→「군집 색 넣기」; 같은 날 「올리고 배포」 — 끝의 「배포」)**: 같은 스크립트 `export_school_style_profsim.py`(이제 networkx·sklearn 도 필요)가 닮은 교수끼리 이은 연결망(교수마다 z 가 큰 12명, z > 0)에서 Louvain 으로 군집을 찾는다 — 난수를 바꿔 20번 돌려 다른 실행과 가장 닮은 실행을 대표로 삼는다(`prof_sim.cluster.stability` = 다른 실행과의 ARI 평균). 결과: **6개 군집**(교수 101·83·49·45·26·20명), 모듈성 0.587, 안정성 0.949. 이웃 수를 5·8명으로 줄이면 9·7개가 되고 안정성은 0.78·0.79 로 떨어져 12명을 골랐다(벡터를 바로 나누는 k-means 는 실루엣 0.09 안팎으로 구조 없는 자료 0.06 보다 조금 나은 정도). **군집은 계보가 아니라 연구 분야를 따라 갈린다**: 주된 토픽과의 겹침(NMI) 0.36(우연 0.08), 계보와의 겹침 0.40(우연 0.32); 군집을 가르는 주제는 시인·화자·이미지 / 일본·조선·조선인·민족·민중 / 텍스트·서사·언어 / 근대·타자·개인·여성·가족 / 집·마을·아동·동화 / 연극·영화. 한 계보는 여러 군집에 흩어진다(정한모 47명 = 24·15·2·4·0·2; 최동호 14명은 모두 첫 군집). 논문의 결론(큰 틀은 분야, 계보는 그 안의 쏠림)과 어긋나지 않으며 **군집을 「학풍의 단위」로 쓰지 말 것**. 박사논문은 논문×교수 잔차 유사도의 군집별 평균(군집마다 표준화)이 가장 큰 군집에 둔다 — 지도교수와 같은 군집 40.5%(우연 18.9%). 공개 파일: `professors[].cluster`(KCI 묶음 있는 324명만)·`theses[].cluster`·`clusters[]`(`i`·`n`·`n_theses`·`topics` = 군집 평균 비중이 전체 평균보다 큰 순 셋 [토픽, 비중, 차]·`lineages` = 계보별 교수 수 다섯까지; **교수 이름은 싣지 않는다**). 화면: 「색 기준」에 「연구 분야 군집」(기본은 여전히 계보), 범례의 군집을 누르면 그 군집만 남고(`clusterFocus`), 군집은 이름 없이 「군집 n · 낱말」로 적는다(첫 주제가 검토 중 토픽이면 「검토 중」); 지도 아래 새 절 「연구 분야 군집과 계보」(계보 × 군집 교수 수 표 — 교수 5명 이상인 계보 + 「작은 계보」 + 「계보 없음」 + 「모두」, 군집 머리를 누르면 지도에서 그 군집만, 계보 이름을 누르면 계보 강조; 점검 수치는 `#clusterNote`); 상세·툴팁·교수 CSV 에 군집. 판 번호 `?v=20261212c`. 테스트 63 통과. 한계: 군집 수는 설정에 따라 달라지는 선택이다 · 다섯째 군집(집·마을·아동·동화·영웅)은 아동문학·고전 쪽 교수가 모인 것으로 보이나 확인하지 않았다 · 가상 교수 32명은 군집이 없다. **배포 (2026-12-12, 연구자 「올리고 배포」)**: 그 사이 main 이 AI 검색 쪽 커밋 6개(`c4252109`~`eac154e3`, 이미 라이브 — 배포 전 라이브 search.js 가 main 과 같음을 확인)로 앞서 있어 브랜치에 병합(충돌 없음, `build_site_meta.py --check` 바뀔 것 없음, 테스트 70 통과)한 뒤 main f806a535 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 15096fc3, 자산 9개). **배포 뒤 라이브에서 군집·유사도가 안 보였다** — 그 브라우저가 낮에 받은 `school-style-public.json` 을 캐시에서 다시 썼기 때문이다(`_headers` 의 `/site/data/*` 10분 + 일주일 stale-while-revalidate; 새 화면 + 옛 자료). 화면은 깨지지 않았지만(군집 자료가 없으면 색 기준에서 그 선택지를 뺀다) 새 기능이 한 번은 통째로 안 보인다. 고친 것: `school.js` 가 자료를 제 판 번호로 받는다(`document.currentScript` 의 `?v=` → `/site/data/school-style-public.json?v=…`, 연구 동향 띠와 같은 방식), 판 번호 `?v=20261212d`, main 37323a9e, Version 02b0287a(자산 4개). **`school-style-public.json` 을 다시 만들어 배포할 때는 묶음 세 화면의 `?v=` 를 함께 올린다.** 라이브 확인(옛 자료가 캐시에 있던 같은 브라우저): 자료를 `?v=20261212d` 로 받고 군집 6개·범례·계보 대조표 10줄·서로 닮은 146쌍·교수를 누르면 닮은 교수 8명과 점선 8개·닮음이 붙은 지도 간선 112건; school.js·school.css·공개 자료·datasets.json 해시 일치(Version 15096fc3 때); `/.env`·`/CLAUDE.md`·`/build.py`·`/export_school_style_profsim.py`·`/worker/index.js`·`/worker/ai.mjs`·`/worker/private/…`·`/tests/…`·`/wrangler.jsonc` 404. 되돌리기는 이 배포 직전 버전(AI 검색 세션의 배포 — 번호는 그 세션 기록) 재배포.
- **연결선 점검 · 계보 사이의 닮음 (2026-12-12 저녁, 연구자 「계보 단위 연결망 만들자 근데 연결선이 이상하니까 점검해봐」; 같은 날 「올리고 배포」 — 끝의 「배포」)**: **점검에서 찾은 것 넷과 고친 것** — ① 확대하면 선이 배율만큼 굵어졌다(「지도에서 찾기」는 220%로 확대한다) → 선 굵기를 화면 픽셀 기준으로(`school.css` `.sc-edge, .sc-advisee, .sc-sim { vector-effect: non-scaling-stroke }`), 닮은 교수 선은 굵은 점선에서 가는 점선으로, 점과 이름표는 100% 넘게 확대할 때 배율보다 천천히 커지게(`--ks = max(1, k)^-0.7`). ② **유사도 계산식이 변두리 교수끼리의 값을 부풀렸다**: 오전에 쓴 이원 잔차(코사인 − 두 교수 각각의 평균)는 누구와도 먼 교수 둘에게 평균을 두 번 돌려준다 — 닮은 교수 8명 자리의 25%를 평균 유사도 하위 15% 교수가 차지했고 최대 z 가 10.8 이었다. **평균 벡터를 뺀 뒤의 코사인을 표준화한 값**으로 바꿨다(그 비율 13%, 최대 4.6, 지도 관계 쌍 +1.07·동문 +1.21 로 점검 수치도 더 높다; 계보 밖 같은 대학 −0.01). 논문×교수 분석의 이원 잔차(논문의 방법)는 그대로다 — 박사논문의 군집 배정에만 쓴다. ③ **학풍 표본에 지금 학맥에 없는 교수 27명이 남아 있다**(표본은 2026-10-29 학맥 기준; 그 뒤 「현대문학만」 결정 등으로 빠진 서상규·한영균·전은주·조동일·송효섭·조혜란 등 국어학·국어교육·고전 쪽) — 가장 굵은 선 15개 가운데 10개가 이들끼리였다. 지도의 점은 그대로 두고 **닮음·군집 계산에서만 뺐다**(대상 297명; `site/data/genealogy-library.json` 에 id 가 있는 교수만, `prof_sim.excluded`). 상세에 「지금 학맥 자료에 없어 계산하지 않았다」고 적는다. 표본 자체를 지금 학맥에 맞춰 다시 계산하는 일은 여전히 연구자 결정 대기(논문 수치와 달라진다). ④ **같은 사람이 두 노드로 들어가 있다**: 이화진(서울대/경국대 — 묶음이 똑같다, 원 코사인 1.000)·김윤정(두 노드, 0.985) → 같은 이름이고 원 코사인 0.95 이상이면 서로의 이웃에서 뺀다(`same_person_pairs` 2). 노드를 합칠지는 학맥 쪽 결정 대기(2026-10-29 「동명 교수 노드 3쌍」)이고, 이 값은 같은 사람이라는 근거가 된다. 지도에서 멀리 떨어진 채 이어지는 쌍(t-SNE 가 떼어 놓은 닮은 교수)은 남아 있다. 바뀐 결과: 군집은 여전히 6개(91·77·48·32·30·19명, 안정성 0.837, 주토픽 겹침 0.32 대 우연 0.09, 계보 겹침 0.40 대 0.32) — 국어학·고전 쪽이 빠지면서 다섯째 군집이 「근대·전통·번역 / 시인·화자 / 행·연·반복」으로 바뀌었다; 닮음이 붙은 지도 간선 109건; 서로 상위 3명 쌍 186. **계보 사이의 닮음**(`lineage_net`, 같은 스크립트): 박사논문 벡터에서 평균 벡터를 뺀 뒤의 코사인을 논문 쌍 전체에서 표준화하고, 두 계보의 논문 쌍 평균을 그 계보 사이의 값으로 삼는다(단위 = 논문 쌍 닮음의 표준편차). 박사논문 15편 이상인 계보 20개. `nodes[]`(`root`·`n_theses`·`n_advisors`·`within` = 같은 계보에서 지도교수가 다른 논문 쌍 평균, 지도교수가 한 명이면 null·`x`·`y`) · `matrix`(대칭, 대각선 null) · `check`. 점검: 같은 지도교수의 논문끼리 +0.50 · 같은 계보·다른 지도교수 +0.06 · 다른 계보 −0.01, 지도교수 단위로 계보를 500번 섞었을 때 이만한 차이가 날 비율 0.004. 자리는 고전 MDS(거리 = 가장 큰 닮음 − 닮음) 뒤 겹치는 점을 밀어낸 것. 화면: 지도 아래 새 절 「계보 사이의 닮음」(SVG 연결망; 점 크기 = 박사논문 수, 색 = 지도의 계보 색, 선 = 가장 닮은 20쌍/40쌍/평균보다 닮은 쌍 모두; 계보를 누르면 그 계보의 양수 연결이 모두 보이고 아래에 가장 닮은·먼 계보가 적히며 위 지도도 그 계보로 좁혀진다). 읽히는 것: 계보가 시 쪽(최동호·최원규·이형권·유성호·박주택·정명교)과 소설 쪽(전광용·서경석·송기섭·송현호·김현숙·우찬제)으로 갈리고 정한모는 가운데다. **가장 닮은 쌍 최원규—이형권(+0.81)·송기섭—서경석(+0.56)은 지도교수가 한 명씩인 계보라 사실상 교수 두 사람의 주제 닮음이다** — 숨은 사제 관계일 수도 있으나 확인하지 않았다(화면에 「닮았다고 사제 관계인 것은 아니다」). 판 번호 `?v=20261212e`. 테스트 71 통과. **배포 (2026-12-12 밤, 연구자 「올리고 배포」)**: main 이 AI 검색 쪽 커밋(`dbd95bfa`·`1c400057`, 이미 라이브 — 배포 전 라이브 search.js 가 main 과 같음을 확인)으로 앞서 있어 병합(충돌 없음, `build_site_meta.py --check` 바뀔 것 없음, 테스트 71 통과)한 뒤 main 67cef0a6 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version cba6cf24, 자산 9개). 라이브 확인: school.js·school.css·공개 자료(`?v=20261212e`)·datasets.json 해시 일치, 세 화면이 `?v=20261212e` 를 부름, 계보 연결망 점 20·선 20(최동호 계보를 누르면 연결 7개와 설명, 위 지도도 그 계보로), 군집 6개, 서로 닮은 186쌍, 선에 `vector-effect: non-scaling-stroke` 적용, 콘솔 오류 없음; `/.env`·`/CLAUDE.md`·`/build.py`·`/export_school_style_profsim.py`·`/worker/index.js`·`/worker/ai.mjs`·`/worker/private/…`·`/tests/…`·`/wrangler.jsonc` 404. 되돌리기는 직전 버전(AI 검색 세션의 82fd4f0e) 재배포. **같은 날 두 세션이 번갈아 main 에 올리고 배포했다 — 올리기 전에 `git fetch` 로 main 을 다시 보고 병합한 뒤, 라이브가 main 과 같은지(다른 세션의 배포가 끝났는지) 확인하고 배포할 것.**
- **학풍 표본을 지금 학맥에 맞춰 다시 계산 (2026-12-12 밤, 연구자 「학풍 표본을 지금 학맥에 맞춰 다시 계산」; 2차와 함께 배포 — 다음 항목 끝의 「배포」)**: 사이트의 학풍 자료를 학맥 2026-11-29 판(교수 834명·간선 2,136건)에 맞춰 다시 만들었다. **표본: 교수 324 → 507명(남음 296 · 새로 211 · 빠짐 28 = 학맥에 없는 27 + 묶음이 5편 아래로 준 이동순), 박사논문 1,334 → 1,428편(겹침 1,282), KCI 논문 6,435 → 10,152편, 교수→교수 지도 간선 178 → 413건(두 끝 모두 묶음 252), 계보 27 → 31개, 가상 교수 32 → 56명.** 새로 든 교수 211명 가운데 210명은 지도 간선 없이 제자로만 있는 교수(11-29 전수 조사로 교수가 된 학위자)다 — 비교 대상 교수가 늘어 동문·3촌 쌍이 두 배가 됐다. 계보도 바뀌었다(최동호는 이제 정한숙 계보: 정한모 245편 · 정한숙 150 · 전광용 124 · 최원규 57 …). **결과(bge-m3, 표준화 효과)**: 지도교수 +0.91(t 14.5) · 동문 +0.60(t 13.5, 쌍 4,893) · 3촌 +0.35(t 7.7) · 조부모 +0.54(t 2.6, Holm 0.030, 쌍 184) · 같은 계보 기타 −0.04(t −2.7, Holm 0.027) · 계보 밖 같은 대학 −0.00(t −0.1). 예전 표본(+0.89·+0.56·+0.42·+0.52·−0.01·+0.02)과 같은 결론이다. 확정 간선만 써도 같다(교수→교수 간선 608건 중 597건이 확정이라 「판정 상태에 민감」은 이제 뜻이 없다). 토픽 20개 표현: 지도교수 +0.78 · 동문 +0.59 · 3촌 +0.43 · 조부모 +0.27(비유의). 같은 대학 교수 가운데 지도교수 묶음이 1위인 논문 36.0%(우연 13.7%; 예전 40.3% 대 16.9%). 교수 사이 닮음: 지도 관계 +1.04 · 동문 +0.99 · 계보 밖 같은 대학 +0.06; 군집 6개(152·116·101·66·42·30명, 안정성 0.92); 계보 사이 닮음 21개 계보(같은 지도교수 +0.51 · 같은 계보·다른 지도교수 +0.04 · 다른 계보 −0.01, p 0.010); 같은 사람이 두 노드로 든 쌍 6. **점검에서 찾은 것 — OneDrive 의 옛 판 덮어쓰기**: `참고문헌_구축/저자ID/author_ids.csv`·`저자ID/식별/cret_best.csv`·`수집도구/match_cret_ids.py` 가 2026-11-01 22:11 에 다른 기기의 옛 판으로 덮여 있었다(그대로 돌리면 최동호·권영민·정명교 등이 B 등급이 되어 표본에서 빠진다). 온전한 원자료 `author_blocks-DESKTOP-QBHA1BD.jsonl`(23,512편)에서 저자 ID 표를 다시 풀고(저자 행 25,106, 옛 표와 겹치는 22,087편은 줄까지 같음), 충돌 사본 `match_cret_ids-DESKTOP-QBHA1BD.py`(같은 소속 분할 규칙)로 다시 식별했다 — 예전 표본과 겹치는 교수 297명 중 295명의 저자 ID 집합이 공개 파생표와 같다. 원래 자리의 파일은 고치지 않았고, 다시 만든 것과 손질한 스크립트 사본·README 는 OneDrive `KCI_현대문학_2000-2026/참고문헌_구축/학풍_재계산_20261212/` 에 있다. **순서**(README 와 `export_school_style_current.py` 머리말): 저자 ID 표 되살리기 → `match_cret_ids.py --author-ids`(교수 A 608 · B 23 · D 29 · 이름 없음 174) → `prelim_similarity.py --cret-ids … --author-ids … --abstract --prof-source kci`(venv, GPU 3분) → `export_school_style_current.py --topic-rep` → `stat_review.py` 세 번(전체·`--edge-status 확정`·토픽20; 병렬로 약 25분) → **`export_school_style_current.py`**(저장소 뿌리의 새 스크립트 — 예전 `export_school_style.py` + `_k20.py` 를 대신한다; 공개 파생표를 거치지 않고 분석 폴더에서 같은 꼴의 JSON 을 만든다; t-SNE 포함 두 번 돌려 같음) → `export_school_style_profsim.py` → `build_site_meta.py`. **토픽**: 모형은 다시 맞추지 않고 2026-11-21 대표 실행의 논문별 비중(`정식_조각20/cache/segment_k20_prototype_theta.npz`)을 새 표본에 옮겼다 — 교수 토픽 = 분야 거름을 통과한 묶음 논문 3편 이상의 평균(491/507명; 예전에는 벡터 최근접으로 논문을 찾았고 이번에는 논문 번호로 바로 찾는다), 논문 토픽 = 모형을 맞출 때 본문이 있던 논문(1,128/1,428편). **효과 표**: `effects` 는 새 표본에서 다시 계산한 것만(bge 전체·bge 확정만·토픽 20개), 예전 표본의 여러 표현 값은 `effects_paper`(`sample`·`rows`)로 옮겨 화면에서 접어 둔다(「다른 계산 방법으로 본 값 — 2026-11-02 표본」). 화면 문구의 표본 수는 자료에서 읽는다(「295명·1,115편」 같은 숫자를 화면에 적지 말 것 — 테스트가 본다). `tests/school-style.test.cjs` 에 **표본 교수의 5% 넘게 학맥에 없으면 실패하는 검사**를 넣었다(학맥이 크게 바뀌면 다시 계산하라는 신호). 판 번호 `?v=20261212f`. 테스트 72 통과. **하지 않은 것(권고)**: ① 다른 임베딩 모형 셋과 TF-IDF·LSA·토픽 50개 표현을 새 표본으로 다시 계산 ② 식별에서 「이름 없음」인 교수 174명(새 지도교수·새로 교수가 된 사람 등)의 KCI 저자 ID 추가 수집 — 이들이 들어와야 표본이 지금 학맥을 다 덮는다(지도 간선 2,136건 중 1,428건만 지도교수 묶음이 있다) ③ 토픽 모형 다시 맞추기(11-28 에 더한 본문 199편 포함) ④ 논문 초고·공개 파생표·그림은 예전 표본 그대로다 — 논문 수치를 새 표본으로 바꿀지는 연구자 결정.
- **학풍 2차 — 저자 ID 추가 수집 · 모든 표현 · 토픽 모형 다시 맞춤 (2026-12-12 밤, 1차에 이어서; 연구자 「너의 권고대로 … 1번 진행하고 2,3 진행」; 같은 날 배포 — 끝의 「배포」)**: 바로 위 「하지 않은 것」 ①②③을 했다. 지금 공개 파일은 이 2차 결과다. ① **저자 ID**: 학맥 인물의 이름이 든 KCI 논문 가운데 저자 ID 를 받지 않았던 1,900편을 공개 화면에서 받았다(2초 간격, 오류 0; 합친 표 25,411편). 교수 식별 A 608 → 657 · 이름 없음 174 → 118. **남은 118명은 KCI 수집 목록에 같은 이름의 논문이 한 편도 없어(정한모·전광용·윤병로 등 2000년 이전 세대) 수집으로는 채울 수 없다** — KCI 밖의 자료(국중 저작 등)가 있어야 한다. **표본: 교수 507 → 543명 · 박사논문 1,428 → 1,448편 · KCI 논문 10,768편 · 교수→교수 지도 간선 444건 · 계보 32 · 가상 교수 58.** ② **관계 효과를 여덟 표현으로 다시 계산**(표준화 효과; bge-m3 / ko-sroberta / e5-large / MPNet / TF-IDF / LSA 300 / 토픽 50개 / 토픽 20개): 지도교수 +0.92 / +0.92 / +0.94 / +0.47 / +1.26 / +1.07 / +0.88 / +0.80 · 동문 +0.60 / +0.66 / +0.53 / +0.24 / +0.88 / +0.75 / +0.74 / +0.64 · 3촌 +0.35 / +0.41 / +0.40 / +0.15 / +0.46 / +0.45 / +0.58 / +0.37 (셋 다 모든 표현에서 p < .001) · **조부모 +0.55 / +0.76 / +0.53 / +0.21 / +0.35(p .054) / +0.44 / +0.76 / +0.40(n.s.) — 여덟 가운데 여섯에서 Holm 유의, 쌍 190** · 같은 계보 기타 −0.02~−0.04 · **계보 밖 같은 대학 −0.03~+0.05, 여덟 표현 모두 비유의.** 확정 간선만 써도 같다. 낱말·토픽 표현은 본문이 있는 논문만(1,214편; 토픽 20개 1,197편). 같은 대학 교수 가운데 지도교수 묶음이 1위인 논문 35.3%(우연 13.0%). 화면의 효과 표는 이제 여덟 표현 + bge 확정만이고, 예전 표본 값(`effects_paper`)은 「예전 표본에서 본 값」으로 접혀 있다. ③ **토픽 20개 모형을 다시 맞췄다**(`topics_as_of` 2026-12-12): 박사논문 본문 1,792편(조각 37,254 — 새 199편과 다시 읽은 7편만 새로 나눔) + KCI 24,758편, 20번 맞춤, 대표 실행 seed 5. **되풀이되는 토픽 5 → 8개.** 토픽 번호는 2026-11-21 모형과 낱말 분포가 가장 닮은 것끼리 맞췄다(`topics[].prev_bc` = 겹침; 0.7 이상 15개). 이어지지 않은 것은 모두 예전에도 되풀이되지 않던 작은 토픽이다: t1(김수영·시인·모더니즘 → 이청준·신화·게임, 0.15) · t10(교육·학교 → 기독교·종교, 0.37) · t11 · t6 · t16(0.6~0.7). **`?topic=<번호>` 로 걸어 둔 주소는 t1·t10 에서 다른 주제를 가리키게 됐다.** 「검토 중」 표시는 예전 검토 토픽과 겹침이 0.7 이상인 토픽에 이어 붙인다(t0, 0.93 — 앞 낱말은 이제 근대·언어·개념; 다른 방식의 모형으로 다시 확인한 것은 아니다). 보이는 낱말에서 글자가 아닌 것(OCR 이 낫표를 잘못 읽은 기호)은 뺀다. 조부모 관련 한계 문구는 자료에서 세어 쓴다(「8가지 가운데 6가지」). 교수 사이 닮음·군집·계보 연결망도 새 표본으로: 지도 관계 +1.04 · 동문 +0.99 · 계보 밖 같은 대학 +0.06; 군집 6개(166·135·103·75·40·24명, 안정성 0.88); 계보 22개(같은 지도교수 +0.51 · 같은 계보·다른 지도교수 +0.04 · 다른 계보 −0.01, p 0.008). **순서와 스크립트**는 OneDrive `참고문헌_구축/학풍_재계산_20261212/README.md` 「2차」(`scripts/stage_a_identify.sh` → `topic_refit.py` → `stage_b_representations.sh` → `export_school_style_current.py … --formal 토픽_재적합 --topics-as-of … --extra-effects 이름=폴더 …` → `export_school_style_profsim.py` → `build_site_meta.py`; 수집도구의 원본 스크립트는 고치지 않고 `--author-ids` 를 더한 사본을 그 폴더에 두었다). 판 번호 `?v=20261212g`. 테스트 72 통과(효과 표의 주장 — 모든 표현에서 지도교수 > 동문 > 3촌, 같은 대학 0, 조부모는 TF-IDF·토픽 20개만 비유의 — 을 테스트가 본다; 다시 계산해 결과가 달라지면 화면 문단과 함께 고칠 것). 남은 것: 논문 초고·공개 파생표·그림은 예전 표본(2026-11-01) 그대로다 — 새 표본으로 바꿀지는 연구자 결정. **배포 (2026-12-12 밤, 연구자 「올리고 배포」)**: 1차(af52fed0)와 2차(5fbff6ed)를 함께 올렸다. main 이 AI 검색 쪽 커밋(사람 확인 Turnstile `fd4b4f68` 등, 이미 라이브 — 배포 전 라이브 search.js·school.js 가 main 과 같고 OneDrive 체크아웃이 main 과 같음을 확인)으로 앞서 있어 병합(충돌 없음, 테스트 73 통과, `build_site_meta.py --check` 바뀔 것 없음)한 뒤 main 69c0aba7 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 513ee3df, 자산 9개; Worker 코드는 그대로). 라이브 확인: school.js·school.css·공개 자료(`?v=20261212g`)·datasets.json 해시 일치, 세 화면이 `?v=20261212g` 를 부름, 라이브 지도 보기에서 교수 543명·박사논문 1,448편·효과 표 아홉 열·계보 연결망 22개·콘솔 오류 없음; `/.env`·`/CLAUDE.md`·`/build.py`·`/export_school_style_current.py`·`/export_school_style_profsim.py`·`/worker/index.js`·`/worker/ai.mjs`·`/worker/human.mjs`·`/worker/private/…`·`/tests/…`·`/wrangler.jsonc`·원문 XML 404. 되돌리기는 직전 버전(AI 검색 세션의 1db498c3) 재배포.
- **상단 검색에 학술연구 (2026-11-02, 연구자 「맨 상단 검색이 현장비평만 되는데 학술검색도 같이, 단어 임베딩에서도」)**: 두 머리글(`kc.js` `globalSearch()` · `kc-shell.js` `search()`, 같은 동작 유지)의 제안 상자에 「박사논문 (학술연구)」 묶음(`site/data/research-public.json` 1,888편을 처음 입력 때 한 번 받아 제목·저자·지도교수 이름 부분 일치 4건 → `/study.html?type=thesis&id=<RISS control_no>&q=`)을 더하고, 입력이 600ms 멈추면 `/theses/api/search`(별도 Worker, bge-m3 뜻 검색, POST {query}) 상위 4건을 「학술연구 · 뜻으로 찾은 논문」 묶음으로 덧붙인다(질문별 캐시, 실패·404 는 조용히 생략 — 로컬 http.server 에서는 POST 가 501 이라 안 보임). **Enter(선택 없음)와 「전체 검색」 첫 항목은 통합검색 `/search.html?q=`**(현장비평 + 학술연구 뜻 검색)로, 둘째 항목이 예전 `explore.html?p=essays&q=`. 안내문 「글·인물·개념어·박사논문 찾기」(좁은 화면 「이름·논문 찾기」). 응답에서 쓰는 것은 제목·저자·연도·RISS 번호뿐(초록·본문 없음). 테스트 `tests/header-search.test.cjs`. 통계(`kcStat('search')`)는 explore·search 로 가는 전체 검색 링크는 세지 않는다(그 화면이 센다). **미커밋·미배포**.

## 계보 관계 용어 (2026-11-21, 연구자 결정)

- 학풍 분석의 관계 이름은 성별이 드러나지 않게 **지도교수 · 조부모(지도교수의 지도교수) · 동문(같은 지도교수의 다른 제자 교수) · 3촌(지도교수의 동문)** 으로 쓴다. 이전 표기 조부·형제·삼촌은 새 글과 화면에 쓰지 않는다. 영어 대응은 grandmentor · academic siblings · aunts and uncles, 분석 스크립트·공개 파생표의 관계 부호는 그대로 grand · sibling · uncle.
- 적용한 곳: 학풍 탭(`school.html`·`school.js`·`site/data/school-style-public.json` 의 라벨), 내보내기 스크립트 `수집도구\export_school_style.py`, 논문 초고(`논문초안_20261101`, 그림 1 은 `그림_20261121`). 이 파일의 2026-11-21 이전 기록과 옛 분석 보고서·공개 파생표 README 는 당시 표기 그대로 둔다.
- 「3촌」은 소리 내 읽으면 「삼촌」과 같으므로 발표·영문에서는 「지도교수의 동문」으로 풀어 쓴다. 「동문」은 같은 대학 졸업생이 아니라 같은 지도교수의 제자를 뜻하며, 화면에서는 처음 나올 때 뜻을 풀어 준다.

## 데이터와 출처 · 이용 조건 안내 (2026-11-21 작성 · 2026-11-22 main 에 올림 `e5d18e2d` · 같은 날 학풍 탭 정리와 함께 배포, Version 4c792358 — 연구비 표기 「결정 대기」 자리 하나가 남은 채로 나감, 연구자 지시 「함께 배포」)

- **배경**: 외부 평가에서 「운영 주체, 데이터 라이선스, 상세한 출처 정보를 밝히지 않는다」는 지적을 받았다. 조사해 보니 만든 사람(`maker.html`)·원문 비공개 문구·자료별 한계 문구는 화면마다 흩어져 있었으나 ① 운영 주체의 정식 표기와 연락 창구 ② 이용 조건(저장소에 LICENSE 없음, RDF·TTL·JSON 에 라이선스 선언 없음) ③ 자료별 출처·기준일·가공 방법을 한곳에 모은 안내 ④ 기계가 읽는 표시(JSON-LD·VoID)가 없었다.
- **구조**: 원본은 `site/data/datasets.json` 하나다 — `site`(만든 사람·운영 주체·연락·연구비·정정 창구·서비스 위치), `licenses`(직접 만든 데이터 / 해제·요약 / 온톨로지 / 코드 / 원문 인용 / 외부 자료), `third_party`(외부 제공처별 조건·근거 주소·확인한 날), `datasets`(자료 묶음 15개: 무엇·출처·기준일·가공·한계·파일·이용 조건·실존 인물 포함 여부). `py -X utf8 build_site_meta.py`(표준 라이브러리, 결정적; `--check` 는 바뀔 것이 있으면 종료 코드 1)가 ① 묶음별 규모(`counts`)와 데이터 파일에 날짜가 적힌 묶음의 기준일을 공개 파일에서 다시 세어 되쓰고 ② `site/data/void.ttl`(VoID·DCAT) ③ `data.html`(schema.org DataCatalog·Dataset)·`index.html`(WebSite)의 JSON-LD 블록(`<!-- JSONLD-START -->`~`<!-- JSONLD-END -->`)을 만든다. graph.ttl 트리플 수는 이 스크립트의 계산값이 rdflib `len(graph)` 과 같다(105,620).
- **화면**: `data.html`「데이터와 출처」(kc.css 체계, 표·카드는 datasets.json 에서 그림) — 운영과 책임 · 이용 조건 · 자료별 출처 · 원문과 인용(§1 예외 셋을 그대로 밝힘) · 방문자에게서 받는 정보 · 실존 인물 정보와 정정·삭제 요청 · 인용하는 법(초안) · 기계가 읽는 정보. 연결: 두 바닥글(`kc.js`·`kc-shell.js` 「프로젝트」 칸), `about.html`, `maker.html`. `/theses/*` 는 다른 Worker 가 서빙하므로 그 화면 바닥글에 연결이 보이는지는 배포 뒤 확인 필요. `404.html` 은 바닥글이 없다.
- **빌드 순서에 추가**: `py build.py` → `py build_site_v2.py` → (다른 공개 파일 갱신) → `py -X utf8 build_site_meta.py` → `node --test tests/*.test.cjs`. 자료 묶음을 더하거나 기준일·출처·한계가 바뀌면 datasets.json 을 고친다. **수치는 손으로 적지 않는다**(스크립트가 센다).
- **연구자 결정 (2026-11-21 「추천안대로」)**: ① 운영 주체 = 「이병주 — 개인 연구자가 만들고 운영한다. 소속 기관의 공식 사업이 아니다」(JSON-LD `publisher` 는 Person) ② 직접 만든 메타데이터·관계 데이터 = **CC BY 4.0** ③ 해제·요지·주장 요약 = **이용 조건을 붙이지 않음**(열람과 출처 밝힌 인용만, 통째 복제·재배포는 문의) ④ 온톨로지 = **CC BY 4.0** ⑤ 코드 = **MIT**. 반영한 곳: datasets.json, `data.html`, `LICENSE`(MIT), `LICENSE-DATA.md`(코드가 아닌 것의 조건 표), `package.json`(`ISC` → `MIT`), `critic_v8_schema.rdf`·`critic_v8_data.rdf` 의 `owl:Ontology`(`dcterms:creator`·`dcterms:license`·`dcterms:rights`), README. **온톨로지 RDF 는 저장소 사본만 고쳤다 — 원본(`온톨로지/critic_v8_*.rdf`, OneDrive)에 같은 세 줄을 넣어야 다음 복사 때 지워지지 않는다.**
- **CC BY 를 통째로 선언하지 않는 묶음 (`rights_caveat`)**: 외부 서지·요약·원문 문장이 섞인 묶음은 화면에 단서를 적고, JSON-LD 에는 `license` 대신 `conditionsOfAccess`, void.ttl 에는 `dcterms:license` 대신 `dcterms:rights` 를 쓴다 — 박사논문 서지·학맥·학교 소속·학풍(RISS·KCI 서지), 『창작과비평』(창비 웹진 목차 + 요약), 『문학과사회』(요약), 개념어(`concepts.json` 의 예시 문장), 인물 전거(외부 식별자). 통째로 CC BY 인 것은 전집 글·관계망/RDF·글 찾기 색인 셋뿐이다. `bibliography.json`·`criticism.json` 은 다른 연구자가 만든 목록이라 `license_key: "third_party"`(이 사이트가 조건을 붙일 수 없음). 새 묶음을 더할 때 이 구분을 지킬 것(테스트가 본다).
- **연락·정정 창구 (2026-11-21 연구자 결정)**: 전용 전자우편 주소를 두지 않고 **참여하기 폼(`contribute.html`)과 GitHub 저장소의 이슈**로 받는다. 실존 인물 정정·삭제 요청은 참여하기의 「인물 정보 수정」으로. 결정 때 확인한 것: 접수 서버(`kcritic-api.onrender.com`) 200 응답(잠들어 있다가 깨어나는 데 약 40초), 저장소 공개·이슈 사용 가능. **접수 서버를 내리거나 저장소를 비공개로 돌리면 사이트의 연락 창구가 사라지므로 `data.html` 을 함께 고칠 것.** JSON-LD(WebSite)에는 `contactPoint` 로 두 주소만 싣는다.
- **연구비 표기 (2026-11-22 연구자 결정 「이력서에 있는 한국연구재단 대가의 탄생으로」, 같은 날 배포 Version 0c3524ef)**: `site.funding` = 「한국연구재단 신진연구자지원사업 「대가(大家)의 탄생: 문학비평장의 지식 전이 양상과 학맥(學脈) 분석」(2026~2029)」 — 이력서(OneDrive `대학원 공부/이력서`)의 연구 프로젝트 항목 표기 그대로이고, 과제 번호·주관연구기관은 적지 않았다(연구자가 주면 덧붙인다). `funding_status: decided`, `data.html` 의 자리 표시를 내용(`#funding`)으로 바꿈. 이로써 **결정 대기 항목은 없다**(`build_site_meta.py` 「결정 대기: 없음」). **운영 주체 문구에서 「소속 기관의 공식 사업이 아니다」를 뺐다**(같은 날 연구자 결정 「문장 빼기」, 이어 「올리고 배포」로 main `a3b89b71` push + 배포 Version 894a5709, 올라간 자산 2개 = data.html·datasets.json, 라이브 확인 — 과제의 주관연구기관이 소속 학교라 연구비 문장과 어긋나 보여서): 이제 「이병주 — 개인 연구자가 만들고 운영한다」만 남는다(`data.html` 두 곳·datasets.json `operator_note`; JSON-LD·void.ttl 은 이 문장을 쓰지 않아 그대로). 위 2026-11-21 결정 ①의 문구는 당시 기록이다.
- **결정 대기 항목을 채우는 법**: 정해지면 datasets.json 의 값을 채우고 `*_status`/`status` 를 `decided` 로 바꾼 뒤(라이선스는 `license`·`license_url` 둘 다), `data.html` 의 해당 `<span class="tbd" data-tbd="…">` 자리를 내용으로 바꾼다 — `tests/site-transparency.test.cjs` 가 화면의 자리 표시와 목록 상태가 맞는지, 정해지지 않은 값이 비어 있는지 본다. **배포 전에 `grep -c 'data-tbd' data.html` 로 남은 자리를 확인한다**(남은 채 배포하면 「결정 대기」가 그대로 보인다 — 그렇게 내보낼지는 연구자 결정).
- **이용 조건 관련해 아직 남은 일**: ①②③ `LICENSE`·`package.json`·온톨로지 RDF 는 반영함(RDF 원본 동기화만 남음) ④ build.py `build_turtle()` 머리말 주석에 라이선스·출처 한 줄(전체 빌드가 필요해 이 브랜치에서는 손대지 않았다 — 지금은 `void.ttl` 이 graph.ttl 을 설명한다) ⑤ 공개 JSON 을 만드는 내보내기 스크립트(`export_genealogy_public.py`·`export_academic_network.py`·`enrich_research_public.py`·저장소 밖의 학풍·KCI 스크립트)의 머리 필드에 `license`·`source` 를 넣을지 — 넣는다면 datasets.json 의 값을 읽어 쓰게 해 두 곳이 어긋나지 않게 한다.
- **외부 제공처 조건 (2026-11-21 공식 페이지 확인)**: Wikidata 구조화 데이터 CC0 1.0 · 국중 LOD 내려받기 데이터셋 「공공누리 제1유형 및 CC0 1.0」(SPARQL·Open API 응답에 대한 별도 문구는 못 찾음) · 공공데이터포털 국중 저자 정보 「이용허락범위 제한 없음」 · KCI 데이터 제공 서비스 공공누리 「출처표시」(키 신청 약관·초록 등 제3자 저작 부분은 미확인) · VIAF ODC-By 1.0(정식 URI 사용으로 충족) · bge-m3 MIT · 한국민족문화대백과 「공공누리 제도에 따라 이용 가능」(본문 유형 번호 미확인). **RISS 는 서지 메타데이터의 공개 라이선스 표기를 찾지 못했고, 이용약관(제16·17·20조)은 서비스에서 얻은 정보의 본인 이용 밖 복제·제공과 상업적 이용을 제한한다** — RISS 에서 온 서지를 공개 JSON 으로 다시 내놓는 일의 조건은 연구자가 KERIS 에 확인할 사항이다. **미확인**: ISNI(사이트가 자동 접속을 막음), 창비 웹진·문학과지성사의 목차·서지 이용 조건, 네이버 지식백과. 확인하지 못한 조건은 `terms: null`·`terms_status: "unconfirmed"` 로 두며 추측으로 채우지 않는다.
- **지킬 것**: 연구자의 메일 주소는 연구자가 명시적으로 정해 주기 전에는 datasets.json·data.html·void.ttl 어디에도 넣지 않는다(스크립트와 테스트가 막는다). 확인되지 않은 사실은 「확인 필요」로 적는다(2026-11-21 현재 남은 것: 2000년대 시 비평 목록을 만든 시점, `/theses/` 검색 서버가 남기는 기록).
- **조사 중 발견한 것(이 브랜치에서 고치지 않음, 후속)**: `README.md` 의 수치·탭 구성이 2026-09 판이다 · `contribute.html` 의 제안은 Gemini 서식 검증 때 항목 전체(이름·전자우편 포함)가 Google API 로 넘어갔다(`neo4j_api.py` `gemini_normalize`) → **2026-11-22 고침**(§1 API 서버 보안 규칙, 유형과 「상세 내용」만 넘김; Render 재배포 전까지 라이브는 예전 코드) · `site/data/kci-citations-public.json` 은 배포되지만 보여 주는 화면이 없다 · `site/data/lineage-public.json` 은 화면에서 쓰지 않는 옛 파일이다 · `AGENTS.md` 는 2026-10-29 이후 CLAUDE.md 와 맞춰지지 않았다.
- **연구자가 알려 준 사실 (2026-11-21, datasets.json 에 반영)**: 전집 370편 인코딩 = 1차 AI 초벌, 2차 연구자 1인 검수 · 『문학과사회』·『창작과비평』 요약에 쓴 AI 모델 = Claude Opus 5.5 · 창비 웹진 목차 수집 시점 = 2026년(수집 방식은 적지 않았다) · 박사논문 원문 입수 = 국립중앙도서관과 국내 대학 도서관 · 선행연구 엑셀(`bibliography.json`, 2000–2019년 1,528편 → 작가별 1,859건)의 원 출처 = 김병준·천정환, 「박사학위 논문(2000∼2019) 데이터 분석을 통해 본 한국 현대문학 연구의 변화와 전망」, 『상허학보』 60, 2020, 443–517면, DOI 10.22936/sh.60..202010.012 (연구자가 RISS 서지를 붙여 줌) · 2000년대 시 비평 목록(`criticism.json`, 2005–2024년 136건) = 고려대 대학원 연구자가 만든 목록 — **화면과 datasets.json 에는 지도교수 이름을 적지 않는다**(연구자 결정 「지워도 돼」).

## 만든 사람 표기 잠시 가림 (2026-11-22 밤, 연구자 지시 「kcritic.kr 만든사람 잠깐 가려줘」) — 2026-12-26 되살림

- 학맥·학풍 논문의 심사(블라인드) 기간 동안 사이트에서 만든 사람의 이름·계정이 보이지 않게 했다. 커밋 `037f4bb1`(배포 Version 40c86e61): `maker.html` 본문을 안내문으로 바꾸고, `about.html`·`data.html`·`index.html`(구조화 데이터)·`site/data/datasets.json`·`site/data/void.ttl`·`critic_v8_schema.rdf`·`critic_v8_data.rdf`·`LICENSE` 의 이름을 「kcritic.kr 운영자」로, GitHub 저장소·이슈 링크를 사이트 안 주소로 바꿨다.
- **되돌리기는 연구자가 말할 때만**: `git revert 037f4bb1` 뒤 배포. 그 전에 이 파일들을 고치거나 `build_site_meta.py` 를 돌릴 때 이름을 되살리지 말 것(원본인 `datasets.json` 도 가려져 있다).
- 같은 날 연구자 지시 「과제명도 가려줘」로 연구비 과제명도 가렸다(`data.html` 연구비 칸·`datasets.json` 의 funding 을 「한국연구재단」만 남김). 되돌릴 때는 이 커밋도 함께 revert 한다.
- **되살림 (2026-12-26, 연구자 「사이트에서 만든사람 숨겨둔거 다시 보여주자」)**: `348f9d60`(과제명)·`037f4bb1`(만든 사람) 을 revert 하고 `build_site_meta.py` 로 `data.html` 을 다시 만들었다 — 이름·GitHub 링크·과제명이 다시 보인다. 이 절의 「가림」 규칙은 더 이상 적용되지 않는다. 배포: main ab7f2828 → 임시 복사본 방법 → Version de2ae6cf. 라이브 만든 사람·소개·자료·첫 화면·datasets.json·void.ttl·RDF 두 파일에 이름이 보이고 가림 문구 0.
- 가리지 않은 것: GitHub 공개 저장소 자체, `/theses/*` 를 서빙하는 별도 Worker, 자료 안에 인물로 실린 같은 이름(소설가 등).

## 추천 시안 — 현장비평 글 · 박사논문 · KCI 논문 서로 추천하기 (2026-12-05, 브랜치 `claude/priceless-almeida-a867aa` — main 미병합·미배포, 사이트 코드 변경 없음)

- 연구자 질문 「임베딩해 둔 것으로 비평·학술논문을 다 추천해 주는 시스템을 만들 수 있나?」에 대한 로컬 시안. 재현 스크립트는 `recommend/`(README 포함; `.assetsignore` 에 `/recommend` 추가), 산출물은 전부 저장소 밖 OneDrive `KCI_현대문학_2000-2026\참고문헌_구축\추천_시안_20261205\`(보고서 `보고서_추천시안_20261205.md`, `results.json`·`results_final.json`, `neighbors/`, 표본 표 html·csv, `private/` = 벡터·정답 **비공개**).
- 벡터(모두 bge-m3, **유형별 평균을 뺀 뒤** 길이 1): KCI 현대문학 포함·후보 42,575편 = 제목 + 국문 초록(새 임베딩, GPU 13분) · 박사논문 = (제목 + 공개 태그) ⊕ 비공개 색인 v3 본문 조각 평균(본문 없는 423편은 제목만, 후보에서 제외) · 현장비평 = 기존 `site/data/find` 「글 전체」 그대로.
- 점수 = 뜻(코사인) + a·낱말(글자 2-gram TF-IDF) + t·공유 인물·개념어 + b·인용 근접. 가중치(a, t, b): KCI↔KCI (2.0, 0.3, 1.0) · 박사논문↔KCI·박사논문 (0.5, 0.2, 0.5) · 현장비평↔학술 (1.5, 0.2, 없음). 추천은 항목마다 **갈래별로 따로** 상위 8편(한 목록에 섞으면 KCI 가 수로 누른다). 생성형 LLM 재순위 없음.
- 평가는 인용을 정답으로(KCI→KCI 97,027 · 박사논문→KCI 10,759 · 박사논문→박사논문 3,753 · 박사논문→현장비평 1,192 · KCI→현장비평 698 — 뒤 둘은 참고문헌의 저자·제목이 글의 필자·제목과 글자까지 같은 항목, 단행본 제외). 상위 10 적중(test 절반): KCI→KCI 무작위 0.3% / 제목 낱말 58.6% / bge 78.8% / 조합 83.7%(참고문헌 절반 가림에서 인용 근접까지 74.5%) · 박사논문→KCI 68.0% · 박사논문→박사논문 76.0% · 박사논문→글 60.9% · KCI→글 64.3% · 글→박사논문 60.7% · 글→KCI 46.4%.
- 알아 둘 것: ① 그대로 둔 벡터는 유형끼리 뭉친다(섞은 색인에서 박사논문의 이웃 10편이 전부 박사논문; 본문 평균끼리 평균 유사도 0.75) → 평균 빼기 필수. ② 같은 꼴 글끼리는 TF-IDF 가 bge 만큼 강하고 합치면 더 오른다; KCI 제목만 벡터는 제목 낱말 일치 수준(초록이 있어야 임베딩이 제값). ③ 현장비평 글을 꼬리표 없이 다시 임베딩해도 차이는 오차 범위. ④ 문학 밖의 글(사회 시평 등)은 추천이 겉돌아 점수 문턱이 필요하다.
- 제안(미구현): 글·박사논문 화면의 「함께 읽을 글·논문」은 정적 JSON(화면마다 작은 묶음 하나, 이웃의 표시용 서지를 함께)으로 충분. 질문형 추천은 KCI 벡터를 Vectorize 색인으로(초록에서 만든 벡터는 공개 파일로 내지 않는다). **연구자 결정 대기**: 이웃 목록·「인용 확인」 공개 여부, 화면에 붙일지, 점수 문턱, 질문형 여부, KCI 범위.
- 따로 발견한 것(고치지 않음): OneDrive `참고문헌_구축\인용_간선.csv`·`논문_노드.csv`·`미연결_참고문헌.csv`·`coverage.json` 은 10-28 부분 구축본(36,487편·간선 200,151, 파일 날짜 11-01 22:10)으로 덮여 있다 — 완성 판은 저장소 `site/data/kci-citations-public.json`. 이 PC 의 `참고문헌_API\ART*.json` 은 70,817개(82,344 중)이고 일부는 OneDrive 자리 표시라 읽으면 멈춘 듯 느려진다(`build_truth.py` 는 건너뜀).
- **이웃 목록 공개 (2026-12-05, 연구자 결정 「이웃목록 공개」)**: `py -X utf8 recommend/export_public.py --neighbors <결과 폴더>/neighbors --as-of YYYY-MM-DD` 가 `site/data/recommend/`(index.json = 설명·계산 방법·세 갈래 id 번호표, e.json, t.json, k/00~63.json; 합계 10.8MB)에 **번호와 점수만** 내보낸다. 「인용 확인」 표시(cited)와 KCI 표시용 서지표(kci_lookup.json)는 결정 전이라 내보내지 않는다. `datasets.json` 에 `recommend-neighbors`(학술연구 묶음, `license_key: data` + `rights_caveat` — CC BY 는 이웃 순서와 점수에만) 등록, `build_site_meta.py` 가 규모·기준일을 index.json 에서 읽는다. 테스트 `tests/recommend-public.test.cjs`(번호표 = 공개 서지 id, 정수만, 자기 자신 없음, cited·초록·경로 없음). 보여 주는 화면은 아직 없다(파일만). **이웃 목록을 다시 만들면 export → build_site_meta 순으로 다시 돌린다.** **병합·배포 (2026-12-05, 연구자 「병합및배포」)**: 브랜치를 main 으로 fast-forward push(5ca9f23b) → OneDrive 체크아웃 fast-forward(push 뒤에 다시 fetch 해야 새 커밋이 보인다) → `npx wrangler deploy`(Version 4b1e0699, 올라간 자산 70개 = 이웃 목록 67 + data.html·datasets.json·void.ttl). 라이브 확인: `/site/data/recommend/` 파일 해시 일치(index·e·t·k/00·k/63), datasets.json·void.ttl 일치(줄바꿈만 다름), `/data` 에 새 묶음 표시, `/recommend/*`·`/.env`·`/CLAUDE.md`·`/build.py`·`/worker/private/…`·`/tests/…`·원문 XML·`kci_lookup.json` 404. 화면에 붙이는 일과 「인용 확인」 공개는 여전히 결정 대기.
- **화면에 붙임 (2026-12-05, 연구자 「화면에도 붙여줘」)**: 글 화면(`entity.html` 의 글 갈래 둘 — 창비·그 밖, 「개념어를 공유하는 글」 앞 `#rec-box`)과 박사논문 화면(`study.js` 의 새 탭 「함께 읽을 글·논문」, 이웃이 있을 때만 보임)에 「함께 읽을 박사논문 · 학술지 논문 · 현장비평 글」을 보인다. 공용 스크립트 `kc-recommend.js`(`var KcRecommend` — const 로 두면 다른 스크립트의 `globalThis.KcRecommend?.` 가 못 찾는다)가 화면용 묶음 `site/data/recommend/view/<e|t>/NN.json`(64조각, 조각당 약 100KB·gzip 36KB, NN = id 글자마다 `h = h*31 + 코드` 뒤 mod 64 — `export_public.py` 의 `shard()` 와 같아야 한다) 하나만 받는다. 묶음에는 갈래별 **점수 100 이상 상위 5편**(잠정값, `--top`·`--min-score`)과 표시용 서지(글: 제목·필자·연도·지면, 박사논문: 제목·저자·연도·대학, KCI: 제목·저자·학술지·연도 — `kci-citations-public.json` 에 이미 공개된 것)가 들어 있다. 점수와 「인용 확인」은 화면에 보이지 않는다(후자는 여전히 결정 전이라 자료에도 없다). KCI 논문은 KCI 화면으로 연결한다. 이웃이 보이는 글 3,080 / 3,108, 박사논문 2,213 / 2,215. **두 HTML 이 부르는 `kc-recommend.js?v=`·`study.js?v=` 판 번호는 스크립트를 고칠 때 함께 올린다**(테스트가 둘이 같은지 본다). 박사논문 화면의 본문 칸에 `min-width:0` 을 넣어 좁은 화면에서 탭 줄이 화면 밖으로 밀리던 것(원래 있던 문제)도 함께 고쳤다. 미리보기는 `.claude/launch.json` 의 `static-recommend`(8773, 이 워크트리). **배포 (2026-12-05, 연구자 「올리고 배포」)**: main 6b7eafa1 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 29780c83, 올라간 자산 136개 = 화면용 묶음 128 + kc-recommend.js·entity.html·study.html·study.js·data.html·datasets.json·void.ttl·index.json). 라이브 확인: 스크립트·묶음 해시 일치, 글 화면(성민엽의 이성복 시집 평)에 세 묶음 각 5편, 박사논문 화면(박옥춘 2009)에 「함께 읽을 글·논문」 탭과 세 묶음, `/recommend/*`·`/.env`·`/CLAUDE.md`·`/worker/private/…`·`/tests/…` 404.
- **2026-12-27부터 이웃 목록의 뜻 벡터는 여덟 방향에서 맞춤 모델(ft1)이다** — 맨 아래 「맞춤 임베딩 — 사이트 반영」. 이웃 목록을 다시 만들 때(박사논문 수가 바뀌는 학맥 반영 등)는 `recommend/README.md` 「맞춤 모델로 만든 이웃 목록」의 순서(`custom/embed_site.py` → `build_neighbors.py --dense-dir` → `export_public.py --min-score-by …`)를 따른다. `--dense-dir` 를 빼면 목록이 bge-m3 로 돌아가고 `tests/recommend-public.test.cjs` 가 멈춘다.
- **「인용 확인」 표시 공개 (2026-12-05, 연구자 「인용 확인 표시도 공개해주고」)**: `e.json`·`t.json`·`k/NN.json` 에 `cited`(이웃 가운데 참고문헌에서 인용이 확인된 것의 자리)를 싣고, 화면용 묶음에서는 인용이 확인된 줄 끝에 1 을 붙인다(문턱에 못 미쳐도 싣는다 — 화면 479 + 8,906건). 화면은 방향을 적어 표시한다: 글 화면의 박사논문·KCI 줄 「이 글을 인용」, 박사논문 화면의 글·KCI 줄 「이 논문이 인용」, 박사논문 줄 「인용 관계」(어느 한쪽이 다른 쪽을 인용). 박사논문 참고문헌(OCR, 검수 전)과 KCI 참고문헌을 저자·제목으로 자동 대조한 것이라는 한계를 화면 안내문과 `datasets.json` 에 적었다 — **이 문구를 빼지 말 것**. 글↔논문 대조 규칙은 `recommend/build_truth.py`(필자 이름 + 제목 글자 일치, 단행본 항목 제외). 「이 글을 인용한 논문」 전체 목록(상위 이웃 밖의 것까지)은 만들지 않았다. 판 번호 `?v=20261205b`. **배포 (같은 날)**: main 2e2dddae → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version f2ebaccc). 라이브 확인: `kc-recommend.js`·`e.json`·`k/00.json`·화면용 묶음·`index.json` 해시 일치, 두 HTML 이 `?v=20261205b` 를 부름, 라이브 묶음으로 김우창 조태일론의 「이 글을 인용」 표시가 그려짐, 비공개 경로 404.

## 통합검색 세 갈래 — KCI 학술지 논문 칸 (2026-12-05 만들고 같은 날 배포 — 맨 아래 「배포」)

- 연구자 질문 「이 검색을 AI 검색 서비스와 연결되어 있는 탭을 새롭게 만들어야 하지 않을까」에 대한 연구자 결정(같은 날): ① **질문형 통합 검색만**(생성형 답변 없음 — 생성형 LLM 을 쓰지 않는다는 기존 결정 유지) ② 새 메뉴를 만들지 않고 **통합검색(`search.html`)을 넓힌다**(메뉴 이름·주소 그대로) ③ KCI 는 **Vectorize 색인**으로 ④ 결과 줄에 「함께 읽을 글·논문」을 **펼쳐 보기**로 붙인다.
- **화면**: 통합검색이 세 칸이다 — 현장비평(예전 그대로: `kc-find.js` + 창비 낱말 검색) · 박사논문(예전 그대로: `/theses/api/search`) · **학술지 논문**(새로: `GET /api/kci?q=`). 세 칸의 순위는 서로 견주지 않는다(갈래별로 따로 뽑는다 — 한 목록에 섞으면 KCI 가 수로 누른다). 글·박사논문 줄 아래 `<details class="rec">` 를 누르면 `KcRecommend.render()` 가 화면용 묶음 하나를 받아 그린다. KCI 논문은 사이트 화면이 없어 KCI 로 연결하고 함께 읽기 펼침도 없다. `search.html` 이 부르는 `search.js`·`search.css`·`kc-recommend.js` 의 `?v=` 는 셋이 같은 값이어야 한다(테스트가 본다) — **이 파일들을 고치면 함께 올린다**.
- **`/api/kci`**(메인 Worker, `worker/index.js` `handleKci` → `worker/kci.mjs`): 질문 → Workers AI bge-m3 벡터 → Vectorize 색인 `kcritic-kci-abstracts-v1`(바인딩 `KCI_INDEX`, `topK 50`, `returnMetadata: "all"`) → 공개 서지의 낱말 색인으로 제목·저자 일치를 섞어 상위 20편. 응답 `{ rows: [[KCI id, 제목, 저자, 학술지, 연도, 점수 0~999, 뜻 후보였는가, [제목에 맞은 낱말], [맞은 저자 이름]]…], sem, names, error }` — **질문 벡터도 초록도 싣지 않는다**. 색인이 없거나 장애면 `sem: false` 로 낱말 일치만 돌려준다(오류가 아니다). 방문 통계는 여기서 세지 않는다(같은 질문의 `/api/find` 가 센다). `/api/find` 의 응답(v·body·error)과 `kc-find.js` 는 건드리지 않았다 — 글 찾기 46문항·박사논문 검색 결과는 바뀔 수 없다.
- **점수** = 코사인 + 0.3 × 낱말 일치(0~1). 낱말 일치 = 조사를 뗀 질문 낱말마다 색인에 있는 가장 긴 앞머리 열쇠(2~4자)를 골라 idf 무게로 더한다 — 제목(한글로 옮긴 제목 포함)의 낱말이 질문 낱말과 같으면(조사·「론」「적」을 뗀 뒤) 1, 질문 낱말로 시작하는 더 긴 낱말이면(「노동」→「노동소설」) 0.7, 띄어 쓰지 않아 낱말 가운데에 붙어 있으면 0.5, 저자는 이름이 글자까지 같을 때만 1. 뜻 상위 50편 밖의 논문은 질문 낱말 무게의 절반 이상이 맞을 때만 20편까지 후보로 더하고, 코사인은 뜻 후보의 맨 아래 값으로 친다 — 저자 이름·드문 작품 이름 질문을 이 길이 맡는다. 「논문·연구·찾아줘」 같은 요청 낱말, 「년대」, 한 글자 낱말 + 조사(「시의」)는 열쇠로 쓰지 않는다.
- **같은 이름 거르기 (2026-12-05 연구자 지시 「이런 것들은 걸러야지」 — 「김수영」을 찾으면 국어학자 김수영의 논문이 섞였다)**: ① 저자는 앞머리가 아니라 **이름이 글자까지 같을 때만** 맞춘다(전에는 「김현」이 저자 김현주·김현정 201편에 맞았다; 색인의 저자 열쇠는 `@이름` 하나). ② **연구 대상의 이름이면 저자 일치를 쓰지 않는다** — 낱말 전체가 제목에 나오는 편수가 그 이름의 저자 논문 편수의 3배 이상일 때(`SUBJECT_RATIO`; 김수영 제목 391편·저자 22편, 김기림 144·8, 김현 131·2 → 연구 대상 / 황종연 0·9, 천정환 3·21, 방민호 2·38 → 저자). ③ **저자 열쇠는 현대문학으로 판정된 논문에만 둔다**: `recommend/kci_field.py`(제목+초록 벡터 위의 로지스틱 회귀, 표지는 학술지 이름으로만 — 현대문학 6,520편·그 밖 10,008편, 학술지 단위 교차검증 정확도 91.5%, 문턱 0.3)가 「그 밖」으로 판정한 18,672편의 id 를 저장소의 `kci_offfield.json`(빌드 입력, 배포 제외; id 목록뿐이고 점수·벡터 없음)으로 내고, 빌더가 그 논문에는 저자 열쇠를 만들지 않는다(제목 낱말·뜻 검색에는 그대로 남는다). ④ **질문이 사람 이름뿐이면**(모든 낱말에 색인의 `~낱말` 표시 — 모든 저자 이름 + 현장비평 `people.json` 인물 이름 12,870개) 이름이 제목에 그대로 있거나 저자인 논문만 남긴다(「김현」에 「김현구 시집」, 「황종연」에 이름 글자만 비슷한 논문이 끼지 않게; 2026-12-06 부터는 편수와 관계없이 — 아래 「이름뿐인 질문」). 화면의 이유 표시는 「제목에 ○○」·「저자 ○○」로 나눠 적는다. **KCI 벡터나 서지가 바뀌면 `kci_field.py` → `build_kci_search.py` 순으로 다시 돌린다.** 남은 것: 같은 이름의 문학 연구자가 여럿이면(김현주 41편) 가르지 못한다 — 공개 서지에 저자를 구별하는 번호가 없다(KCI 연구자 ID 는 23,512편분을 비공개로 갖고 있고 공개 여부는 연구자 결정). 「한강」(강 이름)처럼 사람 이름과 같은 낱말도 못 가른다. 현대문학 판정이 틀려 빠지는 논문이 있다(황종연 9편 중 1편). 박사논문 칸(`/theses/api/search`, 다른 Worker)은 「황종연」에 황순원 논문을 돌려준다 — 이번에 손대지 않았다.
- **수집 목록의 절반 가까이가 현대문학 밖이다**: 위 판정으로는 현대문학 포함·후보 42,575편 가운데 18,672편(44%)이 고전문학·한문학·국어학·국어교육 쪽이다(공개 서지의 `selection` 으로는 갈리지 않는다 — 「온톨로지초록일치포함」에도 많다). 이웃 목록(`site/data/recommend/`)과 학풍 분석의 KCI 묶음에도 같은 논문이 들어 있다 — 범위를 줄일지는 연구자 결정.
- **벡터에서 평균을 빼지 않는다**: 한 갈래 안에서 질문 벡터와 견줄 때는 순위가 사실상 같았다(제목 벡터를 질문 삼은 자기 찾기 1위 91.4% → 문서만 뺌 92.6% → 질문도 뺌 89.5%). 유형별 평균 빼기는 여러 갈래를 한 목록에 섞는 추천(이웃 목록)에만 필요하다.
- **공개 파일** `site/data/kci/` ← `py -X utf8 build_kci_search.py`(입력은 공개 서지 `kci-citations-public.json` 뿐, 결정적): `index.json` · `bib/NNN.json`(논문 번호 = KCI id 정렬 순서, 256편씩 `[id, 제목, 저자, 학술지, 연도(, 한글로 옮긴 제목)]`) · `lex/NN.json`(제목 열쇠 → 논문 번호, `@저자 이름` → 논문 번호, `~이름으로 쓰이는 낱말` → 1; FNV-1a % 256; 500편 넘게 나오는 열쇠는 편수만). 합계 11.6MB·424파일이고 화면은 받지 않는다(Worker 가 `env.ASSETS` 로 읽는다). **낱말 열쇠 규칙(tokens·keysOf·fnv)은 빌더와 `worker/kci.mjs` 가 같아야 한다**(테스트가 대조). KCI 서지가 바뀌면 빌더 → `build_site_meta.py` → 올리기 순서로 다시 한다(논문 번호가 메타데이터에 들어 있다). `datasets.json` 에 `kci-search`(`license_key: third_party`).
- **색인에 올리는 것**(`recommend/upload_kci_vectorize.py`, 기본은 NDJSON 조각만 만들고 `--apply` 일 때만 `npx wrangler vectorize upsert`): id = KCI id, values = 제목+초록 bge-m3 벡터(저장소 밖 `추천_시안_20261205/private/kci_abs.f16.npy`), metadata = `{n, t, a, j, y, h}`(공개 서지 그대로). **초록 글·NDJSON 조각·벡터는 저장소와 공개 파일에 넣지 않는다**(`--out` 이 저장소 안이면 멈춘다).
- **평가**(`node recommend/eval_kci_search.mjs --private <private> --out <폴더> [--live]`, 결과 OneDrive `참고문헌_구축/질문형검색_20261205/`): 논문 제목을 질문 삼아 그 논문이 인용한 KCI 논문 찾기(600질의, 자기 제외, 질문 벡터 = 제목만) 상위 10 적중 — 뜻만 dev 57.0% / test 56.0% → 낱말 가중치 0.3 에서 65.0% / 58.7%(0.2~0.5 는 비슷, 낱말만은 3%; 같은 이름 거르기를 넣기 전 64.7% / 59.7% 와 같은 수준). 제목으로 자기 찾기 1위 99%. 표본 질문 20개의 상위 10편 표는 `표본_질문20_KCI.md`(질문 벡터는 운영 `/api/find` 에서 받음).
- **로컬 미리보기**: `node recommend/dev_server.mjs --private <private> --port 8774`(`.claude/launch.json` 의 `kci-search-dev`) — 정적 파일 + `/api/kci`(같은 Worker 코드를 로컬 벡터로) + `/api/find`·`/theses/api/search` 는 운영으로 넘김(`ns=1`).
- **배포 순서(연구자가 지시할 때만)**: ① `npx wrangler vectorize create kcritic-kci-abstracts-v1 --dimensions 1024 --metric cosine` ② `py -X utf8 recommend/upload_kci_vectorize.py --private <private> --out <저장소 밖 폴더> --apply`(18조각 약 400MB) 뒤 `npx wrangler vectorize info kcritic-kci-abstracts-v1` 로 42,575개 확인 ③ 브랜치를 main 에 병합·push ④ OneDrive 체크아웃 fast-forward 뒤 `npx wrangler deploy` ⑤ 라이브 확인: `/api/kci?q=김수영` 이 `sem: true`, 통합검색 세 칸, `/site/data/kci/index.json` 200, `/worker/kci.mjs`·`/recommend/*`·`/tests/*` 404. **`wrangler.jsonc` 에 색인 바인딩이 들어 있어 색인을 만들기 전에 이 브랜치를 병합하면 메인 사이트 배포가 실패한다 — ①② 를 먼저 한다.** 되돌리기는 직전 Worker 버전 재배포, 색인은 `npx wrangler vectorize delete`.
- **비용**(Cloudflare 문서 2026-10-30·11-18·12-03 판): Vectorize 질의 = (저장 벡터 42,575 + 월 질의 수) × 1,024차원 × 100만 차원당 0.01달러 → 월 1만 질의 약 0.54달러, 10만 질의 약 1.46달러. 저장 0.02달러. 질문 임베딩은 하루 무료분 안. Workers 유료 요금제(월 5달러)가 전제다 — Vectorize 가격 페이지에는 무료 칸이 있으나 Workers 가격 페이지는 「유료 요금제 전용」이라고 적어 문서가 엇갈린다. 이 계정은 박사논문 문단 색인(212만 벡터)이 무료 한도(500만 차원)를 크게 넘으므로 이미 유료일 것으로 보지만 **대시보드에서 확인하지 않았다**.
- 한계: 같은 이름의 문학 연구자는 가르지 못한다(위 「같은 이름 거르기」) · 초록 없는 논문은 제목만의 벡터 · 머리글 검색 상자(`kc.js`·`kc-shell.js`)에는 KCI 를 넣지 않았다.
- 진행 기록: 연구자가 「만들고 배포」를 지시했다가 색인을 만들기 전에 멈추고 같은 이름 문제를 먼저 고치게 했다(2026-12-05). 고친 뒤 다시 「만들고 배포」.
- **배포 (2026-12-05 저녁, 연구자 「만들고 배포」)**: ① `npx wrangler vectorize create kcritic-kci-abstracts-v1 --dimensions 1024 --metric cosine`(이 계정의 넷째 색인) ② NDJSON 18조각을 저장소 밖 임시 폴더에 만들고 OneDrive 체크아웃에서 조각마다 `npx wrangler vectorize upsert … --batch-size 2500` — 한 조각(015)이 「fetch failed」로 떨어져 다시 올렸다(upsert 라 다시 올려도 같다). `npx wrangler vectorize info` 의 벡터 수는 올린 뒤 몇 분이 지나서야 42,575 가 됐다(처리가 뒤따라온다). 올린 뒤 조각 파일은 지웠다. ③ 브랜치에 origin/main(외장하드 기록 2커밋)을 병합해 main 으로 push(a372231b) → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 14cc732c, 올라간 자산 430개 = `site/data/kci/` 424 + search 세 파일·data.html·datasets.json·void.ttl). ④ 이어서 b7fbecbf(Version 27059c27): 공개 서지 색인을 못 읽은 것을 그 isolate 가 끝날 때까지 기억하던 것을 고치고(못 읽으면 `console.warn` 을 남기고 다음 요청이 다시 읽는다), 색인을 못 읽은 결과는 `error: "lexical unavailable"` 로 표시해 캐시하지 않으며, 결과 캐시 열쇠에 판 번호를 넣었다(`worker/index.js` `KCI_CACHE` — **Vectorize 색인이나 `site/data/kci/` 를 다시 만들면 이 번호를 올린다**; 결과는 하루 동안 캐시된다). 라이브 확인: `/api/kci` 「김수영」 20편 모두 제목 일치·저자 일치 0, 「황종연」 본인 논문 8편, 「김현」 20편 모두 김현 비평 논문, 「1930년대 모더니즘 시의 도시 표상」 1위 「1930년대 모더니즘과 도시시학」; 통합검색 화면 세 칸과 「함께 읽을 글·논문」 펼침, 콘솔 오류 없음; `search.js`·`search.css`·`kc-recommend.js`·`site/data/kci/index.json`·`datasets.json` 해시 일치; `/api/find`(v 1,024·body·error)와 `/theses/api/search` 응답 그대로; `/worker/kci.mjs`·`/worker/index.js`·`/recommend/*`·`/tests/*`·`/kci_offfield.json`·`/build_kci_search.py`·`/.env`·`/CLAUDE.md`·`/worker/private/…`·`/wrangler.jsonc` 404. 되돌리기는 직전 Worker 버전(2026-12-05 f2ebaccc) 재배포 + 필요하면 `npx wrangler vectorize delete kcritic-kci-abstracts-v1`. 유료 요금제 여부는 대시보드에서 확인하지 않았다(색인 만들기·올리기는 막히지 않았다).
- **이름뿐인 질문은 세 칸 모두 「이름이 확인된 것만」 (2026-12-06, 연구자 보고 「제대로 분류가 안 된 것 같아, 김규동 검색해서 확인해봐」 — 브랜치 `claude/wizardly-colden-4c6f72`, main 미병합·미배포)**: 「김규동」을 넣으면 학술지 논문 칸은 20편 모두 김규동 논문이었지만 현장비평 칸에는 김성동·김유동·김규항·김호동 글이, 박사논문 칸에는 본문에 김규동이 나오지 않는 논문이 섞였다(「김성동」에서는 제목에 김성동이 든 논문이 16위, 「황종연」에서는 황순원 논문). 원인은 하나다 — 이름의 「뜻」은 글자 생김새라서 뜻 검색(bge-m3)이 비슷한 이름을 끌어온다. 고친 것: ① `/api/kci` 가 응답에 `names`(이름뿐인 질문이면 그 이름들, 아니면 빈 배열)를 싣는다 — 판정은 질문의 모든 낱말에 색인의 `~낱말` 표시가 있는가(`resolveTerms` 가 돌려주는 배열의 `names`; 제목·저자 열쇠가 없는 이름도 센다). 이름뿐이면 이름이 제목에 그대로 있거나 저자인 논문만 남기고, **한 편도 없으면 없다고 답한다**(전에는 3편 이상일 때만 걸렀다 — `NAME_MIN` 없앰). 응답 꼴이 바뀌어 `KCI_CACHE` 를 3으로. ② `search.js`: `/api/kci` 를 한 번만 부르고 그 `names` 를 세 칸이 함께 쓴다(못 받으면 현장비평 엔진이 질문에서 알아본 인물 이름이 질문의 전부일 때). 현장비평 칸은 엔진(`kc-find.js`, **건드리지 않음** — 글 찾기 46문항 그대로)에서 60편을 받아, 이름뿐인 질문이면 그 이름에 대한 근거가 있는 글만 남긴다: 「○○ 다룸·필자·인용」「인물 ○○」「개념어 ○○」「본문에 ○○」, 그리고 제목에 이름이 **낱말로 떨어져** 있을 때(「이상」≠「형이상학」·「이상수」; `wordIn`). 「주제 유사」「관련 어휘」「개념어에 ○○」는 근거로 치지 않는다. 창비 낱말 검색 줄도 같은 낱말 검사를 거친다. 줄마다 근거를 적는다(「김규동 다룸」「김규동 필자」; 이름뿐이 아닌 질문에도 근거가 있으면 적는다). 해제가 있는 창비 글이 두 검색에 다 걸려 두 번 나오던 것도 한 번만 보이게 했다. 박사논문 칸은 서버가 `match: "name"` 을 주면 그대로 믿고, 아니면(서버 색인에 없는 이름) 제목·저자·주요 인물에 이름이 든 논문만 남긴다. 판 번호 `?v=20261206a`. ③ 학술연구 Worker(`work/full_body_release/indexed-search.mjs`, 저장소 밖 — 백업 `work/full_body_release_backup_20261206/`): 질문이 이름뿐이면(색인 인물 용어 + 「론·의·을 다룬·에 대한」 같은 꾸밈말뿐; 「김기림 이론」「김기림의 모더니티」는 주제) 임베딩을 부르지 않고 **본문에서 그 인물이 확인된 논문만, 비중(중심성) 순으로**(제목에 이름이 든 논문 먼저) 돌려준다 — 「김규동」 653편 후보 → 116편. 색인 인물이 아니지만 논문 저자의 이름이면(황종연·권경아) 그 저자의 논문과 제목에 이름이 든 논문만. 연구 대상의 이름이면 같은 이름 저자의 논문은 섞지 않는다(본문 확인 논문 ≥ 3 × 저자 논문). 어느 쪽도 아닌 한 낱말(김성동)은 제목에 그 낱말이 든 논문을 맨 앞에. 응답에 `match: "name"`·`mode: "filtered"`·안내문(`notice`)이 붙는다. 학교·연도·지도교수 조건은 그대로 적용. 테스트 `name-question.test.mjs`(실제 색인) + 기존 테스트 3곳의 질문을 「김기림의 모더니티」로(뜻 검색 경로를 보려던 테스트라서), 37개 통과. **배포는 `npx wrangler deploy --config work/full_body_release/wrangler.jsonc`(Codex 저장소 뿌리에서) — 메인 사이트와 함께 올려야 화면의 박사논문 칸이 완성된다**(메인만 올려도 깨지지는 않는다: 화면이 제목·저자·주요 인물로 걸러 보인다). 되돌리기는 직전 버전(2026-11-29 3214f993) 재배포. 로컬 확인: `recommend/dev_server.mjs --theses <Worker 폴더>` 가 배포 전 학술연구 엔진을 로컬에서 돌린다(문단 색인은 묻지 않음). 「김규동」 = 현장비평 6편(김우창 「서정적 모더니즘의 경과」 + 김규동이 쓴 창비 글 5편) · 박사논문 116편(권경아·윤종영·안숭범 순) · 학술지 20편. KCI 평가는 그대로(인용 찾기 상위 10 적중 65.0% / 58.7%). 남은 것: 같은 이름의 다른 사람은 여전히 못 가른다(「김현」에 시인 김현의 시집 서평, 「이상」에 「이상 현실」) · 글 찾기 화면(`explore.html?p=find`)과 머리글 검색 상자는 그대로다(엔진을 고치면 46문항 평가를 다시 해야 한다) · 「후반기 동인」처럼 이름이 아닌 질문에서 현장비평 칸이 글자 일치(「크리티카 동인」「행동인」)에 끌리는 것은 손대지 않았다.
- **현장비평 줄에 태깅한 인물·개념어 (2026-12-06, 연구자 「우리가 비평은 인물이나 개념을 태깅한 것도 보여줘야지」 — 같은 브랜치, main 미병합·미배포)**: 통합검색 현장비평 칸의 줄마다 그 글에 태깅된 것을 붙인다 — 「다룬 인물」(글 자료 `subjects` 6명까지) · 「인용 인물」(`theorists` 4명까지) · 「개념어」(`concepts` 6개까지; 『창작과비평』 글은 해제 키워드라 이름표가 「키워드」), 넘치면 「외 n」. 질문에 맞은 것(이름뿐인 질문의 이름, 엔진이 알아본 인물 이름, 질문 낱말이 든 개념어)을 앞에 두고 진하게 칠한다. 인물은 인물 화면, 개념어는 개념어 화면으로 잇는다. 자료는 이미 받는 `site/data/v2/essays.json`·`people.json` 그대로라 새 파일·새 요청이 없다(`search.js` `tagsOf`·`card()` 의 `tags`, `search.css` `.tagged`·`.tg`). 해제가 없는 창비 글(웹진으로 잇는 줄)은 태깅된 것이 없어 붙지 않고, 해제는 있으나 글 자료에 없는 글(필자 보류)은 낱말 검색 색인의 키워드만 붙는다. 이름표를 글 화면의 「다룬 작가·인용 이론가」와 달리 「인물」로 쓴 것은 창비 글에 작가·이론가가 아닌 사람(정치인 등)이 많아서다. 판 번호 `?v=20261206b`. 박사논문 칸(공개 태그 `keywords`)·학술지 칸에는 붙이지 않았다(연구자가 말한 것은 비평).
- **「더 보기」 — 칸마다 결과를 더 본다 (2026-12-06, 연구자 「검색 갯수를 늘릴 수 있는 기능도 추가해서 배포해줘」)**: 세 칸의 목록 아래에 단추(`#criticism-next`·`#research-next`·`#kci-next`, `search.js` `pager()`)가 있고 누를 때마다 20편씩 더 그린다. 첫 화면은 예전 그대로다(현장비평 30편까지 · 박사논문 20 · 학술지 20). 현장비평: 엔진(`kc-find.js`, 건드리지 않음 — 받는 수만 60 → 200)과 창비 낱말 검색(10 → 100)에서 한 번에 받아 두고 화면에서만 나눠 그린다(새 요청 없음; 이름뿐인 질문은 거른 뒤의 전부). 박사논문: 검색 서버가 원래 30편씩 주므로(`options.offset`·`nextOffset`) 모자랄 때 다음 쪽을 받는다 — 서버 수정 없음, 남은 편수는 서버의 `total` 로 센다. 학술지 논문: `/api/kci?q=…&n=100`(두 값 20·100 만 받는다 — 캐시가 갈리지 않게) 을 단추를 누를 때 한 번 더 받아 이미 보인 것을 빼고 잇는다. `kciSearch` 의 `top`(상한 `TOP_MAX` 100)을 키우면 낱말로 찾은 후보가 그만큼 더 붙는다 — **뜻이 가까운 후보는 Vectorize 가 메타데이터와 함께는 한 번에 50편까지만 주므로**(Cloudflare 문서 2026-12-06 확인: 메타데이터 없이 100, 있으면 50, 쪽 넘김 없음) 50편 뒤는 제목·저자 낱말이 맞은 논문이다. 서지 묶음은 요청마다 40개까지만 읽어(하위 요청 수 한도를 모른다) 100편을 다 못 채울 수 있다(「김수영 시의 자유」 78편). 응답에 `more`(돌려준 것 말고 후보가 더 있는가)가 붙어 `KCI_CACHE` 를 4로. 판 번호 `?v=20261206c`.
- **배포 (2026-12-06, 연구자 「추가해서 배포해줘」)**: 이름뿐인 질문(8f8c4e98)·태깅 표시(4f9b7967)·「더 보기」(516e5c7f)를 함께 올렸다. main 516e5c7f → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 97b72302, 올라간 자산 3개 = search.html·search.js·search.css) + 학술연구 Worker `npx wrangler deploy --config work/full_body_release/wrangler.jsonc`(Version 54f18b4c, 직전 3214f993; 테스트 37 통과). 라이브 확인: `/api/kci` 「김규동」 20편·`names:["김규동"]`·`more:true`, `n=100` 28편(전부); 「김수영」 `n=100` 100편; 「김수영 시의 자유」 `n=100` 78편; `/theses/api/search` 「김규동」 `match:"name"` 116편·30편씩 `nextOffset`, 「황종연」 본인 논문 1편, 「김기림의 모더니티」 뜻 검색 535편 후보 그대로; search.js·search.css 해시 일치, search.html 이 `?v=20261206c` 를 부르고 단추 셋; `/api/find` 응답(v 1,024·body·error) 그대로; `/.env`·`/CLAUDE.md`·`/build.py`·`/worker/*`·`/tests/*`·`/recommend/*`·`/kci_offfield.json`·`/wrangler.jsonc` 404. 되돌리기는 메인 27059c27·학술연구 3214f993 재배포.
- **다음 일(논의 중, 미구현) — 이름을 찾으면 그 인물의 연구 동향과 키워드를 함께 (2026-12-06, 연구자 「김규동을 검색하면 그 김규동에 대한 연구 트렌드와 키워드를 같이 보여줄 수 있는 방법을 고민해보자」)**: 확인한 것 — 수집해 둔 KCI 기록(`참고문헌_API/ART*.xml`)에 저자 키워드(`keyword-group`)·피인용 수(`citation-count`)가 들어 있다(공개 서지 `kci-citations-public.json` 에는 아직 없음). 제목 낱말만으로는 키워드가 약하다(조사 붙은 낱말·「연구」「중심으로」). 공개 자료만으로 세어 본 「김규동」: 학술지 논문 제목 28편 가운데 15편이 2025년 이후(1925년생 — 탄생 100주년), 박사논문은 본문 확인 116편, 현장비평은 다룬 글 1편. 제안은 인물별로 미리 계산한 작은 파일(연도별 편수·시기별 키워드·함께 연구되는 인물·많이 인용된 논문)을 통합검색 맨 위와 인물 화면에 보이는 것 — 생성형 LLM 없이. 결정 대기: KCI 저자 키워드를 공개 파일에 실을지(KCI 서지의 일부, 공공누리 출처표시), 어디에 보일지, 이름이 아닌 주제 질문까지 넓힐지.
- **연구 동향 띠 — 시안 (2026-12-06, 연구자 「시안 만들기」 → 같은 날 「배포」)**: 통합검색에서 질문이 한 사람의 이름뿐이면(`/api/kci` 의 `names` 가 하나) 세 칸 위에 「○○ 연구 동향」 띠를 그린다(`kc-trend.js` `KcTrend.render`, `search.html` `#trend`; 묶음이 없는 이름이면 아무것도 안 보인다). 띠의 구성(같은 날 연구자 「디자인적으로는 더 뛰어나게 못하려나?」로 다시 짬): 옅은 바탕 위 흰 카드 — ① 머리: 이름, 한 줄 요약, 세 갈래 편수 타일. **한 줄 요약은 정해 둔 틀에 숫자를 넣은 것**이다(지어내는 문장이 아니다): 가장 많은 해(한 해에 30% 이상이 몰리면 「31편 가운데 13편이 2025년」), 마지막 시기에 새로 붙은 키워드, 시기마다 30편이 넘는 인물은 바로 앞 시기와 견줘 비중이 1.5%p 넘게 늘거나 준 키워드. ② 연표: 세 갈래를 한 연도 축에 층층이 놓은 막대(세로 눈금은 갈래마다 따로이고 꼭대기는 적어도 5편; 학술지 논문의 2000년 이전은 빗금 「수집 범위 밖」; 연표 어디든 손을 올리면 그 해의 세 갈래 편수를 한 줄로 읽는다; 「표로 보기」). ③ 키워드의 변화: 줄 = 저자 키워드 8개(처음 나온 시기 순), 칸 = 2000년대·2010년대·2020년대, 칸의 숫자는 편수. 색은 시기마다 30편이 넘으면 그 시기 논문 가운데 비율, 아니면 편수(적은 편수에서는 비율이 한두 편에 출렁인다) — 범례가 어느 쪽인지 적는다. 키워드를 누르면 「이름 키워드」로 다시 찾는다. 아래에 박사논문 태그·비평 개념어 한 줄씩. ④ 함께 다뤄진 인물(막대 7명까지) ⑤ 많이 인용된 학술지 논문 3편. ③④⑤는 접을 수 있고(좁은 화면에서는 접힌 채 시작, 손대면 localStorage `kc-trend-fold` 로 기억), 집계 방법과 한계는 맨 아래 펼침에 있다. 생성형 모델은 쓰지 않는다 — 세기만 한다. **색은 사이트 체계(kc.css) 그대로**(연구자 「색상은 전체적인 페이지 구성 디자인에 맞춰줘」): 흰 바탕에 테두리 카드(`.panel` 과 같은 1px 선·`--r`), 「연구 동향」 머리말은 강조색, 연표의 막대는 먹색이고 가장 많은 해 하나만 강조색(같은 편수의 해가 여럿이면 칠하지 않는다), 키워드 표는 개념어 색(`--t-concept`)의 옅고 진함, 함께 다뤄진 인물의 막대는 작가 색(`--t-writer`) — 아래 현장비평 칸의 태그 색과 같다. 새 색을 들이지 않는다. 자료 `site/data/trend/`(index.json + 이름 해시 64조각, 인물 954명·0.9MB) ← `py -X utf8 build_name_trends.py --kci-records <KCI_현대문학_2000-2026/참고문헌_API> --kw-cache <저장소 밖>/kci_keywords.json --thesis-index <학술연구 Worker>/private/index.json --as-of YYYY-MM-DD`(결정적; 이번 캐시는 OneDrive `참고문헌_구축/연구동향_시안_20261206/private/`). 세는 규칙: 학술지 논문 = 제목에 이름이 낱말로 있거나(세 글자 이상은 낱말 앞머리도 — 김수영론) 저자 키워드가 그 이름인 논문; 박사논문 = 공개 태그의 주요 인물·제목·본문 비중 0.1 이상(`tm` 은 본문에 이름이 나오는 논문 수 — 박사논문 칸의 편수와 같다); 현장비평 = 다룬 글. 묶음을 만드는 이름은 현장비평 인물 + 박사논문 공개 태그 인물 가운데 한글 2~6자이고 세 갈래 합이 3편 이상인 이름. **두 글자 이름은 보통명사와 겹친다** — 다룬 글·공개 태그로 인물임이 확인된 이름만 낱말로 세고, 「은유·모순·구상·이성·정원·지연·고원·유정」(`COMMON`)은 낱말로 세지 않으며, 두 글자 이름의 학술지 논문은 현대문학으로 판정된 논문에서만 센다. 저자 키워드는 KCI 기록의 `keyword-group` 에서 한글 쪽만 뽑아 인물별 편수로 합쳤다(이 PC 에 기록이 있는 33,906 / 42,575편; 논문별 키워드는 공개 파일에 싣지 않는다 — 연구자 결정 전). 인용 수는 이미 공개된 `cited_by_in_corpus`. 「김규동」: 학술지 31편(2025년 13편 — 1925년생, 탄생 100주년)·박사논문 4편(본문 언급 116편)·현장비평 1편, 키워드 모더니즘·실향민·통일·분단·현대성, 함께 다뤄진 인물 박인환·김경린·김기림·조향. 테스트 `tests/name-trend.test.cjs`. **질문이 없는 첫 화면에는 「김수영」을 예시로 띄워 둔다**(연구자 「예시 대시보드를 김수영으로 해서 띄워두자」; `search.js` 맨 끝, `KcTrend.render(…,{example:true})` — 머리말에 「예시」와 「김수영으로 찾아보기 →」가 붙고, 찾기 시작하면 지운다). 판 번호 `?v=20261206g`(search.html 의 네 파일). 「데이터와 출처」에는 `name-trends`(학술연구 묶음, `license_key: data` + `rights_caveat` — CC BY 는 이 사이트가 센 편수에만)로 등록했고 `build_site_meta.py` 가 규모·기준일을 `site/data/trend/index.json` 에서 읽는다. **KCI 기록이나 공개 서지·박사논문 태그·글 자료가 바뀌면 `build_name_trends.py` → `build_site_meta.py` 순으로 다시 돌린다.** 결정 대기: 띠의 높이(넓은 화면 약 830px, 아래 세 칸을 접으면 약 400px)를 처음부터 접어 둘지 · 인물 화면(`entity.html?t=person`)에도 붙일지 · 외국 이론가(「발터 벤야민」처럼 띄어 쓴 이름)와 주제 질문으로 넓힐지 · 논문별 저자 키워드 공개.
- **배포 — 연구 동향 띠 (2026-12-06, 연구자 「배포」)**: main abe0581c → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 7a7cc74c, 올라간 자산 70개 = `site/data/trend/` 65 + kc-trend.js·search.html·search.js·data.html·datasets.json·void.ttl; Worker 코드는 그대로). 라이브 확인: kc-trend.js·search.js·`site/data/trend/` index·조각·datasets.json·void.ttl 해시 일치, search.html 이 `?v=20261206g` 네 파일과 `#trend` 를 가짐, 라이브 묶음에서 김수영 [429, 78, 81]·김규동 [31, 4, 1], `/data` 에 「인물별 연구 동향 (시안)」, `/build_name_trends.py`·`/build_site_meta.py`·`/.env`·`/CLAUDE.md`·`/worker/*`·`/tests/*`·`/kci_offfield.json` 404. 화면 그리기는 같은 파일로 로컬 미리보기에서 확인했다(라이브 화면은 따로 열어 보지 않음). 되돌리기는 직전 버전 97b72302 재배포.
- **배포 뒤 「검색하면 연구 동향이 안 보인다」 (2026-12-06 연구자 보고) — 브라우저가 배포 전의 `/api/kci` 응답을 하루 동안 다시 썼다**: 응답에 `cache-control: public, max-age=86400` 을 붙여 두어, 배포 전에 한 번 찾아 본 질문(「김규동」)은 `names` 가 없는 옛 응답이 그대로 쓰였다 — 연구 동향 띠도, 이름뿐인 질문 거르기도 그 질문에서는 안 먹었다(처음 찾는 이름은 정상). 고친 것(커밋 a047b4e7): 요청 주소에 판 번호(`search.js` `KCI_API`, `/api/kci?v=2&q=…` — **응답 꼴을 바꾸면 올린다**), 응답은 브라우저에 5분·서버 결과 캐시에 하루(`max-age=300, s-maxage=86400`), 띠는 서버 응답을 기다리지 않고 질문 그대로 먼저 찾는다. **API 응답 꼴을 바꾸는 배포를 할 때는 브라우저에 남은 옛 응답을 생각할 것.**
- **연구 동향 띠를 외국 이름·주제로 넓힘 + 추천 시안 (2026-12-06, 연구자 「띄어쓴 외국이름 주제 넓혀줘야지 나머지는 너 추천 시안 보여줘」 → 같은 날 「함께 배포」)**: `build_name_trends.py` 를 다시 썼다 — 묶음의 열쇠 = `key_of()`(한글·숫자·영문만 남겨 붙여 씀; `kc-trend.js` `key()` 와 같아야 한다), 묶음 종류는 인물(`t` 없음)·주제(`t:"c"`)·가리킴(`{to}`), 보이는 이름은 `nm`. ① 띄어 쓴 이름(「발터 벤야민」): 붙여 쓴 온이름이 제목·키워드에 있으면 세고, 성(마지막 낱말)으로는 근거가 있을 때만 센다(`surname_ok`) — 성만으로 따로 올라 있는 인물이 있고 Wikidata 번호가 서로 다르지 않을 때(둘을 한 묶음으로 합친다: 벤야민·푸코·라캉 등), 또는 따로 올라 있지 않으면 온이름이 논문에 실제로 나오고 성이 세 글자 이상·주제어가 아니며 성만 나오는 논문이 온이름 논문의 10배 이하일 때. 처음에는 조건 없이 성으로 셌다가 「러시 도시」가 도시 논문 197편을, 「와다 하루키」가 무라카미 하루키 글을 가져가서 조였다. 성이 다른 띄어 쓴 이름과 겹치면(엘리엇·제임스) 성으로는 찾히지 않는다. ② 주제: 저자 키워드 20편 이상·현장비평 개념어 5편 이상·박사논문 태그 개념어 10편 이상인 말 가운데 인물 이름이 아니고 `STOP_TOPICS`(연구·소설·양상 …)가 아니며 학술지 논문 2,500편 이하로 걸리는 말. 학술지 논문은 현대문학으로 판정된 논문에서만 세고(국어학의 「은유」를 거른다), 제목 낱말은 그 말 그대로이거나 조사·「론」「적」이 붙은 것만(「여성」이 「여성주의」를 세지 않는다). `COMMON`(은유·모순 …)은 이제 인물이 아니라 주제다. ③ 현장비평 편수는 「다룬 글」에서 「다루거나 인용한 글」(subjects ∪ theorists)로 넓혔다(이론가의 묶음이 비지 않게). 결과: 인물 1,684 · 주제 1,204 · 가리킴 144 · 2.7MB. 화면: 질문 그대로(`KcTrend.render(q)`) 찾으므로 「발터 벤야민」「벤야민」「모더니즘」「4.19혁명」에 띠가 뜨고, 주제 묶음은 머리말에 「주제」, 카드 제목이 「함께 붙는 키워드의 변화」「많이 다뤄진 인물」로 바뀐다. **추천 시안(같은 브랜치)**: (가) 아래 세 칸(키워드·인물·논문)은 넓은 화면에서도 접힌 채 시작하고 접힌 줄에 키워드 다섯 개를 맛보기로 보인다(띠 높이 약 450px, 펼치면 기억) (나) 인물 화면(`entity.html?t=person`)의 이름 아래에 같은 띠를 끼워 넣는다(`{embed:true}` — 큰 이름 대신 「연구 동향」 제목; 학술지 논문이나 박사논문이 있는 인물에만). 판 번호 `?v=20261206i`. 테스트 `tests/name-trend.test.cjs`(60개 통과). 남은 것: 통합검색의 세 칸은 「발터 벤야민」을 두 낱말 이름으로 읽어 박사논문 칸이 비고(「벤야민」은 정상) — 띠와 별개인 이름 판정의 문제 · 개념어 화면(`entity.html?t=concept`)에는 주제 띠를 붙이지 않았다 · 표기가 다른 같은 주제(모더니티·현대성)는 따로 센다.
- **배포 — 캐시 수정 + 외국 이름·주제 + 추천 시안 (2026-12-06, 연구자 「함께 배포」)**: main 11820801 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 671b01ae, 올라간 자산 72개; Worker 는 `/api/kci` 의 캐시 머리말만 바뀜). 라이브 확인: kc-trend.js·search.js·`site/data/trend/` index·조각·datasets.json·void.ttl 해시 일치, search.html 과 entity.html 이 `?v=20261206i` 의 kc-trend.js 를 부름; 옛 응답이 남아 있던 그 브라우저에서 「김규동」에 띠와 이름 판정(학술지 「이름이 제목에…」, 박사논문 116편)이 뜨고, 「발터 벤야민」(55·12·82)·「모더니즘」(주제, 265·96·29)에 띠, 「김수영 시의 자유」에는 안 뜸, 인물 화면(김수영)에 「연구 동향」(429·78·81); 새 질문의 `/api/kci` 응답 머리말 `max-age=300, s-maxage=86400`(배포 전에 서버 캐시에 든 질문은 하루 동안 옛 머리말로 나간다); 비공개 경로 404. 되돌리기는 직전 버전 7a7cc74c 재배포.
- **띄어 쓴 이름으로 물으면 학술지·박사논문 칸은 성으로 찾는다 (2026-12-06, 연구자 「고쳐줘」 → 같은 날 「배포」)**: 「발터 벤야민」을 넣으면 `/api/kci` 가 「발터」「벤야민」 두 이름으로 읽어, 박사논문 칸은 두 낱말이 다 든 논문만 남기느라 비고(「벤야민」은 448편) 학술지 칸에는 다른 「미셸」의 논문이 섞였다. 고친 것: 연구 동향 묶음의 인물에 `al`(성만으로도 세는 인물의 성 — `surname_ok` 를 통과한 인물만)을 싣고, `search.js` 가 띄어 쓴 이름 꼴의 질문(2~4낱말)이면 묶음을 먼저 읽어 질문이 그 인물의 온이름과 같을 때 학술지·박사논문 칸의 질문을 성으로 바꾼다(`qn`; 상태 줄에 「○○으로 찾음」). 현장비평 칸은 온이름 그대로 찾는다(이름 판정만 성으로). 성이 다른 인물과 겹쳐 `al` 이 없는 이름(T. S. 엘리엇·와다 하루키)은 그대로다. 「미셸 푸코」의 박사논문 칸은 여전히 0편인데, 「푸코」가 박사논문 검색 색인의 인물 용어가 아니고 제목·공개 태그에 「푸코」가 든 논문이 없어서다(연구 동향의 박사논문 0편과 같다). 판 번호 `?v=20261206j`(search.html).
- **배포 — 띄어 쓴 이름 수정 (2026-12-06, 연구자 「배포」)**: main 1783bb04(Version 383654e7) 뒤 라이브에서 「미셸 푸코」는 고쳐졌으나 「발터 벤야민」은 그대로였다 — 그 브라우저가 배포 전에 받은 연구 동향 조각(`site/data/trend/16.json`, 성 `al` 이 없던 것)을 다시 썼기 때문이다(`_headers` 의 `/site/data/*` 10분 + 일주일 stale-while-revalidate). 그래서 `kc-trend.js` 가 자료 주소에 제 판 번호를 붙이게 했다(`document.currentScript` 의 `?v=` → `/site/data/trend/NN.json?v=…`; main 97fcadd5, Version 41d32047, 판 번호 `?v=20261206k` — search.html 네 파일과 entity.html 의 kc-trend.js). **연구 동향 묶음을 다시 만들어 배포할 때는 search.html 과 entity.html 의 `?v=` 를 함께 올린다**(테스트가 두 화면이 같은 판인지 본다) — 올리지 않으면 다시 들른 사람에게 옛 묶음이 보인다. 라이브 확인(같은 브라우저): 「발터 벤야민」 박사논문 448편·학술지 20편(「벤야민으로 찾음」)·현장비평 83편·띠, 「미셸 푸코」 학술지 12편(「푸코로 찾음」), 「김규동」 그대로(116편). 되돌리기는 671b01ae 재배포.
- **이 검색은 Claude API 를 쓰지 않는다 (2026-12-06 연구자 질문 「AI 클로드 API 활용한 검색시스템이지?」에 답함)**: 질문마다 부르는 것은 Cloudflare Workers AI 의 bge-m3 임베딩과 Vectorize 색인·낱말 일치 계산뿐이고, 연구 동향은 미리 센 집계다(한 줄 요약은 틀에 숫자를 넣은 것). 생성형 답변 층을 얹을지는 연구자 결정(비용·키 관리) — 2026-12-05 결정은 「질문형 통합 검색만」.
- **「AI 기반 검색 켜기」 스위치 — Claude API (2026-12-12, 연구자 지시 「검색기능에 ai기반검색키기를 해줄래? 클로드 api저번에 제공한걸 활용해줘」 — 학맥·학풍 세션이 전달; 2026-12-12 배포 — 바로 아래 줄)**: **이 지시는 앞의 두 결정을 연구자가 바꾼 것이다** — 2026-12-05 「질문형 통합 검색만(생성형 LLM 을 쓰지 않는다)」과 글 찾기의 「DeepSeek(질문 해석·재순위)은 쓰지 않는다」. 바뀐 범위는 통합검색의 스위치 하나다: **기본 꺼짐**이고 꺼져 있으면 검색은 예전과 같다(글 찾기 화면 `explore.html?p=find`·머리글 검색·`kc-find.js`·`/api/find`·`/api/kci`·학술연구 Worker 는 건드리지 않았다). 틀은 근대잡지(modernmag.kr) 추천에서 연구자가 승인한 것을 따랐다(`작업도구/추천/README.md` 「언어 모델을 DeepSeek → Claude Sonnet 으로」): 모델 `claude-sonnet-5-5`, 생각 깊이 `low`, 거절 때 대체 모델로 한 번 더(`fallbacks: "default"`), 한 질문에 두 번 호출, 하루 토큰 상한 150만. **흐름**(`search.js` `aiFlow`, 스위치가 켜졌을 때만 만들어진다): ① `POST /api/ai {op:"parse", q}` — 질문 해석(찾는 내용 한 문장·검색용 재표현·인물·개념·시기; 세 칸의 기본 검색은 기다리지 않고 예전처럼 먼저 그린다) ② 세 칸이 다 그려지면 해석이 내놓은 검색어로 칸마다 한 번 더 찾아 아직 없는 것을 8편까지 후보에 더하고(이름뿐인 질문은 보강하지 않는다) ③ `POST /api/ai {op:"rerank", q, topic, c:{e,t,k}}` — 칸마다 앞 20편의 서지를 보내 **갈래마다 따로** 다시 줄 세우고 줄마다 「AI 추천 이유」를 붙인다(세 칸의 순위를 섞지 않는 원칙 그대로; 모델이 고르지 않은 줄은 원래 순서로 뒤에 남는다). 검색창 아래 한 줄(`#ai-status`)에 해석과 안내를 적는다. **Claude 로 가는 것**: 질문과, 줄에 이미 보이는 공개 서지뿐 — 제목·필자·연도·지면, 현장비평의 다룬 인물·개념어, 창비 글의 공개 해제 요지, 박사논문 공개 태그(`search.js` 의 `cand`; 서버 `cleanCandidates` 가 정해진 칸·길이로만 받는다). 비평 원문·박사논문 본문·`worker/private`·KCI 초록은 이 경로에 없다(읽는 코드가 없다). 초록 없이 재순위 품질이 모자라면 보내지 말고 연구자 결정으로 올릴 것. 돌려주는 것은 후보 번호와 90자 이내의 이유·안내문뿐이다. **서버** `worker/ai.mjs`(Cloudflare 에 기대지 않는 본체: 프롬프트 `PARSE_SYS`·`RERANK_SYS`, 오남용 가드 `allowed`, `handleAi`, `claudeCall`) + `worker/index.js` `handleAiRoute`(`GET /api/ai` → `{on, why}` — 키가 없으면 화면이 스위치를 아예 보이지 않는다, 상한에 닿았으면 꺼 둔 채 알린다). 키는 Worker 비밀값 `ANTHROPIC_API_KEY` 로만 읽는다 — **연구자가 OneDrive 체크아웃에서 직접 `npx wrangler secret put ANTHROPIC_API_KEY` 를 실행한다. 키를 파일·로그·기록에 적지 말 것**(다른 세션 기록이나 근대잡지 서버에서 꺼내 오지도 않는다). **비용 방어**: 하루 토큰 상한 150만(`wrangler.jsonc` `vars.AI_DAILY_TOKENS`)·하루 질문 300개(`AI_DAILY_QUESTIONS`)·같은 IP 분당 8번(인스턴스 메모리)·같은 질문은 하루 캐시(열쇠는 해시 — 질문 글이 주소에 없다; 프롬프트나 응답 꼴을 바꾸면 `AI_CACHE` 를 올린다)·봇 UA 와 다른 사이트에서 온 요청(Origin)은 받지 않음·본문 4만 자 상한. 세는 값은 D1 `tally` 표의 `who='ai'` 줄(k = tok·q·call)에 날짜별 숫자로만 둔다 — 새 표를 만들지 않고, IP·질문 글은 저장하지 않는다(통계 화면의 `who` 묶음에 `ai` 가 하나 더 보인다). 세는 곳을 못 읽으면 쓰지 않는다. 키 없음·상한·분당 상한·자료 찾기가 아닌 질문·호출 실패는 모두 `{ai:false, why}` 이고 화면은 한 줄로 알린 뒤 기본 결과를 그대로 둔다. **공식 SDK 를 쓰지 않고 같은 요청을 fetch 로 보낸다**: `@anthropic-ai/sdk` 1.20.0 을 묶으면 Worker 묶음이 gzip 249KiB(줄여도 119KiB) 늘어나는데 지금 묶음이 2,889KiB 라 무료 한도 3,072KiB 를 넘거나 턱밑이 된다(2026-12-12 측정; 요금제는 대시보드에서 확인하지 않았다). 유료(10MB)로 확인되면 `claudeCall()` 하나만 SDK 의 `client.beta.messages.create`(같은 인자)로 바꾸면 된다. **고지**: 스위치 곁(질문과 후보 서지가 미국 Anthropic 의 Claude API 로 전송된다, 원문·초록·본문은 보내지 않는다)과 `data.html` 「방문자에게서 받는 정보」의 「AI 기반 검색」 칸. 켠 것은 그 탭에서만 기억한다(sessionStorage `kc-ai`). **확인한 것**: 테스트 `tests/ai-search.test.cjs`(모의 응답 — 키 없음·상한·캐시·분당 상한·실패·요청 꼴·금지 칸·세는 값·Origin; 68개 통과), 로컬 미리보기 `kci-search-dev` 에 `--ai mock`(Claude 를 부르지 않는 모의 응답)으로 켜기·끄기·이름뿐인 질문·재순위 표시. **확인하지 못한 것: 실제 Claude 호출**(이 PC 에 키를 두지 않았다) — 요청 꼴은 근대잡지에서 돌고 있는 것과 같되 머리말 `anthropic-version: 2026-10-21` 과 직접 HTTP 라는 점이 다르다. 첫 실제 호출은 `npx wrangler tail` 로 볼 것(실패하면 응답의 `status` 에 HTTP 코드가 실린다). 로컬에서 실제로 불러 보려면 연구자가 환경변수를 넣고 `--ai live` 로 미리보기 서버를 켠다(비용이 든다). **비용 어림**(Claude Sonnet 5.5 입력 100만 토큰 2달러·출력 10달러 — claude-api 스킬의 2026-11-03 표): 질문 하나 = 해석(입력 약 700·출력 약 300) + 재순위(입력 6천~9천·출력 1천5백~2천5백, 출력에는 생각 토큰 포함) ≈ 8천~1만 2천 토큰 ≈ 3~5센트. 하루 상한 150만 토큰이면 질문 130~190개에서 닿고 보통 하루 5~7달러, 전부 출력으로 쳐도 15달러를 넘지 않는다. **배포할 때**(연구자가 지시할 때만): 브랜치 병합·push → OneDrive 체크아웃 fast-forward → `npx wrangler deploy` → 연구자가 `npx wrangler secret put ANTHROPIC_API_KEY`(키를 넣기 전에는 스위치가 안 보이므로 순서는 어느 쪽이 먼저여도 된다) → 라이브에서 `GET /api/ai` 가 `{on:true}`, 스위치로 한 질문. D1 표는 손대지 않는다. 판 번호 `?v=20261212a`. 남은 것: 추천 이유는 서지만 보고 쓴 것이라 글의 실제 내용과 다를 수 있다(자료 안내에 적음) · 품질 평가(46문항·인용 찾기)는 실제 호출이 있어야 잴 수 있다 · 글 찾기 화면과 머리글 검색에는 스위치가 없다 · 영어 화면 문구 없음.
- **배포 — AI 기반 검색 스위치 (2026-12-12, 연구자 「병합하고 배포」; 그 전에 학맥·학풍 세션에서 「다만들어지면 검증하고 배포하자」)**: 배포 전 검증(테스트 68, main 에서 fast-forward, 차이에 키·원문·비공개 파일 없음, 빌드 시험 gzip 2,893KiB / 한도 3,072KiB, 운영 D1 `tally` 표 확인, 비밀값 이름 `ANTHROPIC_API_KEY` 확인 — 값은 보지 않음) 뒤 main c4252109 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version caefb040, 올라간 자산 5개 = search.html·search.js·search.css·entity.html·data.html). 직전 버전은 530c8889(연구자가 키를 넣으며 생긴 버전, 코드는 707cec80 과 같음) — 되돌리기는 그 버전 재배포. 라이브 확인: search.js·search.css 해시 일치, 화면이 `?v=20261212a` 를 부르고 스위치는 숨긴 채·꺼진 채 시작, `GET /api/ai` `{on:true}`(no-store), `/api/kci`·`/api/find` 응답 꼴 그대로, 다른 사이트 Origin 403·오남용 질문 scope·PUT 405, `/.env`·`/CLAUDE.md`·`/build.py`·`/worker/index.js`·`/worker/ai.mjs`·`/worker/private/…`·`/tests/…`·`/recommend/…`·`/wrangler.jsonc`·`/.dev.vars`·원문 XML 404. **실제 Claude 호출은 실패했다 — Anthropic 이 401(인증 오류)을 돌려준다**: Worker 에 넣은 키 값을 Anthropic 이 받지 않는다(값은 보지 않았다; 401 은 인증 단계의 오류라 요청 꼴 문제가 아니다). 그 상태에서 확인한 것: `POST /api/ai` 가 `{ai:false, why:"error", status:401}`, 라이브 화면은 스위치를 켜면 「AI 응답을 받지 못해 기본 검색 결과를 보입니다」 한 줄과 함께 세 칸이 꺼졌을 때와 같은 결과를 보이고, D1 에는 그날 `q`·`call` 이 숫자로 세어진다(토큰 0 — 401 은 과금되지 않는다). 재순위 품질·실제 토큰 사용량·비용은 아직 재지 못했다. **키를 다시 넣을 때**: Claude Console 에서 만든 API 키(Claude API 용)를 따옴표·공백 없이 OneDrive 체크아웃에서 `npx wrangler secret put ANTHROPIC_API_KEY`. 다시 넣으면 배포 없이 바로 적용된다. **보완(브랜치에만, 미배포)**: Anthropic 이 키를 받지 않으면(401·403) 그 인스턴스는 10분 동안 키가 없는 것처럼 군다 — 스위치가 숨고 부르지도 세지도 않는다(`worker/index.js` `aiAuthFailed`; 비밀값을 다시 넣으면 새 버전이라 바로 풀린다). 실패한 까닭(HTTP 코드·오류 종류만, 키·질문 없음)을 `console.warn` 으로 남겨 `npx wrangler tail` 이나 대시보드 로그에서 볼 수 있다. 지금 라이브는 이 보완 전이라 키가 고쳐질 때까지 스위치가 보이고 켜면 위 안내가 뜬다.
- **첫 화면 검색에도 AI 스위치 (2026-12-12, 연구자 「넣었고 메인검색에도표시해줘」 — 같은 날 배포, 아래 줄)**: `index.html` 의 큰 검색창(`form.bigsearch`, 통합검색으로 넘어간다) 아래에 통합검색과 같은 스위치·고지를 둔다. 이 화면은 `GET /api/ai`(상태 확인)만 부르고 Claude 는 부르지 않는다. 켠 것은 통합검색과 같은 열쇠(sessionStorage `kc-ai`)로 그 탭에서만 기억해, 「함께 찾기」로 넘어간 통합검색이 켜진 채 열린다. 스위치 모양(CSS)은 `search.css` 의 `.ai-switch` 규칙을 `index.html` 의 `<style>` 에 그대로 옮긴 것이다 — **한쪽을 고치면 다른 쪽도 고친다**(HTML 에 넣은 까닭: `kc.css` 는 브라우저에 10분 + 일주일 남아 새 화면에 옛 스타일이 붙는다). 머리글의 작은 검색 상자(`kc.js`·`kc-shell.js`)와 글 찾기 화면에는 붙이지 않았다. **같은 때 다시 확인한 실제 호출: 여전히 401** — 연구자가 「넣었고」라고 한 뒤에도 메인 Worker `kcritic` 의 버전 목록에 비밀값 변경이 2026-12-12 05:54(UTC) 하나뿐이고 그 뒤로는 배포(06:05, caefb040)만 있다. 즉 새 키가 이 Worker 에 들어오지 않았다(다른 폴더·다른 Worker 에 넣었거나 명령이 끝나지 않았을 수 있다). 연구자가 채팅에 붙인 값은 `apikey_…` 꼴의 키 ID 였다 — 실제 키는 `sk-ant-` 로 시작하고 만들 때 한 번만 보인다. 키 ID 를 비밀값으로 넣으면 401 이 난다.
- **배포 — 첫 화면 스위치 + 키 거절 보완 (2026-12-12, 연구자 「올리고 배포」)**: main f63ec49b → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 273fddde, 올라간 자산 1개 = index.html; 직전 caefb040). 라이브 확인: 첫 화면에 스위치가 숨긴 채·꺼진 채 들어 있고 상태 확인(GET)만 함, search.js·search.css 해시 일치, 비공개 경로 404. **키는 그대로 401**(비밀값 변경 기록 없음). **이 배포의 키 거절 보완은 라이브에서 먹지 않았다**: 거절 표시를 인스턴스 메모리에만 두었는데 요청이 여러 인스턴스로 흩어져, 401 뒤에도 `GET /api/ai` 가 `{on:true}` 이고 다음 질문이 또 Anthropic 을 불렀다. 고친 것(브랜치에만, 미배포 — 이어서 올리려던 push·배포가 자동 승인 단계에서 막혀 연구자 지시를 기다린다): 표시를 Cache API 에도 두고(`worker/index.js` `aiAuthFlag`·`aiKeyRejected`), 표시의 주소에 Worker 버전 번호(`wrangler.jsonc` `version_metadata` 바인딩 `CF_VERSION`)를 넣어 비밀값을 다시 넣으면(새 버전) 바로 풀리게 했다. 키에서 만든 값은 쓰지 않는다. Cache API 는 데이터센터마다 따로라 다른 지역에서는 한 번씩 실패한 뒤 숨는다. **Worker 인스턴스의 메모리에 둔 상태는 요청 사이에 공유된다고 믿지 말 것**(분당 상한 `aiLimited` 도 같은 한계가 있다 — 하루 상한은 D1 이라 괜찮다).
- **AI 답변 칸 — 세 칸 위 (2026-12-12, 연구자 「통합검색과 메인검색에서 ai가 판단해서 질문에 대한 대답을 답하는 칸을 현장비평 박사논문 학술지논문위에탭하나 추가하자」 — 같은 날 배포, 아래 「배포 — AI 답변 칸」)**: **이 지시로 2026-12-05 결정 「생성형 답변 없음」이 바뀌었다** — 범위는 「AI 기반 검색 켜기」가 켜졌을 때뿐이고, 꺼져 있으면 칸은 숨겨진 채 비어 있다. 호출을 늘리지 않았다: 재순위 호출(`op:"rerank"`)이 답도 함께 쓴다(`answer`, 700자까지; 질문 하나에 여전히 두 번 호출, 출력이 300~500토큰쯤 늘어 질문당 약 0.3~0.5센트 더). **답 쓰는 규칙**(`worker/ai.mjs` `RERANK_SYS`): 보낸 후보의 서지·다룬 인물·개념어·공개 요지에서 읽히는 것을 바탕으로 3~6문장, 널리 알려진 문학사적 사실은 짧게 보탤 수 있으나 확실하지 않으면 쓰지 않는다, 연도·서지·수치·인용을 지어내지 않는다, 후보에 없는 글·논문을 만들어 내지 않는다, 제목만 보고 논지를 단정하지 않는다, **작품이나 글의 문장을 옮겨 적지 않는다**(시 구절·본문 인용 금지 — §1 「원문 문장을 돌려주는 경로를 만들지 말 것」과 같은 뜻), 후보가 모자라면 그렇다고 밝힌다. 근거는 문장 끝에 `[비평 2]`·`[박사 1]`·`[학술지 3]`(번호 = 보낸 후보의 순서)로 가리키고, 서버 `shapeAnswer` 가 그 꼴만 남기고 없는 번호는 지운다. 화면(`search.js` `answerBox`, `search.html` `#ai-answer` — 연구 동향 띠 위): 표시를 나온 순서대로 1, 2, 3… 번호 단추(그 자료로 가는 링크)로 바꾸고 아래에 근거 자료 목록과 「서지·태그·공개 요지만 보고 쓴 답이라 실제 내용과 다를 수 있다」는 안내를 붙인다. 글자는 모두 textContent 로만 넣는다. `PARSE_SYS` 의 범위도 넓혔다: 한국 문학의 작가·작품·개념·문학사·비평·연구에 관한 질문은 범위 안(예전에는 「일반 상식 질문에 답하라」가 범위 밖이라 질문형이 걸러질 수 있었다). 응답 꼴이 바뀌어 `AI_CACHE` 2, 판 번호 `?v=20261212b`. 「메인검색」은 첫 화면 검색창이 통합검색으로 넘어가므로 거기서 켠 채 찾으면 통합검색의 답변 칸이 뜬다(첫 화면 자체에는 결과가 없어 칸을 두지 않았다). 고지 문구(스위치 곁 두 화면·`data.html`)에 「답변을 쓰고」를 넣었다. **확인한 것**: 테스트 68, 로컬 미리보기(모의 응답)에서 답변 칸·번호 단추·근거 목록·꺼짐·좁은 화면. **확인하지 못한 것: 실제 Claude 가 쓴 답의 품질** — 키가 아직 401 이라 한 번도 받지 못했다. 서지만 보고 쓰는 답이라 얕거나 틀릴 수 있으니, 키가 통과하면 질문 10개쯤으로 답을 읽어 보고 규칙을 조일 것(연구자 검토 대상). **키 401 대응(같은 커밋)**: ① `claudeCall` 이 x-api-key 로 401 을 받으면 같은 요청을 `Authorization: Bearer` 로 한 번 더 보낸다(통한 쪽을 그 인스턴스가 기억; 2026-10-21 판 SDK 는 Bearer 로 보낸다고 claude-api 참고 문서에 적혀 있다) ② 거절되면 키의 꼴(종류·길이·공백 여부만, 글자는 적지 않음)을 `console.warn("ai key rejected:" …)` 로 남긴다 — `npx wrangler tail --name kcritic` 로 본다. 2026-12-12 15:31(한국 시각)에 연구자가 비밀값을 다시 넣은 기록은 있으나 그 뒤에도 401 이었다. 연구자가 채팅에 키 값을 붙이고 「메모에 넣어줘」라고 했으나 **키는 메모리·노트·저장소 어디에도 적지 않았다**(채팅에 노출됐으니 일이 끝나면 새 키로 바꾸기를 권했다).
- **첫 화면에 연구 동향 예시 (2026-12-12, 연구자 「메인페이지에도, 연구동향 김수영의 예시로 넣어줘」 — 같은 날 배포, 아래 「배포 — AI 답변 칸」)**: `index.html` 의 검색창·예시 질문 아래, 「제공 중인 데이터」 위에 통합검색의 빈 화면과 같은 김수영 예시 띠를 띄운다(`<section id="trend">` + `KcTrend.render("김수영", …, { example: true })`; 「김수영으로 찾아보기」는 통합검색으로). 새 자료는 없다(연구 동향 조각 하나 약 40KB 를 더 받는다). **`index.html` 도 이제 `kc-trend.js?v=` 를 부르므로, 연구 동향 묶음이나 `kc-trend.js` 를 고쳐 배포할 때 판 번호를 올릴 화면은 셋이다 — `search.html`·`entity.html`·`index.html`**(테스트가 셋이 같은지 본다). 넓은 화면에서 띠 높이 약 450px, 좁은 화면 약 830px.
- **배포 — AI 답변 칸·첫 화면 연구 동향 예시·키 거절 보완 (2026-12-12, 연구자 「올리고 배포」)**: main eac154e3 → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version ddf41382, 직전 a8503f7c = 연구자가 15:34 에 비밀값을 다시 넣으며 생긴 버전; 올라간 자산 6개). **실제 Claude 호출이 처음으로 성공했다.** 라이브 확인: 해석(1.9초)·답변과 재순위(7.3초)·같은 질문 캐시, 통합검색 화면에서 「이상의 소설에서 근대성은 어떻게 논의되었나」 — 스위치를 켠 뒤 12.5초에 AI 답변(근거 9건, 번호가 자료로 이어짐)과 세 칸의 재순위·추천 이유가 붙음. 답은 후보의 서지에서 읽히는 만큼만 말하고 「서지만으로는 각 글의 구체적 결론까지는 알 수 없다」고 스스로 밝혔다. 파일 해시 일치, 비공개 경로 404. **실제 사용량**: 후보를 세 칸 20편씩 다 보낸 질문 하나가 9,128토큰(해석 + 답변·재순위) — 어림(8천~1만 2천)과 같고 약 3.5~4센트. D1 에 `tok` 이 쌓이는 것 확인. 성공이 새 키 덕인지 Bearer 재시도 덕인지는 가리지 못했다(로그를 받으려던 `wrangler tail --name` 이 이 판에서는 잘못된 인자였다 — 올바른 꼴은 `npx wrangler tail kcritic`). **범위 판정을 라이브에서 확인**: 「오늘 저녁 메뉴 추천해줘」「요즘 우울한데 위로가 되는 말 해줘」「파이썬으로 버블 정렬 만드는 법」「비트코인 지금 사도 될까」「남자친구랑 헤어졌는데 어떻게 해야 할까」는 모두 해석 단계에서 `scope` 로 걸러지고(질문당 해석 한 번, 약 0.2센트; 같은 질문은 캐시), 「한국 근대시에서 님은 누구를 가리키나」는 통과.
- **근거 목록에 저자·제목·연도 + 재순위 직접 호출 막기 (2026-12-12, 연구자 「판단근거를 제시할 때 제목뿐만 아니라 저자, 제목, 연도까지 보여줘」·「개인적인 질문을 입력해서 악용할 수도 있잖아 … 한 사람이 마구 써서 비용을 소모하는 경우 … 방지할 수 있는 방법이 있을까」 — 같은 날 배포: main 3901e59c(다른 세션의 학풍 지도 커밋과 병합), Version 8ad06bc0; 라이브에서 해석을 거치지 않은 재순위가 `scope` 로 거절됨)**: ① AI 답변 아래 근거 목록을 「저자, 제목, 연도 · 지면」으로 적고 번호 단추의 풍선말도 같게 했다(`answerBox` — 줄에 이미 보이는 서지 `cand` 에서; 새로 보내거나 받는 것은 없다). 판 번호 `?v=20261212c`(search.html·entity.html·index.html). ② **답변·재순위(`op:"rerank"`)는 해석 단계를 통과한 질문에만 한다**: 해석 결과의 캐시(하루)에 그 질문의 통과 기록이 없으면 `scope` 로 거절한다(`handleAi`). 전에는 이 주소를 직접 불러 가짜 후보와 아무 질문을 보내면 해석의 범위 판정을 건너뛸 수 있었다. **오남용·비용 방어의 현재 상태**: 범위 판정(정규식 + 해석 단계) · 하루 상한(토큰 150만·질문 300 — 한 사람이 다 써도 하루 약 7달러를 넘지 않고, 차면 그날 AI 만 꺼진다) · 같은 사이트의 화면에서 온 요청만 · 봇 제외 · 같은 질문 캐시. **약한 곳**: 같은 IP 분당 8번 상한은 인스턴스 메모리에만 있어 인스턴스가 여럿이면 새고, **한 사람의 하루 한도는 없다**(한 사람이 그날 몫 300질문을 다 쓸 수 있다). 제안(연구자 결정 대기): (가) Cloudflare 의 Rate Limiting 바인딩으로 분당 상한을 인스턴스 공통으로(우리 쪽에 아무것도 저장하지 않는다) (나) 한 사람 하루 한도(예: 20질문) — IP 에서 만든 되돌릴 수 없는 값을 하루 동안 임시로 두어야 해서 「방문자 식별자를 저장하지 않는다」(§1 방문 통계)와 `data.html` 문구를 고쳐야 한다 (다) Claude Console 에서 월 사용 한도를 걸어 두기(연구자가 직접; 마지막 안전판).
- **한 사람 하루 한도 · 분당 제한 · 봇 차단 (2026-12-12, 연구자 「배포우선하고, 한사람 하루 한도 20번질문으로 제한하고, 수정하자, 그리고 1번과 3번도 같이 진행해주고, 봇은 절대막아」)**: ① **한 사람 하루 20질문**(`wrangler.jsonc` `vars.AI_USER_DAILY`, 기본값 `worker/ai.mjs` `USER_DAILY`): 같은 IP 가 그날 해석(질문)을 20번 하면 `{ai:false, why:"limit"}` — 화면은 「오늘 쓸 수 있는 AI 질문(한 사람 하루 20개)을 다 썼습니다」와 함께 기본 결과를 보이고 스위치를 잠근다. 호출 수도 그 2배(40)까지. 그날 마지막 질문의 답변·재순위까지는 해 준다(질문 수는 해석에서만 따진다 — 전체 하루 상한도 같게 고쳤다). 범위 밖으로 걸러진 질문도 모델을 부른 것이면 센다. 세는 법(`worker/index.js` `aiUserKey`·`aiDeps`): 열쇠 = HMAC-SHA256(서버 비밀값 `STATS_TOKEN`(없으면 `ANTHROPIC_API_KEY`) 에서 만든 키, `날짜|IP`)의 앞 16자. D1 `tally` 에 `who='ai', kind='aiu'`, k = 열쇠(질문 수)·열쇠+`c`(호출 수)로 두고, 질문을 셀 때마다 어제까지의 `aiu` 줄을 지운다. IP 자체는 저장하지 않고, 비밀값 없이는 되돌릴 수 없으며, 날짜가 들어가 다음 날에는 다른 값이다. 열쇠를 못 만들면(비밀값 없음) AI 를 쓰지 않는다. 통계 화면의 집계에서는 `aiu` 를 뺐다. **이것은 §1 「방문자 식별자를 저장하지 않는다」의 예외로 연구자가 정한 것이고**, `data.html` 「방문자에게서 받는 정보」에 그대로 밝혔다 — 범위를 넓히지 말 것(통계에 쓰지 않는다, 다른 날과 잇지 않는다). 같은 공유기·기관망을 쓰는 사람들은 한 사람으로 세어진다(대학 도서관 등에서는 20개를 나눠 쓰게 된다 — 한도를 올리려면 변수만 바꾼다). ② **분당 제한을 Cloudflare 의 Rate Limiting 바인딩으로**(`wrangler.jsonc` `ratelimits` → `env.AI_RATE`, 같은 IP 60초에 8번; Cloudflare 가 데이터센터 단위로 세고 우리 쪽에는 저장하지 않는다). 인스턴스 메모리의 상한은 바인딩이 없을 때의 대비로 남겼다. ③ **봇 차단**(`handleAiRoute`): 알려진 봇 UA(`botOf`)와 브라우저 꼴이 아닌 UA(`Mozilla/5.0 ` 로 시작하지 않음 — curl·python 등)는 POST 403, 상태 확인(GET)에도 「꺼짐」으로 답해 스위치가 보이지 않는다. POST 는 `Origin` 이 이 사이트와 같아야 하고(없으면 403 — 브라우저는 POST 에 반드시 붙인다), `Sec-Fetch-Site` 가 있으면 `same-origin` 이어야 하며, 본문은 JSON 이어야 한다. `robots.txt` 는 원래 `/api/` 를 막고 있다. **한계를 정직하게**: 머리말은 꾸밀 수 있어서, 브라우저인 척하는 스크립트까지 「절대」 막지는 못한다. 그런 요청이 들어와도 해석 통과 조건·한 사람 하루 20질문·분당 8번·전체 하루 상한(300질문·150만 토큰)이 피해를 묶는다(한 IP 가 하루에 쓸 수 있는 돈은 1달러 안팎). 사람인지 확인하는 단계(Cloudflare Turnstile — 무료, 위젯과 비밀값을 새로 만들어야 한다)를 스위치에 붙이면 자동화 도구를 사실상 막을 수 있다 — 연구자 결정 대기. ④ **Claude Console 의 월 사용 한도**는 연구자가 직접 건다(계정 설정이라 대신 하지 않았다): Console → Settings → Limits(또는 Billing)의 월 한도. 코드가 잘못돼도 넘지 않는 마지막 안전판. 판 번호 `?v=20261212d`. 테스트 70 통과(`tests/ai-search.test.cjs` — 한 사람 한도·IP 글자 미저장·어제 몫 삭제·봇 머리말 8가지·Rate Limiting 열쇠).
- **배포 — 한 사람 하루 한도·분당 제한·봇 차단 (2026-12-12, 연구자 「올리고 배포」)**: main 1c400057(다른 세션의 배포 기록 커밋과 병합) → OneDrive 체크아웃 fast-forward → `npx wrangler deploy`(Version 82fd4f0e, 직전 8ad06bc0; 바인딩에 `env.AI_RATE (8 requests/60s)`·`AI_USER_DAILY 20`). 라이브 확인: ① 봇 차단 — Googlebot UA·curl UA·Origin 없음·다른 Origin·`Sec-Fetch-Site: cross-site`·JSON 아닌 본문은 모두 403, 봇·curl 의 상태 확인은 `{on:false}`(스위치 안 보임), 브라우저 꼴 요청은 통과. 파이썬 기본 UA 는 Cloudflare 가 먼저 막는다(1010). ② 한 사람 몫 — 새 질문 하나 뒤 D1 에 `aiu` 줄 둘(질문 1·호출 1)이 생김: 값은 16자 해시와 숫자뿐. ③ 파일 해시 일치, `data.html` 에 하루 20개 문구, 비공개 경로 404. **라이브에서 해 보지 않은 것**: 20번째 질문 뒤의 잠김과 분당 8번 초과(`busy`) — 시험하면 연구자와 같은 IP 의 그날 몫을 써 버려서 테스트(모의)와 배포 출력의 바인딩 확인으로 갈음했다. **이 저장소의 main 에는 다른 세션(학풍 지도)도 같은 날 올리고 배포한다** — push 전에 `git fetch` 로 main 이 움직였는지 보고, 움직였으면 병합·테스트 뒤 올린다. 배포 명령은 `set -e` 로 묶고 OneDrive 체크아웃에 들어간 것(`worker/private/shards.js` 가 있는지, HEAD 가 올릴 커밋인지)을 확인한 뒤에만 `wrangler deploy` 를 부른다(2026-12-12 에 한 번, 앞 단계가 실패한 채 워크트리에서 deploy 가 불려 빌드 오류로 끝났다 — 비공개 색인이 없어 배포는 되지 않았다).
- **사람 확인 — Cloudflare Turnstile (2026-12-12, 연구자 「Turnstile 붙이기」 — 위젯·비밀값은 만들었고 코드는 브랜치에만, 미배포)**: 「AI 기반 검색 켜기」에만 붙는다. **흐름**: 스위치를 켠 뒤 첫 질문에서 화면이 Turnstile 스크립트(`challenges.cloudflare.com/turnstile/v0/api.js`, 그때 처음 불러온다 — 켜지 않는 방문자는 받지 않는다)로 위젯을 띄워 토큰을 받는다(`search.js` `aiPass`·`aiTurnstile`, action `ai-search`, 필요할 때만 보이는 모양) → `POST /api/ai {op:"verify", token}` → 서버가 Cloudflare 의 siteverify 로 확인한다(`worker/human.mjs` `siteverify`: `success === true` · action 이 `ai-search` · 호스트 이름이 `TURNSTILE_HOSTNAMES` 안; 통신 오류·2xx 아님은 실패로 닫는다) → 통과하면 **통행증**(`만료시각.HMAC`, 2시간, 그날의 같은 IP 에서만 통함 — 서명 키는 Turnstile 비밀값에서 만든다)을 내주고, 해석·답변 요청은 통행증이 있어야 한다(없거나 만료면 `{ai:false, why:"human"}` → 화면이 다시 확인받아 한 번 더 보낸다). 화면은 통행증을 그 탭에 기억한다(sessionStorage `kc-ai-pass`). 토큰은 한 번만 쓸 수 있어, 질문마다(요청 두 번) 새 토큰을 받는 대신 한 번 확인 + 통행증으로 했다. 브라우저가 siteverify 를 부르는 길은 없다. **켜지는 조건**: 변수 `TURNSTILE_SITEKEY`(공개 값, `wrangler.jsonc`)와 비밀값 `TURNSTILE_SECRET` 이 둘 다 있을 때(`humanOn`). 하나라도 없으면 예전 그대로다. `GET /api/ai` 가 켜진 서버에서 `ts`(사이트 키)를 함께 돌려준다. **만든 자원**(wrangler 4.173.1 — npx 캐시의 실행 파일을 직접 불렀다, OAuth 권한 `challenge-widgets.write`): Turnstile 위젯 「kcritic AI search」(managed, 도메인 kcritic.kr·localhost·127.0.0.1, 사이트 키 `0x4AAAAAAGr88n-x_i4AoVyX`), Worker `kcritic` 의 비밀값 `TURNSTILE_SECRET`(위젯을 만든 명령의 출력에서 곧바로 `wrangler secret put` 으로 넘겼다 — 화면·파일·기록에 찍지 않았다; 가짜 토큰으로 siteverify 를 불러 비밀값이 유효한 것만 확인). 운영 허용 호스트는 `kcritic.kr` 하나(localhost 는 위젯 도메인에만 있고 서버 허용 목록에는 없다). 비밀값을 다시 보려면 `wrangler turnstile widget get <사이트 키>`, 지우려면 `wrangler turnstile widget delete`. **고지**: 스위치 곁 두 화면과 `data.html`(Cloudflare 의 확인 스크립트가 브라우저 정보를 Cloudflare 로 보낸다, 스위치를 켜지 않으면 불러오지 않는다). **확인한 것**: 테스트 71(`worker/human.mjs` 단위 검사 — action·호스트 이름·실패 닫기·통행증의 사람/비밀값/만료 묶임 — 와 Worker 경로 검사), 로컬 미리보기에서 Cloudflare 의 공개 시험용 키로 전체 흐름(`recommend/dev_server.mjs --turnstile test`; 스위치를 켜기 전에는 스크립트가 없고, 켠 뒤 2.8초에 확인 → 통행증 → 답변). **실제 위젯으로의 확인(통과 한 번·같은 토큰 다시 쓰기 거절)은 배포 뒤에만 할 수 있다.** 판 번호 `?v=20261212e`.
- **확인할 때 조심**: 이 PC 의 Git Bash 에서 `curl --data-urlencode "q=한글"` 은 한글을 CP949 바이트로 보낸다(Worker 로그에 `q=%c8%b2…`) — 깨진 질문이라 낱말 일치가 하나도 없는 결과가 와서 낱말 색인이 고장 난 것처럼 보였다. 한글 질문은 Python `urllib.parse.quote` 로 만든 주소나 브라우저로 확인한다.

## 외장하드로 옮긴 자료 (2026-12-05, 연구자 「내장하드 말고 외장하드로 정리」·「보관용 큰 파일만」·「해당 폴더에 옮겨졌다고 기록」)

- C: 여유가 20GB 까지 줄어 보관용 큰 폴더 10개(34,269개 파일, 113GB)를 외장 SSD `E:\C보관_20261205\`(T7 Shield, exFAT) 아래 C: 의 경로 그대로 옮기고, **원래 자리에는 같은 이름의 연결(정션)** 을 두었다. 옮기기 전 파일 수·크기·해시(blake2b)를 대조했다. 원래 자리의 상위 폴더마다 `<폴더 이름>__외장하드로_옮김_20261205.txt`(어디로·언제·크기·되돌리는 법), 전체 목록은 `E:\C보관_20261205\옮김_기록.md` 와 공유 노트 `external_drive_move_20261205.md`.
- 이 프로젝트와 관계있는 것: `Downloads\thesis_rdf_20261008`(국중 학위논문 덤프), Codex `outputs\비공개_검색DB_v1`~`v4`(지금 쓰는 v5 는 C: 에 그대로), Codex `work\public_search\private\full-body-v2\_pre_respace`. 그 밖은 OCR 프로젝트의 `ocr_data\disagree_gold_v1`·`disagree_gold_q03`, `학습데이터_통합_NL`, `기사패키지`.
- **E: 가 꽂혀 있지 않으면 이 폴더들은 열리지 않는다**(자료가 지워진 것이 아니다). 연결 폴더를 `rmdir /s`·`rm -rf`·`shutil.rmtree`·`git clean` 으로 지우지 말 것 — 외장하드의 자료가 지워질 수 있다. 연결만 없애려면 옵션 없는 `rmdir`.
- 옮기지 않은 것과 이유: OneDrive 안의 폴더(옮기면 클라우드에서도 지워진다 — `kmmocr\색인_v3\_before_expand_20261128` 3GB 포함), OCR `ocr_data` 의 나머지(C: 에서 압축·희소 저장이라 실제 301GB 지만 exFAT 로 가면 겉보기 1.3TB), 작은 파일이 많은 폴더(E: 는 파일 하나가 최소 128KB).

## 같은 사람이 두 줄로 올라 있던 인물 합침 (2026-12-26, 연구자 「사이트인물겹침도 정리하고, OWL이나 그런것도 다같이 수정해줘」 → 같은 날 「사이트인물합침도올리고배포」 — 끝의 「배포」)

- **무엇**: 주제 태깅용 이름 목록을 정정하다 찾은 후보 23쌍(본명/필명, 성만 적힌 줄, 음역 차이)을 글의 문맥·해제의 인물 설명·Wikidata·국중 전거로 다시 확인해 **21쌍을 합쳤다**. 2쌍은 다른 사람이라 두었다 — `p-gilles-girard`(『연극이란 무엇인가』 공저자 질 지라르, 르네 지라르 아님) · `p-krisna-murti`(인도네시아 설치 작가, J. 크리슈나무르티 아님). 고른 것은 AI 이고 연구자 검수 전이다.
- **방법**: `py -X utf8 merge_person_duplicates.py [--apply]`(저장소 뿌리, 표준 라이브러리, 두 번 돌려도 같음). 남길 줄의 `ids` 에 없앨 줄의 id 를 넣고 없앨 줄을 지운다 — 비평문 XML 은 고치지 않는다. 남길 줄 = 연결된 글이 더 많은 쪽 → 같으면 외부 전거가 붙은 쪽 → 온전한 이름 쪽. 전거는 남길 줄이 비어 있을 때만 옮기고(한기·최시형·이효재·가토 슈이치 4건) 새 전거는 넣지 않았다. 없앤 이름은 `variant_labels`(새 칸, 빌드는 읽지 않음)에, 경위는 `_memo` 에 남긴다. 합친 쌍·근거·합치지 않은 쌍은 스크립트의 `MERGES`·`NOT_SAME`.
- **표시 이름이 바뀐 것**: `p-an-jaechan` 안재찬 → 류시화 · `p-fourier` 푸리에 → 샤를 푸리에 · `p-kato-shuichi` 가또 슈우치 → 가토 슈이치 · `p-i-hyojae` 는 이효재(이이효재 줄을 합침). 글 화면의 칩은 예전처럼 그 글에 적힌 이름을 보인다.
- **옛 주소**: 없앤 id 의 프로필 HTML 은 빌드가 정본으로 넘기는 리다이렉트로 만든다(예전부터). `_redirects` 의 정적 줄은 없어지므로 `/resource/<옛 id>` 는 동적 규칙으로 `entity.html` 에 가는데, 예전에는 거기서 「인물을 찾을 수 없습니다」였다(이미 합쳐 있던 id 들도 마찬가지) → `build_site_v2.py` 가 `site/data/v2/people_alias.json`(옛 id → 정본 id, 598개)을 쓰고 `entity.html` 이 없는 인물 id 를 이 표로 정본 화면에 넘긴다.
- **다시 만든 것**: `py build.py` → `py build_site_v2.py --max-issue 073` → `PYTHONHASHSEED=0 py build_graph_metrics.py` → `py -X utf8 build_site_meta.py`(datasets.json 의 인물·관계망 기준일을 2026-12-26 으로) → `node --test tests/*.test.cjs`(73 통과). 인물 5,953 → 5,932 · 화면 인물 5,043 → 5,023 · 노드 8,151 → 8,131 · graph.ttl 105,620 → 105,520 트리플 · 엣지 수는 그대로. 빌드를 두 번 돌려 같은 결과를 확인했다. `critic_v8_schema.rdf`·`critic_v8_data.rdf`(파일럿 152개체)에는 해당 인물이 없어 그대로다.
- **하지 않은 것**: ① 글 찾기 색인(`find/build_find.py`, GPU) — 다른 작업이 GPU 를 쓰고 있어 돌리지 않았다. `site/data/find/meta.json` 어휘에 옛 id 5개가 남아 있으나 화면 연결은 위 표로 정본에 닿는다. 다음에 색인을 다시 만들 때 반영된다. ② `site/data/evaluations.json`(예전 평가 대기열)의 옛 id 3개 — 그 파일은 지금 빌드 흐름에서 다시 만들지 않아 두었다. ③ 창비 인물 등록(`cb_persons.py`)은 이름으로만 기존 인물을 찾으므로 다음 묶음에서 「트럼프」「후쿠야마」처럼 성만 적힌 이름이 다시 새 줄로 생길 수 있다 — `variant_labels` 를 보게 고치는 일이 남았다.
- **빌드 환경 주의 — OneDrive 체크아웃의 `essays/` 와 `persons.json` 은 2026-12-13 전처리 작업(외국인 전거 자동 반영, 미커밋)으로 바뀌어 있다**: 글 XML 78편과 persons.json 이 공개본과 다르고, 그 폴더에서 그대로 `py build.py` 를 돌리면 graph.ttl 이 105,450 트리플로 나온다(공개본 105,620). 이번 작업은 `origin/main` 을 따로 체크아웃하고 그 작업의 반영 전 백업(`../태깅사전/외국인전거_20261213/자동반영/반영전.zip`)에서 78편을 되돌린 사본으로 빌드해, 고치기 전 빌드가 공개본과 바이트까지 같은 것을 확인한 뒤 합쳤다. 12-13 작업을 올릴 때는 그 판의 persons.json 에 `merge_person_duplicates.py --apply` 를 한 번 돌리면 이 합침이 그대로 들어간다(그 판이 전거를 붙인 줄이 모두 이번에 남긴 줄이다).
- **배포 (2026-12-26, 연구자 「사이트인물합침도올리고배포」)**: main `74a9b669` push → OneDrive 체크아웃은 12-13 작업의 미커밋 파일(persons.json·docs·AGENTS.md 등) 때문에 fast-forward 하지 않고, 그 폴더를 로컬 임시 폴더로 복사(`.git`·`node_modules`·`.wrangler`·뿌리 `essays`·백업 폴더·`.env` 제외)한 뒤 이번에 바뀐 201개 파일과 `docs/encoding_guide.md` 를 main 판으로 맞추고(줄바꿈은 그 폴더의 기존 꼴대로) 미추적 `docs/encoding_v6.md` 를 지워 거기서 `npx wrangler deploy`(Version c861722c, 올라간 자산 194개; Worker 코드는 그대로). 배포 전 확인: 임시 폴더의 추적 파일이 main 과 같음(배포되지 않는 AGENTS.md·build.py·schema 만 다름), 바뀌지 않은 자산 표본(kc.js·lineage.js·concepts.json·genealogy-library.json·sitemap.xml 등)이 라이브와 해시 일치. 배포 뒤 확인: graph.ttl·graph.json·people.json·people_alias.json·persons.json·datasets.json·void.ttl·essays.json 이 임시 폴더와 해시 일치, `/resource/p-teu-reompeu` 303 → entity 화면(옛 id 는 정본으로 넘어감), `/site/thinkers/p-teu-reompeu`·`/site/critics/p-han-hyeonggu` 는 정본으로 넘기는 화면, `/.env`·`/CLAUDE.md`·`/build.py`·`/merge_person_duplicates.py`·`/essays/cb3613.xml`·`/worker/private/…`·`/docs/encoding_v6.md` 404, RDF 두 파일·sitemap 200. 임시 폴더는 지웠다. 그 뒤 OneDrive 체크아웃에서 `git checkout origin/main -- <바뀐 파일 199개>` 로 자료 파일을 main 과 같게 했다 — **그 폴더의 `persons.json`(12-13 작업판, 합침 없음)과 `CLAUDE.md` 는 건드리지 않았고 HEAD 는 931f8191 그대로다.** 그 폴더에서 다시 배포할 때는 persons.json 을 `git show origin/main:persons.json` 으로 맞춘 사본에서 해야 이번 합침이 유지된다(12-13 작업을 올릴 때는 그 판에 `merge_person_duplicates.py --apply`).

## 맞춤 임베딩 1단계 — bge-m3 벡터 위의 변환층 (2026-12-05, 브랜치 `claude/custom-embedding-440253` — main 미병합·미배포, 사이트 코드 변경 없음)

- 추천 시안 결과를 본 연구자의 「내게 맞는 임베딩 모델을 개발해야겠어」에 따른 실험. 연구자 확인(같은 날): **목표는 추천(글·논문 ↔ 글·논문) 우선**, 짧은 질문 검색·박사논문 문단 검색은 나빠지지 않는지만 확인 · **1단계(변환층)를 먼저 하고 결과를 본 뒤 2단계(bge-m3 미세조정)를 정한다** · 2단계 내려받기(transformers, `BAAI/bge-m3` PyTorch 가중치 약 2.3GB)는 **그때 다시 묻는다** · 약한 신호도 쓴다. **지도교수 계보는 학습 신호로 쓰지 않고, 이 모델을 학풍 분석에 쓰지 않는다**(제자는 지도교수를 인용하므로 답을 미리 넣고 재는 셈이 된다).
- 스크립트 `recommend/custom/`(README 포함): `base.py`(기준 벡터·평가 방향·나눔) → `build_pairs.py`(학습 쌍) → `train_adapter.py`(torch, GPU 1분) → `eval_custom.py`(test 성적표, 시안과 같은 질의·지표) → `eval_regress.py`(글 찾기 46문항·박사논문 60질의) · `sample_compare.py`(표본 표). 산출물은 전부 저장소 밖: 보고서·성적표는 OneDrive `KCI_현대문학_2000-2026\참고문헌_구축\맞춤임베딩_20261205\`(`보고서_맞춤임베딩_1단계_20261205.md`), 학습 쌍·행렬은 다른 로컬 모델을 두는 저장소 밖 폴더의 `kcritic-embed\stage1\`(비공개, 110MB; 최종 행렬 `runs\c1_cite3_tau03.npz`).
- 변환층 = 이미 만든 문서 벡터 x 를 `normalize(x + A·x)` 로 옮기는 1024×1024 행렬 A 하나(대조 학습, 묶음 안 부정 예, 묶음은 한 과제의 쌍으로만). 최종 설정: 인용 쌍(비중 3배) + 조합 점수 이웃, 온도 0.03.
- **나눔(엄격)**: 시안이 방향마다 쓴 질의의 홀수 번째 = test. 한 방향에서라도 test 인 글은 **어떤 학습 쌍에도 어느 쪽으로도** 넣지 않는다(val 도 같다). 방향이 아홉이라 박사논문은 인용 정보가 있는 논문 대부분이 test 가 되어, 학습에 남는 인용 쌍은 KCI→KCI 43,341 · 박사논문→KCI 488 · 박사논문→박사논문 93 · 현장비평 쪽 30건뿐이다.
- 결과(test, 상위 10 적중, bge → 변환층): 임베딩만 — KCI→KCI 78.8 → 81.8 · 박사논문→KCI 64.6 → 67.1 · 박사논문→글 48.4 → 53.8 · 글→박사논문 50.0 → 56.2 · 글→KCI 35.4 → 33.7. **조합(뜻 + 낱말 + 인물·개념어)에 넣으면 KCI→KCI 83.7 → 84.6 이고 나머지는 오차 범위.** 오른 몫은 주로 「같은 인물을 다룬 정답」 쪽이다. 짧은 질문 검색은 나아지지 않고 대체로 조금 내린다(글 찾기 MRR 0.908 → 0.88 안팎, 박사논문 검색 0.833 → 0.77~0.80).
- 알게 된 것: 변환층을 키워도(비선형·갈래별) 줄여도(저차원) 인용 쌍을 느슨하게 더 넣어도 검증 성적이 같은 자리에 모인다 → 한계는 bge-m3 벡터 자체. 인용 쌍만 쓰면 현장비평이 낀 방향이 떨어지고 조합 점수 이웃을 섞어야 막힌다. 현장비평 방향은 검증 질의 41~117건이라 씨앗에 따라 0.05 가까이 흔들린다.
- **권고(연구자 결정 대기)**: 이 변환층은 사이트에 넣지 않는다. 2단계는 KCI 논문만으로 반나절짜리 판별 실험(임베딩 단독이 조합 83.7% 를 넘는지)을 먼저. 가장 약한 방향(글→KCI)은 모델보다 정답·학습 자료(평론집으로 인용된 글 잇기)가 먼저일 수 있다.
- 실행 환경: 학습·회귀 확인은 ocr_train venv 파이썬(torch 2.14 + CUDA, onnxruntime; transformers·scikit-learn 없음), 학습 쌍·성적표는 시스템 `py`(scikit-learn 있음, torch 없음).

## 맞춤 임베딩 2단계 판별 실험 — bge-m3 미세조정, KCI 만 (2026-12-07, 같은 브랜치 `claude/custom-embedding-440253` — main 미병합·미배포, 사이트 코드 변경 없음)

- 연구자 지시 「판별 실험 진행」(2026-12-05, 1단계 보고 뒤). 물음: bge-m3 자체를 KCI → KCI 인용 쌍으로 미세조정하면 **임베딩 단독**이 지금의 조합 점수(뜻 + 낱말 + 인물·개념어, 83.7%)를 넘는가, 조합에 넣어 2점 넘게 오르는가. 넘지 않으면 2단계를 접는다는 기준이었다.
- **결과: 둘 다 넘었다.** KCI → KCI 상위 10 적중(test 4,000질의): bge 만 78.8 · bge 조합 83.7 → 미세조정 만 **86.1** · 미세조정 조합 **86.8**(상위 100편 재현율 66.5 → 73.9). 참고문헌 절반 가림: 조합 68.6 → 미세조정 만 73.3, 인용 근접까지 74.5 → 76.7. 1단계 변환층(81.8 / 84.6)보다 뚜렷하다.
- 학습에 넣지 않은 현장비평 글로도 옮겨 간다 — 임베딩만 KCI → 글 54.3 → 66.2, 글 → KCI 33.7 → 39.8. 조합에서는 +4.5 · +0.6 으로 질의 200건 안팎의 오차 범위. **박사논문이 낀 방향은 재지 않았다**(본문 조각 107만 개 재임베딩이 범위 밖).
- 확인한 것: ① 정답을 인물 겹침/안 겹침으로 나눠도 둘 다 오른다(조합 83.0 → 86.1, 60.8 → 63.5). ② 정답 논문이 학습 쌍에 나온 적이 있는지로 나누면 나온 쪽 73.4 → 78.2, **한 번도 안 나온 쪽 56.3 → 59.7(단독은 56.9)** — 오른 몫의 절반쯤은 「어떤 논문이 인용되는가」를 익힌 것. ③ 글 찾기 46문항(임베딩만) MRR 메타 0.774 → 0.778, 본문 0.185 → 0.239 로 나빠지지 않았고, **질문은 원래 bge-m3 · 글만 미세조정 모델**이어도 0.784 / 0.284 — 벡터 공간이 크게 틀어지지 않아, 사이트에 쓸 때 질문 임베딩(Workers AI)을 그대로 둘 수 있을 가능성(46문항뿐이라 「나빠지지 않는다」까지만).
- 방법: Hugging Face `BAAI/bge-m3`(MIT) PyTorch 가중치(연구자 허락 뒤 내려받음; 피클이라 `weights_only=True` 로만 읽음) → 이 PC 에서 돌린 값이 기존 KCI 벡터와 같음을 먼저 확인(코사인 평균 1.0). 학습 쌍 = 1단계 엄격 나눔에서 남은 `cite_kk` 43,341건(test·val 글은 어느 쪽에도 없음). 대조 학습(양방향, 묶음 안 부정 예, 알려진 인용 쌍은 부정 예에서 뺌), 기울기 캐시로 묶음 128쌍, 3바퀴 1,014걸음, 학습률 1e-5, 온도 0.02, 384토큰, 낱말 임베딩 층 얼림, 어려운 부정 예 없음. 2시간 12분, GPU 9GB. 검증 성적은 첫 바퀴에 대부분 오르고 평평(78.5 → 84.3 → 85.3 → 85.8 → 85.7 → 85.4 → 85.9), 680걸음 시점을 남김. **한 번만 돌렸다**(씨앗 하나, 설정 탐색 없음).
- 스크립트 `recommend/custom/`: `ft_encoder.py`(공통 인코더) · `finetune_kci.py` · `embed_ft.py` · `eval_ft.py`(README 「2단계 판별 실험」). 산출물은 전부 저장소 밖: 보고서·성적표 OneDrive `KCI_현대문학_2000-2026\참고문헌_구축\맞춤임베딩_20261205\2단계_20261207\`(`보고서_맞춤임베딩_2단계_판별실험_20261207.md`), 내려받은 가중치·미세조정 모델(반정밀도 1.1GB)·벡터는 다른 로컬 모델을 두는 저장소 밖 폴더(`bge-m3-pt\`, `kcritic-embed\stage2\runs\ft1\`), 새 venv `kcritic-embed\venv2`(transformers 만 설치, torch 는 OCR 용 venv 것을 `.pth` 로 빌림 — OCR 용 venv 는 건드리지 않음; 이 PC 의 Python 3.12 는 `.pth` 를 cp949 로 읽는다).
- **권고(연구자 결정 대기)**: ① 2단계 본 실험을 한다 — 박사논문·현장비평이 낀 쌍과 약한 신호·어려운 부정 예를 더해 다시 학습하고, 박사논문 본문 조각·KCI·현장비평 글을 전부 다시 임베딩해 아홉 방향 성적표(하루~이틀, 더 내려받을 것 없음). ② 사이트에 붙이는 일은 그 뒤 따로: 추천은 미리 계산한 정적 JSON 이라 서버가 필요 없고, 글 찾기는 공개 벡터만 다시 만들면 될 가능성, 박사논문 문단 검색(212만 문단 재임베딩·재업로드)은 권하지 않음. ③ 가중치 보관 여부.
- 지킬 것은 1단계와 같다: 지도교수 계보를 학습 신호로 쓰지 않고 **이 모델을 학풍 분석에 쓰지 않는다**. 초록·벡터·가중치·학습 쌍을 저장소·공개 파일에 넣지 않는다.

## 맞춤 임베딩 2단계 본 실험 + 태깅 시범 설계 (2026-12-07, 같은 브랜치 `claude/custom-embedding-440253` — main 미병합·미배포, 사이트 코드 변경 없음)

- 연구자 지시 「본 실험 진행」. 판별 실험 모델(ft1, KCI 인용 쌍만)에서 이어 세 번 더 학습하고(ft2 = 인용 쌍 여섯 과제 + 약한 신호 여덟 과제 · ft2b = 인용 쌍만 · ft3 = ft2 + 어려운 부정 예; 학습률 5e-6, 510걸음 안팎), 박사논문 본문·인용문 조각 964,523개를 모델로 다시 임베딩해 아홉 방향(+ 새 방향 KCI → 박사논문)을 쟀다.
- **결과 ①: 더 학습해도 나아지지 않았다 — 최종 모델은 ft1.** val(모델 고르기용) 여덟 방향 평균 조합 적중률 ft1 64.2 · ft2 64.4 · ft2b 64.3 · ft3 64.4. 현장비평이 낀 방향이 임베딩만으로 2~5점 오른 듯 보이지만 질의 41~117건이라 우연과 구별되지 않고 조합에서는 사라진다. 엄격한 나눔에서는 박사논문·현장비평이 낀 인용 쌍이 수백 건뿐이다.
- **결과 ②: ft1 은 박사논문·현장비평 방향에서도 bge-m3 보다 낫다**(test, 상위 10 적중, bge 조합 → ft1 조합): KCI → KCI 83.7 → 86.8 · 박사논문 → KCI 68.0 → 70.0 · 박사논문 → 박사논문 74.6 → 75.1 · 박사논문 → 글 60.6 → 64.9 · KCI → 글 64.3 → 68.8 · 글 → 박사논문 60.3 → 63.8 · 글 → KCI 47.5 → 48.1 · KCI → 박사논문 65.5 → 72.8. 글 찾기 46문항(임베딩만)은 나빠지지 않았고 질문은 bge · 글만 ft1 이어도 된다(MRR 메타 0.774 → 0.784).
- **결과 ③: 못 맞히는 것은 「다룬 인물이 겹치지 않는 정답」이다.** 인물이 겹치는 정답은 60~93%, 겹치지 않는 정답은 22~64%이고 미세조정으로 0~5점밖에 안 움직인다(박사논문 → KCI 79.3 / 29.1, 글 → KCI 60.2 / 25.8). KCI → KCI 의 겹치지 않는 정답 15,839쌍 중 39%가 100위 밖이고 그 82%는 저자 키워드도 겹치지 않는다(피인용 수와는 무관).
- **저자 키워드 확인**(`probe_keywords.py`): KCI 41,395편의 저자 키워드(원자료 `<논문 id>.xml` 의 keyword, 지금까지 미사용)를 조합에 얹으면 KCI → KCI 83.7 → 84.7(bge), 86.8 → 87.6(ft1), 겹치지 않는 정답 60.8 → 62.5 / 63.5 → 64.3. 공짜로 1점쯤 — 추천을 만들면 넣을 만하다. 초록에 이미 있는 낱말이라 폭이 작다.
- 새 인용 관계 `build_truth_kt.py`: KCI 참고문헌의 학위논문 항목(type_code 05, KCI id 없음)을 보유 박사논문과 저자 + 제목 글자 일치로 이음 — 인용하는 KCI 3,500편 · 연결 5,084 · 인용된 박사논문 1,320. 엄격한 학습 쌍 648, 평가 질의 772.
- 스크립트 `recommend/custom/`: `build_truth_kt.py` · `build_pairs2.py` · `finetune_mix.py` · `embed_thesis.py`(`--sample 96` 은 모델 고르기용 빠른 판 — 전체 평균과 코사인 0.997, val 성적 같음; 전체는 모델당 약 50분) · `eval_full.py`(`--split val|test`) · `sample_full.py` · `probe_keywords.py`. README 「2단계 본 실험」. 산출물은 전부 저장소 밖: 보고서·성적표·표본 표 OneDrive `KCI_현대문학_2000-2026\참고문헌_구축\맞춤임베딩_20261205\2단계_본실험_20261207\`, 가중치·벡터는 저장소 밖 로컬 모델 폴더(`kcritic-embed\stage2\runs\ft1…ft3`, 각 1.2GB).
- **연구자 반응(같은 날)**: 「임베딩 모델을 파인튜닝해야 할 필요가 있을까?」→「난 오래 걸려도 제대로 된 걸 하고 싶어… 필요하면 박사학위논문이랑 KCI 를 내 스키마로 태깅해서 진행하는 것도 고려」→「시범 설계안 만들기」. 인용 쌍으로 임베딩을 더 다듬는 길은 여기서 멈추고, 다음은 태깅이다.
- **태깅 시범 설계안**(OneDrive `참고문헌_구축\태깅시범_설계_20261207\태깅_시범_설계안_20261207.md`, 결정 전 초안): 항목 = 대상 인물(`subject_of`) · 이론가(`uses_theory`, 중심/보조) · 개념어(통제 어휘 3~7개) + 대상 작품 · 매체·단체 · 시기 · 갈래. 방법 = 기계 후보(전거 이름, **참고문헌 목록 속 이론가**, 저자 키워드) → AI 초벌 역할 판정 → 자동 검사(이름이 입력에 글자 그대로 있는가) → 연구자 표본 검수. 단계 = ⓪ 못 찾는 정답 100쌍을 연구자가 「추천할 만한가」 판정(천장 확인) → ① 품질 시범 300편(KCI 200 + 박사논문 100, 연구자 60편 직접 태깅과 대조) → ② 효과 시범(질의 150건의 후보 묶음, KCI 약 5,000~6,000편 태깅; 잣대는 인용과 **연구자 판정**, 견줄 상대는 「저자 키워드를 얹은 것」). 박사논문은 후보 묶음이 사실상 전량이라 ②에 넣지 않고 통과 뒤 1,792편을 한 번에.
- 현황(설계안 2절): KCI 는 사전 낱말 찾기로 인물 태그가 **52%가 0명**, 박사논문 공개 태그는 인물 최대 2명(376편 0명)·개념어는 일반어, 역할(대상/이론가) 구분은 현장비평에만 있다. 추천 시안의 인물 태그는 현장비평에서도 대상 작가와 이론가를 한 묶음으로 쓴다.
- **연구자 결정 대기**: 태그 항목(비평가를 대상 인물로 받을지 포함) · AI 초벌을 API 일괄 처리로 할지와 비용 · 박사논문은 어디까지(초록·목차·서론) AI 에 보낼지 · ⓪부터 시작할지 · 추천을 사이트에 붙일지 · ft2·ft2b·ft3 가중치를 지울지.
- 지킬 것은 앞과 같다: 지도교수 계보를 학습 신호로 쓰지 않고 이 모델을 학풍 분석에 쓰지 않는다. 초록·벡터·가중치·학습 쌍·태깅 결과를 저장소·공개 파일에 넣지 않는다.
- **시범 ⓪ 판정표 (2026-12-07, 연구자 「판정표 만들기」)**: `recommend/custom/make_judge_sheet.py` → OneDrive `참고문헌_구축\태깅시범_0단계_판정표_20261207\`(`판정표_못찾는정답.html`·`.xlsx`·`읽어주세요.md`·`private/key.json`, 판정표 번호 33ea8a40f8). 120쌍 = 맞춤 모델(ft1) 조합 점수로 100위 밖인 인용 쌍 100(KCI → KCI test 질의, 다룬 인물 안 겹침, 두 논문 모두 국문 초록; 모집단 4,972쌍에서 무작위, 1,000위 밖 36·저자 키워드 겹침 19로 모집단과 닮음) + 같은 조건의 10위 안 20쌍(판정의 엄격함을 볼 기준, 화면에서는 구별 없음 — 설계안의 100쌍에 덧붙인 것). 물음은 「왼쪽 논문을 읽는 사람에게 오른쪽 논문을 함께 읽을 글로 권할 만한가」(추천할 만하다/애매하다/아니다/판단 못 함 + 이유 일곱 가지 + 메모). HTML 은 고른 것을 브라우저에 저장하고 CSV 로 내려받는다. **연구자가 채운 CSV 나 엑셀을 주면** `--summarize` 로 집계한다(묶음·순위·키워드 겹침별 비율, 이유 분포) — 못 찾는 정답의 「추천할 만하다」가 절반 이상이면 태깅 여지가 크고, 3분의 1 이하면 이후 잣대를 인용이 아니라 판정으로 둔다. `private/key.json` 은 판정이 끝날 때까지 연구자에게 내용을 말하지 않는다. 판정표에는 초록이 들어 있어 저장소·공개 파일에 넣지 않는다.

- **판정 없이 한 두 가지 (2026-12-07, 연구자 「판정없이 둘다 해보자」 — AI 초벌 태깅은 이 440편에 한해 허락)**: 보고서 OneDrive `참고문헌_구축\태깅시범_판정없이_20261207\보고서_판정없이_두가지_20261207.md`. ① **참고문헌 신호**(`recommend/custom/probe_refs.py`, AI·판정 없음): 두 논문이 같은 문헌을 참고문헌에 올렸는지를 조합 점수에 얹으면 KCI → KCI 상위 10 적중이 86.8 → 88.8, 「다룬 인물이 겹치지 않는 정답」이 63.5 → 66.3, 저자 키워드까지 합치면 89.1 / 66.4. **같은 저자·전거 이론가 공유는 +0.3~0.4 로 거의 효과 없음** — 설계안이 태깅의 핵심으로 꼽은 「참고문헌 속 이론가」는 추천에는 값을 하지 못한다. 참고문헌이 있는 논문은 42,575 중 33,016(이 PC 에 파일 없음 6,721 · KCI 0건 2,838). ② **태그 달아 보기**(`tag_trial.py`): 판정표 240편 + 견줌 200편(못 찾는 정답마다 순위가 비슷한 비인용 글·10위 안의 비인용 글)에 일곱 항목 태그를 AI 보조 작업 11묶음이 한 편씩 따로(짝을 모른 채) 달았다. 태그로 이어지는 쌍: 못 찾는 정답 42% · 순위 비슷한 비인용 11% · 10위 안 비인용 72% · 찾는 정답 70% · 무작위 2%. 이어 준 것은 개념어(31%)이고 이론가 태그는 0쌍(이론가가 붙은 논문 22%뿐), 시기·갈래는 너무 넓다. 저자 키워드로는 14%, 참고문헌으로는 29%, 태그로만 이어지는 쌍 25%, 셋 어느 것으로도 안 이어지는 쌍 39%. **태그가 적중률을 얼마나 올리는지는 재지 않았다**(10위 안의 글도 72%가 이어지므로 어림으로 몇 점 수준; 후보 글 전부를 태깅하는 시범 ②가 있어야 한다). 권고: 추천 점수에 저자 키워드 + 참고문헌 공유를 넣고, 시범 ②의 견줄 상대를 그 조합(66.4)으로 올리고, 추천 목적 태깅은 개념어·대상 인물·작품 중심으로. 태그·짝 파일(`private/`)은 판정표의 답과 이어지므로 판정이 끝날 때까지 연구자에게 내용을 말하지 않는다. 작업 폴더(초록·태그)·참고문헌 열쇠는 저장소 밖 로컬 모델 폴더(`kcritic-embed\stage2\tagtrial`·`refs_cache`). 5,000편 넘는 태깅·API 사용·박사논문 본문을 AI 에 보내는 일은 여전히 연구자 결정 대기.
- **판정 중간 집계와 메모 반영 (2026-12-07 밤, 연구자가 판정 31쌍 CSV 를 줌)**: 못 찾는 정답 28쌍 가운데 추천할 만하다 8 · 애매하다 5 · 아니다 15(29%, 현대문학 쌍만 25쌍 중 7), 견줌(10위 안) 3쌍은 모두 추천할 만하다 — 설계안 기준 「3분의 1 이하」 쪽(28쌍이라 ±17점). 태그는 판정을 가려내지 못했다(추천 8쌍 중 4, 아니다 15쌍 중 7이 태그로 이어짐). **연구자 메모 「현대문학 대상이 아님 — 지침을 확인해서 제외할 필요」에서 찾은 것: KCI 현대문학 포함·후보 42,575편에 고전문학·한문학·어학 논문이 약 4분의 1 섞여 있다(어림).** 원인은 선별 규칙 「온톨로지초록일치포함」(32,880편) — 초록에 온톨로지 인물·개념어가 있으면 포함하는데 「이상」(1,984편)·「텍스트」·「장르」·「문학사」·「비극」 같은 흔한 낱말이 걸린다. 태그를 단 440편 중 갈래가 고전문학·어학인 논문 99편(22%); 선별 전 상태가 「제외후보」였던 논문의 88%, 「검토」였던 논문의 46%, 전문지 논문 0%. **추천 시안·맞춤 임베딩 실험·공개된 `site/data/kci-citations-public.json` 이 모두 이 묶음이다** — 방식끼리 견준 결론은 유지되지만 사이트에 쓰기 전에 걸러야 한다(선별 규칙을 고치는 일은 연구자 결정 대기; 선별 스크립트는 저장소 밖 KCI 수집 폴더). 판정표는 같은 번호(33ea8a40f8)로 다시 만들었다: `make_judge_sheet.py --notes <json>`(`{"ko": {논문 id: 한글 번역}, "skip": {쌍 번호: 까닭}}`)가 현대문학이 아닌 34쌍(연구자 메모 5 + 자동 추정)을 숨기고 영문 초록 18편에 AI 번역을 붙인다. 남은 쌍 86(못 찾는 정답 75 + 견줌 11), 집계(`--summarize`)는 숨긴 쌍을 뺀다. 판정과 태그 대조는 `tag_trial.py analyze --judgments <CSV>`.
- **KCI 묶음 거르기와 재측정 (2026-12-07 밤, 연구자 「걸러서 다시 재기」)**: 보고서 OneDrive `참고문헌_구축\KCI묶음_거르기_20261207\보고서_KCI묶음_거르기_20261207.md`. 위 「약 4분의 1」 어림은 낮게 잡은 것이었다 — **무작위 3,000편에 갈래를 달아 보니(AI 보조 작업 6묶음, 학술지·제목·저자 키워드만) 한국 근현대문학 54% · 고전·한문·구비 23% · 교육일반 8% · 어학 7% · 외국 6% · 기타 3%.** 선별 경위별 근현대문학 비율: 전문지 97% · 「제목·초록 신호 + 초록 낱말 일치」 70% · 「초록 신호(검수 전)」 55% · **「제목 미확정 → 초록 낱말 일치로 포함」(12,360편) 18% · 「제외 후보 → 초록 낱말 일치로 포함」(1,725편) 15%.** 판별기 `recommend/custom/screen_modern.py`(sample → 표지 → fit; 초록 임베딩 + 제목·키워드 글자 2~3-gram 위 로지스틱 회귀): 떼어 둔 600편에서 「현대」로 매긴 것의 88%가 맞고 실제 현대의 96%를 남김, 전체에 매기면 현대 23,987편. 학술지 이름만으로 만든 약한 표지 방식은 버렸다(뺀 것의 62%만 맞음). **걸러진 묶음으로 다시 잰 결과**(`probe_refs.py --keep` · `eval_full.py --keep-kci`): KCI → KCI 상위 10 적중 bge 조합 83.7 → 82.9 · 맞춤 모델 조합 86.8 → 85.6 · + 같은 문헌 공유 88.8 → 87.3(질의 4,000 → 2,719); 비교 결론(맞춤 모델 > bge, 참고문헌 공유 +1.7, 이론가·단행본 저자 공유 무효)은 그대로. **「다룬 인물이 겹치지 않는 정답」은 63.5 → 52.7로 내려간다** — 고전·어학 논문끼리의 쉬운 정답이 섞여 있었다. 앞으로 이 약점의 수치는 52.7(참고문헌 얹어 55.1)로 쓴다. 박사논문·현장비평이 낀 방향은 ±1점 안. 갈래 경계에서 판단이 갈린 곳(근대에 지어진 전통 갈래 글 · 교육 논문 · 외국·비교문학 · 문학이 아닌 근현대 문화사)과 선별 규칙을 고칠지·공개 파일 `kci-citations-public.json` 을 다시 만들지는 **연구자 결정 대기**(선별 스크립트는 저장소 밖 KCI 수집 폴더라 이 세션이 고치지 않았다). 판별 결과(`modern_mask.npy`·`class.npy`)와 표본 갈래는 OneDrive 그 폴더의 `private\` 와 로컬 모델 폴더 `kcritic-embed\stage2\screen` 에만 둔다. 추천을 사이트에 붙이게 되면 KCI 후보는 반드시 걸러 쓴다.

## 맞춤 임베딩 — 어려운 오답 시범: 「작가는 같지만 인용하지 않은 글」 (2026-12-26, 같은 브랜치 `claude/custom-embedding-440253` — main 미병합·미배포, 사이트 코드 변경 없음)

- SPECTER3 세션이 전한 연구자 지시(「6번 시작」): 인용 찾기 맞춤 모델(ft1)을 「작가는 같지만 인용하지 않은 글」을 어려운 오답으로 넣어 다시 다듬고 같은 평가 틀로 견준다. 큰 학습 전에 작은 시범부터.
- **결과: 전체 성적은 오르지 않는다 — 큰 학습은 하지 않고 ft1 을 그대로 둔다.** ft1 에서 한 바퀴(338걸음, 학습률 5e-6) 더 학습한 다섯 벌을 test(KCI → KCI 4,000질의)에서 ft1 과 짝지어 견줌. 작가 오답: 임베딩만 겨냥한 곳(질의에 인물이 있고 정답과 안 겹침) 43.2 → 45.8(+2.6점, p < .001), 인물이 겹치는 정답 84.2 → 82.1(−2.2점, p < .001), 전체 86.1 → 85.4. 조합 점수 전체 86.8 → 86.6(차이 없음), 겨냥한 곳 43.8 → 44.9(+1.1점, p .009). 오답 없이 더 학습한 것·이웃 오답은 ft1 과 차이 없음 → 위 변화는 작가 오답이 만든 것. 정답보다 가까운 작가 오답을 빼면(`--below-pos 0.95`) 오르는 것(+0.7)도 내리는 것(−0.5)도 함께 사라진다. KCI → 현장비평 글은 임베딩만 66.2 → 62.5(−3.7점)로 내려간다. 조합 가중치를 모델마다 다시 잡아도(val 격자) ft1 86.6 · 작가 오답 86.6~86.8.
- **읽는 법**: 작가 오답은 능력을 늘리지 않고 「같은 인물의 글을 얼마나 앞세울지」를 옮긴다(조합에서 인물 가중치를 0으로 내릴 때와 같은 모양). 같은 작가를 다뤘지만 인용하지 않은 글 가운데 모델이 가깝다고 보는 것은 대개 실제로도 관련 있는 글이라, 밀어내면 같은 작가의 정답도 함께 밀린다.
- **이 방법이 닿는 범위가 좁다**: 「인물이 안 겹치는 정답」 가운데 61%는 질의에 인물 표지가 아예 없는 경우다(검증 질의 기준 3,857 / 6,335). 작가 오답을 만들 수 있는 학습 질의는 17,126편 중 7,427편(43%). 앞으로 「인물이 안 겹치는 정답」 수치는 「질의에 인물이 있음(43.8) / 없음(84.6)」으로 나눠 쓴다 — 약한 곳은 앞쪽뿐이다.
- 학풍 표본 진단(12-12판, 교수 543명·박사논문 1,448편; `embed_hakpung.py` → 수집도구 `stat_review.py`): 표준화 지도교수 효과 bge-m3 +0.92 · ft1 +1.03 · 오답 없이 더 학습 +1.02 · 작가 오답 +1.02, 같은 대학 교수 중 지도교수 1위 35.3 · 39.2 · 38.7 · 38.1% — 작가 오답을 넣어도 지도교수·동문·3촌·조부모 효과의 크기는 달라지지 않는다. **이 모델은 학풍 분석에 쓰지 않는다**(인용으로 다듬은 모델이 bge-m3 보다 크게 나오는 것은 예상한 대로이고, 이것은 모델끼리 견준 진단일 뿐이다).
- 스크립트 `recommend/custom/`: `build_hardneg.py`(오답 목록; `ref_labels.jsonl` 의 `leaky` 규칙은 받지 않는다) · `finetune_mix.py --hard-neg-file --hard-neg-kind` · `eval_hn.py`(짝지은 검정·정답 나눔·가중치 격자) · `embed_hakpung.py`. README 「어려운 오답 시범」. 산출물은 전부 저장소 밖 외장하드 `E:\kcritic_연구자료\맞춤임베딩_어려운오답_20261226\`(README·`결과\`·`private\` 오답 목록·`runs\` 학습 설정·기록 — 모델 다섯 벌과 그 벡터 약 5.7GB 는 같은 날 연구자 지시 「지우기」로 지웠다; 성적표·학풍 진단 벡터는 남아 있다).
- 지킬 것은 앞과 같다. 초록·벡터·가중치·오답 목록을 저장소·공개 파일에 넣지 않는다. E: 가 없으면 이 폴더는 열리지 않는다.

## 맞춤 임베딩 — 사이트 반영: 추천 이웃 목록의 뜻 벡터를 맞춤 모델로 (2026-12-27, 브랜치 `claude/custom-embedding-440253` — origin/main 을 병합해 둠, main 에 올리기·배포는 연구자 승인 대기)

- 연구자 지시(2026-12-26 밤, 상위 세션이 전함) 「사이트에 임베딩이나 수정된 내용도 반영해줘」 가운데 「맞춤 임베딩 모델」 몫. 쓸 수 있는 곳을 따져 **추천 이웃 목록(`site/data/recommend/`)에만** 넣었다. 질문을 받아 찾는 세 화면(`/api/find`·`/api/kci`·`/theses/api/search`)은 Workers AI 의 bge-m3 로 질문 벡터를 만들므로 그대로 둔다.
- **바뀐 것**: 이웃 목록의 아홉 방향 가운데 여덟(글·박사논문·KCI 논문 사이)의 뜻 벡터를 ft1(bge-m3 를 KCI 인용 쌍 43,341건으로 미세조정한 모델)로 계산한다. 글 → 글은 견줄 정답이 없어 bge-m3 그대로. 낱말·공유 인물·개념어·인용 근접과 가중치는 그대로. `site/data/recommend/index.json` 의 `method.model`·`method.dense`(모델 설명·쓴 방향·학습 자료·가중치 비공개)와 `datasets.json`(→ `data.html`·`void.ttl`)에 사실대로 적었다. 화면 스크립트(`kc-recommend.js`)는 건드리지 않았다(판 번호 그대로).
- **성적**(끝까지 학습에 쓰지 않은 질의, 상위 10편 적중, 발행본 조합 → 맞춤 조합; `recommend/custom/eval_site.py`): KCI → KCI 83.7 → 86.8(p < .001; 참고문헌 절반을 가리고 인용 근접까지 넣으면 74.5 → 76.7) · KCI → 박사논문 65.5 → 72.8(p < .001) · KCI → 글 64.3 → 68.8(p .03) · 박사논문 → 글 60.9 → 64.9(p .06) · 글 → 박사논문 60.7 → 63.8 · 박사논문 → KCI 68.0 → 70.0 · 글 → KCI 46.4 → 48.1 · 박사논문 → 박사논문 74.6 → 75.1(뒤 넷은 우연과 가르지 못함). **내려가는 방향은 없다.** 상위 세션이 걱정한 「KCI → 글이 나빠진다」는 ft1 이 아니라 12-26 어려운 오답 시범 모델 이야기다.
- **바뀌는 규모**(`compare_neighbors.py`): 화면에 보이는 상위 5편 가운데 그대로 남는 편수가 KCI → KCI 4.2 · 박사논문 → 박사논문 4.1 · 박사논문 → KCI 3.5 · 박사논문 → 글 2.9 · KCI → 박사논문 2.8 · 글 → 박사논문·KCI 2.6 · KCI → 글 2.2. 다시 만든 bge-m3 기준 목록은 발행본(8db6bc38, 박사논문 2,326편)과 한 줄도 다르지 않았다 — 차이는 모델에서만 온다.
- **화면 문턱**: 맞춤 모델은 점수 눈금이 높다(1위 점수 중앙값 +14 ~ +25). 문턱 100을 그대로 두면 약한 추천이 더 보이므로(글 → 박사논문이 보이는 글 1,383 → 1,934편) 「보이는 편수가 bge-m3 때와 같아지는 값」을 방향마다 준다: `--min-score-by et=114,ek=112,te=117,tt=118,tk=116`(index.json `view.min_score_by_pair`). 이웃이 보이는 글 3,081 → 3,077, 박사논문 2,323 → 2,320. 문턱은 여전히 잠정값.
- **쏠림**: 가장 자주 이웃으로 나오는 1%의 글이 차지하는 자리가 KCI → 글 10.3 → 14.4% · KCI → 박사논문 12.8 → 15.5% · 박사논문 → 글 11.6 → 13.4%(박사논문 → KCI 는 28.1 → 26.2%). ft1 이 「어떤 논문이 인용되는가」를 배운 몫이며 `datasets.json` 한계에 적었다.
- **넣지 않은 곳**: KCI 질문 검색은 문서만 ft1 로 바꿔 재 보니(질문 bge-m3, test 논문 600건) 운영 구성 65.7 → 66.7%·상위 20편 재현율 28.6 → 31.7% — 나빠지지 않지만 Vectorize 42,575줄을 다시 올릴 만큼은 아니다(연구자 결정). 글 찾기는 46문항 임베딩만 MRR 0.774 → 0.784 로 차이를 말할 수 없다. 박사논문 문단 검색은 재지 않았다. 1단계 변환층은 질문 쪽에 얹지 않는다.
- 스크립트: `recommend/build_neighbors.py`(`--dense-dir`·`--dense-name`·`--dense-pairs`) · `recommend/export_public.py`(`--min-score-by`, 모델 표기) · `recommend/eval_kci_search.mjs`(`--query-ids`) · `recommend/custom/eval_site.py`·`embed_site.py`·`compare_neighbors.py`. 테스트 `tests/recommend-public.test.cjs` 에 방향별 문턱과 「목록의 모델 표기 = 자료 설명」 검사를 넣었다(79 통과).
- 산출물(저장소 밖): 외장하드 `E:\kcritic_연구자료\맞춤임베딩_사이트반영_20261227\`(`private\` = 박사논문 2,326편에 맞춘 bge-m3 입력과 `ft1_site\` 맞춤 모델 벡터, `bge\`·`ft1\` 이웃 목록, `결과\` 성적표·비교·표본 표). 맞춤 모델 가중치는 저장소 밖 로컬 모델 폴더 `kcritic-embed\stage2\runs\ft1` — **지우면 이웃 목록을 다시 만들 수 없다.**
- 지킬 것은 앞과 같다: 가중치·벡터·초록을 저장소·공개 파일에 넣지 않는다. 이 모델을 학풍 분석에 쓰지 않는다. KCI 묶음에 섞인 현대문학 밖 논문(12-07 「KCI 묶음 거르기」)은 이번에도 그대로다 — 범위를 줄일지는 연구자 결정.

