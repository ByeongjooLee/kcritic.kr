"""Build the private Worker module outside the static site. Never commit the output."""
import json, sys, re
from pathlib import Path
import numpy as np

def pack(src, catalog, dest):
    data=json.loads((src/'linked.json').read_text(encoding='utf8'))
    linked={x[0] for x in json.loads((catalog/'articles.json').read_text(encoding='utf8'))}
    parts=[]
    for kind,key in [('thesis','tid'),('kci','kci_id')]:
        rows=data[kind]
        x=np.load(src/(kind+'.npy'),mmap_mode='r')
        assert x.shape==(len(rows),1024)
        ids={r[key]:i for i,r in enumerate(rows) if kind=='thesis' or r[key] in linked}
        assert len(ids)==(len(rows) if kind=='thesis' else len(linked))
        assert all(re.fullmatch(r'[a-zA-Z0-9:_-]+',k) for k in ids)
        a=x[list(ids.values())].astype('float32')
        assert np.allclose(np.linalg.norm(a,axis=1),1,atol=.002)
        q=np.rint(a*(127/np.abs(a).max(axis=1,keepdims=True))).astype('i1')
        sim=(a*q).sum(axis=1)/np.linalg.norm(q.astype('float32'),axis=1)
        print(kind,len(ids),'mean cosine',sim.mean(),'min',sim.min())
        parts.append((list(ids),q.tobytes()))
    header=json.dumps(parts[0][0]+parts[1][0],separators=(',',':')).encode()
    dest.write_bytes(len(header).to_bytes(4,'little')+header+b''.join(v for _,v in parts))

if __name__=='__main__':
    pack(*map(Path,sys.argv[1:]))
