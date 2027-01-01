(() => {
'use strict';
const by=id=>document.getElementById(id), q=new URLSearchParams(location.search);
const area16=!['24','base','title'].includes(q.get('basis')) && ['line','all'].includes(q.get('scope')||'all');
const modes={old:'이전 분석 지도',line:'교수 지도논문',all:'학교별 주제',pair:'사제 간 유사도'};
let mode=q.get('scope') || (q.has('basis')?'all':'old');
if(!Object.hasOwn(modes,mode)) mode='all';
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const f=n=>n.toLocaleString('ko-KR'), pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
const nav=by('scopeNav'), box=by('scopeMain');
nav.innerHTML=Object.entries(modes).map(([k,v])=>`<a href="?scope=${k}" ${k===mode?'aria-current="page"':''}>${v}</a>`).join('');
nav.firstElementChild.insertAdjacentHTML('afterend','<a href="/school-atlas.html">학교별 연구 지도</a>');
if(mode==='old'){
 by('scopeOld').hidden=false;
 box.innerHTML='<p class="scope-note">2026. 12. 12. 학풍 자료 · 교수 543명 · 지도 관계 1,448건. 기존 본문 주제와 지도를 보존한 화면입니다. 학교별 표는 20편 이상만 표시합니다.</p>';
 return;
}
const sum=(a,fn)=>a.reduce((s,x)=>s+Number(fn(x)),0);
const source=['본문','초록','제목'];
const tentative=p=>p[0]!==24&&(p.length>6?!p[6]:(p[4]<8||p[5]===1));
const evidence=p=>source[p[3]]+(p[7]?(area16?' · 세부 주제 ':' · 세부어 ')+esc(p[7]):'')+(tentative(p)?' · 잠정 분류':p[0]===24?' · 미분류':'');
const shades=['#85919c','#c54317','#1858b9','#007763'];
function getRanks(items,docs,labels){
 const counts=labels.map(()=>0);
 for(const i of items)counts[docs[i][4]]++;
 return counts.map((n,k)=>{
  const r=n&&k!==24?1+counts.filter((v,j)=>j!==24&&v>n).length:0;
  return {k,n,r:r<=3?r:0,tie:counts.some((v,j)=>j!==k&&j!==24&&v===n)};
 });
}
function topicMap({regions,docs,points,labels,all,choose}){
 const canvas=by('paperPlot'),ctx=canvas.getContext('2d'),panel=by('plotPane'),tip=by('plotInfo');
 let ranks=null;
 const tint=k=>ranks?shades[ranks[k].r]:colors[k];
 const colors=['#2563a6','#bd5626','#248778','#8557a9','#ce5772','#4d7e27','#3560be','#9c6214','#258399','#9d4776','#6057c6','#1e7470','#ce6541','#744f95','#796720','#2e6ba9','#cd485a','#348866','#795126','#9557bb','#2989a7','#768429','#6756a3','#bc5b17','#707782'];
 let result=[],selected=new Set(),active=-1,hover=-1,scale=1,screen=[],locked=false;
 const ids=[...all];
 function paint(){
  const w=panel.clientWidth*scale,h=Math.round(Math.max(370,Math.min(585,panel.clientWidth*.59))*scale);
  if(w<1)return;
  const r=Math.min(2,window.devicePixelRatio||1);
  canvas.width=w*r;canvas.height=h*r;canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.scale(r,r);
  const span=Math.min(h*.88,w*.84),mx=regions?(w-span)/2:Math.min(w*.08,58),my=regions?(h-span)/2:26;
  const project=([x,y])=>[mx+x*(w-2*mx)/1000,my+y*(h-2*my)/1000];
  if(regions){
   ctx.save();ctx.setLineDash([5,4]);ctx.fillStyle='rgba(42,120,214,.035)';ctx.strokeStyle='rgba(93,107,128,.45)';
   for(const [k,[,hull]] of regions.entries()){
    const ranked=ranks?.[k].r;
    ctx.fillStyle=ranked?tint(k)+'18':'rgba(42,120,214,.035)';
    ctx.strokeStyle=ranked?tint(k):'rgba(93,107,128,.45)';
    ctx.beginPath();hull.forEach((v,i)=>ctx[i?'lineTo':'moveTo'](...project(v)));ctx.closePath();ctx.fill();ctx.stroke()}
   ctx.restore();
  }
  screen=ids.map(i=>{const [k,x,y]=points[i];return {i,k,x:mx+x*(w-2*mx)/1000,y:my+y*(h-2*my)/1000}});
  const radius=regions?1.7*Math.sqrt(scale):Math.min(4,Math.max(1.9,w/320)), picked=selected.size!==ids.length;
  const dot=(p,c,size)=>{ctx.beginPath();ctx.arc(p.x,p.y,size,0,2*Math.PI);ctx.fillStyle=c;ctx.fill()};
  if(picked)for(const p of screen)dot(p,'#dfe4eb',radius*.74);
  for(const p of screen)if(selected.has(p.i)){
    if(picked)dot(p,'#fff',radius+1.6);
    dot(p,tint(p.k),radius+(ranks?.[p.k].r?2:picked?1:0));
    if(regions&&!docs[p.i][3])dot(p,'white',radius*.75);
  }
  if(regions&&by('plotNames').checked){
   ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#fcfcfb';
   const family=getComputedStyle(canvas).fontFamily;
   const size=Math.min(20,Math.max(9,span/38));
   regions.forEach(([center],k)=>{
    const n=result.filter(i=>points[i][0]===k).length;if(!n)return;
    const [x,y]=project(center);
    [...labels[k].split('·'),(ranks?.[k].r?ranks[k].r+'위 · ':'')+n+'편'].forEach((word,i)=>{
     const name=word+(i===0?'·':'');
     ctx.font=(i<2?'700 '+size:'400 '+size*.78)+'px '+family;ctx.fillStyle=ranks?.[k].r?tint(k):i<2?'#0f1115':'#5b6270';
     ctx.strokeText(name,x,y+(i-1)*size);ctx.fillText(name,x,y+(i-1)*size);
    });
   });ctx.restore();
  }else if(by('plotNames').checked){
   const used=[];ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
   const clusters=labels.map((l,k)=>[l,k,screen.filter(p=>p.k===k&&selected.has(p.i))]).filter(a=>a[2].length&&a[1]!==24).sort((a,b)=>b[2].length-a[2].length);
   for(const [label,k,list]of clusters){
    const mean=axis=>list.reduce((s,p)=>s+p[axis],0)/list.length;
    const ax=mean('x'),ay=mean('y');
    const p=list.reduce((a,b)=>Math.hypot(a.x-ax,a.y-ay)<Math.hypot(b.x-ax,b.y-ay)?a:b);
    const title=label.split(' · ').slice(0,2).join('·'), width=ctx.measureText(title).width+12;
    const x=Math.max(width/2+1,Math.min(w-width/2-1,p.x)),y=p.y-13;
    if(used.some(([a,b,c])=>Math.abs(x-a)<(width+c)/2+4&&Math.abs(y-b)<22))continue;
    used.push([x,y,width]);ctx.fillStyle='#fffffff0';ctx.fillRect(x-width/2,y-10,width,20);ctx.fillStyle=tint(k);ctx.fillText(title,x,y);
   }
  }
  const p=screen.find(p=>p.i===hover);
  if(p){dot(p,'#152031',8);dot(p,'white',6);dot(p,tint(p.k),4)}
 }
 function show(i){
   hover=i;
   if(i<0)tip.textContent=result.length?'점에 마우스를 올리거나 눌러 논문을 확인하세요.':'조건에 맞는 논문이 없습니다.';
   else{
    const [title,u,y]=docs[i],k=points[i][0];
    tip.textContent=title+'  ·  '+u+' '+y+'  /  '+evidence(points[i])+'  /  '+labels[k];
   }
   if(i>=0){
    const same=result.filter(j=>points[i][1]===points[j][1]&&points[i][2]===points[j][2]);
    if(same.length>1)tip.textContent+=' · 겹친 점 '+(same.indexOf(i)+1)+'/'+same.length+' (눌러서 전환)';
   }
   paint();
 }
 function nearest(e){
   const rect=canvas.getBoundingClientRect();
   let d=14,id=-1;
   for(const p of screen)if(selected.has(p.i)){
    const v=Math.hypot(e.clientX-rect.left-p.x,e.clientY-rect.top-p.y);
    if(v<d){d=v;id=p.i}
   }
   if(e.type==='click'&&locked&&id>=0&&hover>=0){
   const same=screen.filter(p=>selected.has(p.i)&&points[p.i][1]===points[id][1]&&points[p.i][2]===points[id][2]);
   const j=same.findIndex(p=>p.i===hover);
   if(j>=0&&same.length>1)return same[(j+1)%same.length].i;
  }
  return id;
 }
 canvas.onpointermove=e=>{if(locked||e.pointerType==='touch')return;const i=nearest(e);if(i!==hover)show(i)};
 canvas.onpointerleave=()=>{if(!locked&&hover>=0)show(-1)};
 canvas.onclick=e=>{const i=nearest(e);locked=i>=0&&(!locked||i!==hover);show(locked?i:-1)};
 by('plotNames').onchange=paint;
 by('plotZoom').onchange=e=>{const prev=scale;scale=+e.target.value;const x=panel.scrollLeft+panel.clientWidth/2,y=panel.scrollTop+panel.clientHeight/2;paint();panel.scrollLeft=x*scale/prev-panel.clientWidth/2;panel.scrollTop=y*scale/prev-panel.clientHeight/2};
 by('plotTopic').onchange=e=>choose(+e.target.value);
 new ResizeObserver(paint).observe(panel);
 return (list,topic,label,ranking)=>{
   ranks=ranking;
   result=list;selected=new Set(list);active=topic;locked=false;
   by('plotTopic').value=String(active);
   by('plotCount').textContent=label+' · '+f(list.length)+'편';
   by('plotLegend').innerHTML=[0,1,2].map((s)=>source[s]+' '+f(sum(list,i=>points[i][3]===s))+'편').join('　');
   const soft=sum(list,i=>tentative(points[i])),other=sum(list,i=>points[i][0]===24);
   by('plotQuality').textContent='일반 분류 '+f(list.length-soft-other)+'편 · 잠정 분류 '+f(soft)+'편 · 미분류 '+f(other)+'편';
   show(-1);
 };
}

function render(d,map){
 const hybrid=!!map, fine=!!map?.fine;
 if(hybrid){
   if(map.points.length!==d.docs.length)throw Error('자료 불일치');
   d.labels=map.labels;
   d.docs.forEach((t,i)=>{t[6]=t[4];t[4]=map.points[i][0]});
 }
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
 box.innerHTML=`<h2>${line?'교수 지도논문 · 학맥별 주제':'대학별 박사논문 연구 주제'}</h2>
 <p>${line?`지도 관계 ${f(links.length)}건 · 박사논문 ${f(all.size)}편 · 지도교수 ${adv.size}명 · ${groups.size}개 계보`:`${groups.size}개 대학 · 박사논문 ${f(n)}편 · 지도교수 확인 여부와 무관하게 수록`}</p>
 <div class="plotBar"><a href="?scope=${mode}&basis=16" ${area16?'aria-current="page"':''}>16영역 · 세부 주제</a><a href="?scope=${mode}&basis=24" ${fine&&!area16?'aria-current="page"':''}>24주제 보완판</a><a href="?scope=${mode}&basis=base" ${hybrid&&!fine?'aria-current="page"':''}>기존 24개 주제</a><a href="?scope=${mode}&basis=title" ${!hybrid?'aria-current="page"':''}>이전 제목 분석</a></div>
 <div class="scope-controls">
 <label>${line?'계보의 첫 스승':'학위 수여 대학'}<select id="scopeGroup"><option value="">${line?'모든 계보':'모든 대학'}</option>${opts(groups)}</select></label>
 ${line?`<label>지도교수<select id="scopeProf"><option value="">모든 지도교수</option>${opts(adv)}</select></label>`:''}
 <label>제목 검색<input type="search" id="scopeQuery" placeholder="백석, 한국전쟁 등"></label>
 <span id="fineSlot"></span>
 ${hybrid?'<label>분석 자료<select id="basisPicker"><option value="-1">모든 자료</option><option value="0">본문</option><option value="1">초록</option><option value="2">제목</option></select></label><label>분류 확인<select id="checkPicker"><option value="all">전체</option><option value="prev">이전 미분류</option><option value="tentative">잠정 분류</option><option value="strong">잠정·미분류 제외</option></select></label>':''}
 <button id="scopeReset">초기화</button></div>
 <details><summary>분석 대상과 주제 분류 방법</summary>
 <p>${line?'2026. 12. 26. 학맥 자료에서 교수 간 지도 관계를 거슬러 올라가 자료상 처음 확인되는 스승별로 묶었습니다. 공동지도 논문은 해당 계보마다 한 번, 전체에서도 한 번만 셉니다. 공개 목록과 식별자가 달라도 제목·저자·대학·연도가 일치하는 11건은 연결했습니다. 학위 연도가 다른 한 건은 학맥 자료의 서지를 따랐습니다.':'공개 박사논문 목록의 서지 ID를 한 편으로 셉니다. 교수의 KCI 실적이나 본문 확보 여부로 거르지 않습니다. 학교명은 목록의 학위 수여 대학 기준입니다.'}</p>
 ${area16?'<p>이전 지도에 있던 16개 영역의 이름을 유지하고, 학교별 2,450편 중 식별자가 일치하는 1,434편의 영역을 학습했습니다. BGE-M3 본문 또는 초록과 제목을 7 대 3으로 합쳤으며 두 자료가 없는 경우 제목을 썼습니다. 다섯 묶음으로 나누어 자기 논문을 제외하고 예측한 뒤 제목의 작가·시대·장르 표현으로 점수를 조정했습니다. 최고점이 0.4 미만이거나 차점과의 차이가 0.15 미만이면 잠정으로 표시했습니다. 점수는 정답 확률이 아닙니다. 각 영역 안에서 임베딩을 K-평균으로 나누고 제목에 두드러진 낱말로 세부 주제를 표시했습니다. 학교별 연구 지도와 같은 16영역 좌표와 경계선을 사용합니다. 교수 지도논문에만 있는 한 편은 해당 영역 중심에 빈 점으로 표시합니다.</p>':hybrid?'<p>학교나 스승 정보는 분류에 사용하지 않았습니다. BGE-M3로 본문이 있으면 본문, 없으면 확보한 초록을 이용하고 두 자료가 모두 없으면 제목만 사용했습니다. 자료별 평균을 빼고 길이를 맞춘 뒤 본문 또는 초록과 제목을 7 대 3으로 합쳤습니다. 초록은 전체를 나누어 길이에 따라 평균했습니다. 지도에는 t-SNE로 투영한 위치만 표시합니다.</p><p>전체 목록을 24개 주제로 13회 나누고 논문들이 같은 주제에 속한 결과를 종합해 다시 묶었습니다. 임베딩이 가까운 15편 중 같은 주제가 3편 미만이면, 가장 흔한 주제가 5편 이상이고 차순위보다 2편 이상 많을 때 그쪽으로 옮기고 나머지는 미분류로 두었습니다. 기존 24개 주제판에서는 옮긴 경우와 같은 주제가 8편 미만인 경우는 잠정 분류입니다. 이는 탐색용 기준이며 정확도 검증값이 아닙니다. 주제명은 제목에 자주 보이는 낱말을 뽑아 붙였으므로 모든 논문에 해당 인물이나 낱말이 등장하지는 않습니다.</p>':'<p>공개 목록 전체의 제목에서 명사와 글자 조합을 추출해 TF-IDF와 비음수 행렬 분해(NMF)로 24개 주제를 구했습니다. 주제별 주요 낱말 12개 중 하나 이상을 포함하는 경우에만 해당 주제 중 가장 가까운 곳에 한 번 배정했습니다. 이름은 대표 낱말 세 개로, 모든 논문에 그 인물이나 표현이 등장한다는 뜻은 아닙니다. 특정 표현은 제목 검색으로 확인하세요. 미분류도 비율에 포함하며, 기존 본문 기반 20개 주제와 분류 기준이 다릅니다.</p>'}</details>
 <details id="scopeCompare"><summary>${line?'계보':'대학'}별 주제 분포 비교</summary>
 <label>비교할 주제 <select id="scopeCompareTopic"><option value="-1">가장 많은 주제</option>${labels.map((l,i)=>`<option value="${i}">${esc(l)}</option>`).join('')}</select></label>
 <p>전체 제목 기준입니다. 20편 미만은 한두 편으로도 비율이 크게 달라집니다. 이름을 누르면 해당 목록을 엽니다.</p>
 <div id="scopeRows"></div></details>
 ${hybrid?`<section class="plotBox" aria-label="논문 주제 지도">
 <div id="topRanks" aria-live="polite" hidden></div><div class="plotBar"><strong id="plotCount"></strong><span id="plotLegend"></span></div>
 <div class="plotBar"><select aria-label="지도와 목록의 주제" id="plotTopic"><option value="-1">모든 주제</option>${labels.map((l,i)=>`<option value="${i}">${esc(l)}</option>`).join('')}</select>
 <label><input id="plotNames" type="checkbox" checked> 주제명</label>
 <select id="plotZoom" aria-label="지도 확대"><option value="1">기본 크기</option><option value="1.7">1.7배</option><option value="3">3배</option><option value="5">5배</option></select></div>
 <div id="plotPane" tabindex="0"><canvas id="paperPlot" aria-label="논문별 유사도 지도. 같은 조건의 논문은 아래 목록에도 나옵니다."></canvas></div>
 <div id="plotInfo"></div><div id="plotQuality"></div>
 <p class="scope-note">분류는 탐색을 위한 추정이며 잠정 분류는 별도로 걸러 볼 수 있습니다. 점 하나가 논문 한 편입니다. 색은 주제, 옅은 회색은 선택 범위 밖의 논문입니다. 점 사이 거리는 탐색용이며 유사도의 측정값이 아닙니다. 겹친 점은 확대하거나 아래 목록에서 확인하세요.</p>
 </section>`:''}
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
 by('scopeRows').onclick=e=>{if(!e.target.dataset.pick)return;group.value=e.target.dataset.pick;query.value='';clearInputs();group.onchange();topic=Number(by('scopeCompareTopic').value);by('scopeCompare').open=false;draw();group.scrollIntoView()};
 if(area16){
   by('fineSlot').innerHTML='<label>영역별 세부 주제<select id="finePicker"></select></label>';
   by('finePicker').onchange=()=>{limit=20;draw()};
   by('scopeBody').insertAdjacentHTML('beforebegin','<details><summary>16영역과 58개 세부 주제 · 표본 검증</summary><p>이전 지도의 영역명은 당시 지도에서 가까운 논문들의 특징을 요약한 이름입니다. 개별 논문의 연구 대상과 다를 수 있습니다. 앞서 검토한 200편을 제외하고 본문이 있는 논문 40편을 무작위로 골라 AI가 제목과 도입부·후반부 일부를 대조했습니다. 배정 결과를 보기 전에 정한 허용 범위에 든 논문은 16영역 18편, 24주제 보완판 25편, 초기 24주제 21편입니다. 서로 다른 분류 체계에 대한 탐색적 비교이며 세부 주제의 정확도는 별도로 검증하지 않았습니다.</p></details>');
 }else if(fine){
   const terms=[...new Set([...all].map(i=>map.points[i][7]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
   by('fineSlot').innerHTML='<label>세부 주제어<select id="finePicker"><option value="">전체</option><option value="*">주제어가 있는 논문</option>'+terms.map(w=>'<option>'+esc(w)+'</option>').join('')+'</select></label>';
   by('finePicker').onchange=reset;
   by('scopeBody').insertAdjacentHTML('beforebegin','<details><summary>세부 주제어를 붙인 방법과 검증 결과</summary><p>학교별 2,450편 중 기존 24개 주제의 배정 256편을 제목과 본문의 반복 어휘로 보완했습니다. 주제어를 고를 때 이전 지도의 본문 주제 점수가 연결된 1,188편은 그 점수도 참고했습니다. 상위 주제와 별개로 1,514편에 작가·시대·장르·개념 등 세부어 하나를 표시합니다. 본문이 없으면 기존 분류와 제목을 이용합니다. 일반·잠정은 상위 주제에 대한 판정입니다.</p><p>본문이 있는 기존 일반·잠정 각 20편의 도입부와 후반부 일부를 AI로 대조했습니다. 상위 주제는 기존 28편, 보완 후 29편이 일치했습니다. 세부어가 있는 25편 중 22편은 사전에 정한 연구 대상이나 주제어와 일치했습니다. 전문가 평가나 전체 정확도는 아닙니다.</p></details>');
 }
 const plot=hybrid?topicMap({regions:map.regions,docs,points:map.points,labels,all,choose:k=>{topic=k;limit=20;draw()}}):null;
 const accepts=i=>{
   if(!hybrid)return true;
   const src=+by('basisPicker').value,p=map.points[i];
   if(src>=0&&src!==p[3])return false;
   if(fine){const v=by('finePicker').value;if(v==='*'?!p[7]:v&&v!==p[7])return false}
   switch(by('checkPicker').value){
     case 'prev':return docs[i][6]===24;
     case 'tentative':return tentative(p);
     case 'strong':return !tentative(p)&&p[0]!==24;
     default:return true;
   }
 };
 function draw(){
  if(area16){
   const picker=by('finePicker');
   if(picker.dataset.parent!==String(topic)){
    picker.dataset.parent=String(topic);
    picker.innerHTML='<option value="">세부 주제 전체</option>'+labels.map((label,k)=>{
     if(topic>=0&&topic!==k)return '';
     const terms=[...new Set([...all].filter(i=>map.points[i][0]===k).map(i=>map.points[i][7]))];
     return '<optgroup label="'+esc(label)+'">'+terms.map(w=>'<option>'+esc(w)+'</option>').join('')+'</optgroup>';
    }).join('');
   }
  }
  const src=groups.get(group.value)||all, teacher=prof&&adv.get(prof.value);
  const word=norm(query.value);
  const base=[...all].filter(i=>accepts(i)&&norm(docs[i][0]).includes(word));
  const local=base.filter(i=>src.has(i)&&(!teacher||teacher.has(i)));
  const result=local.filter(i=>topic<0||docs[i][4]===topic).sort((a,b)=>docs[b][2].localeCompare(docs[a][2]));
  const owner=line?prof.value:group.value;
  const full=teacher||src;
  const ranking=owner?getRanks(full,docs,labels):null;
  const top=ranking?.filter(x=>x.r).sort((a,b)=>a.r-b.r)||[];
  if(plot){
   const legend=by('topRanks');
   legend.hidden=!top.length;
   legend.innerHTML=top.length?'<strong>'+esc(name(owner))+' · 전체 '+f(full.size)+'편</strong>'+top.map(({k,r,n,tie})=>'<button data-rank="'+k+'" style="--tone:'+shades[r]+'">'+(tie?'공동 ':'')+r+'위 '+esc(labels[k])+' '+f(n)+'편</button>').join(''):'';
   legend.onclick=e=>{
    if(e.target.dataset.rank===undefined)return;
    query.value='';clearInputs();topic=+e.target.dataset.rank;limit=full.size;draw();
    by('scopeBody').querySelector('.scope-grid>div:last-child').scrollIntoView({block:'start'});
   };
  }
  if(plot)plot(result,topic,[group.value?name(group.value):(line?'전체 계보':'전체 대학'),teacher?name(prof.value):'',topic>=0?labels[topic]:''].filter(Boolean).join(' · '),ranking);
  const counts=new Map();
  local.forEach(i=>docs[i][5].forEach(t=>counts.set(t,(counts.get(t)||0)+1)));
  const series=labels.map((l,k)=>[l,k,sum(local,i=>docs[i][4]===k),sum(base,i=>docs[i][4]===k)]).sort((a,b)=>b[2]-a[2]);
  by('scopeBody').innerHTML=`<h3 aria-live="polite">${group.value?esc(name(group.value))+(line?' 계보':''):line?'전체 계보':'전체 대학'}${teacher?' · '+esc(name(prof.value))+' 지도':''} · ${f(local.length)}편</h3>
  ${local.length>0&&local.length<20?'<p class="scope-note">20편 미만입니다. 논문 한두 편에 따라 비율이 크게 달라질 수 있습니다.</p>':''}
  <p class="scope-note">제목에 자주 나오는 낱말과 편수 · ${[...counts].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([w,c])=>esc(w)+' '+c).join('　')||'해당 없음'}</p>
  <div class="scope-grid"><div><table><thead><tr><th>주제 · 대표 낱말</th><th>편수</th><th>비율</th><th>전체 비율</th></tr></thead><tbody>
  ${series.filter(r=>r[2]||topic===r[1]).map(([l,k,c,b])=>`<tr><th><button data-cat="${k}" style="${ranking?.[k].r?'border-left:5px solid '+shades[ranking[k].r]:''}" aria-pressed="${topic===k}">${esc(l)}</button></th><td>${f(c)}</td><td>${pct(c,local.length)}</td><td>${pct(b,base.length)}</td></tr>`).join('')}</tbody></table>
  <p class="scope-note">주제를 누르면 논문을 볼 수 있습니다. 전체 비율은 ${line?'모든 계보':'모든 대학'}의 ${word?'제목 검색 결과':'논문'} ${f(base.length)}편 기준입니다.</p></div>
  <div><h3>${topic<0?'논문 목록':esc(labels[topic])} · ${f(result.length)}편</h3>${topic>=0?'<button data-cat="-1">모든 주제 보기</button>':''}
  <ol>${result.slice(0,limit).map(i=>{const [title,u,y]=docs[i];return `<li>${esc(title)}<small>${esc(u)} · ${esc(y||'연도 미상')}${hybrid?' · '+evidence(map.points[i])+' · '+esc(labels[docs[i][4]]):''}</small></li>`}).join('')}</ol>
  ${!result.length?'조건에 맞는 논문이 없습니다.':result.length>limit?`<button id="scopeMore">더 보기 · ${f(result.length-limit)}편 남음</button>`:''}</div></div>`;
 }
 function reset(){topic=-1;limit=20;draw()}
 group.onchange=()=>{if(prof){const choices=new Map();for(const [i,p,roots] of links)if(!group.value||roots.includes(group.value))add(choices,p,i);prof.innerHTML='<option value="">모든 지도교수</option>'+opts(choices)}reset()};
 if(prof)prof.onchange=reset;
 function clearInputs(){if(fine)by("finePicker").value="";if(hybrid){by('basisPicker').value='-1';by('checkPicker').value='all'}}
 if(hybrid){by('basisPicker').onchange=reset;by('checkPicker').onchange=reset}
 query.oninput=reset;by('scopeReset').onclick=()=>{group.value='';query.value='';clearInputs();group.onchange()};
 by('scopeBody').onclick=e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='scopeMore'){limit+=20;draw();return}
 if(b.dataset.cat!==undefined){topic=topic===+b.dataset.cat?-1:+b.dataset.cat;limit=20;draw();if(innerWidth<850)by('scopeBody').querySelector('.scope-grid>div:last-child').scrollIntoView()}
 };
 draw();
}
const read=url=>fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.json()});
const hybrid=mode!=='pair'&&q.get('basis')!=='title';
const fine=hybrid&&q.get('basis')!=='base';
Promise.all([read('/site/data/school-scopes.json?v=1231a'),hybrid?read('/site/data/school-map.json?v=1231m'):null,area16&&hybrid?read('/site/data/school-areas16.json?v=1601'):fine?read('/site/data/school-fine.json?v=0103b'):null,area16&&hybrid?read('/site/data/school-atlas.json?v=unified3'):null]).then(([d,m,r,atlas])=>{
 if(area16&&hybrid&&r){m.labels=r.labels;r=r.rows;m.regions=atlas.regions;
  if(atlas.xy.length!==d.n)throw Error('좌표 자료 불일치');
  // The advisor-only row lacks an atlas coordinate. Mark its area centre separately.
  m.points.forEach((p,i)=>{[p[1],p[2]]=atlas.xy[i]||atlas.regions[r[i][0]][0]})}
 if(r){
  if(r.length!==(area16?d.docs.length:d.n))throw Error('분류 자료 불일치');
  r.forEach(([k,strong,term],i)=>{m.points[i][0]=k;m.points[i].push(strong,term)});
  m.fine=true;
 }
 render(d,m)
}).catch(e=>{box.textContent='자료를 불러오지 못했습니다. 새로고침해 주세요.';console.error(e)});
})();