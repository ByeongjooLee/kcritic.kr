const {test}=require('node:test');
const assert=require('node:assert/strict');
const o=require('../site/data/school-scopes.json');
const t=require('../site/data/research-public.json').theses;
const g=require('../site/data/genealogy-library.json');
test('catalog includes small schools and no-advisor entries',()=>{
 assert.equal(o.n,t.length);
 for(const [i,x] of t.entries()){
  const [title,u,y,id,topic]=o.docs[i];
  assert.deepEqual([title,u,id],[x.title,x.university||'대학 미상',x.id]);
  assert.ok(o.labels[topic]);
 }
 assert.equal(new Set(o.docs.slice(0,o.n).map(x=>x[3])).size,o.n);
});
test('lineage uses every edge, not only KCI-linked professors',()=>{
 assert.equal(o.links.length,g.edges.length);
 assert.equal(o.asOf,g.as_of);
 o.links.forEach(([i,p,rs],j)=>{
  assert.equal(g.edges[j].source,p);assert.ok(o.docs[i]&&o.names[p]&&rs.length&&rs.every(r=>o.names[r]));
 });
 assert.equal(new Set(o.links.map(l=>l[0])).size,new Set(g.edges.map(e=>e.thesis_id)).size);
});
test('intercept models preserve distinct denominators',()=>{
 for(const m of o.models){assert.equal(m.pairs,m.prof*m.ties);assert.equal(Object.keys(m.values).length,7)}
 assert.deepEqual(o.models.map(m=>m.values['지도교수'][0].toFixed(4)),['0.0271','0.0173','0.0162','0.0146']);
});
