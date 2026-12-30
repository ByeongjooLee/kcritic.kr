// Original editorial summaries, verified against the dissertation body.
// Page ranges are file positions in the local index, not printed folios.
const readings=[
 {work:'김수영의 「눈」',focus:'화자가 기침을 권하는 대목을 두고 장석원과 송현지는 서로 다른 물음을 던졌다.',notes:[
 ['b5d41aebf8f053bf','장석원','2004','장석원은 기침을 권하는 말이 되풀이될 때마다 어떤 말이 덧붙는지 살폈다. 둘째 연의 기침이 마지막 연에서 가래를 뱉는 행위로 이어지는 데서, 서로 이웃한 말이 시의 의미를 넓혀 가는 환유의 원리를 읽었다.','58–59'],
 ['e7d0807d821c5cecffe0bdc3ef48d419','송현지','2018','송현지는 그 권유를 받는 이가 왜 하필 젊은 시인인가에 주목했다. 더러운 것을 덮어 감춘 눈에 대고 기침을 하라는 권유에서 지식인으로서 행동하는 시인에 대한 김수영의 기대를 읽었다.','67–68']
 ]},
 {work:'백석의 「모닥불」',focus:'같은 지도교수에게 배운 최정례와 신용목도 열거의 효과를 달리 설명했다.',notes:[
 ['530d787f199932e8ffe0bdc3ef48d419','최정례','2005','최정례는 불을 쬐는 이들의 이름을 나그네와 주인, 할아버지와 손자처럼 짝지어 읽었다. 나이와 신분이 다른 이들이 한자리에 모인다는 데에 열거의 뜻을 두었다.','79–80'],
 ['c475112eaa7f16cfffe0bdc3ef48d419','신용목','2013','신용목은 물건의 이름에도 사람의 이름에도 조사 ‘도’가 붙는다는 점을 살폈다. 같은 자리에 놓이는 명사들이 불에 타는 것과 불을 쬐는 존재로 갈리면서 두 연이 이어지는 방식을 설명했다.','40–41']
 ]}
];
function selectReadings(hits,theses,q,profile){
 const cases=[];
 for(const {work,focus,notes} of readings){
  const found=notes.map(([id,name,year])=>hits.find(r=>r.tid===id&&r.author===name&&String(r.year)===year));
  if(!found.every(Boolean))continue;
  if(!profile&&!found.every(r=>theses.some(t=>t.tid===r.tid)))continue;
  if(!profile&&!q.includes(work.split('의 「')[0])&&!q.includes(work.split('「')[1].slice(0,-1)))continue;
  if(profile&&/김수영|백석|모닥불|「눈」/.test(q)&&!q.includes(work.split('의 「')[0])&&!q.includes(work.split('「')[1].slice(0,-1)))continue;
  const pair=found.map((r,i)=>{
   let j=theses.findIndex(t=>t.tid===r.tid);
   if(j<0)j=theses.push({...r,why:'작품 비교를 위해 함께 제시한 논문'})-1;
   theses[j]={...theses[j],reading:{work,summary:notes[i][3],pages:notes[i][4]}};
   return j+1;
  });
  cases.push({work,focus,pair});
 }
 return cases;
}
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
 const cases=p.terms.length?[]:selectReadings(hits,theses,q,profile);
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
 '언어·형식':'작품에서 어떤 말을 되풀이하고 문장을 어떻게 배열해 리듬을 만드는가',
 '시론·창작원리':'시인이 생각한 시의 본질이나 창작 원리가 실제 작품에 어떻게 드러나는가',
 '전통·현대성':'옛 문학의 표현을 근대의 작가들이 어떻게 고쳐 썼는가',
 '주체·타자':'타인과의 만남을 거치면서 자신을 보는 눈이 어떻게 달라지는가',
 '역사·사회':'당대의 사회적 갈등이 작품에서 어떤 모습으로 나타나는가',
 '젠더':'성별에 따라 인물에게 허용되는 삶이 어떻게 다른가',
 '공간·장소':'인물이 떠나거나 돌아온 뒤 고향의 의미가 어떻게 달라지는가',
 '매체·제도':'작품이 실린 잡지의 성격과 독자층이 작품을 읽는 데 어떤 단서가 되는가',
 '번역·교류':'다른 언어로 옮기는 과정에서 작품의 의미가 어떻게 달라지는가',
 '기억·감정':'무엇을 기억하고 잊는가에 따라 상실의 경험이 어떻게 표현되는가'};
 const c=profile?.semantic?.layers?.['본문']?.checks;
 const all=c?.rows?.전체, ex=c?.rows?.[c.leader];
 const terms=Object.keys(all?.gap||{}).filter(t=>themes[t]&&all.gap[t]>0)
  .sort((a,b)=>all.gap[b]-all.gap[a]).slice(0,2);
 if(cases.length){
  for(const {work,focus,pair} of cases){
   const [left,right]=pair.map(n=>theses[n-1]);
   const passage=(r,n)=>r.reading.summary.replace(r.author,r.author+'['+n+']');
   lines.push(work+'\n'+focus+' '+passage(left,pair[0])+' '+passage(right,pair[1]));
  }
  if(profile&&terms.length&&ex?.gap&&terms.every(t=>ex.gap[t]>0))lines.push(c.leader+' 교수의 지도를 받은 논문을 제외해도 '+terms.join(', ')+'에 대한 관심은 남는다. 이 관심을 특정 교수에게서 비롯한 것으로 보거나 대학 전체의 학풍으로 일반화하기는 어렵다.');
 }else if(terms.length){
  const clear=terms.every(t=>all.holm?.[t]<.05&&all.holm?.[t]!=null);
  lines.push(profile.school+'의 '+(profile.genre==='시'?'현대시':profile.genre)+' 박사논문 본문을 같은 시기 다른 대학의 논문과 견주어 보면 '+terms.join(', ')+(clear?'에 대한 관심이 두드러집니다.':'에 관한 연구를 눈여겨볼 만합니다. 다만 이 대학의 특징이라고 단정하기는 어렵습니다.'));
  lines.push(''+terms.map(t=>'“'+themes[t]+'?”').join(' '));
  if(ex?.gap&&terms.every(t=>ex.gap[t]>0)){
   const strong=terms.every(t=>[ex,all.clusters].every(r=>r?.holm?.[t]!=null&&r.holm[t]<.05&&r.gap[t]>0));
   lines.push(c.leader+' 교수가 지도한 논문을 빼고 읽어도 이런 관심은 엿보입니다. '+(strong?'여러 지도교수의 제자들이 함께 주목한 문제로 볼 여지가 있습니다.':'다른 교수의 제자들까지 이 관심을 고루 공유했는지는 더 살펴야 합니다.'));
  }else lines.push('지도교수가 달라도 이런 관심이 이어지는지는 더 살펴봐야 합니다.');
 }else if(theses.length){
  lines.push('검색한 논문 가운데 '+theses.slice(0,2).map((r,i)=>r.author+'의 「'+r.title+'」['+(i+1)+']').join(', ')+'부터 살펴볼 수 있습니다. 제목만으로 연구 방법이나 학풍을 단정하기는 어렵습니다.');
 }else lines.push(rows.length?'관련 학술지 논문은 있지만 함께 비교할 박사논문을 찾지 못했습니다.':'조건에 맞는 논문을 찾지 못했습니다. 대학이나 연구자 이름으로 다시 찾아보세요.');
 return {record:true,profile,cases,rows,p,nK:rows.length-theses.length,nT:theses.length,vectorCounts:score?[hits.length,articles.length]:undefined,answer:lines.join('\n\n')};
}


return publicSearch;
}
