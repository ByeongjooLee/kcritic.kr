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
