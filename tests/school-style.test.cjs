const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'site/data/school-style-public.json'),'utf8'));
const K=20;
test('school-style data holds only derived, non-recoverable values and public bibliography',()=>{
 const text=JSON.stringify(data);
 for(const bad of ['CRT0','KAC2','abstract','onedrive','hgohg','Codex','\\Users'])assert(!text.includes(bad),bad);
 const allowedProf=new Set(['id','name','unis','root','advisor','identity','phd_year','n_articles','source','x','y','topics','group','n_advisees','top1_uni','n_ranked','resid','n_student_profs','near','cluster','area']);
 for(const p of data.professors){for(const k of Object.keys(p))assert(allowedProf.has(k),k);assert(typeof p.x==='number'&&typeof p.y==='number');if(p.topics)assert(p.topics.length<=5);}
 const allowedThesis=new Set(['id','edge','title','year','uni','advisor','root','identity','riss','x','y','sim_advisor','rank_all','rank_uni','n_uni','topics','group','cluster','area']);
 for(const t of data.theses){for(const k of Object.keys(t))assert(allowedThesis.has(k),k);if(t.topics)assert(t.topics.length<=5);}
 // 문서별 토픽 비중은 상위 5개까지만 싣는다. 20개 전체 비중은 계보(여러 논문의 평균)에만 있다
 const allowedTopic=new Set(['id','name','words','share_thesis','share_kci','n_top','n_ge10','stable','runs_matched','runs_other','review','group','prev_bc']);
 for(const t of data.topics){for(const k of Object.keys(t))assert(allowedTopic.has(k),k);assert(t.words.length<=10);}
 const allowedLineage=new Set(['root','name','n_theses','n_topic','n_professors','topics','theta']);
 for(const l of data.lineages)for(const k of Object.keys(l))assert(allowedLineage.has(k),k);
});
test('school-style references resolve: every thesis advisor and edge endpoint is a listed professor',()=>{
 const ids=new Set(data.professors.map(p=>p.id));
 for(const t of data.theses)assert(ids.has(t.advisor),t.advisor);
 for(const e of data.edges){assert(ids.has(e.s),e.s);assert(ids.has(e.t),e.t);assert(['확정','추론','미확인'].includes(e.status));}
 assert.equal(data.professors.filter(p=>p.source==='kci').length,data.summary.professors);
 assert.equal(data.theses.length,data.summary.theses);
 assert.equal(data.groups.length,8);
});
test('school-style topics are the formal 20-topic model and stay internally consistent',()=>{
 assert.equal(data.topics.length,K);assert.equal(data.summary.topics,K);
 assert.deepEqual(data.topics.map(t=>t.id),[...Array(K).keys()]);
 const withTopics=data.theses.filter(t=>t.topics);
 assert.equal(withTopics.length,data.summary.theses_with_topics);
 assert.equal(data.professors.filter(p=>p.source==='kci'&&p.topics).length,data.summary.professors_with_topics);
 assert.equal(data.topics.filter(t=>t.stable).length,data.summary.topics_stable);
 // 주제별 '가장 큰 논문' 수는 논문 쪽 상위 토픽과 맞아야 한다
 const top=new Map();for(const t of withTopics)top.set(t.topics[0][0],(top.get(t.topics[0][0])||0)+1);
 for(const t of data.topics)assert.equal(t.n_top,top.get(t.id)||0,'n_top t'+t.id);
 for(const x of [...data.theses,...data.professors])for(const [k,v] of x.topics||[]){assert(k>=0&&k<K);assert(v>=0&&v<=1);}
 for(const g of data.groups)assert(g.topic===null||(g.topic>=0&&g.topic<K));
 for(const l of data.lineages){assert(l.n_topic<=l.n_theses);if(l.theta){assert.equal(l.theta.length,K);assert(Math.abs(l.theta.reduce((a,b)=>a+b,0)-1)<0.01);}else assert.equal(l.n_topic,0);}
 // 이름은 연구자가 정하기 전까지 비워 둔다. 검토 중인 토픽은 표시가 있어야 화면이 주제로 단정하지 않는다
 for(const t of data.topics)assert.equal(t.name,null);
 const review=data.topics.filter(t=>t.review);assert.equal(review.length,1);assert(review[0].words.includes('근대'));
 // 모형을 다시 맞췄으면 표시는 예전 「검토 중」 토픽과 낱말 분포가 겹치는(0.7 이상) 토픽에만 이어 붙는다
 if(data.topics.some(t=>t.prev_bc!=null)){assert(review[0].prev_bc>=0.7);for(const t of data.topics)assert(t.prev_bc>=0&&t.prev_bc<=1);}
 for(const t of data.topics)for(const w of t.words)assert(/^[0-9A-Za-z가-힣]+$/.test(w),'topic words are words: '+w);
 // 토픽 20개 모형의 효과 행은 표본이 다르므로 따로 표시된다
 const e20=data.effects.filter(e=>e.rep==='lda20'&&e.tier==='all');assert.equal(e20.length,7);for(const e of e20)assert.equal(e.n_theses,data.summary.theses_with_topics);
});
test('school page opens on the map view with 16 areas, keeps the topic view as a choice, and never prints topic numbers',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 for(const id of ['view-topic','view-map','topicList','topicSelect','topicPanel','map','heat','effects','detail'])assert(page.includes(`id="${id}"`),id);
 assert(/id="view-topic"[^>]*hidden/.test(page));assert(!/id="view-map"[^>]*hidden/.test(page));assert(page.includes('<option value="16" selected>'));assert(js.includes('regionK = 16'));
 assert(page.includes('data-view="topic"')&&page.includes('data-view="map"'));
 assert(!js.includes("'kc-school-view'"),'the default view is not overridden by a remembered one');assert(js.includes("q.get('view')"));
 assert(!js.includes('`t${k} `'),'topic labels must be words, not t-numbers');
 assert(js.includes("colorBy = 'root'"),'map colours default to lineage');assert(page.indexOf('<option value="root">')<page.indexOf('<option value="group">'));
 for(const old of ['형제','삼촌','조부 '])assert(!page.includes(old)&&!js.includes(old),old);
});
test('the sample follows the current lineage data; effects are recomputed on it and the earlier multi-method table is kept apart',()=>{
 const G=JSON.parse(fs.readFileSync(path.join(root,'site/data/genealogy-library.json'),'utf8')),ids=new Set(G.nodes.filter(n=>n.kind==='professor').map(n=>n.id));
 const kci=data.professors.filter(p=>p.source==='kci'),inG=kci.filter(p=>ids.has(p.id)).length;
 // 학맥 자료가 바뀌어 표본 교수의 5% 넘게 학맥에 없으면 학풍 표본을 다시 계산해야 한다(export_school_style_current.py 머리말의 순서)
 assert(inG>=kci.length*0.95,`${kci.length-inG} sample professors are no longer in the lineage data — recompute the sample`);
 assert.equal(data.summary.professors,kci.length);assert.equal(data.summary.theses,data.theses.length);
 assert(data.method.sample&&data.method.sample.includes(data.summary.genealogy_as_of));
 const reps=new Set(data.effects.map(e=>e.rep+'/'+e.tier));for(const k of ['bge/all','bge/confirmed','lda20/all'])assert(reps.has(k),k);
 const REPS=['bge','lda20','ko_sroberta','e5_large','mpnet_multilingual','tfidf','lsa300','lda50'];
 for(const e of data.effects){assert(REPS.includes(e.rep),'a representation recomputed on this sample: '+e.rep);assert(e.n_theses<=data.summary.theses);}
 const bge=Object.fromEntries(data.effects.filter(e=>e.rep==='bge'&&e.tier==='all').map(e=>[e.relation,e]));
 assert.equal(bge.advisor.n_theses,data.summary.theses);assert.equal(bge.advisor.n_pairs,data.summary.theses);
 // 화면 머리말의 주장: 지도교수가 가장 크고, 동문이 그다음이며, 계보 밖 같은 대학은 그보다 훨씬 작다
 assert(bge.advisor.std>bge.sibling.std&&bge.sibling.std>0.3&&bge.advisor.p_holm<0.001&&bge.sibling.p_holm<0.001);
 assert(Math.abs(bge.same_uni_outside_lineage.std)<bge.sibling.std/4);
 // 화면 문단의 주장: 어느 계산 방법에서나 지도교수 > 동문 > 3촌, 계보 밖 같은 대학은 0에 가깝다; 조부모는 TF-IDF·토픽 20개를 뺀 여섯에서 유의
 const byRep={};for(const e of data.effects.filter(e=>e.tier==='all'))(byRep[e.rep]??={})[e.relation]=e;
 if(Object.keys(byRep).length>2){assert.equal(Object.keys(byRep).length,8);
  for(const [rep,m] of Object.entries(byRep)){assert(m.advisor.std>m.sibling.std&&m.sibling.std>m.uncle.std&&m.uncle.p_holm<0.001,rep);assert(Math.abs(m.same_uni_outside_lineage.std)<0.1&&m.same_uni_outside_lineage.p_holm>0.05,rep);
   assert.equal(m.grand.p_holm<0.05,!['tfidf','lda20'].includes(rep),'grand '+rep);}
  assert(data.caveats.some(c=>c.includes('8가지 가운데 6가지')));}
 const paper=data.effects_paper;assert(paper&&paper.rows.length>=50&&paper.sample.professors===324&&paper.sample.theses===1334);
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 assert(js.includes('D.effects_paper')&&js.includes('sc-paper'));
 for(const old of ['295명','1,115편'])assert(!page.includes(old)&&!js.includes(old),'no hard-coded sample sizes: '+old);
});
test('map view offers weights built only from values already in the public data',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 for(const id of ['sizeBy','topicWeight','topicGrade','lineWeight','allLines'])assert(page.includes(`id="${id}"`),id);
 for(const v of ['advisees','articles','resid'])assert(page.includes(`<option value="${v}">`),v);
 assert(js.includes("q.get('tw')"),'topic weight is addressable');
 assert(js.includes('!topicGrade'),'the old top-topic-only emphasis stays as a choice');
 // 가중치가 기대는 값: 논문마다 지도교수 묶음 순위, 교수·논문의 상위 5개 토픽 비중, 교수의 논문 수·지도논문 수·제자 잔차
 for(const t of data.theses){assert(Number.isInteger(t.rank_all)&&t.rank_all>=1&&t.rank_all<=data.summary.professors,t.id);if(t.topics){assert(t.topics.length<=5);for(const [,v] of t.topics)assert(v>=0&&v<=1);}}
 for(const p of data.professors){assert(Number.isInteger(p.n_advisees));assert(Number.isInteger(p.n_articles));if(p.resid&&p.resid.advisees!=null)assert(Math.abs(p.resid.advisees)<1);}
 for(const e of data.edges){const ks=Object.keys(e).filter(k=>k!=='w').sort();assert.deepEqual(ks,['s','status','t','year']);}
 // 검토 중인 토픽은 가중치 보기에서도 표시가 붙는다
 assert(js.includes("' · 검토 중'")&&js.includes('<em>검토 중</em>'));
});
test('professor-to-professor similarity: neighbours and edge weights only, no vectors or raw cosines',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 const ps=data.prof_sim;assert(ps&&ps.top===8);
 // 대상 = KCI 묶음이 있고 지금 학맥 자료에 있는 교수. 빠진 교수는 지도에는 남고 닮음·군집만 없다
 const G=new Set(JSON.parse(fs.readFileSync(path.join(root,'site/data/genealogy-library.json'),'utf8')).nodes.map(n=>n.id));
 assert.equal(ps.professors+ps.excluded,data.summary.professors);
 assert.deepEqual(Object.keys(ps).sort(),['as_of','check','cluster','edges_weighted','excluded','method','pairs','professors','same_person_pairs','sd','top']);
 const P=new Map(data.professors.map(p=>[p.id,p]));let n=0;
 for(const p of data.professors){
  const inScope=p.source==='kci'&&G.has(p.id);
  if(!inScope){assert(!p.near,'no neighbours outside the scope');continue;}
  n++;assert.equal(p.near.length,ps.top);let prev=Infinity;
  for(const [id,z] of p.near){assert(P.has(id)&&P.get(id).near&&id!==p.id,id);assert(P.get(id).name!==p.name||z<3,'the same person entered twice is not their own neighbour');assert(typeof z==='number'&&z<=prev&&Math.abs(z)<8,'no inflated values');prev=z;}
 }
 assert.equal(n,ps.professors);
 // 지도 간선의 닮음은 두 끝 모두 KCI 묶음이 있을 때만
 let w=0;for(const e of data.edges){const both=!!P.get(e.s).near&&!!P.get(e.t).near;assert.equal('w' in e,both,e.s+'>'+e.t);if(both)w++;}
 assert.equal(w,ps.edges_weighted);
 // 점검 수치: 지도 관계·동문 쌍이 같은 대학 쌍보다 뚜렷이 닮아야 이 값을 '닮음'으로 보일 수 있다
 assert(ps.check.advisor.mean_z>0.5&&ps.check.sibling.mean_z>0.5&&Math.abs(ps.check.same_uni_outside_lineage.mean_z)<0.2&&Math.abs(ps.check.other.mean_z)<0.1);
 for(const id of ['edgeWeight','simLinks','simNote'])assert(page.includes(`id="${id}"`),id);
 assert(js.includes('p.near')&&js.includes('relOf(')&&js.includes('simPairs'));
 assert(fs.existsSync(path.join(root,'export_school_style_profsim.py')));
});
test('research-field clusters: stable, described by topic words and lineage counts only, never by professor names',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 const k=data.prof_sim.cluster,cs=data.clusters;assert(k&&cs&&cs.length===k.n&&k.n>=2&&k.n<=8,'eight colours at most');
 assert(k.stability>=0.7,'the representative run must agree with the other runs');
 // 군집은 주제를 따라 갈린다는 것이 화면의 설명이다: 주제와의 겹침이 우연보다 뚜렷이 커야 그 말을 할 수 있다
 assert(k.check.nmi_topic>k.check.nmi_topic_chance+0.1);assert(k.check.thesis_same_as_advisor>k.check.thesis_same_chance);
 const names=new Set(data.professors.map(p=>p.name)),L=new Set(data.lineages.map(l=>l.root)),T=new Set(data.topics.map(t=>t.id));
 const nProf=new Map(),nTh=new Map();
 for(const p of data.professors){assert.equal(p.cluster!=null,!!p.near,p.id);if(p.cluster!=null)nProf.set(p.cluster,(nProf.get(p.cluster)||0)+1);}
 for(const t of data.theses){assert(Number.isInteger(t.cluster)&&t.cluster>=0&&t.cluster<k.n);nTh.set(t.cluster,(nTh.get(t.cluster)||0)+1);}
 let prev=Infinity;
 cs.forEach((c,i)=>{
  assert.deepEqual(Object.keys(c).sort(),['i','lineages','n','n_theses','topics']);assert.equal(c.i,i);
  assert.equal(c.n,nProf.get(i));assert.equal(c.n_theses,nTh.get(i)||0);assert(c.n<=prev);prev=c.n;
  assert(c.topics.length>=1&&c.topics.length<=3);for(const [id,sh,d] of c.topics){assert(T.has(id));assert(sh>=0&&sh<=1&&d>0);}
  for(const [r,n] of c.lineages){assert(L.has(r));assert(n>=1);}
  for(const v of Object.values(c))assert(!(typeof v==='string'&&names.has(v)));
 });
 assert(page.includes('<option value="cluster">')&&page.includes('id="clusters"')&&page.includes('id="clusterNote"'));
 assert(page.indexOf('<option value="root">')<page.indexOf('<option value="cluster">'),'lineage stays the default colour');
 assert(js.includes("colorBy === 'cluster'")&&js.includes('clusterLabel(')&&js.includes('renderClusters()'));
 // 자료 파일은 스크립트의 판 번호로 받는다: 새 화면이 브라우저 캐시의 옛 자료(군집·유사도 없음)를 쓰지 않게
 assert(js.includes("'/site/data/school-style-public.json' + (VER ? '?v=' + VER : '')")&&js.includes('document.currentScript'));
});
test('lineage network: block means between lineages, checked against an advisor-level shuffle; lines keep their width when zooming',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8'),css=fs.readFileSync(path.join(root,'school.css'),'utf8');
 const N=data.lineage_net;assert(N&&N.nodes.length>=5);
 assert.deepEqual(Object.keys(N).sort(),['as_of','check','matrix','method','min_theses','nodes','unit']);
 const L=new Map(data.lineages.map(l=>[l.root,l]));
 N.nodes.forEach((n,i)=>{
  assert.deepEqual(Object.keys(n).sort(),['n_advisors','n_theses','root','within','x','y']);
  assert(L.has(n.root));assert(n.n_theses>=N.min_theses&&n.n_theses===L.get(n.root).n_theses);assert(n.x>=0&&n.x<=1000&&n.y>=0&&n.y<=600);
  assert.equal(n.within==null,n.n_advisors<2,'within needs two advisors');
  assert.equal(N.matrix[i].length,N.nodes.length);assert.equal(N.matrix[i][i],null);
  N.matrix[i].forEach((v,j)=>{if(i!==j){assert(typeof v==='number'&&Math.abs(v)<3);assert.equal(v,N.matrix[j][i]);}});
 });
 // 화면이 「같은 계보의 논문이 더 닮는다」고 적으려면 이 순서가 지켜져야 한다
 const c=N.check;assert(c.same_advisor>c.same_lineage_other_advisor&&c.same_lineage_other_advisor>c.other_lineage&&c.gap_p<0.05&&c.permutations>=200);
 for(const id of ['lnet','lnetTop','lnetNote','lnetDetail'])assert(page.includes(`id="${id}"`),id);
 assert(js.includes('renderLnet()'));
 assert(/\.sc-edge, \.sc-advisee, \.sc-sim \{ vector-effect: non-scaling-stroke; \}/.test(css),'line widths are in screen pixels');
});
test('school page ships its local dependencies and is linked from the lineage tab; the theses tab bar links the chapter',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8');
 for(const [,url] of page.matchAll(/(?:src|href)="([^"?#]+\.(?:js|css))"/g)){if(/^https?:/.test(url))continue;assert.ok(fs.existsSync(path.join(root,url.replace(/^\//,''))),url);}
 assert(fs.readFileSync(path.join(root,'lineage.html'),'utf8').includes('/school.html'));
 const browse=fs.readFileSync(path.join(root,'thesis-browse.js'),'utf8');assert(browse.includes('/lineage-timeline.html'));assert(!browse.includes('/school.html'));   // 학맥·학풍은 별도 묶음(2026-11-27): 학술연구 탭 줄에는 묶음으로 가는 링크 하나만
 assert(page.includes('<h1>학맥·학풍</h1>')&&page.includes("shell('lineage')"));
 assert(fs.readFileSync(path.join(root,'lineage.js'),'utf8').includes('/school.html?prof='));
});

test('school map can name its areas and summarize a drawn region from public coordinates and topics only',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 for(const id of ['showRegions','regionK','brushBtn','regionNote'])assert(page.includes(`id="${id}"`),id);
 assert(/id="showRegions" type="checkbox" checked/.test(page),'area names are on by default');
 for(const f of ['function placeLabels','function showArea','function showRegion','function areaOf','function regionLink','function markRegion'])assert(js.includes(f),f);
 assert(!js.includes('function kmeans'),'areas come from the data, not from a k-means in the page');
 assert(!/fetch\([^)]*school-style-(?!public)/.test(js),'areas use only the public JSON');
});

test('school map areas: nested 6/10/16 pieces with distinct two-word names, counted once per thesis',()=>{
 const A=data.areas; assert(A&&A.levels,'areas');
 const LV=[6,10,16], ids=new Set(data.theses.map(t=>t.id)), banned=['소설','시','글쓰기','욕망','타자','환상','풍자','중국','섞임','여러','+'];
 LV.forEach((K,li)=>{
  const rows=A.levels[String(K)]; assert.equal(rows.length,K);
  const words=rows.flatMap(r=>r.name.split('·')); assert.equal(new Set(words).size,words.length,`${K}: a word is used in two names`);
  for(const r of rows){
   const ws=r.name.split('·'); assert.equal(ws.length,2,r.name);
   for(const w of ws){assert(w.length>=2,r.name);assert(!banned.includes(w),r.name);}
   assert(/^[0-9가-힣]+·[0-9가-힣]+$/.test(r.name),r.name);
   assert(r.ev.length===2&&r.ev.every(([w,s])=>ws.includes(w)&&s>0),r.name);
   assert(r.rep.every(id=>ids.has(id)),r.name); assert(r.anchors.length>0);
   if(li){const up=A.levels[String(LV[li-1])][r.parent]; assert(up,`${r.name} parent`);
    if(up.n_theses===r.n_theses&&up.n_professors===r.n_professors)assert.equal(up.name,r.name,'the same area keeps its name across levels');}
  }
  // 박사논문 수 = 영역에 든 서로 다른 논문 id 수(공동지도 논문은 한 번)
  const per=new Map(); for(const t of data.theses){const i=t.area[li]; if(!per.has(i))per.set(i,new Set()); per.get(i).add(t.id);}
  rows.forEach(r=>assert.equal(per.get(r.i).size,r.n_theses,`${K} ${r.name}`));
  const pc=new Map(); for(const p of data.professors){if(p.source==='descendants'){assert(!p.area);continue;} assert(p.area&&p.area.length===3); pc.set(p.area[li],(pc.get(p.area[li])||0)+1);}
  rows.forEach(r=>assert.equal(pc.get(r.i)||0,r.n_professors,`${K} ${r.name} professors`));
 });
 // 층이 이어진다: 아래 층의 같은 영역에 든 점은 위 층에서도 한 영역이다
 for(const n of [...data.theses,...data.professors.filter(p=>p.area)]){
  assert.equal(A.levels['10'][n.area[1]].parent,n.area[0]); assert.equal(A.levels['16'][n.area[2]].parent,n.area[1]);
 }
 // 공동지도 논문은 줄마다 같은 자리·같은 영역
 const first=new Map(); for(const t of data.theses){const f=first.get(t.id); if(f){assert.deepEqual([t.x,t.y,...t.area],[f.x,f.y,...f.area]);} else first.set(t.id,t);}
});

test('school map can overlay where one degree university\'s theses cluster, and tabulate universities by area',()=>{
 const page=fs.readFileSync(path.join(root,'school.html'),'utf8'),js=fs.readFileSync(path.join(root,'school.js'),'utf8');
 for(const id of ['schoolOverlay','schoolNote','schools','schoolsNote'])assert(page.includes(`id="${id}"`),id);
 for(const f of ['function drawSchool','function schoolZoneMask','function contourPath','function renderSchools','function areaShares'])assert(js.includes(f),f);
 assert(page.includes('학위 대학')&&page.includes('재직 소속은 섞지 않았습니다'),'the page says which university is used');
 // 표에 오르는 학교(박사논문 20편 이상)는 학위 대학이 적힌 논문으로만 센다
 const per=new Map(); for(const t of new Map(data.theses.map(t=>[t.id,t])).values()){assert(typeof t.uni==='string'); per.set(t.uni,(per.get(t.uni)||0)+1);}
 assert([...per.values()].filter(n=>n>=20).length>=10);
});
