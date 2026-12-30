import numpy as np
from collections import Counter
B=9999
def holm(p):
 order=p.argsort();result=np.empty_like(p)
 result[order]=np.minimum(1,np.maximum.accumulate(p[order]*np.arange(len(p),0,-1)))
 return result

def robustness(a,b,y,labels):
 # Fixed original pooled scale for all subsets
 n=len(a);z=y/np.maximum(y.std(0),1e-9)
 years=np.array([int(r['year'])//5 for r in a+b])
 A=np.arange(n);C=np.arange(n,len(z))
 cnt=Counter(v for r in a for v in set(r['advisors']))
 if not cnt:return {}
 main=cnt.most_common(1)[0][0]
 fmt=lambda v:dict(zip(labels,np.round(v,5).tolist()))
 def paper(i,j,seed):
  rng=np.random.default_rng(seed)
  blocks=[(i[years[i]==u],j[years[j]==u]) for u in np.unique(years[i])]
  blocks=[(x,w) for x,w in blocks if len(x) and len(w)]
  size=sum(len(x) for x,w in blocks)
  row=dict(n=len(i),matched=size,control=sum(len(w) for x,w in blocks))
  if not size:return row
  gap=sum(len(x)*(z[x].mean(0)-z[w].mean(0)) for x,w in blocks)/size
  row['gap']=fmt(gap)
  if min(size,row['control'])<5:return row
  sim=np.zeros((B,len(labels)))
  for x,w in blocks:
   v=z[np.r_[x,w]];k=min(len(x),len(w));sign=1 if len(x)<=len(w) else -1
   for h in range(0,B,500):
    num=min(500,B-h)
    sel=np.argpartition(rng.random((num,len(v))),k-1,axis=1)[:,:k]
    sim[h:h+num]+=sign*(v[sel].mean(1)-v.mean(0))*(len(v)/(len(v)-k))*len(x)/size
  p=(1+(abs(sim)>=abs(gap)-1e-10).sum(0))/(B+1)
  row.update(p=fmt(p),holm=fmt(holm(p)))
  return row
 # Exact same school and advisor labels define a cluster. Co-advised records join clusters.
 def cluster(i,seed):
  ids=np.r_[i,C]
  resid=z.copy()
  for u in np.unique(years[ids]):
   idx=ids[years[ids]==u];resid[idx]-=z[idx].mean(0)
  groups=[]
  for j in ids:
   r=(a+b)[j];names={(r['school'],v) for v in r['advisors']} or {(r['school'],r['tid'])}
   members={j}
   for g in groups[:]:
    if g[0]&names:
     names|=g[0];members|=g[1];groups.remove(g)
   groups.append((names,members))
  groups.sort(key=lambda g:min(g[1]))
  k=int(sum(min(g[1])<n for g in groups))
  v=np.array([resid[sorted(g[1])].mean(0) for g in groups])
  result=dict(target=k,other=len(v)-k)
  if min(k,len(v)-k)<2:return result
  gap=v[:k].mean(0)-v[k:].mean(0)
  result['gap']=fmt(gap)
  if min(k,len(v)-k)<4:return result
  rng=np.random.default_rng(seed)
  idx=np.argpartition(rng.random((B,len(v))),k-1,axis=1)[:,:k]
  sims=(v[idx].mean(1)-v.mean(0))*len(v)/(len(v)-k)
  p=(1+(abs(sims)>=abs(gap)-1e-10).sum(0))/(B+1)
  result.update(p=fmt(p),holm=fmt(holm(p)))
  return result
 rows={}
 for j,name in enumerate([None]+[k for k,_ in cnt.most_common()]):
  i=np.array([v for v in A if name not in a[v]['advisors']],dtype=int)
  r=paper(i,C,13579+j)
  r['clusters']=cluster(i,23579+j)
  rows[name or '전체']=r
 chief=np.array([v for v in A if main in a[v]['advisors']],dtype=int)
 rest=np.setdiff1d(A,chief)
 return dict(leader=main,leaderN=len(chief),rows=rows,within=paper(chief,rest,33579),iterations=B)
