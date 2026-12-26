// 박사논문 「주로 다룬 작가」 공개 태그(2026-12-27): 따로 둔 파일 · 허용 필드 · 보류 항목 없음 · 학술연구 화면이 따로 보이고 파일이 없어도 멈추지 않음
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const W=JSON.parse(read('site/data/thesis-writers-public.json'));
const R=JSON.parse(read('site/data/research-public.json'));
const T=JSON.parse(read('site/data/thesis-topics-public.json'));

test('writer tags are a separate public file with only ids, names and counts',()=>{
 assert.deepEqual(Object.keys(W),['version','as_of','scope','rule','review','counts','theses']);
 assert(W.review.includes('검수 전'));assert(W.scope.includes('검수 전'));assert(W.scope.includes('잇지 않았다'));
 const known=new Set(R.theses.map(t=>t.id)),indexed=new Set(T.topics.map(t=>t.id)),seen=new Set();
 for(const t of W.theses){
  assert.deepEqual(Object.keys(t),['id','writers','counts']);
  assert(known.has(t.id),'thesis id in research-public: '+t.id);assert(indexed.has(t.id),'only theses with a body index: '+t.id);
  assert(!seen.has(t.id));seen.add(t.id);
  assert(t.writers.length>=1&&t.writers.length<=10&&t.writers.length===t.counts.length);
  assert.equal(new Set(t.writers).size,t.writers.length);
  for(const [i,n] of t.writers.entries()){assert(typeof n==='string'&&n.length>=2&&n.length<=30&&!/[\n\r<>{}|\\/]/.test(n),n);assert(Number.isInteger(t.counts[i])&&t.counts[i]>=1);}
  for(let i=1;i<t.counts.length;i++)assert(t.counts[i-1]>=t.counts[i],'most-mentioned first');
 }
 assert.equal(W.counts.theses_tagged,W.theses.length);
 assert.equal(W.counts.tags,W.theses.reduce((a,t)=>a+t.writers.length,0));
 assert.equal(W.counts.names,new Set(W.theses.flatMap(t=>t.writers)).size);
 assert.equal(W.counts.candidates-W.counts.left_out,W.counts.tags);
});

test('held names stay out and nothing private leaks',()=>{
 const names=new Set(W.theses.flatMap(t=>t.writers));
 for(const n of ['김정숙','김준수','전봉준','김유신','김개남'])assert(!names.has(n),n);   // 사람이 섞이는 이름 · 스캔 오독 · 작가가 아닌 역사 인물
 const raw=read('site/data/thesis-writers-public.json');
 for(const bad of [/[A-Za-z]:[\\/]/,/onedrive/i,/\/Users\//,/kcritic_연구자료/,/private/,/tags_thesis/,/@/])assert(!bad.test(raw),String(bad));
 assert(raw.length<400000);
 // 최인훈 「소설가 구보씨의 일일」을 다룬 논문에 박태원이 호(구보)만으로 붙지 않는다(성명으로는 몇 번 안 나오는 논문 둘)
 const byTitle=new Map(R.theses.map(t=>[t.title,t.id])),tagged=new Map(W.theses.map(t=>[t.id,t.writers]));
 for(const ttl of ['최인훈 소설의 유토피아 의식 연구','최인훈 소설의 환상성 연구']){const id=byTitle.get(ttl);assert(id,ttl);assert(tagged.get(id).includes('최인훈'));assert(!tagged.get(id).includes('박태원'),ttl);}
});

test('existing people and concept tags are untouched by the writer tags',()=>{
 assert.deepEqual(Object.keys(T),['version','scope','topics','institutions']);
 for(const t of T.topics)assert.deepEqual(Object.keys(t),['id','people','concepts']);
});

const el=(tag,text,cls)=>({tag,textContent:text,className:cls||'',children:[],attrs:{},setAttribute(k,v){this.attrs[k]=v;},append(...n){this.children.push(...n);},replaceChildren(...n){this.children=[...n];}});
const run=async(fetchImpl,search='?p=essays')=>{
 const document={title:'',createElement:t=>el(t),querySelector:()=>el('div')};
 const ctx={document,location:{search},URLSearchParams,URL,Object,Map,Set,Promise,fetch:fetchImpl};
 vm.runInNewContext(read('thesis-browse.js')+';this.TB=ThesisBrowse;',ctx);return ctx.TB;
};
const serve=withWriters=>async u=>{
 if(u.endsWith('research-public.json'))return {ok:true,json:async()=>R};
 if(u.endsWith('thesis-topics-public.json'))return {ok:true,json:async()=>T};
 if(u.endsWith('thesis-writers-public.json'))return withWriters?{ok:true,json:async()=>W}:{ok:false};
 throw Error('unexpected '+u);
};

test('the theses screens show writer tags as their own row and still load without the file',async()=>{
 const tb=await run(serve(true)),docs=await tb.load();
 assert.equal(docs.length,R.theses.length);
 const first=W.theses[0],d=docs.find(x=>x.id===first.id);
 assert.deepEqual([...d.writers],first.writers);
 assert.deepEqual([...d.people],T.topics.find(t=>t.id===first.id).people);   // 기존 인물 태그는 그대로
 const card=tb.card(d),rows=card.children[1].children.filter(n=>n.className==='tags');
 const head=rows.map(r=>r.children[0].textContent);
 assert.equal(head[0],'주로 다룬 작가');assert(rows[0].children[0].title.includes('검수 전'));
 assert(rows[0].children[1].href.includes('field=writer'));
 assert(!head.slice(1).includes('주로 다룬 작가'));
 const none=docs.find(x=>!x.writers.length);
 assert(!tb.card(none).children[1].children.some(n=>n.className==='tags'&&n.children[0].textContent==='주로 다룬 작가'));
 // 파일이 없거나 못 받아도 서지·기존 태그는 뜬다
 for(const f of [serve(false),async u=>{if(u.endsWith('thesis-writers-public.json'))throw Error('network');return serve(true)(u);}]){
  const tb2=await run(f),docs2=await tb2.load();assert.equal(docs2.length,R.theses.length);assert(docs2.every(x=>x.writers.length===0));assert(docs2.some(x=>x.people.length));
 }
 const src=read('thesis-browse.js');
 assert(src.includes("['writer','주로 다룬 작가(검수 전)']"));assert(src.includes("writer:'주로 다룬 작가 · 자동, 검수 전'"));
});

test('the data page lists the file and says it is unreviewed',()=>{
 const cat=JSON.parse(read('site/data/datasets.json')),d=cat.datasets.find(x=>x.id==='theses');
 assert(d.files.includes('site/data/thesis-writers-public.json'));
 assert(d.limitations.some(x=>x.includes('주로 다룬 작가')&&x.includes('검수 전')));
 assert(d.limitations.some(x=>x.includes('인물 항목과 잇지 않았다')));
 const c=Object.fromEntries(d.counts);
 assert.equal(c['「주로 다룬 작가」 태그가 붙은 논문(자동, 검수 전)'],W.theses.length);
 assert(read('data.html').includes('thesis-writers-public.json'));assert(read('site/data/void.ttl').includes('thesis-writers-public.json'));
});
