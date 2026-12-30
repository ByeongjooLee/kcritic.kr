# 학풍·학맥 검색

공개 화면은 기본적으로 브라우저에서 공개 학맥 자료와 연결 서지를 조회한다. 공개 집계는 2026-11-10 학맥 표본에 2026-11-29 본문·국문초록 색인을 연결했다. 학맥 조회는 2026-12-26 공개판이므로 집계와 검색 건수가 다를 수 있다. 학교·장르별 학위논문 10편 이상, 본문 5편 이상인 조합만 내보낸다. 집계의 교수별 검정은 집단 간 교환 가능성을 가정한 탐색적 분석이다. Holm 보정은 각 비교의 10주제에만 적용한다.

## 집계 재생성

저장소 밖에서 관리하는 linked.json, semantic_profile/scores.json 파일을 읽는다. 출력 디렉터리의 상위에 genealogy-library.json이 있어야 한다. 입력 파일을 저장소에 복사하지 않는다. Python 3와 NumPy가 필요하다.

    python worker/research/build.py <private-directory> site/data/research-search

## 선택적 Sol 검색

기본값은 꺼짐이다. /api/research/status는 RESEARCH_SERVICE 바인딩 유무만 반환한다. 사용자가 공개 자료만 검색 옵션을 끈 경우에만 별도 서비스로 전송한다. 기존 통합검색 키, 사용량 예약, 비밀값에 접근하지 않는다. 운영 전에는 별도 인증과 예산 제한을 갖춘 비공개 서비스가 필요하다. Node 전용 research.mjs는 Cloudflare 번들로 직접 가져오지 않는다.

비공개 실행기는 research(request,env)를 호출한다. 실행 디렉터리는 저장소 밖에 두고 retrieve.py, advisor_checks.py, compare_school.py, embed_local_bge 모듈과 로컬 모델, lineage-records.json, linked.json, abstract_terms.json, thesis.npy, kci.npy, semantic_profile/scores.json을 준비한다. RESEARCH_PYTHON으로 Python 경로를 정한다. 요청의 원본 도메인과 길이를 검증하고 SOL_ENABLED, OPENAI_API_KEY, DB(sol.sql)를 서버에서 주입한다. 원문·초록·개별 벡터·로그·키는 배포 및 Git 대상에서 제외한다.
