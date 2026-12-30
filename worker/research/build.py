from pathlib import Path
import json,os,sys,collections
os.environ['OPENBLAS_NUM_THREADS']='1'
from compare_school import compare
source=Path(sys.argv[1])
dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True)
read=lambda f:json.loads(f.read_bytes())
db=read(source/'linked.json')
data=db['thesis']
pub=read(dest.parent/'genealogy-library.json')
ids={e['thesis_id'] for e in pub['edges']}
genre={r['tid']:r['genre'] for r in data if r['tid'] in ids}
def save(name,obj):
 (dest/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n','utf8')
articles=[]
for r in db['kci']:
 links=list(dict.fromkeys(a['tid'] for a in r['authority'] if a['tid'] in ids))
 if links:articles.append([r['kci_id'],r['authors'],r['year'],r['title'],r['journal'],links])
save('articles',articles)
print(len(genre),len(articles),flush=True)
def build(pair):
 school,g=pair
 a=[r for r in data if r['school']==school and r['genre']==g]
 years=[int(r['year']) for r in a]
 b=[r for r in data if r['school']!=school and r['genre']==g and min(years)<=int(r['year'])<=max(years)]
 stats,_=compare(a,b,source/'semantic_profile/scores.json')
 return dict(school=school,genre=g,period=str(min(years))+'~'+str(max(years)),count=len(a),others=len(b),institutions=len({r['school'] for r in b}),advisors=dict(collections.Counter(n for r in a for n in r['advisors']).most_common()),semantic=stats)
pairs=sorted(k for k,n in collections.Counter((r['school'],r['genre']) for r in data if r['genre']).items() if n>=10)
catalog={}
for ix,pair in enumerate(pairs):
 result=build(pair)
 if result['semantic']['layers']['본문']['target']<5:continue
 name='group-'+str(ix);save(name,result);catalog['|'.join(pair)]=name
 print(name,pair,flush=True)
save('index',dict(genre=genre,groups=catalog))
