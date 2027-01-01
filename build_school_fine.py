"""Rebuild from public maps plus a private JSON object keyed by school-scopes doc ID.
Values are the middle three fifths (paragraphs) of locally extracted body text,
or the available body for the fallback OCR corpus. Use an empty string for records without OCR text. Never publish the input.
Usage: python build_school_fine.py PRIVATE_BODY_JSON
"""
import sys,json,re
from pathlib import Path
D=Path('site/data')
J=lambda path: json.loads(Path(path).read_bytes())
o=J(D/'school-scopes.json')
ids=[d[3] for d in o['docs']]
p=J(D/'school-map.json')['points'][:o['n']]
bodies=J(sys.argv[1])
def full(i):return bodies.get(ids[i],'')
if any(ids[i] not in bodies for i,t in enumerate(p) if t[3]==0):raise ValueError('Missing body')

# Fixed public subject vocabulary. Patterns intentionally omit generic '주체/의식/형성/근대'.
terms="""전쟁 분단 해방 전후시 전후문학 전후소설 전후세대 북한 월북 월남 한국전쟁 6·25
박완서 김승옥 장용학 오정희
김소월 소월 김억 근대시형성 근대시의형성
이상시 이상의시 이상소설 이상의소설 오규원 이상문학 이상을중심 이상과 이상작품
여성 젠더 페미니즘 여류 퀴어 가부장
이광수 무정 한용운 만해 님의침묵
번역 신문 잡지 유학생 근대매체 문체 근대계몽
만주 조선인 일제강점 일제말 식민지말 재만
근대소설 근대전환기 신소설 개화기 대중소설 추리소설 역사소설 계몽소설 근대초기
후반기 전후모더니즘 모더니즘소설
김수영 김춘수 신동엽
백석 정지용 서정주 이용악 오장환
아동 동화 동시연구 청소년 어린이 소년소설 소년문학
최인훈 이청준 이태준 최인호
황순원 서사구조 서술 서사기법 서사전략 서사방식 서사양상 초점화 서사학
비평 평론 최재서 김남천 문학론 비평가
김기림 모더니즘 박인환 이미지즘
생태 자연시 생명사상 정현종 최승자
기독교 김동리 염상섭 김유정 토지 가족사
식민지 식민주의 탈식민 문화정치 민족주의 제국주의 식민문화
영화 드라마 웹소설 만화 텔레비전 방송 시나리오 영상 미디어
희곡 연극 전통극 악극 무대 극작 이근삼 극문학 창극 공연
윤동주 김종삼 김현승 김남조 박두진
도시 서울공간 노동 산업화 조세희 이문구 다문화""".splitlines()

def predict(doc,old,body):
    title=re.sub(r'[^가-힣0-9·]','',doc[0].split('=')[0])
    text=re.sub(r'[^가-힣0-9·]','',body)
    k,_,_,src,v,r=old
    if k==24:return [k,0,0]
    windows=[text[j*len(text)//5:(j+1)*len(text)//5]for j in range(5)]
    def score(words):
        best=0
        for w in words.split():
            if w not in title:continue
            count=text.count(w)
            spread=sum(w in a for a in windows)
            ambiguous=w in '주체 도시 전쟁 해방 일제 식민지 여성 무정 토지 비평 신문 장편 소월 노동 문화정치 공연 자연시 방송 이상과'.split()
            # Avoid short accidental matches such as '무정' within a different word.
            if w=='이상과' and '이상과' not in doc[0].split():continue
            points=int(len(w)>=3)+int(count>=6)+int(count>=16)+int(spread>=3)+int(spread==5)
            best=max(best,points-int(ambiguous))
        return best
    a=[score(words)for words in terms]
    order=sorted(range(24),key=lambda j:-a[j])
    top,runner=order[:2]
    backed=src==0 and a[top]>=3 and a[top]>a[runner] and len(text)>2500
    new=top if backed and not a[k] else k
    stable=not r and v>=8
    if backed and top==new and (a[top]>=4 or (new==k and v>=5)):return [new,1,1]
    if new!=k or (backed and top!=k):stable=False
    return [new,int(stable),0]


v2=[predict(o['docs'][i],t,full(i))for i,t in enumerate(p)]
old=J(D/'school-style-public.json')
prev={t['id']:t['topics']for t in old['theses']if t.get('topics')}
extra="""전쟁기억 피란 피난 실향 이산 반공 탈북
박경리 박태순 김원일 김원일 최윤 은희경 신경숙
근대시가 시조 자유시 민요 율격 운율 김영랑 주요한
자아의식 주체성 자의식 실존 소외 욕망 내면성
여성시 여성소설 모성 섹슈얼리티 남성성 여성주의
최남선 신채호 춘원
매체 언론 출판 인쇄 독자 문단 검열
디아스포라 재일 재중 재러 재외 이주 조선족 연변
탐정소설 과학소설 환상소설 대중문학 장르소설 고소설
전위 실험시 초현실주의 전후시단 후반기동인
민중시 참여시 현실참여 저항시
임화 김광균 이육사 김영랑 김소월 노천명 김상용 이병기 이상화
동시문학 아동시 동요 그림책 소년소녀
박태원 채만식 현진건 나도향 김사량 이효석 손창섭
시점 플롯 서사성 환상성 화자 수사학 문체론 서술자 이야기
문학사 문학비평 카프 프로문학 계급문학 리얼리즘
도시시 다다이즘 아방가르드 삼사문학
자연의식 생명시학 환경 생태시 불교 선시 유치환 김지하 박목월 조지훈 청록파
종교 신화 무속 샤머니즘 구원 가족소설 가족서사
탈식민주의 근대성 국민국가 제국 민족담론 민족문학
웹툰 애니메이션 각색 대중문화 문화콘텐츠 디지털 라디오
극장 유치진 오영진 차범석 마당극 신파극
서정시 시의식 시세계 시적공간 시적언어 시어 시학 은유 상징 리듬 이미지 의식세계 죽음
농민 농촌 공간성 장소성 고향 자본주의 노동자 빈민 농촌소설""".splitlines()
rules=[list(dict.fromkeys((a+' '+b).split()))for a,b in zip(terms,extra)]
groups={0:6,1:13,2:17,3:21,4:4,6:0,7:19,8:12,9:20,10:18,11:13,12:23,14:22,15:6,16:6,18:7,19:14}
broad=set('이상시 이상과 서울공간 토지 근대성 제국 전쟁 해방 여성 신문 비평 도시 자연시 시학 시어 이미지 상징 고향 죽음 이야기 독자 번역 과학소설 주체성 소외 욕망 가족사 연극 방송 무정 만해'.split())
def classify(i):
 k,strong,_=v2[i];t=o['docs'][i][0].split('=')[0];title=re.sub('[^가-힣0-9·]','',t)
 prior=dict(prev.get(ids[i],[]))
 body=re.sub('[^가-힣0-9·]','',full(i))if p[i][3]==0 else ''
 candidates=[]
 for j,words in enumerate(rules):
  bonus=max([a for r,a in prior.items()if groups.get(r)==j]+[0])
  for w in words:
   if w=="도시" and not re.search(r"(?:^|[^가-힣]|산업|대|근대|현대)도시",t):continue
   if w not in title or (w.startswith('이상') and not re.search(r'(?<![가-힣])이상(?!화)',t) and w!='이상화'):continue
   if w=='시학' and '인지시학'in title:w='인지시학'
   if w=='이상과' and '이상과'not in t.split():continue
   if w=='시어'and '시어머니'in title:continue
   n=body.count(w)
   score=2+min(len(w),4)*.45+min(n,16)*.12+bonus*1.6+.55*(k==j)-1.2*(w in broad)
   if not body or n>=2 or (j==k and len(w)>=3):candidates.append((score,j,w,n))
 if not candidates:return [k,strong,'']
 score,j,w,n=max(candidates)
 if j!=k and (score<4.5 or not body or n<5 or (strong and score<5.1)):return [k,strong,'']
 return [k,strong,'이상(李箱)'if w.startswith('이상') and w!='이상화'else w]
out=[classify(i) for i in range(len(p))]
(D/'school-fine.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
