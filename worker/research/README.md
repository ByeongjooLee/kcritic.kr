# 학풍·학맥 검색

공개 화면은 기본적으로 브라우저에서 공개 학맥 자료와 연결 서지를 조회한다. 공개 집계는 2026-11-10 학맥 표본에 2026-11-29 본문·국문초록 색인을 연결했다. 학맥 조회는 2026-12-26 공개판이므로 집계와 검색 건수가 다를 수 있다. 학교·장르별 학위논문 10편 이상, 본문 5편 이상인 조합만 내보낸다. 집계의 교수별 검정은 집단 간 교환 가능성을 가정한 탐색적 분석이다. Holm 보정은 각 비교의 10주제에만 적용한다.

## 집계 재생성

저장소 밖에서 관리하는 linked.json, semantic_profile/scores.json 파일을 읽는다. 출력 디렉터리의 상위에 genealogy-library.json이 있어야 한다. 입력 파일을 저장소에 복사하지 않는다. Python 3와 NumPy가 필요하다.

    python worker/research/build.py <private-directory> site/data/research-search

## 선택적 Sol 검색

운영 화면에서는 학풍 탭에서 GPT Sol을 직접 선택할 때만 현재 질문, 공개 서지 및 주제별 집계를 전송한다. worker/sol.mjs는 통합검색의 인증·예산·만료 설정을 공유한다. 한도나 서버 오류 시 브라우저 검색으로 전환한다. Cloudflare BGE-M3 질문 벡터와 전거 연결 후보의 int8 벡터를 코사인 비교한다. 배포 전 python worker/research/pack_vectors.py 로컬색인경로 site/data/research-search worker/private/research-v1.bin 을 실행한다. 비공개 모듈은 Git과 정적 자산에서 제외한다.

비공개 실행기는 research(request,env)를 호출한다. 실행 디렉터리는 저장소 밖에 두고 retrieve.py, advisor_checks.py, compare_school.py, embed_local_bge 모듈과 로컬 모델, lineage-records.json, linked.json, abstract_terms.json, thesis.npy, kci.npy, semantic_profile/scores.json을 준비한다. RESEARCH_PYTHON으로 Python 경로를 정한다. 요청의 원본 도메인과 길이를 검증하고 SOL_ENABLED, OPENAI_API_KEY, DB(sol.sql)를 서버에서 주입한다. 원문·초록·개별 벡터·로그·키는 배포 및 Git 대상에서 제외한다.

## 개별 비교
로컬 연구 환경에서 python worker/research/method_profiles.py 로컬색인경로 site/data/research-search worker/private/methods.bin 을 실행한다. 기존 scores.json의 색인 해시와 학위논문 ID를 확인한다. 방법과 문제의식별 여덟 설명문은 탐색적 비교를 위한 연구 가설이다. 자료층별 평균 중심화 및 표준화 뒤 0.1 단위로 반올림하고 학위논문은 관련 어휘가 나타난 구간도 점검한다. 상위 단서 중 한 축이 같고 다른 축이 다른 논문 쌍에서 초록 보유와 지도교수 차이를 우선한다. 같은 학풍이라는 결론이나 대표성은 보장하지 않는다. 결과는 공개 서지와 범주명만 생성 모델에 전달한다.
