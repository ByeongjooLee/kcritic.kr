(()=>{'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,label)=>{try{if(new URL(url).protocol!=='https:')return esc(label);}catch{return esc(label);}return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;};
let D,P,O,T,page=0;
const org=id=>O.get(id)?.name||'기관 확인 필요';
const evidence=urls=>(urls||[]).map((u,i)=>link(u,`출처 ${i+1}`)).join(' · ');
const temporal=a=>a.display_status||({current_reported:'현재 소속 · 제공 정보',at_publication_2026:'2026년 논문 기재 소속',associated_time_unspecified:'시점 미확인'}[a.temporal_status]||a.temporal_status);
let FA=null,facLimit=80;   // 2026-12-26: 연구자 정리 학맥 전체 교수 소속표(faculty-affiliations-public.json). 못 받으면 예전 웹 확인 교수 목록을 그대로 쓴다
function facultyAll(){const q=$('faculty-query').value.trim(),status=$('faculty-status').value,cat=new Map(FA.categories);
let list=FA.people.filter(p=>(!q||[p.name,p.dept||'',...p.aff.map(a=>a[0]+' '+a[1]),...(p.books||[])].join(' ').includes(q))&&(!status||p.aff.some(a=>a[2]===status)));list.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
$('faculty-count').textContent=`교수 ${list.length.toLocaleString()}명 · 소속 기록 전체 ${FA.people.length.toLocaleString()}명 (${FA.as_of} 정리)`;
$('faculty-results').innerHTML=list.length?list.slice(0,facLimit).map(p=>`<article class="an-card"><h3>${esc(p.name)}${p.death_year?' · '+p.death_year+'년 작고':''}</h3>${p.aff.map(([n,raw,c],i)=>`<p>${esc(n)}${i===0&&p.dept?' '+esc(p.dept):''}${raw&&raw!==n?` <small>(${esc(raw)})</small>`:''}<br><span class="an-tag">${esc(cat.get(c)||c)}</span></p>`).join('')}${p.src.length?'<p><small>'+evidence(p.src)+'</small></p>':''}${p.books&&p.books.length?'<p><small>저서: '+p.books.map(esc).join(' · ')+'</small></p>':''}${p.lineage?`<p><a href="/lineage.html?person=${encodeURIComponent(p.id)}">학맥에서 보기 →</a></p>`:''}</article>`).join('')+(list.length>facLimit?`<p><button type="button" class="an-more" data-more="1">더 보기 (${(list.length-facLimit).toLocaleString()}명 남음)</button></p>`:''):'<p>일치하는 소속 정보가 없습니다.</p>';}
function faculty(){if(FA)return facultyAll();const q=$('faculty-query').value.trim(),status=$('faculty-status').value,profiles=new Map(D.faculty_profiles.map(f=>[f.person_id,f]));let list=D.people.filter(p=>p.affiliations.length).filter(p=>{const f=profiles.get(p.id);return (!q||[p.name,...p.books,...p.affiliations.map(a=>org(a.institution_id))].join(' ').includes(q))&&(!status||(f?.status||'reported')===status);});
list.sort((a,b)=>a.name.localeCompare(b.name,'ko'));$('faculty-count').textContent=`소속 정보 ${list.length}명 · 이 중 웹 확인 대상은 전체 ${D.faculty_profiles.length}명`;
$('faculty-results').innerHTML=list.length?list.map(p=>`<article class="an-card"><h3>${esc(p.name)}${p.death_year?' · '+p.death_year+'년 작고':''}</h3>${p.affiliations.map(a=>`<p>${esc(org(a.institution_id))} ${esc(a.department)} ${esc(a.role)}<br><span class="an-tag">${esc(temporal(a))}</span>${a.end_date?'<br><small>재직 종료 '+esc(a.end_date)+'</small>':''}<br>${evidence(a.sources)}</p>`).join('')}${p.books.length?'<p><small>저서: '+p.books.map(esc).join(' · ')+'</small></p>':''}${p.thesis_ids.map(id=>{const t=T.get(id);return t?`<p><small>학위 대학: ${esc(org(t.institution_id))} · ${esc(t.year_raw)}</small><br>${link(t.riss_url,t.title)}</p>`:''}).join('')}</article>`).join(''):'<p>일치하는 소속 정보가 없습니다.</p>';}
function theses(){let q=$('thesis-query').value.trim(),s=$('school').value,list=D.theses.filter(t=>(!s||(s==='?'?!t.institution_id:t.institution_id===s))&&(!q||[t.title,t.title_raw,t.author,t.author_raw,t.advisor,t.advisor_raw,t.university_raw].join(' ').includes(q)));let pages=Math.max(1,Math.ceil(list.length/40));page=Math.max(0,Math.min(page,pages-1));$('thesis-count').textContent=`${list.length.toLocaleString()}건`;$('page-label').textContent=`${page+1} / ${pages}`;$('previous').disabled=page===0;$('next').disabled=page===pages-1;
$('thesis-results').innerHTML=list.slice(page*40,page*40+40).map(t=>`<tr><td>${esc(t.author||t.author_raw)}<br>${esc(t.year_raw)}</td><td>${link(t.riss_url,t.title)}</td><td>${esc(org(t.institution_id))}<small>원표기: ${esc(t.university_raw)}</small></td><td>${esc(t.advisor_status==='unconfirmed'?'미확인':(t.advisor||t.advisor_raw||'미확보'))}</td></tr>`).join('')||'<tr><td colspan="4">일치하는 논문이 없습니다.</td></tr>';}
let degreeRows=null, relLimit=40;
function relationships(){
 const q=$('relationship-query').value.trim(), type=$('relationship-type').value;
 const list=(degreeRows||D.relationships.map(r=>({type:r.type,a:P.get(r.source).name,b:P.get(r.target).name,t:T.get(r.thesis_id)?.title,basis:r.status==='library_confirmed'?'도서관 기록·연구자 확인':'',src:r.sources,u:r.institution_id?org(r.institution_id):''}))).filter(r=>(!type||type===r.type)&&(!q||[r.a,r.b,r.t,r.u,r.y].join(' ').includes(q)));
 $('relationship-count').textContent=list.length.toLocaleString()+'건';
 $('relationship-results').innerHTML=list.slice(0,relLimit).map(r=>{
  const mentor=r.type==='mentorship', master=r.type==='master';
  const label=mentor?'일반 사제관계 · 제공 정보':master?'석사 지도':'박사 지도';
  const advisor=r.id?'<a href="/lineage.html?person='+encodeURIComponent(r.id)+'">'+esc(r.a)+'</a>':esc(r.a);
  return '<tr><td>'+advisor+' → '+esc(r.b)+'</td><td>'+label+'<br>'+esc([r.u,r.y].filter(Boolean).join(' · '))+'<small>'+esc(r.basis)+' '+evidence(r.src)+'</small></td><td>'+(mentor?'특정 박사논문 지도 관계로 확정하지 않음':esc(r.t))+'</td></tr>';
 }).join('')||'<tr><td colspan="3">일치하는 관계가 없습니다.</td></tr>';
 $('relationship-more').hidden=list.length<=relLimit;
}
function showDegrees(g){
 if(!g.edges)return;
 const names=new Map(g.nodes.map(n=>[n.id,n.name]));
 const rows=D.relationships.filter(r=>r.type==='mentorship').map(r=>({type:r.type,a:P.get(r.source).name,b:P.get(r.target).name,basis:r.status==='library_confirmed'?'도서관 기록·연구자 확인':'',src:r.sources,u:r.institution_id?org(r.institution_id):''}));
 const confirmed=new Map(D.relationships.filter(r=>r.status==='library_confirmed').map(r=>[r.thesis_id,r]));
 const byThesis=new Map();
 for(const e of g.edges){
  if(!byThesis.has(e.thesis_id))byThesis.set(e.thesis_id,[]);
  byThesis.get(e.thesis_id).push(e);
 }
 const records=new Map(D.theses.map(t=>[t.id,t]));
 const schools=new Map(D.institutions.map(o=>[o.name,o.id]));
 for(const [id,edges] of byThesis){
  const e=edges[0], advisor=[...new Set(edges.map(x=>names.get(x.source)))].join(', ');
  if(records.has(id)){
   const t=records.get(id);
   t.advisor=advisor;
   if(t.advisor_status==='unconfirmed')t.advisor_status='genealogy_library';
  }else{
   if(!schools.has(e.university)){
    const oid='degree:'+e.university;
    schools.set(e.university,oid);O.set(oid,{id:oid,name:e.university});
   }
   D.theses.push({id,title:e.title,author:names.get(e.target),advisor,year_raw:e.year==='None'?'미상':e.year,institution_id:schools.get(e.university),university_raw:e.university_raw||e.university,riss_url:e.degree_record?.url||e.urls?.[0]});
  }
 }
 const totals=new Map();
 for(const t of D.theses)if(t.institution_id)totals.set(t.institution_id,(totals.get(t.institution_id)||0)+1);
 const school=$('school'), before=school.value;
 school.innerHTML='<option value="">전체</option><option value="?">기관 확인 필요</option>'+[...totals.keys()].sort((a,b)=>org(a).localeCompare(org(b),'ko')).map(id=>'<option value="'+esc(id)+'">'+esc(org(id))+' ('+totals.get(id)+')</option>').join('');
 school.value=before;
 $('stats').children[0].querySelector('strong').textContent=D.theses.length.toLocaleString();
 $('stats').children[1].querySelector('strong').textContent=totals.size;
 theses();
 const doc=g.edges.map(e=>({type:'doctoral_supervision',a:names.get(e.source),b:names.get(e.target),id:e.source,t:e.title,u:e.university,y:e.year==='None'?'':e.year,src:e.degree_record?[e.degree_record.url]:(e.urls||[]).slice(0,2),basis:confirmed.has(e.thesis_id)?'서울대 도서관 기록·연구자 확인':e.degree_record?.basis||e.basis}));
 const masters=(g.master_theses||[]).map(m=>({type:'master',a:m.advisor,b:m.author,t:m.title,u:m.university,y:m.year,basis:m.basis,src:[m.url]}));
 degreeRows=rows.concat(doc,masters);
 $('load-status').textContent=g.as_of+' 학맥 기준 · 박사 지도 '+doc.length.toLocaleString()+'건 · 석사 지도 '+masters.length+'건';
 $('stats').lastElementChild.innerHTML='학맥 박사 지도<strong>'+doc.length.toLocaleString()+'</strong>';
 const params=new URLSearchParams(location.search);
 if(params.has('relation'))$('relationship-query').value=params.get('relation');
 if(params.get('degree')==='master')$('relationship-type').value='master';
 relationships();
}
fetch('/site/data/academic-network-public.json').then(r=>{if(!r.ok)throw Error('HTTP');return r.json();}).then(d=>{D=d;P=new Map(d.people.map(p=>[p.id,p]));O=new Map(d.institutions.map(o=>[o.id,o]));T=new Map([...d.theses,...d.reference_theses].map(t=>[t.id,t]));$('load-status').textContent=`${d.updated_at} 정리 · 학맥 보완 서지 ${d.reference_theses.length}건 별도 수록`;
$('stats').innerHTML=[['학위논문 레코드',d.theses.length],['학위 수여 기관',d.summary.normalized_degree_institutions],['웹 확인 교수',d.faculty_profiles.length],['기존 검증 박사 지도',d.summary.prior_verified_supervision_edges]].map(([k,v])=>`<div>${k}<strong>${v.toLocaleString()}</strong></div>`).join('');
for(const o of d.institutions.filter(o=>o.thesis_count)){$('school').insertAdjacentHTML('beforeend',`<option value="${esc(o.id)}">${esc(o.name)} (${o.thesis_count})</option>`);}
$('mentorships').innerHTML=d.relationships.filter(r=>r.type==='mentorship').map(r=>`<article class="an-card"><h3>${esc(P.get(r.source).name)} → ${esc(P.get(r.target).name)}</h3><span class="an-tag">일반 사제관계 · 제공 정보</span>${r.institution_id?`<p>${esc(org(r.institution_id))} 사제관계</p>`:''}</article>`).join('');
$('faculty-query').value=new URLSearchParams(location.search).get('name')||'';$('faculty-query').oninput=$('faculty-status').onchange=faculty;$('school').onchange=$('thesis-query').oninput=()=>{page=0;theses();};$('previous').onclick=()=>{page--;theses();};$('next').onclick=()=>{page++;theses();};$('relationship-query').oninput=$('relationship-type').onchange=()=>{relLimit=40;relationships();};faculty();theses();relationships();
$('relationship-more').onclick=()=>{relLimit+=40;relationships();};
fetch('/site/data/faculty-affiliations-public.json').then(r=>r.ok?r.json():null).then(f=>{if(!f||!Array.isArray(f.people)||!Array.isArray(f.categories))return;FA=f;
 $('faculty-status').innerHTML='<option value="">전체</option>'+f.categories.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('');
 $('faculty-results').onclick=e=>{if(e.target&&e.target.dataset&&e.target.dataset.more){facLimit+=80;faculty();}};
 $('faculty-query').oninput=$('faculty-status').onchange=()=>{facLimit=80;faculty();};
 const st=$('stats').children&&$('stats').children[2];if(st)st.innerHTML='소속 확인 교수<strong>'+f.people.length.toLocaleString()+'</strong>';faculty();}).catch(()=>{});
fetch('/site/data/genealogy-library.json').then(r=>r.json()).then(showDegrees).catch(()=>{$('load-status').textContent='학맥 자료를 불러오지 못해 기존 검증 목록만 표시합니다. 새로고침해 주세요.';});
}).catch(()=>{$('load-status').textContent='자료를 불러오지 못했습니다. 새로고침해 주세요.';});
})();
