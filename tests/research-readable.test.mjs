import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createSearch} from '../research-catalog.js';
const search=createSearch(path=>new Response(fs.readFileSync('.'+path)));
for(const scope of ['both','thesis'])test('학풍 해석과 자료 구분 '+scope,async()=>{
 const d=await search(['고려대 현대시 학풍 알려줘'],'school',scope);
 assert.match(d.answer,/시론/);assert.doesNotMatch(d.answer,/[「」]|원문 파일|장석원|송현지/);assert.ok(d.rows.every(r=>!r.reading));assert.match(d.answer,/최동호/);
 assert.doesNotMatch(d.answer,/\d|유의|검정|표준|격차/);
 assert.equal(d.rows.some(r=>r.kind==='kci'),scope==='both');
});
test('학맥 근거와 예외',async()=>{
 const d=await search(['나보령의 지도교수와 상위 학맥은?'],'lineage','thesis');
 assert.match(d.answer,/방민호/);
 assert.ok(d.rows.length);
});

test('비공개 자료를 생성 입력과 응답에서 제외한다',async()=>{
 const {evidence,publicRows}=await import('../worker/sol.mjs');
 const d=await search(['고려대 현대시 학풍 알려줘'],'school','both');
 d.rows[0].signs={본문:[['PRIVATE'],[]],국문초록:[['형식'],['시론']]};
 const e=evidence(d,'학풍');assert.ok(e.학풍집계);
 for(const x of [e,publicRows(d.rows)]){
  assert.doesNotMatch(JSON.stringify(x),/PRIVATE|본문|similarity/);
  assert.match(JSON.stringify(x),/형식/);
 }
 assert.equal(e.연구경향[0].제목,d.rows[0].title);
 assert.equal(e.연구경향[1].국문초록범주,null);
 delete d.profile.semantic.layers.국문초록;
 assert.equal(evidence(d,'학풍').학풍집계,null);
});

test('학풍 해설의 상투어와 학술 용어를 구분한다',async()=>{
 const {needsRevision}=await import('../worker/sol.mjs');
 for(const phrase of ['KCI 논문군에서는','지도 집단','지도교수 그룹','학위논문 군','관심이 두드러진다','서로 맞물린다'])assert.ok(needsRevision(phrase));
 for(const phrase of ['지도교수를 달리한 이들','박사논문을 쓴 연구자들','학술지 논문에서는','집단 기억을 연구했다'])assert.ok(!needsRevision(phrase));
 for(const q of ['고려대 현대시 학풍 알려줘','서울대 현대소설 학풍 알려줘']){
  const d=await search([q],'school','both');assert.ok(!needsRevision(d.answer));
 }
});
