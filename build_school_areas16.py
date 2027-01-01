"""Re-estimate legacy 16 areas. Same private inputs as build_school_map.py."""
from pathlib import Path
import json,sys
import numpy as np
from threadpoolctl import threadpool_limits
from sklearn.preprocessing import normalize
from sklearn.cluster import KMeans
from sklearn.manifold import TSNE
from collections import Counter

D=Path(__file__).parent/'site/data'
a=Path(sys.argv[1])
o=json.loads((D/'school-scopes.json').read_bytes())
docs=o['docs'];n=o['n']
b=np.load(a/'body.npz')
assert b['ids'].tolist()==[t[3] for t in docs]
s=b['sources'];body=s=='body';ab=s=='abs'
assert set(s)=={'body','abs','title'} and all(s[n:]=='title')
def center(z):
    z=normalize(z)
    return normalize(z-z.mean(axis=0))
titles=np.empty_like(b['X'])
titles[body]=np.load(a/'paired.npy')
titles[~body]=np.load(a/'fallback.npy')
titles=normalize(titles-titles[:n].mean(axis=0))
X=titles.copy()
X[body]=normalize(.7*center(b['X'][body])+.3*titles[body])
X[ab]=normalize(.7*center(np.load(a/'complete.npy'))+.3*titles[ab])
assert np.isfinite(X).all()

from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold
old=json.loads((D/'school-style-public.json').read_bytes())
labels=[t['name'] for t in old['areas']['levels']['16']]
legacy={t['id']:t['area'][2] for t in old['theses']}
y=np.array([legacy.get(t[3],-1) for t in docs])
idx=np.where(y[:n]>=0)[0]
scores=np.zeros((len(X),16))
with threadpool_limits(2):
    for tr,te in StratifiedKFold(5,shuffle=True,random_state=163).split(idx,y[idx]):
        model=LogisticRegression(C=8,class_weight='balanced',max_iter=500).fit(X[idx[tr]],y[idx[tr]])
        scores[idx[te]]=model.predict_proba(X[idx[te]])
        scores[y<0]+=model.predict_proba(X[y<0])/5
    if y[n]>=0:scores[n]=model.predict_proba(X[n:n+1])[0]
    print('out of fold',len(idx),np.mean(y[idx]==scores[idx].argmax(1)))
    # Use direct evidence from titles for specific aspects named by the areas.
    cues="""번역 신문 잡지 유학생 문체 근대계몽 개화기 신소설 근대초기 출판 매체
모더니즘 김기림 김광균 박태원 이상시 이상소설 초현실주의
여성시 여성주의시 1980년대시 80년대시 최승자 김혜순 고정희
시론 이미지즘 시학 시의식 시창작 무의미시
무의식 정신분석 언어의식 시어 시적언어 라캉 욕망
리듬 율격 운율 시조 민요 전통 정형시
자연 생태 생명 서정시 서정성 청록파
젠더 여성소설 여성문학 여성작가 페미니즘 여성상 여류 퀴어 모성
식민지 탈식민 일제강점 일제말 제국주의 내선일체
만주 이주 디아스포라 재일 재중 조선족 연변 재외
영화 드라마 연극 희곡 텔레비전 웹툰 서사구조 서술자 서사전략 서사학 각색 만화
전쟁 폭력 종군 전후소설 한국전란
실존 산업화 노동 민중 현실인식 리얼리즘 소외
해방 민족 북한 민족주의 계몽운동
주체 윤리 타자 자기인식 자아 정체성
분단 1960년대 60년대 남북 월북 월남 실향""".splitlines()
    for i,t in enumerate(docs):
        title=t[0].replace(' ','').split('=')[0]
        for j,r in enumerate(cues):
            if any(w in title for w in r.split()):scores[i,j]+=.39
        # Avoid applying narrow historical labels to unrelated fields.
        related={2:'여성시 여성주의시 1980 80년대 최승자 고정희 김혜순 여성의시',3:'시학 시론 시의식 이미지즘 시창작 시이론 시적 시문학',7:'여성 여류 젠더 남성 모성 퀴어 페미니즘 섹슈얼리티 가족 소녀 연애',11:'전쟁 폭력 종군 전후 학살 트라우마 피해 위안부 군사 6·25 6.25 기억',13:'해방 민족 북한 국민 남북 월북 월남 광복 정치 이념'}
        for j,words in related.items():
            if not any(w in title for w in words.split()): scores[i,j]*=.18
        if any(w in title for w in '영화 드라마 연극 희곡 동화 서사학 아동소설 탐정소설 아동문학'.split()):scores[i,10]+=.8
        if any(w in title for w in '근대문학 근대소설 근대시 신문 잡지 출판 번역 신소설'.split()):scores[i,0]+=.35
    pred=scores.argmax(1)
    runner,top=np.sort(scores,axis=1)[:,-2:].T
    strong=(top>=.4)&(top-runner>=.15)
    sub=['']*len(X)
    vocab=Counter(w for t in docs[:n]for w in set(t[5]))
    for j in range(16):
        rows=np.where(pred[:n]==j)[0]
        km=KMeans(n_clusters=max(2,min(6,len(rows)//35)),random_state=211,n_init=30).fit(X[rows])
        members=np.where(pred==j)[0]
        groups=km.predict(X[members])
        for k in range(km.n_clusters):
            group=members[groups==k]
            words=Counter(w for i in group if i<n for w in sorted(set(docs[i][5])) if len(w)>1)
            key=sorted(words,key=lambda w:-words[w]*np.log((n+1)/(vocab[w]+1)))
            name=' · '.join([w for w in key if w not in '형성 과정 의식 후반 후반기 연구 전개 양상 인식 수용 특징 지향 변화 변모 기법 고찰 중심 구조'.split()][:3] or key[:2])
            print(j,k,len(group),'/'.join(key[:5]))
            for i in group:sub[i]=name
assert all(sub)
print('changed',sum(y[idx]!=pred[idx]),'strong',sum(strong[:n]))
result=dict(labels=labels,rows=[[int(pred[i]),int(strong[i]),sub[i]] for i in range(len(X))])
(D/'school-areas16.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf8')
