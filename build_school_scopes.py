"""Rebuild with python build_school_scopes.py <intercept/models.csv> (numpy, sklearn, kiwipiepy).
Only public catalog fields and aggregate regression results are exported."""
import csv, json, re, sys, unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
from sklearn.decomposition import NMF
from sklearn.feature_extraction.text import TfidfVectorizer
from threadpoolctl import threadpool_limits

data = Path(__file__).parent / 'site/data'
def read(name):
    return json.loads((data / (name+'.json')).read_bytes())
def norm(s):
    return re.sub(r'\W', '', unicodedata.normalize('NFKC', str(s))).lower()

catalog = read('research-public')['theses']
g = read('genealogy-library')
names = {p['id']:p['name'] for p in g['nodes']}
faculty={p['id'] for p in g['nodes'] if p['kind']=='professor'}
parent = {}
for e in g['edges']:
    if e['target'] != e['source'] and e['target'] in faculty:
        parent.setdefault(e['target'], set()).add(e['source'])

def roots(pid, seen=()):
    if pid in seen: raise ValueError('cycle in genealogy')
    if not parent.get(pid): return {pid}
    return set().union(*(roots(v, seen+(pid,)) for v in parent[pid]))

ids = {x['id']:i for i,x in enumerate(catalog)}
assert len(ids)==len(catalog)
bib = defaultdict(list)
for i,t in enumerate(catalog):
    bib[(norm(t['title']), t['author'], t['university'],str(t['year']))].append(i)
# Do not merge conflicting years. All relationships remain in the lineage view.
docs = [[t['title'],t['university'] or '대학 미상',str(t['year'] or ''),t['id']] for t in catalog]
links, matched, fallback = [],set(),0
for e in g['edges']:
    i = ids.get(e['thesis_id'])
    if i is None:
        hits = bib[norm(e['title']),names[e['target']],e['university'],str(e['year'])]
        if len(hits)==1:
            i=hits[0]
            fallback+=1
        else:
            i=len(docs)
            docs.append([e['title'],e['university'] or '대학 미상',str(e['year']),''])
    if i<len(catalog): matched.add(i)
    links.append([i,e['source'],sorted(roots(e['source']))])

from kiwipiepy import Kiwi
from scipy.sparse import hstack
kiwi=Kiwi()
stop=set('연구 중심 고찰 한국 작가 양상 비교 분석 작품 대한 통해 소설 문학 현대 특징 전개 의미 세계 성격 년대'.split())
def words(s):
    return ' '.join(t.form for t in kiwi.tokenize(s) if t.tag in ('NNG','NNP','SL','SH') and len(t.form)>1 and t.form not in stop)
def title(s):
    return re.sub('연구|중심으로|고찰|관한|대한 |한국 |현대 |에서의|나타난|통하여|통한',' ',unicodedata.normalize('NFKC',s).lower())
texts=[title(t[0]) for t in docs]
v=TfidfVectorizer(analyzer='char_wb',ngram_range=(2,4),min_df=4,sublinear_tf=True)
w=TfidfVectorizer(min_df=3,sublinear_tf=True)
tokens=[words(t[0]) for t in docs]
w.fit(tokens[:len(catalog)])
v.fit(texts[:len(catalog)])
allx=hstack([w.transform(tokens),v.transform(texts)*0.48]).tocsr()
X=allx[:len(catalog)]
with threadpool_limits(1):
    model=NMF(n_components=24,init='nndsvda',random_state=31,max_iter=600).fit(X)
    scores=model.transform(allx)
terms=w.get_feature_names_out()
labels=[]
for row in model.components_:
    words=[]
    for k in row[:len(terms)].argsort()[::-1]:
        w=terms[k].strip()
        if len(w)<2 or any(w in a or a in w for a in words):continue
        words.append(w)
        if len(words)==3:break
    labels.append(' · '.join(words))
labels.append('미분류')
for doc,score,token in zip(docs,scores,tokens):
    # Require a salient noun. Do not assign an author merely from a similar spelling.
    vocab=set(token.split())
    ranked=[j for j in score.argsort()[::-1] if score[j]>0 and vocab.intersection(terms[model.components_[j,:len(terms)].argsort()[-12:]])]
    doc.extend([int(ranked[0]) if ranked else len(labels)-1,sorted(vocab)])
models=[]
with open(sys.argv[1],encoding='utf-8-sig') as f:rows=list(csv.DictReader(f))
for key,sample,name in [('bge','통제전','장르 통제 전'),('bge','전체','장르 통제 후'),('bge','공통','본문 확보 표본 · 제목과 주요어'),('body','공통','본문 확보 표본 · 본문')]:
    group=[r for r in rows if r['모형']==key and r['표본']==sample]
    assert len(group)==7
    r=group[0]
    models.append(dict(name=name,n=int(r['논문']),ties=int(r['지도관계']),prof=int(r['교수']),pairs=int(r['비교쌍']),values={x['관계']:[round(float(x['계수']),6),float(x['Holm'])]for x in group}))
used={v for _,p,a in links for v in [p,*a]}
titles=Counter(names[p]for p in used)
for node in g['nodes']:
    pid=node['id']
    if pid in used and titles[node['name']]>1:
        schools=sorted({docs[i][1]for i,p,_ in links if p==pid})
        names[pid]+=' · '+', '.join(schools or node.get('affiliations',[]))
out=dict(asOf=g['as_of'],docs=docs,n=len(catalog),mapped=len(matched),fallback=fallback,labels=labels,links=links,names={p:names[p]for p in sorted(used)},models=models)
print(len(catalog),len(matched),fallback,len(docs),len(links),len(used),len(set(i for i,p,a in links)))
print([(l,sum(t[4]==i for t in docs[:len(catalog)]))for i,l in enumerate(labels)])
(data/'school-scopes.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')

