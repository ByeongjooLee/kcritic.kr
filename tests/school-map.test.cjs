const test=require('node:test'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {docs,n}=require('../site/data/school-scopes.json');
const {fingerprint,labels,points}=require('../site/data/school-map.json');
test('map uses the catalog in exactly the same order',()=>{
 assert.equal(fingerprint,createHash('sha256').update(JSON.stringify(docs)).digest('hex'));
 assert.equal(points.length,docs.length);
 assert.equal(labels.length,25);
 for(const row of points){
  const [k,x,y,s,v,r]=row;
  assert.equal(row.length,6);
  assert(row.every(Number.isInteger)&&labels[k]&&x>=0&&x<=1000&&y>=0&&y<=1000&&s>=0&&s<3&&v>=0&&v<=15&&[0,1].includes(r));
  assert.equal(k===24,v<3);
 }
});
test('preserve prior assignments and expose weak cases',()=>{
 const a=points.slice(0,n);
 assert.deepEqual([0,1,2].map(i=>a.filter(r=>r[3]===i).length),[1796,104,550]);
 const old=a.filter((r,i)=>docs[i][4]===24);
 assert.equal(old.length,326);
 assert.equal(old.filter(r=>r[0]===24).length,7);
 assert.equal(a.filter(r=>r[0]===24).length,79);
});
