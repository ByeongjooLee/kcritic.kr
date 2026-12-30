import {createSearch} from './research-catalog.js?v=works4';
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
  reason=({style:'공개 자료로 다시 정리했습니다',embed:'질문 분석 실패',cap:'사용 한도 도달',limit:'개인 한도 도달',busy:'요청이 많습니다',empty:'근거 자료 부족',model:'모델 응답 실패'})[d.why]||reason;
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
 if(d.profile){
 const box=put('details','');
 put('summary','어떻게 비교했나요?',box);
 put('p','같은 시기에 같은 분야를 연구한 다른 대학의 박사논문과 견주었습니다. 특정 교수의 제자들이 쓴 논문을 빼고도 비슷한 관심이 보이는지 살폈습니다. 지도교수에게 배운 것인지, 관심이 비슷해서 그 교수를 택했는지는 구별하기 어렵습니다.',box);
 }
 if(d.generated)put('small','GPT Sol 실시간 답변 · 공개 근거와 대조해 주세요.');
 if(d.fallback)put('small','GPT Sol 미사용 · '+d.fallback+' · 공개 검색 결과입니다.');
 let a=put('aside','');out.querySelector('h2').after(a);a.style.whiteSpace='pre-line';
 for(const token of d.answer.replaceAll('**','').split(/(\[\d+\])/)){if(/^\[\d+\]$/.test(token)){let link=put('a',token,a);link.href='#paper-'+token.slice(1,-1);link.style.color='var(--accent)'}else a.append(token)}
 d.rows.forEach((r,i)=>{
 let k=r.kind==='kci';
 if(!i||d.rows[i-1].kind!==r.kind)put('h2',k?'KCI 학술지 논문':'박사학위논문');
 let c=put('article','');if(r.group)put('h3',r.group,c);c.id='paper-'+(i+1);c.style.scrollMarginTop='85px';
 put('small','['+(i+1)+'] '+[r.author,r.year,k?r.journal:r.school,k?'KCI':'지도 '+r.advisors.join('·'),r.why].join('　'),c);
 let l=put(r.url?'a':'b',r.title,c);if(r.url){l.href=r.url;l.target='_blank';l.rel='noopener noreferrer'}

 if(r.reading)put('small',r.reading.work+' · 원문 파일 '+r.reading.pages+'쪽 기준 (인쇄 쪽수와 다를 수 있음)',c);
 else if(d.generated&&r.signs){
  const panel=put('details','',c);put('summary','논문에서 살펴볼 대목',panel);
  for(const [layer,[method,issue]] of Object.entries(r.signs))
   put('p',layer+'에서 살필 주제와 방법 · '+([...new Set([...issue,...method])].join(', ')||'확인하기 어려움'),panel);
 }
 });
 }catch(err){out.textContent=err.message}finally{controls.disabled=false;document.querySelectorAll('main button').forEach(b=>b.disabled=false);syncTab()}
};
const modes=[...document.querySelectorAll('.tabs a[aria-controls]')],saved={},notice=document.querySelector('#status'),disclosure=document.querySelector('#workspace details');
const privacy='Sol 사용 시 Cloudflare에서 질문의 의미를 분석하고 질문과 공개 서지·집계가 OpenAI에 전송됩니다. 미공개 정보는 입력하지 마세요.';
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
 notice.textContent=line?'공개 박사학위 지도 기록을 조회합니다.':(!document.querySelector('#sol').checked?'공개된 논문 정보와 학풍 자료를 브라우저에서 검색합니다.':privacy);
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
document.querySelector('#sol').addEventListener('change',e=>notice.textContent=!e.target.checked?'공개된 논문 정보와 학풍 자료를 브라우저에서 검색합니다.':privacy);

fetch('/api/research/status').then(r=>r.ok?r.json():null).then(d=>{
 if(d?.on&&d.ts){siteKey=d.ts;document.querySelector('#aiOption').hidden=false;}
}).catch(()=>{});
