export function createSearch(fetcher,score){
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
   answers.push(name+' 교수가 지도한 박사논문'+'\n'+all.map(r=>r.author+'('+r.year+') '+cite(r)).join('　'));continue;
  }
  let hits=own.filter(relevant);
  if(!hits.length&&own.length){answers.push(name+'의 입력 조건과 일치하는 기록이 없습니다. 같은 이름의 다른 학위 기록을 표시합니다.');hits=own}
  if(!hits.length){answers.push(name+'의 박사학위 자료를 찾지 못했습니다.');continue}
  if(hits.length>1)answers.push(name+'의 동명이인 또는 복수 학위 가능성이 있어 기록을 합치지 않았습니다.');
  for(const r of hits){
   answers.push(label(r)+' '+cite(r));
   if(peers){let other=records.filter(x=>x!==r&&x.edges.some(e=>r.edges.some(y=>y.source===e.source)));answers.push('같은 지도교수에게 배운 연구자　'+other.sort(byDate).map(x=>x.author+cite(x)).join(' '))}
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
 const r=await fetcher(path);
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
 if(!score&&!p.schools.length&&!p.advisors.length&&!p.authors.length&&!words.length&&!p.genre)p.terms=[q.trim()];
 const match=r=>(!p.schools.length||p.schools.includes(r.school))&&(!p.genre||p.genre===r.genre)&&(!p.authors.length||p.authors.includes(r.author))&&(!p.advisors.length||r.advisors.some(a=>p.advisors.includes(a)));
 const relevant=r=>(!p.from||+r.year>=p.from)&&(!p.to||+r.year<=p.to)&&(!p.writers.length||p.writers.some(w=>r.title.includes(w)))&&(!p.terms.length||p.terms.some(w=>r.title.replaceAll(' ','').includes(w)));
 const candidate=r=>!score?relevant(r):(!p.from||+r.year>=p.from)&&(!p.to||+r.year<=p.to)&&(!p.writers.length||p.writers.some(w=>r.title.includes(w)));
 const hits=records.filter(r=>match(r)&&candidate(r));
 const ranked=(items,n)=>{
  if(!score)return items.slice(0,n);
  return items.map(r=>({...r,similarity:score(r.tid||r.kci_id)}))
   .filter(r=>Number.isFinite(r.similarity)).sort((a,b)=>b.similarity-a.similarity)
   .slice(0,n).map(r=>({...r,similarity:+r.similarity.toFixed(4)}));
 };
 const theses=ranked(hits,12);
 const articles=[];
 if(scope==='both'){
  catalog.articles??=await getData(dataRoot+'articles.json');
  for(const [id,author,year,title,journal,links] of catalog.articles){
   const degrees=links.map(x=>byId.get(x)).filter(r=>r&&match(r));
   if(!degrees.length||!candidate({year,title}))continue;
   articles.push({kind:'kci',kci_id:id,author,year,title,journal,url:'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId='+encodeURIComponent(id),why:degrees.map(x=>x.author+' · '+x.school+' 박사 '+x.year).join(', ')});
   if(!score&&articles.length===10)break;
  }
 }
 const rows=[...theses,...ranked(articles,10)];
 const lines=[];
 const themes={
 '언어·형식':'문학적 표현을 조직하는 언어와 형식','시론·창작원리':'창작의 원리를 논한 시론',
 '전통·현대성':'전통의 근대적 재해석','주체·타자':'타자와의 관계 속에서 이루어지는 주체 형성',
 '역사·사회':'문학과 당대 사회의 관계','젠더':'젠더와 문학적 재현','공간·장소':'장소의 경험과 공간 인식',
 '매체·제도':'매체와 문학 제도','번역·교류':'번역과 문학 교류','기억·감정':'기억과 감정의 표현'};
 // Only discuss topics supported by abstracts. The body comparison can veto a topic.
 const c=profile?.semantic?.layers?.['국문초록']?.checks;
 const check=profile?.semantic?.layers?.['본문']?.checks?.rows?.전체?.gap;
 const all=c?.rows?.전체, ex=c?.rows?.[c.leader];
 const terms=Object.keys(all?.gap||{}).filter(t=>themes[t]&&all.gap[t]>0&&(!check||check[t]>0))
  .sort((a,b)=>all.gap[b]-all.gap[a]).slice(0,2);
 if(terms.length){
  const clear=terms.every(t=>all.holm?.[t]<.05&&all.holm?.[t]!=null);
  const field=({시:'현대시',소설:'현대소설',희곡_연극:'희곡·연극'})[profile.genre]||profile.genre;
  const paired=terms.includes('언어·형식')&&terms.includes('시론·창작원리')&&profile.genre==='시';
  lines.push(paired
   ? profile.school+'에서 나온 현대시 박사논문을 살펴보면 시어와 시의 짜임을 다룬 글이 눈에 띈다. 시인들이 시를 어떻게 이해하고 또 어떻게 쓰고자 했는가를 시론을 통해 살핀 글도 있다.'
   : profile.school+'에서 나온 '+field+' 박사논문을 살펴보면 '+terms.map(t=>themes[t]).join(', ')+' 등을 다룬 글이 눈에 띈다.');
  if(ex?.gap&&terms.every(t=>ex.gap[t]>0)){
   const strong=terms.every(t=>[ex,all.clusters].every(r=>r?.holm?.[t]!=null&&r.holm[t]<.05&&r.gap[t]>0));
   lines.push(c.leader+' 교수가 지도한 논문을 빼고 보아도 이 점은 마찬가지다. '+(strong&&clear?'지도교수를 달리한 연구자들 사이에도 이러한 관심을 확인할 수 있다.':'다만 다른 교수에게 배운 이들도 이 문제에 고루 관심을 두었는지는 이 자료만으로 가리기 어렵다.'));
  }else lines.push('지도교수를 달리한 이들 사이에도 이러한 관심이 있었는지는 더 살펴야 한다.');
 }else if(theses.length){
  lines.push('검색한 범위에서는 연구 주제의 변화나 학맥에 따른 차이를 판단하기 어렵다. 관련 논문의 서지를 아래에 제시한다.');
 }else lines.push(rows.length?'관련 학술지 논문은 있지만 함께 비교할 박사논문을 찾지 못했습니다.':'조건에 맞는 논문을 찾지 못했습니다. 대학이나 연구자 이름으로 다시 찾아보세요.');
 return {record:true,profile,rows,p,nK:rows.length-theses.length,nT:theses.length,vectorCounts:score?[hits.length,articles.length]:undefined,answer:lines.join('\n\n')};
}


return publicSearch;
}
