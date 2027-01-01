(()=>{
const $=id=>document.getElementById(id),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
async function boot([o,a,z,m]){
const docs=o.docs.slice(0,o.n),ids=docs.map((_,i)=>i),names=o.names,ad=ids.map(()=>[]),groups=new Map(),roots=new Map();
for(const [i,p,r] of o.links)if(i<o.n){ad[i].push(p);roots.set(p,r[0])}
for(const i of ids){const u=docs[i][1];if(!groups.has(u))groups.set(u,[]);groups.get(u).push(i)}
const schools=[...groups].sort((a,b)=>b[1].length-a[1].length),people=a.nodes.map(([id,x,y,orig])=>({id,x,y,orig,rows:ids.filter(i=>ad[i].includes(id))})).sort((a,b)=>b.rows.length-a.rows.length);
const tags=i=>a.topics[i].filter(j=>j<24),sub=[...new Set(ids.map(i=>z.rows[i][2]))],source=i=>['본문','초록','제목'][m.points[i][3]];
const school=i=>docs[i][1],who=i=>ad[i].map(p=>names[p]).join(' · ')||'미확인',title=i=>docs[i][0]+' · '+school(i)+' '+docs[i][2]+' · 지도교수 '+who(i);
function opts(id,label,rows){$(id).add(new Option(label,''));for(const [k,v] of rows)$(id).add(new Option(v,k))}
opts('uni','전체 대학',schools.map(([u,v])=>[u,u+' ('+v.length+')']));
function refreshAdvisors(){
 const u=$('uni').value,select=$('prof'),prev=select.value;
 const choices=people.map(p=>[p.id,p.rows.filter(i=>!u||school(i)===u).length])
  .filter(([,n])=>n>0).map(([id,n])=>[id,names[id]+' ('+n+')'])
  .sort((a,b)=>a[1].localeCompare(b[1],'ko'));
 select.replaceChildren();
 opts('prof',!u?'모든 지도교수':choices.length?u+' 지도교수 전체 ('+choices.length+'명)':'확인된 지도교수 없음',choices);
 if(choices.some(([id])=>id===prev))select.value=prev;
 select.disabled=!choices.length;
 const known=(groups.get(u)||[]).filter(i=>ad[i].length).length;
 $('advisorNote').textContent=u?u+' 학위논문 '+groups.get(u).length+'편 중 지도교수 확인 '+known+'편 · 미확인 '+(groups.get(u).length-known)+'편. 교수별 편수는 해당 대학의 지도 기록만 집계합니다.':'';
 $('advisorNote').hidden=!u;
}
refreshAdvisors();
opts('area','16개 영역 전체',z.labels.map((s,i)=>[i,s]));
opts('topic','대표·관련 주제 전체',m.labels.slice(0,24).map((s,i)=>[i,s]));
$('stats').textContent=groups.size+'개 대학 · 박사논문 2,450편 · 지도교수 '+people.length+'명 · 지도 관계 '+ad.flat().length.toLocaleString()+'건';
function papers(rows){return '<ol>'+rows.map(i=>'<li>'+esc(docs[i][0])+'<small>'+esc(school(i)+' '+docs[i][2]+' · 지도교수 '+who(i)+' · '+source(i))+'</small><small>'+esc(z.labels[z.rows[i][0]]+' / '+z.rows[i][2])+'<br>'+esc(a.topics[i].map((j,t)=>(t?'관련 ':'대표 ')+m.labels[j]).join(' / '))+'</small></li>').join('')+'</ol>'}
const canvas=$('net'),c=canvas.getContext('2d'),palette=['#2a78d6','#eb6834','#1baf7a','#eda100','#e87ba4','#008300','#6250d6'],
legacyRoots=["professor:library:서울대학교:정한모", "person:roster614:0073", "professor:library:서울대학교:전광용", "professor:library:충남대학교:최원규", "person:roster614:0263", "professor:library:경희대학교:박이도", "person:roster614:0196"],
color=id=>palette[legacyRoots.indexOf(roots.get(id))]||'#9aa6b8';
$('rootKey').innerHTML=legacyRoots.map((id,i)=>[...roots.values()].includes(id)?'<span><i style="background:'+palette[i]+'"></i>'+esc(names[id])+'</span>':'').join('')+'<span><i style="background:#9aa6b8"></i>기타·미확인</span>';
let rows=[],hits=[],ranks=[];
const rankColors=['#85919c','#c54317','#1858b9','#007763'];
const font=getComputedStyle($('atlas')).fontFamily;
function rankSchool(u){
 const base=groups.get(u)||[], counts=z.labels.map((_,k)=>base.filter(i=>z.rows[i][0]===k).length);
 ranks=counts.map(n=>n?1+counts.filter(x=>x>n).length:0).map(r=>r>3?0:r);
 const order=counts.map((n,k)=>({n,k,r:ranks[k]})).filter(v=>v.r).sort((a,b)=>a.r-b.r);
 $('rank').innerHTML=u?'<strong>'+esc(u)+' · 전체 '+base.length+'편</strong>'+order.map(({n,k,r})=>'<button data-k="'+k+'" style="--tone:'+rankColors[r]+'">'+(counts.filter(v=>v===n).length>1?'공동 ':'')+r+'위 '+esc(z.labels[k])+' '+n+'편</button>').join(''):'';
 $('rank').onclick=e=>{const k=e.target.dataset.k;if(k!=null)detail(u+' · '+z.labels[k],counts[k]+'편 / '+base.length+'편',base.filter(i=>z.rows[i][0]===+k))};
 document.querySelectorAll('[data-school]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.school===u)));
}

function draw(){
 const scale=+$('zoom').value,w=Math.round(Math.max(670,Math.min(1190,$('pane').clientWidth-3))*scale),h=Math.round(w*.71),dpr=Math.min(2,devicePixelRatio,4800/w);
 canvas.width=w*dpr;canvas.height=h*dpr;canvas.style.width=w+'px';canvas.style.height=h+'px';c.scale(dpr,dpr);
 $('pane').classList.toggle('enlarged',scale>1);const uni=$('uni').value;const xy=([x,y])=>[w*.5+h*(x-500)*.00088,h*(.06+y*.00088)],pts=a.xy.map(xy),selected=new Set(rows),focus=rows.length!==ids.length;
 const circle=([x,y],r,fill,stroke)=>{c.beginPath();c.arc(x,y,r,0,7);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}};
 c.lineWidth=1;c.setLineDash([5,4]);
 for(const [k,[center,hull]]of a.regions.entries()){const tone=rankColors[ranks[k]];c.beginPath();hull.forEach((v,j)=>c[j?'lineTo':'moveTo'](...xy(v)));c.closePath();c.fillStyle=ranks[k]?tone+'18':'rgba(42,120,214,.035)';c.fill();c.strokeStyle=ranks[k]?tone:'rgba(93,107,128,.45)';c.stroke()}
 c.setLineDash([]);hits=[];
 const nodes=people.map(p=>({...p,at:xy([p.x,p.y]),kids:p.rows.filter(i=>selected.has(i))})).filter(p=>p.kids.length&&(!$('prof').value||p.id===$('prof').value));
 if($('lines').checked){c.lineWidth=focus?1.2:.9;c.strokeStyle=focus?'#889bb898':'#d3d9e26b';c.beginPath();for(const p of nodes)for(const i of p.kids){c.moveTo(...p.at);c.lineTo(...pts[i])}c.stroke()}
 c.lineWidth=1;
 if(focus)for(const i of ids)circle(pts[i],1.1,'#dbe3ea');
 for(const i of rows){
  const rank=ranks[z.rows[i][0]];
  circle(pts[i],(uni?(rank?3.9:2.35):focus?3.2:1.65)*Math.sqrt(scale),uni?rankColors[rank]:color(ad[i][0]),uni?null:'#fcfcfb');
  hits.push([pts[i],i]);
 }
 if($('faculty').checked||$('lines').checked)for(const p of nodes){circle(p.at,Math.min(7,1.6+Math.sqrt(p.kids.length)*.74)*Math.sqrt(scale),p.orig?color(p.id):'#fff',p.orig?'#fcfcfb':'#9aa6b8');hits.push([p.at,p])}
 c.textAlign='center';c.textBaseline='middle';const used=[];
 function label(s,x,y,font,ink,force=false){
  c.font=(force?'bold ':'')+font+'px '+getComputedStyle(canvas).fontFamily;const width=c.measureText(s).width+5;
  if(!force&&used.some(([a,b,l,h])=>Math.abs(x-a)<(width+l)/2&&Math.abs(y-b)<(font+h)/2+2))return;
  used.push([x,y,width,font]);c.lineWidth=3;c.strokeStyle='#fcfcfb';c.lineJoin='round';c.strokeText(s,x,y);c.lineWidth=1;c.fillStyle=ink;c.fillText(s,x,y);return true;
 }
 if($('labels').checked)a.regions.forEach(([v],k)=>{
  const n=rows.filter(i=>z.rows[i][0]===k).length;if(!n)return;
  const [x,y]=xy(v),sz=Math.min(22,15*Math.sqrt(scale)),rank=ranks[k];
  const parts=z.labels[k].split('·');
  function ink(text,dy,size,weight,tone){
   c.font=weight+' '+size+'px '+font;c.strokeStyle='#fcfcfb';c.lineWidth=4;c.lineJoin='round';
   c.strokeText(text,x,y+dy);c.fillStyle=tone;c.fillText(text,x,y+dy);
   used.push([x,y+dy,c.measureText(text).width+6,size]);
  }
  parts.forEach((part,i)=>ink(part+(i===0?'·':''),(i-1)*sz,sz,700,rank?rankColors[rank]:'#0f1115'));
  ink((rank?rank+'위 · ':'')+n+'편',sz*.98,11*Math.sqrt(scale),rank?700:400,rank?rankColors[rank]:'#5b6270');c.lineWidth=1;
 });
 if($('faculty').checked)for(const p of nodes.slice(0,Math.floor(scale*scale*65)))if(label(names[p.id],p.at[0]+16,p.at[1]-6,Math.min(16,10+scale),'#0f1115'))hits.push([[p.at[0]+16,p.at[1]-6],p]);
}

function pick(e){
 const b=canvas.getBoundingClientRect();let delta=11,hit=null;
 for(const [[x,y],v]of hits){const d=Math.hypot(x-e.clientX+b.left,y-e.clientY+b.top);if(d<=delta){delta=d;hit=v}}
 if(hit!=null)$('info').textContent=typeof hit==='number'?title(hit):names[hit.id]+' · 선택 범위 '+hit.kids.length+'편 · '+(hit.orig?'이전 연구 좌표':'지도논문 평균 위치');
 return hit;
}
canvas.onpointermove=pick;
function detail(heading,desc,items){$('contents').innerHTML='<h3>'+esc(heading)+'</h3><p>'+esc(desc)+'</p>'+papers(items);$('detail').showModal();$('detail').scrollTop=0}
canvas.onclick=e=>{const v=pick(e);if(v==null)return;if(typeof v==='number')detail('박사학위논문',title(v),[v]);else detail(names[v.id]+' 지도논문',v.kids.length+'편',v.kids)};
$('close').onclick=()=>$('detail').close();
function filter(){
 $('rootKey').hidden=!!$('uni').value;const u=$('uni').value,p=$('prof').value,k=$('area').value,t=$('topic').value;
 rankSchool(u);rows=ids.filter(i=>(!u||school(i)===u)&&(!p||ad[i].includes(p))&&(!k||z.rows[i][0]===+k)&&(!t||tags(i).includes(+t)));
 $('count').textContent='선택 '+rows.length.toLocaleString()+'편';
 $('info').textContent=rows.length?'휠로 확대·축소하고 점을 선택해 논문과 지도교수를 확인하세요.':'선택 조건에 맞는 논문이 없습니다.';
 $('listTitle').textContent='선택 논문 목록 · '+rows.length.toLocaleString()+'편';
 $('papers').innerHTML=$('list').open?papers(rows):'';draw();
}
$('list').ontoggle=()=>$('papers').innerHTML=$('list').open?papers(rows):'';
for(const id of ['uni','prof','area','topic'])$(id).onchange=filter;
for(const id of ['faculty','lines','labels'])$(id).onchange=draw;
$('uni').onchange=()=>{refreshAdvisors();$('faculty').checked=true;$('lines').checked=!$('uni').value||!!$('prof').value;filter()};
bindSchoolZoom(canvas,$('pane'),$('zoom'),draw);
$('prof').onchange=()=>{$('faculty').checked=true;$('lines').checked=!$('uni').value||!!$('prof').value;filter()};
$('clear').onclick=()=>{$('faculty').checked=$('lines').checked=true;$('labels').checked=true;for(const id of ['uni','prof','area','topic','zoom'])$(id).selectedIndex=0;refreshAdvisors();filter()};
new ResizeObserver(draw).observe($('pane'));
const seq=["#fff4e8", "#ffe6cb", "#ffd6ad", "#ffc18a", "#ffad6b", "#ff954b", "#f57a29", "#e8590c", "#cb4907", "#b94006", "#a13605", "#882e07", "#702506"];
function hidePanel(){
 const old=$('heat').querySelector('[aria-pressed=true][data-cell]');
 if(old)old.removeAttribute('aria-pressed');
 $('distPanel').hidden=true;$('distGrid').classList.remove('split');
 $('distList').replaceChildren();return old;
}
$('distClose').onclick=()=>hidePanel()?.focus();
function showPanel(button,title,desc,items){
 $('heat').querySelector('[aria-pressed=true][data-cell]')?.removeAttribute('aria-pressed');
 button.setAttribute('aria-pressed','true');$('distGrid').classList.add('split');
 $('distTitle').textContent=title;$('distMeta').textContent=desc;
 $('distList').innerHTML=papers(items);$('distPanel').hidden=false;$('distPanel').scrollTop=0;
 const panel=$('heat'),cell=button.getBoundingClientRect(),box=panel.getBoundingClientRect();
 const left=box.left+panel.querySelector('th').offsetWidth+5;
 if(cell.right>box.right-5)panel.scrollLeft+=cell.right-box.right+8;
 else if(cell.left<left)panel.scrollLeft-=left-cell.left;
 if(matchMedia('(max-width: 860px)').matches)$('distPanel').scrollIntoView({block:'nearest'});
 else if(box.top<0)$('distGrid').scrollIntoView({block:'start'});
}
function heat(){
 hidePanel();
 const mode=+$('basis').value,size=+$('size').value,labels=mode===16?z.labels:mode===24?m.labels.slice(0,24):sub;
 const list=schools.filter(([,v])=>!size||(size===20?v.length>=20:v.length<20));
 const cat=ids.map(i=>mode===16?[z.rows[i][0]]:mode===24?tags(i):[sub.indexOf(z.rows[i][2])]);
 const totals=labels.map((_,k)=>cat.filter(v=>v.includes(k)).length);
 $('hint').textContent=list.length+'개 대학 · 지도 선택과 독립적으로 학교별 비율을 전체 2,450편의 해당 비율로 나눴습니다. 1배 초과부터 주황색이 짙어집니다. 학교 이름을 누르면 지도에 상위 영역을 표시합니다. 숫자를 누르면 해당 논문과 지도교수 목록이 표 옆이나 아래에 나타납니다. '+(mode===24?'복수 주제는 각 주제에서 한 번씩 집계합니다. ':'')+'표본이 작은 대학은 한 편에도 배율이 크게 달라집니다.';
 const cells=[];
 $('heat').innerHTML='<table class="sc-heat sc-sch"><thead><tr><th>학위 대학</th>'+labels.map(l=>'<th>'+esc(l).split(/ *· */).join('<br>')+'</th>').join('')+'</tr></thead><tbody>'+list.map(([u,v])=>'<tr><th class="atlas-school" scope="row"><button data-school="'+esc(u)+'">'+esc(u)+' ('+v.length+')</button></th>'+labels.map((l,k)=>{
  const papers=v.filter(i=>cat[i].includes(k)),n=papers.length;if(!n)return '<td>–</td>';
  const ratio=n/v.length*o.n/totals[k],c=Math.max(0,Math.min(12,Math.round((ratio-1)*6)));
  const text=n+' / '+v.length+'편 · 전체 '+totals[k]+' / '+o.n+'편 · '+ratio.toFixed(1)+'배',id=cells.push([u+' · '+l,text,papers])-1;
  return '<td style="background:'+(ratio>1?seq[c]:'white')+';color:'+(c>=8?'white':'#0f1115')+'"><button data-cell="'+id+'" title="'+text+'" aria-label="'+esc(u+' '+l+' '+text)+'">'+($('unit').selectedIndex?n:ratio.toFixed(1))+'</button></td>'
 }).join('')+'</tr>').join('')+'</tbody></table>';
 rankSchool($('uni').value);
 $('heat').onclick=e=>{const u=e.target.dataset.school;if(u){$('clear').click();$('uni').value=u;$('uni').onchange();$('rank').scrollIntoView({block:'start'});return}const id=e.target.dataset.cell;if(id!=null)showPanel(e.target,...cells[id])};
}
for(const id of ['size','basis','unit'])$(id).onchange=heat;
filter();heat()
}
const run=window.atlasData?Promise.resolve(window.atlasData):Promise.all(['scopes','atlas','areas16','map'].map(s=>fetch('/site/data/school-'+s+'.json?v=style2').then(r=>r.json())));
run.then(boot).catch(e=>{$('stats').textContent='자료를 불러오지 못했습니다.';console.error(e)});
})();
