import fs from 'node:fs';
const records=JSON.parse(fs.readFileSync('lineage-records.json','utf8'));
const names=[...new Set(records.flatMap(r=>[r.author,...r.advisors]))].filter(x=>x&&x.length>=2);
const mentors=new Set(records.flatMap(r=>r.advisors));
const schools=[...new Set(records.map(r=>r.school))].filter(s=>s&&s.endsWith('대'));
const known=(q,all)=>all.filter(n=>q.includes(n)&&!all.some(m=>m!==n&&m.includes(n)&&q.includes(m)));
const label=r=>r.author+'('+r.school+', '+r.year+'년) 「'+r.title+'」 · 지도 '+r.advisors.join('·');
function facts(rows,answer,head='박사학위 지도 기록'){
 return {p:{schools:[],genre:'',authors:[],writers:[],terms:[head],advisors:[]},rows,nT:rows.length,nK:0,total:rows.length,answer,local:true,record:true};
}
function byDate(a,b){return Number(a.year)-Number(b.year)}
export function lookup(questions,mode){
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
 return facts(rows,answers.join('\n')+'\n\n학맥 자료 2026.11.10 기준 · 석사 지도와 지도교수 변경 이력은 포함하지 않습니다.');
}
export function parseLocal(questions){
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
export function normalizeIntent(p,questions){
 const q=questions.at(-1),v=parseLocal([q]);
 if(v.advisors.length>1&&/지도|학풍|제자/.test(q)){
 p.advisors=v.advisors;p.authors=p.authors.filter(a=>!p.advisors.includes(a));p.writers=p.writers.filter(a=>!p.advisors.includes(a))}
 p.terms=p.terms.filter(t=>!['주제','학풍','학맥','연구','지도','비교','지도논문','연구 주제','연구 방법','문제의식'].includes(t));
 return p;
}
