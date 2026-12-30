import json
from pathlib import Path
import numpy as np

def compare(own,other,scores):
 s=json.loads((Path(scores)).read_bytes())
 both=set(s['body'])&set(s['abstract'])
 labels=s['labels']; stats={'built':s['built'],'layers':{},'prompts':dict(zip(labels,s['prompts']))}
 picks={}
 for layer,key in [('본문','body'),('국문초록','abstract'),('초록 보유분 본문','body')]:
  z=s[key]
  a,b=([r for r in pool if r['tid'] in z and (layer=='본문' or r['tid'] in both)] for pool in [own,other])
  n=len(a);m=len(b)
  info=stats['layers'][layer]=dict(target=n,other=m)
  if min(n,m)<5:continue
  x=np.array([z[r['tid']] for r in a+b])
  # Within-paper baseline reduces differences in general similarity to all ten prompts.
  y=x-x.mean(1,keepdims=True)
  if layer!='초록 보유분 본문':
   from advisor_checks import robustness
   info['checks']=robustness(a,b,y,labels)
  delta=(y[:n].mean(0)-y[n:].mean(0))/np.maximum(y.std(0),1e-9)
  info['gap']={labels[i]:round(float(delta[i]),2) for i in np.argsort(-delta)}
  if layer=='본문':
   # Standardize by the same overall SD, weighting matched five-year bins by target counts.
   periods=np.array([int(r['year'])//5 for r in a+b])
   differences=[]
   for v in set(periods[:n]):
    g=y[:n][periods[:n]==v];h=y[n:][periods[n:]==v]
    if len(h):differences.extend([g.mean(0)-h.mean(0)]*len(g))
   if differences:
    adjusted=np.mean(differences,axis=0)/np.maximum(y.std(0),1e-9)
    info['matchedN']=len(differences)
    info['fiveYearGap']=dict(zip(labels,np.round(adjusted,2).tolist()))
  if layer=='초록 보유분 본문':continue
  for j in [i for i in np.argsort(-delta) if delta[i]>0][:2]:
   for i in np.argsort(-y[:n,j])[:2]:
    picks.setdefault(a[i]['tid'],[]).append(layer+' 유사 사례 · '+labels[j])
 return stats,picks
