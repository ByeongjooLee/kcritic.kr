"""Build the public crosswalk from local NLK archives. No network or private paths.
Usage: python link_lineage_authorities.py REVIEW_DIRECTORY LABEL_CACHE
REVIEW_DIRECTORY contains the reviewed CSV and a sibling work folder.
LABEL_CACHE contains optional KAC*.json files of [[RDF labels], [types]].
"""
import argparse
from pathlib import Path
args=argparse.ArgumentParser()
args.add_argument('review',type=Path)
args.add_argument('cache',type=Path)
options=args.parse_args()
from pathlib import Path
import json, re, csv, gzip, collections, unicodedata
D=Path('site/data')
J=lambda p:json.loads(Path(p).read_bytes())
g=J(D/'genealogy-library.json')
F=J(D/'faculty-affiliations-public.json')['people']
L=options.review
C=list(csv.DictReader((L/'5차_연구자2352_전거대조.csv').open(encoding='utf-8-sig')))
W=L.parent/'work'
N={n['id']:n for n in g['nodes']}
AUTH={}
from itertools import chain
for line in chain(*[p.open(encoding='utf8') for p in (W/'allauth.jsonl',W/'auth.jsonl') if p.exists()]):
 a=json.loads(line)
 AUTH[a['kac']]=[a['name'],a['pref_label'],*a['alt_labels']]
wanted={r['박사번호'] for r in C if r['박사전거']}
books={}
for line in gzip.open(W/'lit_theses.jsonl.gz','rt',encoding='utf8'):
 a=json.loads(line)
 if a['c'] in wanted: books[a['c']]=a
def norm(x):
 return ''.join(c for c in unicodedata.normalize('NFC',str(x)) if c.isalnum()).lower()
def ids(o):
 return set(re.findall(r'KAC[A-Z0-9]{9}',str(o)))
candidates=collections.defaultdict(set)
reverse=collections.defaultdict(set)
approved={}
held=set()
for n in N.values():
 if n['identity_status']=='확정':candidates[n['id']].update(ids(n))
for f in F:
 if f['id'] in N:candidates[f['id']].update(ids(f['src']))
for e in g['edges']:
 if e['student_identity']['status']=='확정':candidates[e['target']].update(ids(e['student_identity']))
E={e['thesis_id']:e for e in g['edges']}
for r in C:
 key=r['인물ID']; k=r['박사전거']; b=r['박사번호']; tid=r['박사ID']
 if not k:continue
 candidates[key].update(ids(k))
 if '보류' in r['결과']+r['세부결과'] or key not in N or not re.fullmatch('KAC[A-Z0-9]{9}',k):
  held.add(key);continue
 node=N[key]
 if node['name']!=r['성명'] or tid not in node['thesis_ids']:continue
 book=books.get(b)
 if not book or book['d']!='phd' or set(book['k'])!={k}:continue
 if b!=r['기존박사번호'] and (tid not in E or norm(book['t'])!=norm(E[tid]['title']) or str(E[tid]['year'])!=book['y']):continue
 approved[key]=(b,tid)
for key,ks in candidates.items():
 for k in ks:reverse[k].add(key)
links={};reason=collections.Counter()
cache=options.cache
for uid,ks in sorted(candidates.items()):
 if not ks:continue
 if uid in held or len(ks)!=1:reason['conflict']+=1;continue
 k=next(iter(ks));n=N[uid]
 if len(reverse[k])!=1:reason['shared']+=1;continue
 if any(e['target']==uid and e['student_identity']['status']=='추론' for e in g['edges']):reason['inferred']+=1;continue
 if uid not in approved and (n['identity_status']!='확정' or k not in ids(n)):reason['insufficient']+=1;continue
 live=cache/(k+'.json')
 names=AUTH.get(k,[])
 if live.exists():names=J(live)[0]
 if norm(n['name']) not in {norm(s)for s in names if s}:reason['name' if names else 'no record']+=1;continue
 links[uid]=[k,*approved.get(uid,('',''))]

bib={};bytid={e['thesis_id']:e for e in g['edges']}
lookup={r['박사번호']:r for r in C if r['박사번호'] and r['박사번호']==r['기존박사번호']}
for line in gzip.open(W/'lit_theses.jsonl.gz','rt',encoding='utf8'):
 b=json.loads(line)
 if b['c'] not in lookup or b['d']!='phd':continue
 r=lookup[b['c']];t=r['박사ID'];e=bytid.get(t)
 if not e or e['target']!=r['인물ID'] or N[e['target']]['name']!=r['성명']:continue
 if norm(e['title']) not in [norm(b['t']),norm(str(b['t'])+str(b['r']))] or str(e['year'])!=str(b['y']):continue
 if r['성명'] not in b['a']:continue
 bib[t]=b['c']

# The NLK doctoral record is missing the author ID. The independently reviewed
# co-edited volume (2016 electronic edition) is the evidence for this person.
nam='student:1a4b892a16161f03ffe0bdc3ef48d419'
code='KAC202204959'
assert N[nam]['name']=='남은혜' and not candidates[nam] and not reverse[code]
assert bib[nam[8:]]=='KDM202043629'
assert '남은혜' in AUTH[code]
assert any(x['kac']==code and '김명순 문학전집' in str(x['sources']) for x in map(json.loads,(W/'allauth.jsonl').open(encoding='utf8')))
links[nam]=(code,'','')
U={i:n for i,n in N.items() if i not in links}
H=collections.defaultdict(dict)
for s in (W/'allauth.jsonl').open(encoding='utf8'):
 a=json.loads(s)
 H[a['name']][a['kac']]=a
def uni(x):return norm(x).replace('대학교','대').replace('대학원','')
extra={}
for i,n in U.items():
 if n['identity_status']!='확정' or i in held or len(candidates[i])>1:continue
 if any(e['target']==i and e['student_identity']['status']=='추론' for e in g['edges']):continue
 valid={}
 for k,a in H[n['name']].items():
  if reverse.get(k,set())-{i} or candidates[i]-{k}:continue
  org=[v for v in a['corporate'] if any(uni(v).removeprefix('前').startswith(uni(x)) for x in n['affiliations'] if len(uni(x))>=3) and re.search('국어국문|한국어문|문예창작|국문학|국어교육|현대문학|한국문학|한국어교육',v) and '교수' in v and not re.search('겸임|연구교수|초빙|강사|비전임',v)]
  if not org:continue
  works=[x for x in a['sources'] if not re.search('http|KRI|인명사전|인명록|연구자정보',x)]
  valid[k]=[org[0],works[:1]]
 if len(valid)==1:extra[i]=[next(iter(valid)),*next(iter(valid.values()))]

indexes=collections.defaultdict(list)
for line in gzip.open(W/'lit_theses.jsonl.gz','rt',encoding='utf8'):
 b=json.loads(line)
 if b['d']=='phd' and len(b['k'])==1:
  for name in b['a']:
   for title in set([norm(b['t']),norm(b['t']+str(b['r']))]):indexes[name,b['y'],title].append(b)
hits={}
for e in g['edges']:
 i=e['target']
 if i not in U:continue
 rows=indexes[N[i]['name'],str(e['year']),norm(e['title'])]
 if len(rows)==1:hits[i]=(e,rows[0])

evidence={}
seen=collections.Counter(v[0] for v in extra.values())
for i,n in U.items():
 if i in held or len(candidates[i])>1 or any(e['target']==i and e['student_identity']['status']=='추론' for e in g['edges']):continue
 org=extra.get(i)
 if org and seen[org[0]]!=1:continue
 if not org and i not in hits:continue
 if i in hits:
  e,b=hits[i];k=b['k'][0]
  if org and org[0]!=k:continue
  if uni(e['university'])!=uni(b['p']) and not org:continue
  book,tid=b['c'],e['thesis_id']
 else:k=org[0];book=tid=''
 if reverse.get(k,set())-{i} or candidates[i]-{k} or not re.fullmatch('KAC[A-Z0-9]{9}',k):continue
 path=cache/(k+'.json')
 if n['name'] not in (J(path)[0] if path.exists() else AUTH.get(k,[])):continue
 if any(v[0]==k for v in links.values()):continue
 if org:
  evidence[i]={'kac':k,'affiliation':org[1],'bibliographicSource':org[2]}
 links[i]=[k,book,tid]
for entry in evidence.values():
 if entry['kac']=='KAC201227593':entry['workCheck']='https://klwave.or.kr/klw/books/409780/featuredView.do'
 if entry['kac']=='KAC201220880':entry['workCheck']='https://www.daesan.or.kr/report/2012.pdf#page=15'
print('affiliation',len(evidence),'with source',sum(bool(x['bibliographicSource'])for x in evidence.values()))
(D/'lineage-evidence.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=1,sort_keys=True)+'\n',encoding='utf8',newline='\n')
out={uid:[k,b,t,(cache/(k+'.json')).exists()] for uid,(k,b,t) in sorted(links.items())}
assert len(set(x[0] for x in out.values()))==len(out)
assert len(bib)==len(set(bib.values()))
for name,payload in [('lineage-authorities',out),('lineage-books',bib)]:
 (D/(name+'.json')).write_text(json.dumps(payload,ensure_ascii=False,sort_keys=True,indent=1)+'\n',encoding='utf8',newline='\n')
print('links',len(out),'direct',sum(bool(v[1]) for v in out.values()),'live',sum(v[3]for v in out.values()),'books',len(bib),'held',reason)
