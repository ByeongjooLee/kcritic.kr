import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createSearch} from '../research-catalog.js';
const search=createSearch(path=>new Response(fs.readFileSync('.'+path)));
for(const scope of ['both','thesis'])test('학풍 해석과 자료 구분 '+scope,async()=>{
 const d=await search(['고려대 현대시 학풍 알려줘'],'school',scope);
 assert.match(d.answer,/환유/);assert.match(d.answer,/모닥불/);assert.match(d.answer,/최동호/);
 assert.doesNotMatch(d.answer.replace(/\[\d+\]/g,''),/\d|유의(?:하|성|확률)|검정|표준|격차/);
 assert.equal(d.rows.some(r=>r.kind==='kci'),scope==='both');
});
test('학맥 근거와 예외',async()=>{
 const d=await search(['나보령의 지도교수와 상위 학맥은?'],'lineage','thesis');
 assert.match(d.answer,/방민호/);
 assert.ok(d.rows.length);
});

test('서지 번호와 작품 해설의 연결, 유사도 순서가 바뀐 경우',async()=>{
 const ranked=createSearch(path=>new Response(fs.readFileSync('.'+path)),id=>id.charCodeAt(0)/200);
 const d=await ranked(['고려대 현대시 학풍 알려줘'],'school','both');
 assert.deepEqual(d.cases.map(c=>c.pair.map(i=>d.rows[i-1].author)),[['장석원','송현지'],['최정례','신용목']]);
 for(const c of d.cases)for(const i of c.pair){
  assert.equal(d.rows[i-1].reading.work,c.work);
  assert.ok(d.answer.includes('['+i+']'));
 }
 assert.equal(new Set(d.rows.filter(r=>r.tid).map(r=>r.tid)).size,d.nT);
});
test('다른 학교나 시기에는 무관한 작품 해설을 붙이지 않는다',async()=>{
 for(const q of ['서울대 현대시 학풍 알려줘','고려대 현대시 2005년 이전 학풍 알려줘','고려대 현대소설 학풍 알려줘']){
  const d=await search([q],'school','thesis');assert.equal(d.cases.length,0);
 }
});
