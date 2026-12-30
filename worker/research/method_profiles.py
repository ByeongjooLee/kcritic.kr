"""Compute exploratory method and question indicators locally. No text leaves this job."""
import json, sys, re, hashlib, os
os.environ['OPENBLAS_NUM_THREADS']='2'
from pathlib import Path
from urllib.parse import urlparse,parse_qs
import numpy as np

METHODS=[
 ('형식·수사 분석','시어와 비유, 리듬, 반복, 문장 구조를 세밀하게 읽어 표현 효과를 분석한다.','수사법|수사학|은유|환유|리듬|운율|시어|반복법|통사'),
 ('개념사·담론 분석','시론과 비평 담론을 시기별로 검토하여 문학 개념의 형성과 변천을 추적한다.','개념사|담론|시론|비평사|용어의변천'),
 ('판본·자료 대조','초판과 개작본의 이문, 원전과 판본을 대조하고 서지 자료를 발굴하여 고증한다.','판본|초판본|이본|원전비평|서지학|정본|이문대조'),
 ('비교·수용 연구','외국 작품과 번역 및 원작을 비교하고 작가가 외국 문학을 수용하고 변용한 과정을 밝힌다.','비교문학|수용양상|번역|원작|수용과변용'),
 ('매체·제도사','신문 잡지의 발행과 편집, 출판 시장, 문단과 독자층을 자료로 문학 제도를 분석한다.','잡지|출판|독자층|문학제도|동인지|편집방침'),
 ('서사·시점 분석','서술자의 시점과 초점화, 플롯과 서사 시간 및 인물의 배치를 분석한다.','초점화|서술자|플롯|서사구조|서술시점'),
 ('사회사적 맥락화','사회사와 당대 정치 현실, 역사적 사건과 사회 구조를 통해 작품의 의미를 해석한다.','사회사|정치적|역사적맥락|사회구조|식민지|시대상황'),
 ('젠더 비평','여성주의 비평과 젠더 이론으로 텍스트 속 성별 권력과 여성 재현을 분석한다.','젠더|여성주의|페미니즘|가부장제')]
QUESTIONS=[
 ('창작 원리','시인은 시의 본질을 어떻게 이해하고 창작 원리를 세우는가?','시론|창작원리|시작법|시쓰기|시작방법|시의본질'),
 ('표현과 감각','언어와 이미지가 감각과 정서를 어떻게 조직하는가?','이미지|시어|감각|비유|리듬|정서'),
 ('전통과 근대','전통의 계승과 단절을 통해 근대성과 모더니즘은 어떻게 구성되는가?','근대성|전통|모더니즘|현대성'),
 ('주체와 타자','자기 인식과 타자와의 관계 속에서 주체와 정체성은 어떻게 형성되는가?','주체|정체성|타자|자기인식|자의식'),
 ('기억과 역사','전쟁과 분단의 기억, 폭력과 역사적 경험은 어떻게 재현되는가?','기억|분단|전쟁|폭력|트라우마'),
 ('정전과 문단','어떤 작가와 작품이 문단의 인정과 배제를 거쳐 정전으로 자리 잡는가?','정전|문단|문학사서술|문학교육'),
 ('공간과 이동','도시와 고향, 국경을 넘는 이주의 경험은 장소의 의미를 어떻게 바꾸는가?','도시공간|이주|장소|고향|공간성'),
 ('성별과 권력','성별 규범과 권력은 여성의 삶과 목소리를 어떻게 제약하는가?','성별|젠더|가부장|여성의식|여성성')]
def load(f):return json.loads(f.read_bytes())
def run(src,catalog,dest):
 sys.path.insert(0,str(src))
 from prepare import LocalBGE,K,V
 M=K.parent/'kmmocr/색인_v3'
 C=Path.home()/'Documents/Codex/2026-10-23/https-github-com-byungjunkim-ddmkl-https/outputs/박사논문_정리_1차'
 catalogRows=load(C/'논문대장.json')
 lookup={x['id']:parse_qs(urlparse(x['riss_url']).query).get('control_no',[''])[0] for x in catalogRows}
 docs=load(M/'doc_vectors.json')
 lookup.update({k:k[5:] for k in docs if k.startswith('RISS_')})
 assert len(set(lookup.values()))==len(lookup)
 inv={v:k for k,v in lookup.items()}
 old=load(src/'semantic_profile/scores.json')
 assert old['source']==hashlib.sha256((M/'doc_vectors.json').read_bytes()).hexdigest()
 axes=METHODS+QUESTIONS
 anchors=LocalBGE(max_len=512,threads=4).encode([x[1] for x in axes])
 index=load(catalog/'index.json')['genre']
 out={}
 def layer(ids,a,key):
  assert len(ids)==len(a) and np.isfinite(a).all()
  a=a/np.linalg.norm(a,axis=1,keepdims=True)
  s=a@anchors.T
  for part in [s[:,:8],s[:,8:]]:part-=part.mean(axis=1,keepdims=True)
  z=(s-s.mean(axis=0))/np.maximum(s.std(axis=0),1e-6)
  print(key,len(ids),flush=True)
  for tid,row in zip(ids,z):
   out.setdefault(tid,{})[key]=np.clip(np.rint(row*10),-99,99).astype(int).tolist()
 for key in ['abstract','body']:
  ids=sorted(set(old[key])&set(index))
  layer(ids,np.array([docs[inv[k]][key] for k in ids],dtype='f'),key)
 art={x[0] for x in load(catalog/'articles.json')}
 ki=load(V/'kci_ids.json')
 pairs=[(i,k) for i,k in enumerate(ki['ids']) if k in art and ki['abstract_source'][i]=='ko']
 layer([k for _,k in pairs],np.load(V/'kci_abs.f16.npy',mmap_mode='r')[[i for i,_ in pairs]].astype('f'),'kci')
 # Check the most distinctive semantic matches against independent body / abstract terms.
 patterns=[re.compile(x[2]) for x in axes]
 for tid,r in out.items():
  if 'kci' in r:continue
  hits={k:[0]*16 for k in r}
  for line in (M/'chunks'/(inv[tid]+'.jsonl')).open(encoding='utf8'):
   c=json.loads(line)
   k=c['kind']
   if k not in hits:continue
   text=''.join(c['text'].split())
   for i,v in enumerate(r[k]):
    if v>=7 and patterns[i].search(text):hits[k][i]+=1
  for k,counts in hits.items():
   r[k]=[v if n>=(2 if k=='body' else 1) else -99 for v,n in zip(r[k],counts)]
 dest.write_bytes(json.dumps(dict(labels=[x[0] for x in axes],rows=out),ensure_ascii=False,separators=(',',':')).encode())
 print('done',len(out),dest.stat().st_size)
if __name__=='__main__':run(*map(Path,sys.argv[1:]))
