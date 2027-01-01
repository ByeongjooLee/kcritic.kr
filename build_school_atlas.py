"""Build public diagram positions. Same private features as build_school_map.py.
Second argument: local multi24.json. Exports only topic indices, layout and hulls.
"""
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

from scipy.spatial import ConvexHull
read=lambda f:json.loads((D/f).read_bytes())
old=read('school-style-public.json')
areas=read('school-areas16.json')
fine=read('school-fine.json')
multi=json.loads(Path(sys.argv[2]).read_bytes())
assert len(multi)==n==2450 and all(x[:2]==y[:2] for x,y in zip(multi,fine))
oldpts={t['id']:t for t in old['theses']}
rng=np.random.default_rng(451)
xy=np.zeros((n,2))
regions=[]
for k in range(16):
    seed=[i for i,t in enumerate(docs[:n]) if t[3]in oldpts and oldpts[t[3]]['area'][2]==k]
    pos=np.array([[oldpts[docs[i][3]][c]for c in 'xy']for i in seed])
    ctr=np.mean(pos,axis=0)
    poly=pos[ConvexHull(pos).vertices]
    regions.append([ctr.round(1).tolist(),poly.round(1).tolist()])
    for i,t in enumerate(areas['rows'][:n]):
        if t[0]!=k:continue
        if i in seed:xy[i]=pos[seed.index(i)];continue
        sims=X[seed]@X[i]
        top=np.argsort(-sims)[:3]
        anchor=np.average(pos[top],axis=0,weights=[.72,.2,.08])
        best=-1
        for _ in range(18):
            v=anchor*.78+pos[rng.integers(len(pos))]*.22
            gap=np.min(np.linalg.norm(xy[:i]-v,axis=1))if i else 1
            if gap>best:best=gap;xy[i]=v
    pos=xy[[i for i in range(n) if areas['rows'][i][0]==k]].round(1)
    ctr=pos.mean(axis=0)
    core=pos[np.argsort(np.linalg.norm(pos-ctr,axis=1))[:int(len(pos)*.9)+1]]
    regions[k]=[ctr.round(1).tolist(),core[ConvexHull(core).vertices].round(1).tolist()]
links={}
for i,p,_ in o['links']:
    if i<n:links.setdefault(p,[]).append(i)
faculty={p['id']:p for p in old['professors']if p['source']!='descendants'}
nodes=[]
for p,ts in links.items():
    v=faculty.get(p)
    pos=[v['x'],v['y']]if v else xy[ts].mean(axis=0).round(1).tolist()
    nodes.append([p,*pos,int(bool(v))])
assert np.isfinite(xy).all()
data=dict(xy=xy.round(1).tolist(),regions=regions,nodes=nodes,topics=[[k,*[e[0]for e in more]]for k,_,more,_ in multi])
print(n,len(nodes),sum(p[3] for p in nodes),sum(map(len,links.values())))
(D/'school-atlas.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
