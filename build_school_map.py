"""Build the public map from local BGE-M3 features. No raw text or vectors written to the site.
Run python build_school_map.py PRIVATE_DIRECTORY. Requires numpy, scikit-learn, scipy.
body.npz has ids, sources and X in school-scopes document order. paired.npy is
the title matrix for body rows, fallback.npy for all other rows. complete.npy:
mean CLS over 480-token segments of each abstract, weighted by token count.
All input features use the same normalized BGE-M3 encoder.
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
K=24
with threadpool_limits(3):
    runs=[]
    for seed in range(13):
        m=KMeans(n_clusters=K,random_state=seed,n_init=2).fit(X[:n])
        runs.append(m)
    # Pool the partitions before making the final cut. Each run contributes equally.
    features=normalize(np.hstack([np.eye(K)[r.predict(X)] for r in runs]))
    groups=KMeans(n_clusters=K,random_state=83,n_init=15).fit(features[:n]).predict(features)
    sim=X@X[:n].T
    np.fill_diagonal(sim,-np.inf)
    neighbors=np.argsort(-sim,axis=1)[:,:15]
    votes=np.sum(groups[neighbors]==groups[:,None],axis=1)
    counts=np.array([np.bincount(groups[x],minlength=K) for x in neighbors])
    second,first=np.sort(counts,axis=1)[:,-2:].T
    revised=(votes<3)&(first>=5)&(first-second>=2)
    groups[revised]=counts[revised].argmax(axis=1)
    votes[revised]=first[revised]
    weak=votes<3
    low=(votes<8)|revised
    print('neighbors',np.bincount(votes),flush=True)
    assigned=np.where(weak,K,groups)
    prev=np.array([t[4]==24 for t in docs])
    print('unclear',weak[:n].sum(),'of old',sum(weak[:n]&prev[:n]),'low',sum(low[:n]),'by source',Counter(s[:n][weak[:n]]),flush=True)
    vocab=Counter(w for t in docs[:n]for w in t[5])
    keys=[]
    for k in range(K):
        sel=np.where(assigned[:n]==k)[0]
        freq=Counter(w for i in sel for w in docs[i][5])
        top=sorted(freq,key=lambda w:-freq[w]*np.log((n+1)/(vocab[w]+1)))[:8]
        keys.append(' · '.join(top[:3]))
        print(k,len(sel),' '.join(top),flush=True)
    xy=TSNE(n_components=2,metric='cosine',perplexity=38,init='pca',random_state=17,learning_rate='auto',max_iter=1000).fit_transform(X)
    xy=(xy-xy.min(axis=0))/np.ptp(xy,axis=0)
    points=[[int(k),int(round(x*1000)),int(round(y*1000)),{'body':0,'abs':1,'title':2}[src],int(v),int(z)]for k,(x,y),src,v,z in zip(assigned,xy,s,votes,revised)]
    import hashlib
    fingerprint=hashlib.sha256(json.dumps(docs,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
    (D/'school-map.json').write_text(json.dumps(dict(fingerprint=fingerprint,labels=keys+['미분류'],points=points),ensure_ascii=False,separators=(',',':')),encoding='utf8')

