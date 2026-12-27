import assert from 'node:assert/strict';
import fs from 'node:fs';
const {findTheses} = await import('data:text/javascript;base64,'+fs.readFileSync('thesis-catalog.js').toString('base64'));
const load=name=>JSON.parse(fs.readFileSync('site/data/'+name+'-public.json','utf8'));
const {theses,corpus_size}=load('research');
const net=load('academic-network');
const ids=new Map();
for(const doc of theses){
  for(const id of [doc.id,...doc.aliases||[]]){
    assert(!ids.has(id),id);
    ids.set(id,doc);
  }
}
const indexed=theses.filter(d=>d.in_search_corpus!==false);
assert.equal(indexed.length,corpus_size);
assert.deepEqual(new Set(indexed.map(d=>d.id)),new Set(load('thesis-topics').topics.map(d=>d.id)));
assert.equal(findTheses(theses,'천정환')[0].id,'eeea758c003fa8ac');
for(const doc of [...net.theses,...net.reference_theses])assert(ids.has(doc.id),doc.id);
const misses=[];
for(const doc of theses){
  for(const q of [doc.author,doc.title]){
    if(!q||!findTheses(theses,q).includes(doc))misses.push([doc.id,q]);
  }
}
console.log({size:theses.length,ids:ids.size,indexed:indexed.length,misses:misses.slice(0,5)});
assert.equal(misses.length,0);
