(() => {
'use strict';
const by=id=>document.getElementById(id), q=new URLSearchParams(location.search);
const modes={all:'학교별 주제',line:'학맥별 주제',pair:'사제 간 유사도',old:'이전 분석 · 지도'};
let mode=q.get('scope') || (['view','prof','topic','root','tw'].some(k=>q.has(k))?'old':'all');
if(!Object.hasOwn(modes,mode)) mode='all';
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const f=n=>n.toLocaleString('ko-KR'), pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
const nav=by('scopeNav'), box=by('scopeMain');
nav.innerHTML=Object.entries(modes).map(([k,v])=>`<a href="?scope=${k}" ${k===mode?'aria-current="page"':''}>${v}</a>`).join('');
if(mode==='old'){
 by('scopeOld').hidden=false;
 box.innerHTML='<p class="scope-note">2026. 12. 12. 학풍 자료 · 교수 543명 · 지도 관계 1,448건. 기존 본문 주제와 지도를 보존한 화면입니다. 학교별 표는 20편 이상만 표시합니다.</p>';
 return;
}
const sum=(a,fn)=>a.reduce((s,x)=>s+Number(fn(x)),0);
function render(d){
 const {docs,n,links,names,models,labels}=d;
 if(mode==='pair'){
  const rows=['지도교수','동문','조부모','3촌','계보내기타','계보밖같은대학','같은대학×계보'];
  const names2=['지도교수','동문 교수','지도교수의 스승','지도교수의 동문','같은 계보의 그 밖 교수','계보 밖 같은 대학 교수','같은 계보에서 대학 일치에 따른 추가분'];
  box.innerHTML=`<h2>제자의 논문과 스승의 연구</h2>
  <p>박사논문 ${f(models[0].n)}편 · 공동지도를 포함한 지도 관계 ${f(models[0].ties)}건 · 교수 ${models[0].prof}명</p>
  <p>학맥과 대학이 모두 다른 교수와 비교했을 때, 지도교수와의 주제 유사도가 가장 높았습니다. 연구 장르를 고려한 뒤에도 같은 경향이 나타났습니다. 연구 관심이 비슷해 지도교수를 선택했을 가능성도 있습니다.</p>
  <label>비교 기준 <select id="scopeModel">${models.map((m,i)=>`<option value="${i}">${m.name}</option>`).join('')}</select></label>
  <div id="scopeCoef" aria-live="polite"></div>
  <p class="scope-note">2026. 12. 26. 학맥 자료 · 상수항 포함 회귀분석 · BGE-M3. 논문별·교수별 평균을 고려한 잔차 유사도를 사용했습니다. 계수는 기준 집단과의 차이이며, 마지막 행은 같은 계보에서 대학까지 같을 때의 추가분입니다. 논문과 교수의 이원 군집 표준오차를 사용하고 일곱 관계의 유의확률을 홀름 방법으로 보정했습니다. 본문 확보 표본의 두 모형 모두 장르를 통제했습니다.</p>`;
  const change=()=>{
   const m=models[by('scopeModel').value];
   by('scopeCoef').innerHTML=`<p>${f(m.n)}편 · 지도 관계 ${f(m.ties)}건 × 교수 ${m.prof}명 = ${f(m.pairs)}쌍</p>
   <table><thead><tr><th>관계</th><th>회귀계수</th><th>보정 p값</th></tr></thead><tbody>${rows.map((k,i)=>{
    const [v,p]=m.values[k];
    return `<tr><th>${names2[i]}</th><td>${v>0?'+':''}${v.toFixed(4)}</td><td>${p<.001?'&lt;0.001':p.toFixed(3)}</td></tr>`;
   }).join('')}</tbody></table>`;
  };
  by('scopeModel').onchange=change;change();return;
 }
 const line=mode==='line', groups=new Map(), adv=new Map(), all=new Set();
 const add=(map,k,i)=>{if(!map.has(k))map.set(k,new Set());map.get(k).add(i)};
 if(line)for(const [i,p,roots] of links){
   all.add(i); add(adv,p,i);for(const r of roots)add(groups,r,i);
 }else for(let i=0;i<n;i++){all.add(i);add(groups,docs[i][1],i)}
 const name=k=>line?names[k]:k;
 const ranked=map=>[...map].sort(([a,x],[b,y])=>y.size-x.size||name(a).localeCompare(name(b),'ko'));
 const opts=map=>ranked(map).map(([k,s])=>`<option value="${esc(k)}">${esc(name(k))} (${s.size}편)</option>`).join('');
 box.innerHTML=`<h2>${line?'학맥에 따라 살펴본 연구 주제':'대학별 박사논문 연구 주제'}</h2>
 <p>${line?`지도 관계 ${f(links.length)}건 · 박사논문 ${f(all.size)}편 · 지도교수 ${adv.size}명 · ${groups.size}개 계보`:`${groups.size}개 대학 · 박사논문 ${f(n)}편 · 지도교수 확인 여부와 무관하게 수록`}</p>
 <div class="scope-controls">
 <label>${line?'계보의 첫 스승':'학위 수여 대학'}<select id="scopeGroup"><option value="">${line?'모든 계보':'모든 대학'}</option>${opts(groups)}</select></label>
 ${line?`<label>지도교수<select id="scopeProf"><option value="">모든 지도교수</option>${opts(adv)}</select></label>`:''}
 <label>제목 검색<input type="search" id="scopeQuery" placeholder="백석, 한국전쟁 등"></label>
 <button id="scopeReset">초기화</button></div>
 <details><summary>분석 대상과 주제 분류 방법</summary>
 <p>${line?'2026. 12. 26. 학맥 자료에서 교수 간 지도 관계를 거슬러 올라가 자료상 처음 확인되는 스승별로 묶었습니다. 공동지도 논문은 해당 계보마다 한 번, 전체에서도 한 번만 셉니다. 공개 목록과 식별자가 달라도 제목·저자·대학·연도가 일치하는 11건은 연결했습니다. 학위 연도가 다른 한 건은 학맥 자료의 서지를 따랐습니다.':'공개 박사논문 목록의 서지 ID를 한 편으로 셉니다. 교수의 KCI 실적이나 본문 확보 여부로 거르지 않습니다. 학교명은 목록의 학위 수여 대학 기준입니다.'}</p>
 <p>공개 목록 전체의 제목에서 명사와 글자 조합을 추출해 TF-IDF와 비음수 행렬 분해(NMF)로 24개 주제를 구했습니다. 주제별 주요 낱말 12개 중 하나 이상을 포함하는 경우에만 해당 주제 중 가장 가까운 곳에 한 번 배정했습니다. 이름은 대표 낱말 세 개로, 모든 논문에 그 인물이나 표현이 등장한다는 뜻은 아닙니다. 특정 표현은 제목 검색으로 확인하세요. 미분류도 비율에 포함하며, 기존 본문 기반 20개 주제와 분류 기준이 다릅니다.</p></details>
 <details id="scopeCompare"><summary>${line?'계보':'대학'}별 주제 분포 비교</summary>
 <label>비교할 주제 <select id="scopeCompareTopic"><option value="-1">가장 많은 주제</option>${labels.map((l,i)=>`<option value="${i}">${esc(l)}</option>`).join('')}</select></label>
 <p>전체 제목 기준입니다. 20편 미만은 한두 편으로도 비율이 크게 달라집니다. 이름을 누르면 해당 목록을 엽니다.</p>
 <div id="scopeRows"></div></details>
 <div id="scopeBody"></div>`;
 const group=by('scopeGroup'), prof=by('scopeProf'), query=by('scopeQuery');
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
 let topic=-1,limit=20;
 function compare(){
  const sel=Number(by('scopeCompareTopic').value);
  const list=ranked(groups).map(([k,set])=>{
   const a=labels.map(()=>0);for(const i of set)a[docs[i][4]]++;
   const j=sel<0?a.indexOf(Math.max(...a)):sel;
   return [k,set.size,a[j],sel<0?labels.filter((_,i)=>a[i]===a[j]).join(' / '):labels[j]];
  });
  if(sel>=0)list.sort((a,b)=>b[2]-a[2]);
  by('scopeRows').innerHTML='<table><thead><tr><th>'+(line?'계보':'대학')+'</th><th>전체</th><th>주제</th><th>편수</th><th>비율</th></tr></thead><tbody>'+list.map(([k,n,c,l])=>`<tr><th><button data-pick="${esc(k)}">${esc(name(k))}</button></th><td>${n}</td><td>${esc(l)}</td><td>${c}</td><td>${pct(c,n)}</td></tr>`).join('')+'</tbody></table>';
 }
 by('scopeCompareTopic').onchange=compare;
 by('scopeCompare').ontoggle=()=>{if(by('scopeCompare').open)compare()};
 by('scopeRows').onclick=e=>{if(!e.target.dataset.pick)return;group.value=e.target.dataset.pick;query.value='';group.onchange();topic=Number(by('scopeCompareTopic').value);by('scopeCompare').open=false;draw();group.scrollIntoView()};
 function draw(){
  const src=groups.get(group.value)||all, teacher=prof&&adv.get(prof.value);
  const word=norm(query.value);
  const base=[...all].filter(i=>norm(docs[i][0]).includes(word));
  const local=base.filter(i=>src.has(i)&&(!teacher||teacher.has(i)));
  const result=local.filter(i=>topic<0||docs[i][4]===topic).sort((a,b)=>docs[b][2].localeCompare(docs[a][2]));
  const counts=new Map();
  local.forEach(i=>docs[i][5].forEach(t=>counts.set(t,(counts.get(t)||0)+1)));
  const series=labels.map((l,k)=>[l,k,sum(local,i=>docs[i][4]===k),sum(base,i=>docs[i][4]===k)]).sort((a,b)=>b[2]-a[2]);
  by('scopeBody').innerHTML=`<h3 aria-live="polite">${group.value?esc(name(group.value))+(line?' 계보':''):line?'전체 계보':'전체 대학'}${teacher?' · '+esc(name(prof.value))+' 지도':''} · ${f(local.length)}편</h3>
  ${local.length>0&&local.length<20?'<p class="scope-note">20편 미만입니다. 논문 한두 편에 따라 비율이 크게 달라질 수 있습니다.</p>':''}
  <p class="scope-note">제목에 자주 나오는 낱말과 편수 · ${[...counts].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([w,c])=>esc(w)+' '+c).join('　')||'해당 없음'}</p>
  <div class="scope-grid"><div><table><thead><tr><th>주제 · 대표 낱말</th><th>편수</th><th>비율</th><th>전체 비율</th></tr></thead><tbody>
  ${series.filter(r=>r[2]||topic===r[1]).map(([l,k,c,b])=>`<tr><th><button data-cat="${k}" aria-pressed="${topic===k}">${esc(l)}</button></th><td>${f(c)}</td><td>${pct(c,local.length)}</td><td>${pct(b,base.length)}</td></tr>`).join('')}</tbody></table>
  <p class="scope-note">주제를 누르면 논문을 볼 수 있습니다. 전체 비율은 ${line?'모든 계보':'모든 대학'}의 ${word?'제목 검색 결과':'논문'} ${f(base.length)}편 기준입니다.</p></div>
  <div><h3>${topic<0?'논문 목록':esc(labels[topic])} · ${f(result.length)}편</h3>${topic>=0?'<button data-cat="-1">모든 주제 보기</button>':''}
  <ol>${result.slice(0,limit).map(i=>{const [title,u,y]=docs[i];return `<li>${esc(title)}<small>${esc(u)} · ${esc(y||'연도 미상')}</small></li>`}).join('')}</ol>
  ${!result.length?'조건에 맞는 논문이 없습니다.':result.length>limit?`<button id="scopeMore">더 보기 · ${f(result.length-limit)}편 남음</button>`:''}</div></div>`;
 }
 function reset(){topic=-1;limit=20;draw()}
 group.onchange=()=>{if(prof){const choices=new Map();for(const [i,p,roots] of links)if(!group.value||roots.includes(group.value))add(choices,p,i);prof.innerHTML='<option value="">모든 지도교수</option>'+opts(choices)}reset()};
 if(prof)prof.onchange=reset;
 query.oninput=reset;by('scopeReset').onclick=()=>{group.value='';query.value='';group.onchange()};
 by('scopeBody').onclick=e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='scopeMore'){limit+=20;draw();return}
 if(b.dataset.cat!==undefined){topic=topic===+b.dataset.cat?-1:+b.dataset.cat;limit=20;draw();if(innerWidth<850)by('scopeBody').querySelector('.scope-grid>div:last-child').scrollIntoView()}
 };
 draw();
}
fetch('/site/data/school-scopes.json?v=1231a').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(render).catch(e=>{box.textContent='자료를 불러오지 못했습니다. 새로고침해 주세요.';console.error(e)});
})();
