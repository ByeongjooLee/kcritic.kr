import sys,json,re,os
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='2'
import numpy as np
from embed_local_bge import LocalBGE
D=Path.cwd()
def read(f):return json.loads(f.read_bytes())
def clean(x):return re.sub(r'[\s·.ㆍ〈〉「」『』-]','',str(x)).lower().replace('대학교','대')
def run(q,p,scope):
 data=read(D/'linked.json')
 atags=read(D/'abstract_terms.json') if scope=='both' else {}
 axis=next((a for a in ['advisors','schools','authors'] if len(p.get(a,[]))>1),None)
 groups=list(dict.fromkeys(p[axis])) if axis else []
 coverage={}
 model=LocalBGE(max_len=512,threads=4)
 words=[clean(x) for x in p['terms'] if len(clean(x))>=2]
 writers=list(filter(None,map(clean,p['writers'])))
 schools=list(map(clean,p['schools']))
 # Never promote an inferred historical event to a mandatory filter.
 explicit=clean(q[-1])
 named={r['author'] for r in data['thesis'] if len(r['author'])>=3 and r['author'] in explicit and r['author'] in p.get('authors',[])}
 war=bool(re.search('한국전쟁|육이오|625',explicit)) and any(re.search('한국전쟁|육이오|625',x) for x in words+[clean(q[-1])])
 focus=' '.join(p['writers']+p['terms'])
 if not focus:focus=q[-1]
 topics=list(dict.fromkeys(p.get("topics",[])))[:4]
 if len(topics)<2:topics=[]
 vectors=model.encode([q[-1],focus]+topics)
 query,topic=vectors[:2]
 results={}
 results['kci']=[]
 for kind in (['thesis','kci'] if scope=='both' else ['thesis']):
  items=data[kind]; A=np.load(D/(kind+'.npy'),mmap_mode='r')
  assert len(items)==len(A)
  sims=np.concatenate([np.asarray(A[i:i+2048],dtype='float32')@np.stack(vectors,axis=1) for i in range(0,len(A),2048)])
  rows=[];members={};signals={}
  for i,r in enumerate(items):
   paper=kind=='kci'
   if paper:
    eligible=[a for a in r['authority'] if (not schools or clean(a['school']) in schools) and (not p['advisors'] or set(a['advisors']).intersection(p['advisors'])) and (not p['genre'] or p['genre']==a['genre']) and (not p.get('authors') or a['name'] in p['authors'])]
    if (schools or p['advisors'] or p.get('authors')) and not eligible:continue
   if not paper:
    if p.get('authors') and r['author'] not in p['authors']:continue
    if schools and clean(r['school']) not in schools:continue
    if p['genre'] and p['genre']!=r['genre'] and r['author'] not in named:continue
    if p['advisors'] and not set(p['advisors']).intersection(r['advisors']):continue
   yr=int(r['year']) if str(r['year']).isdigit() else 0
   if p['from'] and yr<p['from'] or p['to'] and yr>p['to']:continue
   t=clean(r['title']);doc=t if paper else t+' '+clean(r['note'])+' '+' '.join(map(clean,r['tags']))
   verify=not paper and r["author"] in named
   if not verify and writers and not any(w in doc for w in writers):continue
   if not verify and war and re.search('베트남전|월남전|임진왜란|태평양전쟁|청일전쟁|러일전쟁|세계대전',t) and not re.search('한국전쟁|625|육이오',doc):continue
   if paper and p['genre']=='소설' and re.search('현대시|시문학|시세계|시인|시적|전후시|여성시|시의|희곡|영화|연극|한시|시집|고전시가',t) and '소설' not in t:continue
   extra=atags.get(r.get('kci_id'),[])
   title_note=t+' '+clean(r.get('note',''))
   literal=bool(words) and all(w in title_note for w in words)
   in_abs=bool(words) and all(w in title_note or w in extra for w in words)
   if war:
    literal=bool(re.search('한국전쟁|육이오|625전쟁',title_note))
    in_abs='한국전쟁' in extra
   signals[i]=[w for w in extra if w in words or (war and w=='한국전쟁')]
   raw,f=map(float,sims[i,:2]);direct=any(w in doc for w in words)
   strong=bool(re.search('한국전쟁|육이오|625',doc)) if war else direct
   near=war and bool(re.search('전후소설|월남작가|피난|(?<!나타)난민|전후한국문학|분단|월남경험|전쟁체험',doc))
   if not verify and war and not (in_abs or strong or near or (paper and f>.64 and '전쟁' in doc)):continue
   if not verify and words and not (in_abs or strong or near or direct or writers) and max(raw,f)<.54:continue
   score=.56*raw+.44*f+.09*strong+.044*near+.085*(p['genre']!='' and p['genre'] in t)+.03*(paper and any(a in r['authors'] for a in p['advisors']))
   if not words:why='비교 표본' if groups else '의미 검색'
   elif literal:why='제목·메모에 명시'
   elif in_abs:why='초록 주제어 확인'
   elif strong or near or direct:why='관련 자료'
   else:why='의미 검색 후보'
   if verify and (not direct or (p['genre'] and p['genre']!=r['genre'])):why='저자 일치 · 질문 전제와 대조 필요'
   tier=2 if literal or in_abs else 1 if strong or near or direct else 0
   if axis:
    links=eligible if paper else [r]
    members[i]=[g for g in groups if any((g in a['advisors'] if axis=='advisors' else clean(g)==clean(a['school']) if axis=='schools' else g==(a['name'] if paper else a['author'])) for a in links)]
   rows.append((score+tier*.06,i,raw,why))
  rows.sort(key=lambda x:(x[3] in ('제목·메모에 명시','초록 주제어 확인'),x[0]),reverse=True)
  limit=10 if kind=='kci' else 12
  chosen=rows[:limit];allocation={}
  if axis:
   pools={g:[x for x in rows if members[x[1]]==[g]] for g in groups}
   size=min([limit//len(groups)]+[len(v) for v in pools.values()])
   coverage[kind]={g:len(v) for g,v in pools.items()}
   chosen=[]
   for j in range(size or max(1,limit//len(groups))):
    for g,v in pools.items():
     if j<len(v) and len(chosen)<limit:
      chosen.append(v[j]);allocation[v[j][1]]=g
  hits=[]
  for score,i,raw,why in chosen:
   r=items[i].copy()
   if kind=='kci':
    r['authority']=[a for a in r['authority'] if (not schools or clean(a['school']) in schools) and (not p['advisors'] or set(a['advisors']).intersection(p['advisors'])) and (not (schools or p['advisors'] or p.get('authors')) or not p['genre'] or p['genre']==a['genre']) and (not p.get('authors') or a['name'] in p['authors'])]
    r.update(author=r.pop('authors'),url=r['kci_url'],basis={'ko':'제목·국문 초록','en':'제목·영문 초록','none':'제목'}[r['abs']])
   r.update(group=allocation.get(i),signals=signals[i],kind=kind,why=why,similarity=round(raw,4))
   hits.append(r)
  # Search each topic separately, retaining identity, school, advisor and date.
  if topics or (kind=="thesis" and p["genre"]):
   extra_hits={};audit=[]
   def eligible_record(r):
    year=int(r["year"]) if str(r["year"]).isdigit() else 0
    if p["from"] and year<p["from"] or p["to"] and year>p["to"]:return []
    links=r["authority"] if kind=="kci" else [r]
    if kind=="kci" and not (schools or p["advisors"] or p.get("authors") or p["genre"]):return [None]
    return [a for a in links if (not schools or clean(a["school"]) in schools) and (not p["advisors"] or set(p["advisors"]).intersection(a["advisors"])) and (not p.get("authors") or a.get("name",a.get("author")) in p["authors"]) and (not p["genre"] or a["genre"]==p["genre"] or (kind=="thesis" and not a["genre"]))]
   pool=[(i,ls) for i,r in enumerate(items) if (ls:=eligible_record(r))]
   for z,phrase in enumerate(topics or [focus]):
    parts=[clean(x) for x in re.findall(r"[가-힣A-Za-z0-9]+",phrase) if len(x)>1 and x not in {"연구","논문","박사","비교","분석","한국"}]
    if not parts:continue
    scoped=[w for w in writers if not topics or w in clean(phrase)]
    def scan(retry):
     found=[]
     for idx,links in pool:
      rec=items[idx];title=clean(rec["title"]);doc=title+clean(rec.get("note",""))
      unknown=bool(kind=="thesis" and p["genre"] and not rec["genre"])
      if unknown and not retry:continue
      if scoped and not any(w in doc for w in scoped):continue
      sim=float(sims[idx,2+z if topics else 1])
      exact=clean(phrase) in title
      overlap=sum(x in title for x in parts)/len(parts)
      if not retry and not exact:continue
      if retry:
       grams={x[k:k+2] for x in parts for k in range(len(x)-1)}
       ratio=sum(g in title for g in grams)/max(1,len(grams))
       if not exact and not (overlap>=.5 or ratio>=.56):continue
       if not exact and overlap<1 and sim<.42:continue
       if unknown:
        cue={"시":"시집|시인|시론|시적|시의|시연구|시와|현대시|시문학|시세계","소설":"소설","희곡_연극":"극장|연극|희곡|신극|공연|창극","비평":"비평|평론"}.get(p["genre"])
        if cue and not re.search(cue,title):continue
      found.append((sim+.35*exact+.3*overlap,idx,links,unknown))
     return sorted(found,key=lambda row:row[0],reverse=True)
    match=scan(False)
    retry=not match or (not topics and not hits)
    if retry:match=scan(True)
    if not topics:match=[m for m in match if m[3]]
    audit.append(dict(topic=phrase,retry=retry,count=len(match),unclassified=sum(m[3] for m in match[:2])))
    for score,idx,links,unknown in match[:2]:
     r=items[idx].copy()
     if kind=="kci":
      if links!=[None]:r["authority"]=links
      r.update(author=r.pop("authors"),url=r["kci_url"],basis={"ko":"제목·국문 초록","en":"제목·영문 초록","none":"제목"}[r["abs"]])
     why=("장르 미분류 보완" if unknown else "주제 재검색" if retry else "독립 주제 검색")+" · "+phrase
     r.update(group=None,signals=[],kind=kind,why=why,similarity=round(float(sims[idx,0]),4))
     extra_hits.setdefault(idx,r)
   coverage[kind+"_topics"]=audit
   key="tid" if kind=="thesis" else "kci_id"
   prior={r[key] for r in hits}
   if not axis:
    hits=([r for r in extra_hits.values() if r[key] not in prior]+hits)[:limit]
   else:
    hits.extend(r for r in extra_hits.values() if r[key] not in prior and len(hits)<limit)
  results[kind]=hits
 profile=None
 if len(schools)==1 and p["genre"] and not (p["advisors"] or p.get("authors") or writers) and re.search("학풍|연구경향|연구동향",explicit):
  from collections import Counter
  pool={r["tid"]:r for r in data["thesis"] if r.get("tid") and r["genre"]==p["genre"] and r["school"] and str(r["year"]).isdigit() and (p["from"] or 0)<=int(r["year"])<=(p["to"] or 9999)}
  own=[r for r in pool.values() if clean(r["school"])==schools[0]]
  if own:
   years=[int(r["year"]) for r in own];lo,hi=min(years),max(years)
   other=[r for r in pool.values() if clean(r["school"])!=schools[0] and lo<=int(r["year"])<=hi]
   advisors=Counter(a for r in own for a in set(r["advisors"]))
   terms={"시":"시론 시학 전통 이미지 주체 언술 시어 모더니즘","소설":"서사 주체 공간 기억 여성 역사 근대성 모더니즘","비평":"비평 이론 근대성 리얼리즘 민족 주체","희곡_연극":"공연 무대 연극 극장 재현"}.get(p["genre"],"주체 공간 역사 기억 전통").split()
   def stat(group,k):
    n=sum(k in r["title"] for r in group)
    return f"{n}/{len(group)}편 ({n/len(group):.1%})" if group else "자료 없음"
   profile=dict(school=own[0]["school"],genre=p["genre"],period=f"{lo}~{hi}",count=len(own),others=len(other),institutions=len(set(r["school"] for r in other)),advisors=dict(advisors.most_common()),titleTerms={k:[stat(own,k),stat(other,k)] for k in terms})
   from compare_school import compare
   profile["semantic"],examples=compare(own,other,D/"semantic_profile/scores.json")
   if not topics and not any(clean(x) in explicit and clean(x) not in ("현대"+p["genre"],p["genre"],"한국현대"+p["genre"],"학풍","연구경향","연구동향","연구방법","경향","동향") for x in p["terms"]):
    # Include examples from different advisors before filling by question similarity.
    A=np.load(D/"thesis.npy",mmap_mode="r")
    ids={r["tid"] for r in own}
    ranked=sorted([(float(A[i].astype("float32")@query),i) for i,r in enumerate(data["thesis"]) if r["tid"] in ids],reverse=True)
    picks={i:v for v,i in ranked if data["thesis"][i]["tid"] in examples}
    coverage.pop("thesis_topics",None)
    for a,_ in advisors.most_common(4):
     for score,i in [(v,j) for v,j in ranked if a in data["thesis"][j]["advisors"]][:2]:
      picks[i]=score
    for score,i in ranked:picks.setdefault(i,score)
    results["thesis"]=[dict(data["thesis"][i],group=None,signals=[],kind="thesis",why=" / ".join(examples.get(data["thesis"][i]["tid"],["지도교수별 사례 및 질문 유사도"])),similarity=round(v,4)) for i,v in list(picks.items())[:12]]
 print(json.dumps(dict(profile=profile,coverage=coverage,rows=results['thesis']+results['kci'],nK=len(results['kci']),nT=len(results['thesis'])),ensure_ascii=False))
if __name__=='__main__':
 j=json.load(sys.stdin);run(j['questions'],j['p'],j['scope'])
