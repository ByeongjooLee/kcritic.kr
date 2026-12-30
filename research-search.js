import {createSearch} from './research-catalog.js?v=vec1';
const publicSearch=createSearch(path=>fetch(path));
let siteKey,pass,loader;
async function verify(){
 if(!siteKey||pass?.exp>Date.now()/1000+15)return;
 const holder=document.querySelector('#human');
 loader??=new Promise((resolve,reject)=>{
  const s=document.createElement('script');
  s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onload=resolve;s.onerror=reject;document.head.append(s);
 });
 await loader;
 let widget;
 try{
  const token=await new Promise((resolve,reject)=>{
   widget=window.turnstile.render(holder,{sitekey:siteKey,action:'ai-search',callback:resolve,'error-callback':()=>{reject();return true},'timeout-callback':reject,'expired-callback':reject});
  });
  pass=await post({op:'verify',token});
  if(!pass.ok)throw Error();
 }finally{if(widget!=null)window.turnstile.remove(widget)}
}
async function post(data){
 return (await fetch('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})).json();
}
async function live(q,scope){
 let reason='사람 확인 또는 서버 연결 실패';
 try{
  await verify();
  out.textContent='GPT Sol이 공개 자료를 대조하고 있습니다…';
  const d=await post({questions:[q],mode:'school',scope,pass:pass?.pass});
  if(d.generated)return d;
  if(d.why==='human')pass=null;
  reason=({embed:'질문 임베딩 실패',cap:'사용 한도 도달',limit:'개인 한도 도달',busy:'요청이 많습니다',empty:'근거 자료 부족',model:'모델 응답 실패'})[d.why]||reason;
 }catch{}
 return {...await publicSearch([q],'school',scope),fallback:reason};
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
 let d=mode==='lineage'||!document.querySelector('#sol').checked?await publicSearch(questions,mode,scope):await live(q,scope);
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
 if(d.vectorCounts)put('p','BGE-M3 실시간 유사도 검색 · 박사논문 '+d.nT+'/'+d.vectorCounts[0]+'편'+(scope==='both'?' · 학위자 연계 KCI '+d.nK+'/'+d.vectorCounts[1]+'편':'')+' 표시 · 위 집계와 표본이 다릅니다.');
 if(d.pair)put('p','본문 비교 후보　'+d.pair.map(i=>'['+i+'] '+d.rows[i-1].author).join(' · ')+'　각 논문 아래에서 방법과 문제의식의 단서를 확인할 수 있습니다.');
 if(d.generated)put('small','GPT Sol 실시간 답변 · 공개 근거와 대조해 주세요.');
 if(d.fallback)put('small','GPT Sol 미사용 · '+d.fallback+' · 공개 검색 결과입니다.');
 let a=put('aside','');a.style.whiteSpace='pre-line';
 for(const token of d.answer.replaceAll('**','').split(/(\[\d+\])/)){if(/^\[\d+\]$/.test(token)){let link=put('a',token,a);link.href='#paper-'+token.slice(1,-1);link.style.color='var(--accent)'}else a.append(token)}
 d.rows.forEach((r,i)=>{
 let k=r.kind==='kci';
 if(!i||d.rows[i-1].kind!==r.kind)put('h2',k?'KCI 학술지 논문':'박사학위논문');
 let c=put('article','');if(r.group)put('h3',r.group,c);c.id='paper-'+(i+1);c.style.scrollMarginTop='85px';
 put('small','['+(i+1)+'] '+[r.author,r.year,k?r.journal:r.school,k?'KCI':'지도 '+r.advisors.join('·'),r.why].join('　'),c);
 let l=put(r.url?'a':'b',r.title,c);if(r.url){l.href=r.url;l.target='_blank';l.rel='noopener noreferrer'}
 if(d.generated&&Number.isFinite(r.similarity))put('small','질문 유사도 '+r.similarity.toFixed(4)+(k?' · 제목·초록(없으면 제목)':' · 제목·태그(없으면 제목)'),c);
 if(d.generated){
  if(!r.signs)put('small','방법 비교용 '+(k?'국문초록':'본문·국문초록')+' 미연결',c);
  for(const [layer,[method,issue]] of Object.entries(r.signs||{}))
   put('p',layer+'의 단서　방법 · '+(method.join(', ')||'판단 보류')+'　문제의식 · '+(issue.join(', ')||'판단 보류'),c);
 }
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
const privacy='Sol 사용 시 Cloudflare에서 질문을 임베딩하고 질문과 공개 서지·집계가 OpenAI에 전송됩니다. 미공개 정보는 입력하지 마세요.';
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
 notice.textContent=line?'공개 박사학위 지도 기록을 조회합니다.':(!document.querySelector('#sol').checked?'공개 서지와 학풍 비교표를 브라우저에서 검색합니다.':privacy);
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
document.querySelector('#sol').addEventListener('change',e=>notice.textContent=!e.target.checked?'공개 서지와 학풍 비교표를 브라우저에서 검색합니다.':privacy);

fetch('/api/research/status').then(r=>r.ok?r.json():null).then(d=>{
 if(d?.on&&d.ts){siteKey=d.ts;document.querySelector('#aiOption').hidden=false;}
}).catch(()=>{});
