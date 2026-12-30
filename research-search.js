function makeLookup(records){
const names=[...new Set(records.flatMap(r=>[r.author,...r.advisors]))].filter(x=>x&&x.length>=2);
const mentors=new Set(records.flatMap(r=>r.advisors));
const schools=[...new Set(records.map(r=>r.school))].filter(s=>s&&s.endsWith('대'));
const known=(q,all)=>all.filter(n=>q.includes(n)&&!all.some(m=>m!==n&&m.includes(n)&&q.includes(m)));
const label=r=>r.author+'('+r.school+', '+r.year+'년) 「'+r.title+'」 · 지도 '+r.advisors.join('·');
function facts(rows,answer,head='박사학위 지도 기록'){
 return {p:{schools:[],genre:'',authors:[],writers:[],terms:[head],advisors:[]},rows,nT:rows.length,nK:0,total:rows.length,answer,local:true,record:true};
}
function byDate(a,b){return Number(a.year)-Number(b.year)}
function lookup(questions,mode){
 let q=questions.at(-1).replaceAll('대학교','대'),people=known(q,names),uni=known(q,schools);
 const year=q.match(/(19\d\d|20\d\d)년(?!대)/)?.[1];
 if(mode!=='lineage'){
  if(people.length!==1||uni.length!==1||!/(받|출신|맞|전제|확인|학위논문.*제목)/.test(q)||!/(학위|박사)/.test(q))return;
  const alt=records.filter(r=>r.author===people[0]&&(!year||year===r.year));
  if(alt.length===1&&!uni.includes(alt[0].school)&&!records.some(r=>r.author===people[0]&&uni.includes(r.school)))
   return facts(alt,'입력한 '+uni[0]+' 학위는 현재 자료에서 확인되지 않습니다. 같은 이름으로 확인되는 기록은 다음과 같습니다.\n'+label(alt[0])+' [1]\n동명이인 가능성이 있으므로 학위논문 서지를 확인하세요.','학위 대학 재확인');
  return;
 }
 if(!people.length&&questions.length>1)people=known(questions.at(-2),names);
 if(!people.length)return facts([],'연구자 이름을 입력해 주세요. 박사학위 지도 기록에서 이름과 학위 대학을 확인합니다.');
 let rows=[],answers=[];
 const cite=r=>{if(!rows.includes(r))rows.push(r);return '['+(rows.indexOf(r)+1)+']'};
 const outgoing=/제자|지도한|지도했|지도 학생|지도논문|지도 논문|문하/.test(q)&&!/누가.*지도/.test(q);
 const peers=/동문|같은 지도|공통 지도|함께 지도/.test(q);
 const chain=/계보|학맥|윗대|스승의|지도교수의 지도/.test(q);
 const relevant=r=>(!uni.length||uni.includes(r.school))&&(!year||r.year===year);
 if(people.length===2&&!outgoing){
  const direct=records.filter(r=>people.includes(r.author)&&r.advisors.some(n=>people.includes(n)&&n!==r.author)&&relevant(r));
  if(direct.length)return facts(direct,direct.map((r,i)=>label(r)+' ['+(i+1)+']').join('\n'),'직접 지도 기록');
 }
 for(const name of people.slice(0,4)){
  const own=records.filter(r=>r.author===name);
  if(outgoing){
   const all=records.filter(r=>r.advisors.includes(name)&&relevant(r)).sort(byDate);
   const ids=new Set(all.flatMap(r=>r.edges.filter(e=>e.name===name).map(e=>e.source)));
   if(ids.size>1){answers.push(name+' 지도자 ID가 여러 개입니다. 학위 대학 또는 연도를 지정해 주세요.');continue}
   answers.push(name+' 지도 박사논문 '+all.length+'편'+(all.length?' · '+all[0].year+'–'+all.at(-1).year+'년':'')+'\n'+all.map(r=>r.author+'('+r.year+') '+cite(r)).join('　'));continue;
  }
  let hits=own.filter(relevant);
  if(!hits.length&&own.length){answers.push(name+'의 입력 조건과 일치하는 기록이 없습니다. 같은 이름의 다른 학위 기록을 표시합니다.');hits=own}
  if(!hits.length){answers.push(name+'의 박사학위 자료를 찾지 못했습니다.');continue}
  if(hits.length>1)answers.push(name+'의 동명이인 또는 복수 학위 가능성이 있어 기록을 합치지 않았습니다.');
  for(const r of hits){
   answers.push(label(r)+' '+cite(r));
   if(peers){let other=records.filter(x=>x!==r&&x.edges.some(e=>r.edges.some(y=>y.source===e.source)));answers.push('같은 지도교수의 다른 박사논문 '+other.length+'편　'+other.sort(byDate).map(x=>x.author+cite(x)).join(' '))}
   if(chain){
    const visit=(x,seen)=>{for(const e of x.edges){
     const older=records.filter(t=>t.edges.some(z=>z.target===e.source&&z.status==='확정')&&Number(t.year)<Number(x.year)&&!seen.includes(t.tid));
     if(older.length!==1){answers.push(e.name+'의 상위 지도 관계는 확정된 단일 기록이 없어 여기서 멈춥니다.');continue}
     answers.push(label(older[0])+' '+cite(older[0]));visit(older[0],[...seen,older[0].tid])
    }};visit(r,[r.tid])
   }
  }
 }
 return facts(rows,answers.join('\n')+'\n\n학맥 자료 2026.12.26 기준 · 석사 지도와 지도교수 변경 이력은 포함하지 않습니다.');
}
function parseLocal(questions){
 let prev={schools:[],advisors:[],authors:[],genre:'',terms:[],writers:[],from:0,to:0};
 for(const s of questions){
 let q=s.replaceAll('대학교','대'),people=known(q,names),univ=known(q,schools);
 const subject=people.filter(n=>mentors.has(n)&&/교수|지도|학풍|학맥|비교|제자/.test(q)&&!q.includes(n+'가 쓴')&&!q.includes(n+'이 쓴'));
 const writers=['박완서','황순원','김동리','이호철','최인훈','이청준','한무숙','박경리','채만식','백석','이상','김수영','염상섭','유치진'].filter(n=>q.includes(n)&&!subject.includes(n));
 let terms=['한국전쟁','전쟁','기억','검열','젠더','피난','월남','해방','분단','고향','국가','도시','식민지','여성','이산','공동체','난민','모성','애도','번역','가족'].filter(t=>q.replaceAll(' ','').includes(t));
 let yr=q.match(/(19\d\d|20\d\d)년(대|부터|이후|이전|까지)?/);
 const quoted=q.match(/[「“"]([^」”"]+)[」”"]/);if(quoted)terms.push(quoted[1]);
 prev={schools:univ.length?univ:prev.schools,advisors:subject.length?subject:prev.advisors,authors:people.length?people.filter(n=>!subject.includes(n)&&!writers.includes(n)):prev.authors,writers:writers.length?writers:prev.writers,terms:terms.length?terms:prev.terms,genre:/소설/.test(q)?'소설':/현대시|시분과/.test(q)?'시':/희곡/.test(q)?'희곡_연극':/비평/.test(q)?'비평':prev.genre,from:yr?(/이전|까지/.test(yr[2])?0:+yr[1]):prev.from,to:yr?(/이후|부터/.test(yr[2])?0:+yr[1]+(yr[2]==='대'?9:0)):prev.to};
 }
 return prev;
}

return {lookup,parseLocal};
}
const dataRoot='/site/data/research-search/';
async function getData(path){
 const r=await fetch(path);
 if(!r.ok)throw Error('자료를 불러오지 못했습니다. 다시 시도해 주세요.');
 return r.json();
}
let catalog;
async function publicSearch(questions,mode,scope){
 if(!catalog){
  const [g,idx]=await Promise.all([getData('/site/data/genealogy-library.json'),getData(dataRoot+'index.json')]);
  const person=new Map(g.nodes.map(n=>[n.id,n.name])), byId=new Map();
  for(const e of g.edges){
   const tid=e.thesis_id||e.id;
   if(!byId.has(tid))byId.set(tid,{tid,author:person.get(e.target),school:e.university,title:e.title,year:e.year,advisors:[],edges:[],kind:'thesis',why:'공개 학위 기록',url:e.urls?.find(x=>/^https:\/\/(www\.)?riss\.kr\//.test(x)),genre:idx.genre[tid]});
   const r=byId.get(tid),name=person.get(e.source);
   if(name&&!r.advisors.includes(name))r.advisors.push(name);
   r.edges.push({name,source:e.source,target:e.target,status:e.student_identity?.status});
  }
  catalog={records:[...byId.values()],idx,byId};
 }
 const {records,idx,byId}=catalog;
 const {lookup,parseLocal}=makeLookup(records);
 if(mode==='lineage')return lookup(questions,mode);
 const q=questions.at(-1),p=parseLocal([q]);
 if(/현대시|시학풍|시 연구/.test(q))p.genre='시';
 if(/연극|희곡/.test(q))p.genre='희곡_연극';
 if(/학풍|연구 경향/.test(q)&&!p.schools.length&&!p.advisors.length&&!p.authors.length)throw Error('학교나 연구자를 함께 입력해 주세요.');
 const key=idx.groups[[p.schools[0],p.genre].join('|')];
 const profile=key&&p.schools.length===1&&!p.advisors.length&&!p.authors.length&&!p.writers.length&&!p.from&&!p.to&&/학풍|연구\s*(경향|동향)/.test(q)?await getData(dataRoot+key+'.json'):null;
 const words=[...p.writers,...p.terms];
 if(!p.schools.length&&!p.advisors.length&&!p.authors.length&&!words.length&&!p.genre)p.terms=[q.trim()];
 const match=r=>(!p.schools.length||p.schools.includes(r.school))&&(!p.genre||p.genre===r.genre)&&(!p.authors.length||p.authors.includes(r.author))&&(!p.advisors.length||r.advisors.some(a=>p.advisors.includes(a)));
 const relevant=r=>(!p.from||+r.year>=p.from)&&(!p.to||+r.year<=p.to)&&(!p.writers.length||p.writers.some(w=>r.title.includes(w)))&&(!p.terms.length||p.terms.some(w=>r.title.replaceAll(' ','').includes(w)));
 const hits=records.filter(r=>match(r)&&relevant(r));
 const theses=hits.slice(0,12);
 const articles=[];
 if(scope==='both'){
  catalog.articles??=await getData(dataRoot+'articles.json');
  for(const [id,author,year,title,journal,links] of catalog.articles){
   const degrees=links.map(x=>byId.get(x)).filter(r=>r&&match(r));
   if(!degrees.length||!relevant({year,title}))continue;
   articles.push({kind:'kci',author,year,title,journal,url:'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+encodeURIComponent(id),why:degrees.map(x=>x.author+' · '+x.school+' 박사 '+x.year).join(', ')});
   if(articles.length===10)break;
  }
 }
 const rows=[...theses,...articles];
 const lines=[];
 const c=profile?.semantic.layers['본문'].checks;
 if(c?.rows){
  const all=c.rows['전체'],ex=c.rows[c.leader];
  lines.push(profile.period+'년 '+profile.school+' 박사논문 중 본문을 비교한 '+all.matched+'편과 같은 기간 타 기관 '+all.control+'편의 차이입니다. 양수는 해당 주제와 상대적으로 가깝다는 뜻입니다.');
  const leading=Object.keys(all.gap||{}).sort((a,b)=>all.gap[b]-all.gap[a]).slice(0,2);
  const show=r=>leading.map(k=>k+' '+(r.gap?.[k]?.toFixed(2)??'비교 불가')+(r.holm?' (보정 p='+r.holm[k].toFixed(4)+')':'')).join(', ');
  if(all.gap)lines.push('전체　'+show(all),c.leader+' 지도 논문 제외 후 '+ex.matched+'편　'+show(ex));
  if(all.gap&&ex.gap&&all.holm&&ex.holm){
   for(const term of leading){
    const direction=all.gap[term]*ex.gap[term]>0?'방향이 유지됩니다':'방향이 달라집니다';
    lines.push(term+'은 '+c.leader+' 지도 논문 제외 시 '+direction+'. 보정 후 유의성은 전체 '+(all.holm[term]<0.05?'유의':'비유의')+', 제외 후 '+(ex.holm[term]<0.05?'유의':'비유의')+'입니다.');
   }
  }
  if(all.clusters.holm)lines.push('지도 집단별 동일 가중치　'+show(all.clusters));
  lines.push('보정 p가 0.05 미만일 때만 유의합니다. 학교와 지도교수의 인과효과를 분리할 수 없습니다. 위 집계를 펼치면 주제별 결과를 볼 수 있습니다.');
 }
 lines.push('공개 서지에서 학위논문 '+hits.length+'편을 찾았습니다.'+(scope==='both'?' KCI는 학위 기록과 연결된 논문만 최대 10편 표시합니다.':''));
 return {record:true,profile,rows,p,nK:articles.length,nT:theses.length,answer:lines.join('\n\n')};
}


const Q=document.querySelector('textarea'),out=document.querySelector('#answer'),form=document.querySelector('form'),nav=document.querySelector('#examples');
let historyQ=[],prev;
const controls=document.querySelector('#scope');
controls.onchange=()=>{out.replaceChildren();historyQ=[];};

function put(t,s,par=out){let e=document.createElement(t);e.textContent=s;par.append(e);return e}
let mode='school';const example='서울대 현대소설분과에서는 한국전쟁 작가를 어떤 방향으로 연구했어?';
form.onsubmit=async e=>{
 e.preventDefault();const q=Q.value.trim();if(!q||form.querySelector('button').disabled)return;
 document.querySelectorAll('main button').forEach(b=>b.disabled=true);out.textContent=mode==='lineage'?'지도 기록을 대조하고 있습니다…':'선택한 자료를 검색하고 있습니다…';
 try{
 let questions=[...historyQ,q].slice(-3);controls.disabled=true;const scope=mode==='lineage'?'thesis':controls.querySelector('input[name=scope]:checked').value;
 let d=mode==='lineage'||document.querySelector('#offline').checked?await publicSearch(questions,mode,scope):await (await fetch('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({questions,scope,mode,offline:document.querySelector('#offline').checked})})).json();
 if(d.error||!d.p)throw Error(d.error||'서버 설정을 확인하세요.');
 historyQ=questions;out.replaceChildren();let p=d.p;
 put('h2',[...p.schools,p.genre,...p.advisors,...(p.authors||[]),...p.writers,...p.terms,p.from||p.to?(p.from||'처음')+'~'+(p.to||'최근'):''].filter(Boolean).join(' · ')||'전체');
 if(!d.record&&d.nK&&p.advisors.length)put('small','지도교수로 검색한 KCI 자료는 해당 교수가 지도한 박사학위자의 학술지 논문입니다.');
 if(!d.record)put('small','검색 후보 중 제시한 자료　박사논문 '+d.nT+'편'+(scope==='both'?' · KCI 논문 '+d.nK+'편':'')+'　|　분과 소속은 별도로 확인해야 합니다.');
 for(const [typ,counts] of Object.entries(d.coverage||{})){
 if(Array.isArray(counts))continue;
 let rows=d.rows.filter(r=>r.kind===typ),display=Object.keys(counts).map(g=>g+' '+rows.filter(r=>r.group===g).length+'/'+counts[g]+'편');
 put('div',(typ==='kci'?'KCI':'박사논문')+' · 선택/후보　'+display.join('　')+(Object.values(counts).includes(0)?'　일부 집단의 자료가 없어 대등한 비교가 어렵습니다.':'　공동 분류 논문은 집단 비교에서 제외합니다.'),out).className='distribution';
 }
 if(d.profile){
 const f=d.profile,box=put('details','');
 put('summary','[집계] '+f.period+'년 · '+f.school+' '+f.count+'편과 다른 '+f.institutions+'개 기관 '+f.others+'편 비교',box);
 put('p','수록된 박사논문 중 ‘'+f.genre+'’ 분류만 학위논문 ID별로 집계했습니다. 미분류 논문과 KCI는 제외했습니다. 공동지도는 각 교수에게 한 번씩 셉니다.',box);
 put('p',Object.entries(f.advisors).map(([a,n])=>a+' '+n+'편').join(' · '),box);
 if(f.semantic){
 const l=f.semantic.layers;
 put('h3','본문과 국문초록의 주제별 차이',box);
 put('p','BGE-M3 · '+f.semantic.built.slice(0,10)+' 색인. 인용문이 포함된 본문과 국문초록의 구간별 임베딩을 따로 평균·정규화했습니다. 각 논문에서 열 개 설명문과의 코사인 유사도 평균을 뺀 뒤, 대학 간 평균 차이를 전체 비교 표본의 표준편차로 나눴습니다. 양수는 해당 대학 쪽이 더 가깝다는 뜻입니다. 주제 점유율이나 통계적 유의성을 뜻하지 않습니다.',box);
 for(const [name,v] of Object.entries(l)){
  put('p',name+' · '+f.school+' '+v.target+'편 / 타 기관 '+v.other+'편'+(v.gap?'':' · 한 집단이 5편 미만이어서 비교하지 않았습니다.'),box);
  if(v.gap)put('div',Object.entries(v.gap).map(([k,x])=>k+' '+(x>0?'+':'')+x.toFixed(2)).join('　'),box);
  if(v.checks?.rows){
   const c=v.checks, panel=put('details','',box);
   put('summary',name+' · 지도교수별 순차 제외 및 유의성 검정',panel);
   put('p','각 교수의 지도논문을 한 번에 한 집단씩 뺍니다. 논문별 비교는 양쪽이 있는 5년 구간의 차이를 대상 집단 비중으로 합쳤습니다. 교수별 비교는 구간 평균을 뺀 후 학교별 지도교수 집단에 같은 가중치를 줍니다. 공동지도 집단은 묶었습니다.',panel);
   put('p','전체 비교 표본의 표준편차를 고정했습니다. 논문은 구간 안에서, 교수는 집단 단위로 소속을 바꿔 양측 순열검정 9,999회를 실시했습니다. 각 비교 안에서 10주제를 Holm 보정했습니다. 보정 p가 0.05 미만이면 유의합니다. 예외적으로 작은 표본은 검정을 생략합니다. 학교와 교수의 인과효과를 분리할 수 없습니다.',panel);
   const choose=put('select','',panel);choose.setAttribute('aria-label',name+' 비교 주제');
   for(const k of Object.keys(v.gap))put('option',k,choose);
   const list=put('div','',panel);
   choose.onchange=()=>{
    const k=choose.value;list.replaceChildren();
    const show=(r)=>r.gap?.[k]==null?'자료 부족':r.gap[k].toFixed(3)+(r.holm?' · p '+r.p[k].toFixed(4)+' · 보정 p '+r.holm[k].toFixed(4):' · 검정 생략');
    for(const [key,r] of Object.entries(c.rows)){
     put('b',key==='전체'?key:key+' 제외',list);
     put('div','논문 '+r.matched+' 대 '+r.control+'편　'+show(r),list);
     put('p','지도 집단 '+r.clusters.target+' 대 '+r.clusters.other+'개　'+show(r.clusters),list);
    }
    put('b','교내 비교 · '+c.leader+' 지도 − 그 외',list);
    put('p',c.within.matched+' 대 '+c.within.control+'편　'+show(c.within),list);
   };choose.onchange();
  }
  if(v.fiveYearGap)put('p','5년 구간별 격차를 '+f.school+'의 연도 분포로 가중한 결과('+v.matchedN+'편) · '+Object.entries(v.fiveYearGap).map(([k,x])=>k+' '+x.toFixed(2)).join('　'),box);
 }
 const guide=put('details','',box);put('summary','비교에 사용한 설명문 10개',guide);
 for(const [name,desc] of Object.entries(f.semantic.prompts))put('p',name+' · '+desc,guide);

 }

 for(const [word,[x,y]] of Object.entries(f.titleTerms||{}))put('div',word+'　'+f.school+' '+x+' · 타 기관 '+y,box);
 }
 let a=put('aside','');a.style.whiteSpace='pre-line';
 for(const token of d.answer.replaceAll('**','').split(/(\[\d+\])/)){if(/^\[\d+\]$/.test(token)){let link=put('a',token,a);link.href='#paper-'+token.slice(1,-1);link.style.color='var(--accent)'}else a.append(token)}
 d.rows.forEach((r,i)=>{
 let k=r.kind==='kci';
 if(!i||d.rows[i-1].kind!==r.kind)put('h2',k?'KCI 학술지 논문':'박사학위논문');
 let c=put('article','');if(r.group)put('h3',r.group,c);c.id='paper-'+(i+1);c.style.scrollMarginTop='85px';
 put('small','['+(i+1)+'] '+[r.author,r.year,k?r.journal:r.school,k?'KCI':'지도 '+r.advisors.join('·'),r.why].join('　'),c);
 let l=put(r.url?'a':'b',r.title,c);if(r.url){l.href=r.url;l.target='_blank';l.rel='noopener noreferrer'}
 if(d.record)return;if(r.signals?.length)put('small','국문초록에서 확인한 단어　'+r.signals.join(' · '),c);if(r.note)put('p',r.note,c);
 if(d.record)return;put('small','질문 유사도 '+r.similarity.toFixed(4)+' · '+(k?r.basis:r.vectorBasis),c).className='score';
 if(k){
 if(!r.authority.length)put('small','박사학위 전거 미연결 · 출신 대학 미확인',c);
 for(const x of r.authority){
 let box=put('div',x.name+' · '+x.school+' 박사('+x.year+') · KCI 저자 ID '+x.cid+' · A등급 저작 대조'+(+r.year<+x.year?' · 학위 취득 전 발표':'')+'　',c);box.className='degree';
 let link=put(x.url?'a':'span',x.thesis,box);if(x.url){link.href=x.url;link.target='_blank';link.rel='noopener noreferrer'}}
 put('small',[r.kci_id,r.volume&&r.volume+'권',r.issue&&r.issue+'호',r.first_page&&r.last_page&&r.first_page+'–'+r.last_page+'쪽',r.doi].filter(Boolean).join(' · '),c)}
 else{put('small',r.basis+' · '+r.gs,c);if(scope==='thesis')return;for(const x of r.kci||[])put('small','교수 연구 유사도 '+x.cos.toFixed(4)+' · '+x.name+' KCI '+x.count+'편',c);if(!r.kci?.length)put('small','교수 연구 유사도 미산출',c)}
 });
 }catch(err){out.textContent=err.message}finally{controls.disabled=false;document.querySelectorAll('main button').forEach(b=>b.disabled=false);syncTab()}
};
const modes=[...document.querySelectorAll('.tabs a[aria-controls]')],saved={},notice=document.querySelector('#status'),disclosure=document.querySelector('#workspace details');
const privacy='Sol 사용 시 질문과 공개 서지·집계가 OpenAI에 전송됩니다. 미공개 정보는 입력하지 마세요.';
function setMode(next,first=false){
 if(!first&&mode===next)return;
 if(!first)saved[mode]={historyQ,value:Q.value,content:[...out.childNodes]};
 mode=next;const line=next==='lineage',state=saved[next];
 controls.hidden=line;disclosure.hidden=line;
 modes.forEach(b=>{b.classList.toggle('on',b.id===mode);if(b.id===mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 document.querySelector('#workspace').setAttribute('aria-labelledby',mode);
 const title=line?'학맥 조회':'학풍 질문';
 document.title=title+' | KCRITIC';document.querySelector('.sc-intro h2').textContent=title;
 const source=document.querySelector('#sourcePage');source.href='/'+mode+'.html';source.textContent=line?'학맥 자료 보기 ↗':'학풍 자료 보기 ↗';
 document.querySelector('#explain').textContent=line?'연구자의 박사학위 지도교수, 같은 교수에게 배운 연구자, 상위 계보를 확인합니다.':'지도교수나 대학에 따라 연구 대상과 문제의식이 어떻게 달라지는지 비교합니다.';
 document.querySelector('#totals').textContent=line?'박사학위 지도 기록 · 2026.12.26 기준':'학위논문 · 학위자 연계 KCI';
 notice.textContent=line?'공개 박사학위 지도 기록을 조회합니다.':(document.querySelector('#offline').checked?'공개 서지와 학풍 비교표를 브라우저에서 검색합니다.':privacy);
 form.querySelector('button').textContent=line?'학맥 조회':'학풍 질문';
 nav.replaceChildren();out.replaceChildren(...(state?.content||[]));historyQ=state?.historyQ||[];
 const examples=line?['나보령의 지도교수와 상위 학맥은?','방민호가 지도한 박사논문은?','나보령과 같은 지도교수에게 배운 사람은?','방민호와 나보령의 지도 관계는?']:['고려대 현대시 학풍 알려줘',example,'박완서의 전쟁 기억을 다룬 학위논문과 KCI 논문을 비교해 줘'];
 for(let label of [...examples,'새 질문'])put('button',label,nav).onclick=()=>{historyQ=[];Q.value=label==='새 질문'?'':label;out.replaceChildren();Q.focus()};
 Q.value=state?.value??examples[0];
}
modes.forEach((b,i)=>{b.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();if(form.querySelector('button').disabled)return;if(location.hash!=='#'+b.id)history.pushState(null,'','#'+b.id);setMode(b.id)};b.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();let target=modes[e.key==='Home'?0:e.key==='End'?1:1-i];target.click();target.focus()}}});
setMode(location.hash==='#lineage'?'lineage':'school',true);
function syncTab(){if(!form.querySelector('button').disabled&&['#school','#lineage'].includes(location.hash))setMode(location.hash.slice(1))}
window.addEventListener('hashchange',syncTab);
window.addEventListener('popstate',()=>{if(!location.hash)history.replaceState(null,'','#school');syncTab()});
document.querySelector('#offline').addEventListener('change',e=>notice.textContent=e.target.checked?'공개 서지와 학풍 비교표를 브라우저에서 검색합니다.':privacy);

fetch('/api/research/status').then(r=>r.ok?r.json():null).then(d=>{
 if(d?.enabled)document.querySelector('#aiOption').hidden=false;
}).catch(()=>{});
