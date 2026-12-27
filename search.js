/* Public metadata only. Each source renders independently; stale searches cannot replace newer results. */
shell("search");
const ui = id => document.getElementById(id);
let generation = 0, corpus;
const make = (tag, text) => { const e=document.createElement(tag); e.textContent=text; return e; };
async function getJson(url, options={}) {
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(45000)});
 if(!r.ok) throw new Error("검색 서버 응답 오류"); return r.json();
}
async function criticismData(){
 if(!corpus) corpus=Promise.all(["essays","people"].map(n=>getJson(`/site/data/v2/${n}.json`))).then(([essays,people])=>({essays,people,P:new Map(people.map(p=>[p.id,p]))})).catch(e=>{corpus=null;throw e;});
 return corpus;
}
// rec: [갈래("e" 현장비평 글 | "t" 박사논문), id] 이면 줄 아래에 「함께 읽을 글·논문」 펼침을 단다(kc-recommend.js, 누를 때만 작은 묶음 하나를 받는다).
// why: 왜 찾혔는지 한 줄(학술지 논문 칸)
// tags: 그 글에 태깅된 인물·개념어(현장비평 칸) — [[이름표, 종류(writer|theorist|concept), [[글자, 주소, 질문에 맞았는가]…], 더 있는 수]…]
// ai: AI 기반 검색이 붙인 추천 이유(스위치를 켰을 때만)
function card(list,title,meta,url,external=false,rec=null,why="",tags=null,ai=""){
 const li=make("li",""),h=make("h3",""),a=make("a",title),p=make("p",meta);p.className="meta";
 if(url){a.href=url;if(external){a.target="_blank";a.rel="noopener noreferrer";}h.append(a);}else h.textContent=title;
 li.append(h,p);
 if(why){const w=make("span",why);w.className="why";li.append(w);}
 if(ai){const w=make("p",ai),b=make("b","AI 추천 이유");w.className="ai-why";w.prepend(b);li.append(w);}
 if(tags){const box=make("div","");box.className="tagged";
  for(const [label,kind,items,more] of tags){if(!items.length)continue;
   const row=make("p",""),lb=make("span",label);row.className=`tg t-${kind}`;lb.className="lb";row.append(lb);
   for(const [text,to,hit] of items){const t=make("a",text);t.href=to;if(hit)t.className="hl";row.append(t);}
   if(more>0)row.append(make("small",`외 ${more}`));
   box.append(row);}
  if(box.childElementCount)li.append(box);}
 if(rec&&rec[1]&&globalThis.KcRecommend){
  const d=make("details",""),sum=make("summary","함께 읽을 글·논문"),box=make("div","");d.className="rec";box.className="rec-body";d.append(sum,box);
  d.addEventListener("toggle",()=>{if(!d.open||d.dataset.done)return;d.dataset.done="1";box.textContent="불러오고 있습니다…";
   KcRecommend.render(rec[0],rec[1],box).then(ok=>{if(!ok)box.textContent="이 항목에는 함께 읽을 목록이 아직 없습니다.";});});
  li.append(d);
 }
 list.append(li);
}
const KCI_URL="https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=";
// 더 보기(2026-12-06, 연구자 「검색 갯수를 늘릴 수 있는 기능」): 칸마다 처음 몇 편만 그리고, 단추를 누를 때마다 STEP 편씩 더 그린다.
// 받아 둔 것(rows)이 모자라고 next 가 있으면 서버에서 더 받는다 — next(st) 는 st.rows 에 덧붙이고, 더 받을 것이 남았으면 st.next 를 다시 건다.
const STEP=20,KCI_API=2;
function pager(type,id,draw,say){
 const btn=ui(`${type}-next`),list=ui(`${type}-results`),st={rows:[],shown:0,next:null,total:null};
 // st.total(서버가 알려 준 전체 편수)이 있으면 남은 편수를 그것으로 센다
 const paint=()=>{const have=st.rows.length-st.shown,left=st.total!=null?Math.max(have,st.total-st.shown):have;btn.hidden=!(have>0||st.next);btn.disabled=false;
  btn.textContent=left>0?`더 보기 · 남은 ${left.toLocaleString()}편${st.total==null&&st.next?" 이상":""}`:"더 보기";say(st);};
 st.show=n=>{for(const r of st.rows.slice(st.shown,st.shown+n))draw(list,r);st.shown=Math.min(st.rows.length,st.shown+n);paint();};
 // 줄 순서를 바꿔 지금까지 보인 만큼 다시 그린다(AI 기반 검색이 앞쪽을 다시 줄 세울 때)
 st.reorder=rows=>{const n=st.shown;st.rows=rows;st.shown=0;list.replaceChildren();st.show(n);};
 btn.onclick=async()=>{
  if(id!==generation||btn.disabled)return;
  for(let tries=0;st.rows.length-st.shown<STEP&&st.next&&tries<4;tries++){
   const f=st.next;st.next=null;btn.disabled=true;btn.textContent="불러오고 있습니다…";
   try{await f(st);}catch{if(id===generation){st.next=f;btn.disabled=false;btn.textContent="더 불러오지 못했습니다 · 다시 누르기";}return;}
   if(id!==generation)return;}
  st.show(STEP);};
 return st;
}
async function run(event){
 event?.preventDefault();const q=ui("unified-query").value.trim();if(!q||q.length>160)return;
 const id=++generation;history.replaceState(null,"",`?q=${encodeURIComponent(q)}`);
 ui("criticism-more").href=`/explore.html?p=find&q=${encodeURIComponent(q)}`;
 ui("common-references").hidden=!/김\s*기\s*림|金起林|金基林/.test(q);
 ui("references-results").replaceChildren();ui("references-status").textContent="참고문헌 인용 빈도를 불러오고 있습니다…";
 ui("trend").hidden=true;ui("trend").replaceChildren();
 ui("ai-status").hidden=true;ui("ai-status").textContent="";ui("ai-answer").hidden=true;ui("ai-answer").replaceChildren();
 // AI 기반 검색(2026-12-12): 스위치가 켜져 있을 때만 쓴다. 칸마다 제 목록(pg)·후보 서지 만드는 법(cand)·이유 붙이는 법(mark)·보강 검색(extra)을 여기 올려 두고,
 // 세 칸이 다 그려진 뒤 aiFlow 가 앞쪽을 다시 줄 세운다. 꺼져 있으면 cols 는 쓰이지 않고 note 도 비어 있어 화면이 예전과 같다.
 const ai=aiOn(),cols={},aiNote=k=>cols[k]&&cols[k].note||"";
 for(const type of ["criticism","research","kci"]){ui(`${type}-results`).replaceChildren();ui(`${type}-status`).textContent="찾고 있습니다…";ui(`${type}-next`).hidden=true;}
 // 이름뿐인 질문(2026-12-06, 연구자 보고 「김규동」): 이름의 「뜻」은 글자 생김새라 뜻 검색이 비슷한 이름(김성동·김유동)을 끌어온다.
 // 그래서 세 칸 모두 이름이 실제로 확인된 것만 남긴다. 이름인지는 /api/kci 가 판정한다(저자 이름 + 현장비평 인물 이름 색인) — 못 받으면 현장비평 엔진이 알아본 인물 이름으로.
 // KCI_API: 응답 꼴이 바뀌면 올린다 — 브라우저가 예전에 받아 둔 응답(이름 판정이 없던 때의 것)을 다시 쓰지 않게 주소에 넣는다(2026-12-06, 배포 뒤 「김규동」에 연구 동향이 안 뜬 까닭)
 // 띄어 쓴 이름(「발터 벤야민」)은 학술지·박사논문 칸에서 그 인물의 성(「벤야민」)으로 찾는다(2026-12-06). 온이름의 두 낱말을 따로 이름으로 읽으면
 // 「발터」까지 든 글만 남아 박사논문 칸이 비고, 학술지 칸에는 다른 「미셸」의 논문이 섞인다. 성은 연구 동향 묶음(al)이 알려 준다 — 근거가 있어 성으로 세는 인물만 갖고 있다.
 let qn=q;
 if(globalThis.KcTrend&&/^[가-힣A-Za-z.·-]+(?: [가-힣A-Za-z.·-]+){1,3}$/.test(q)){
  const who=await KcTrend.load(q).catch(()=>null);if(id!==generation)return;
  if(who&&who.t!=="c"&&who.al&&KcTrend.key(q)===KcTrend.key(who.name))qn=who.al;}
 const jong=(qn.charCodeAt(qn.length-1)-0xAC00)%28;   // 받침이 없거나 ㄹ이면 「로」, 아니면 「으로」
 const via=qn!==q?` · 「${qn}」${jong===0||jong===8?"로":"으로"} 찾음`:"";
 const kciP=getJson(`/api/kci?v=${KCI_API}&q=${encodeURIComponent(qn)}`);
 const namesP=kciP.then(d=>Array.isArray(d&&d.names)?d.names.filter(x=>typeof x==="string"&&x):[],()=>[]);
 const quoted=ws=>ws.map(w=>`「${w}」`).join("·");
 // 연구 동향 띠(시안, 2026-12-06): 질문이 한 사람의 이름뿐이면 그 인물의 연도별 편수·키워드·함께 다뤄진 인물을 세 칸 위에 보인다(kc-trend.js, 묶음이 없으면 아무것도 안 보인다)
 // 묶음은 인물(띄어 쓴 외국 이름 포함)과 주제어에 있다. 먼저 질문 그대로 찾고(서버 응답을 기다리지 않는다), 없으면 서버가 조사를 떼고 알아본 이름(「김수영의」→ 김수영)으로 한 번 더 찾는다
 if(globalThis.KcTrend)(async()=>{const stale=()=>id!==generation;if(await KcTrend.render(q,ui("trend"),stale))return;const ns=await namesP,alt=ns.join(" ");if(ns.length&&KcTrend.key(alt)!==KcTrend.key(q))await KcTrend.render(alt,ui("trend"),stale);})().catch(()=>{});
 // 현장비평 = 인코딩한 비평글(뜻 검색 FIND) + 『창작과비평』(표제·키워드·필자·요지 낱말 검색, kc.js cbSearch) 을 한 목록으로 (2026-11-10).
 // 두 방식의 점수는 비교할 수 없으므로 각자의 순위를 번갈아 놓는다. 줄마다 지면을 적는다.
 const field=(async()=>{
  const [enc,cb,nm]=await Promise.allSettled([
   criticismData().then(D=>FIND.find(q,D,200,async(query,words)=>getJson(`/api/find?q=${encodeURIComponent(query)}&w=${encodeURIComponent(words.join(","))}`)).then(result=>({D,result}))),
   getJson("/site/data/v2/cb_search.json").then(rows=>cbSearch(q,rows,100,true)),namesP]);
  if(id!==generation)return;
  if(enc.status==="rejected"&&cb.status==="rejected")throw enc.reason;
  const a=[],b=[];
  // 이름뿐인 질문인가: /api/kci 의 판정, 없으면 엔진이 질문에서 알아본 인물 이름이 질문의 전부일 때
  let names=nm.status==="fulfilled"?nm.value:[];
  if(!names.length&&enc.status==="fulfilled"){const R=enc.value.result,pn=(R.persons||[]).map(p=>p.name);if(pn.length&&R.words.length&&R.words.every(w=>pn.includes(w)))names=pn;}
  // 왜 찾혔는지: 뜻이 비슷하다는 것(주제 유사·관련 어휘)은 근거로 치지 않는다
  const grounds=r=>(r.why||[]).filter(w=>!/^(?:주제 유사|관련 어휘)/.test(w));
  // 이름뿐인 질문에서는 그 이름에 대한 근거만 친다: 낱말로 떨어져 있어야 하고(「이상」≠「형이상학」·「이상수」), 개념어 속 글자 일치는 치지 않는다
  const wordIn=(text,w)=>new RegExp(`(?:^|[^가-힣A-Za-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}(?:의|은|는|이|가|을|를|과|와|에|도|만|론|에게|에서|으로|로)?(?![가-힣A-Za-z0-9])`).test(String(text||""));
  const nameGrounds=(r,e)=>grounds(r).filter(x=>names.some(n=>x.includes(n))&&!x.startsWith("개념어에 ")&&(!x.startsWith("제목에 ")||names.some(n=>wordIn(e.title,n))));
  // 글마다 태깅한 것을 함께 보인다(2026-12-06 연구자 「비평은 인물이나 개념을 태깅한 것도 보여줘야지」): 다룬 인물·인용 인물·개념어(창비는 해제 키워드).
  // 질문에 맞은 것을 앞에 두고 진하게. 인물은 인물 화면, 개념어는 개념어 화면으로 잇는다.
  const flat=s=>String(s||"").replace(/\s/g,"").toLowerCase();
  const R0=enc.status==="fulfilled"?enc.value.result:null,D0=R0?enc.value.D:null,E=new Map(D0?D0.essays.map(e=>[e.id,e]):[]);
  const keys=[...new Set([...names,...(R0?[...(R0.persons||[]).map(p=>p.name),...(R0.words||[])]:q.split(/[\s,.?!·]+/))].map(flat).filter(k=>k.length>=2))];
  const pick=(items,n)=>{const m=items.map(x=>[x[0],x[1],keys.some(k=>flat(x[0]).includes(k))]),s=[...m.filter(x=>x[2]),...m.filter(x=>!x[2])];return [s.slice(0,n),Math.max(0,s.length-n)];};
  const tagsOf=(e,kw)=>{
   const ppl=ids=>(ids||[]).map(i=>[D0?.P.get(i)?.name,href.person(i)]).filter(x=>x[0]);
   const cons=e?(e.concepts||[]):String(kw||"").split("|").map(x=>x.trim()).filter(Boolean);
   return [["다룬 인물","writer",...pick(ppl(e?.subjects),6)],["인용 인물","theorist",...pick(ppl(e?.theorists),4)],[!e||e.coll==="cb"?"키워드":"개념어","concept",...pick(cons.map(c=>[c,href.concept(c)]),6)]];
  };
  // 줄의 7번 칸 = AI 기반 검색에 넘길 후보 서지(이미 화면에 보이는 공개 메타데이터뿐): 제목·필자·연도·지면·다룬 인물·개념어(창비는 공개 해제 요지)
  const pn=ids=>(ids||[]).map(i=>D0?.P.get(i)?.name).filter(Boolean).slice(0,6);
  const essayRow=(e,g)=>[e.title,[e.critic_name||D0.P.get(e.critic)?.name,e.year,e.coll_name].filter(Boolean).join(" · "),`/entity.html?t=essay&id=${encodeURIComponent(e.id)}`,false,["e",e.id],g.slice(0,2).join(" · "),tagsOf(e),
   {t:e.title,a:e.critic_name||D0.P.get(e.critic)?.name||"",y:e.year,v:e.coll_name,p:pn(e.subjects),c:(e.concepts||[]).slice(0,6)}];
  if(R0){const D=D0,result=R0;
   for(const r of result.results){const e=E.get(r.id);if(!e)continue;const g=names.length?nameGrounds(r,e):grounds(r);if(names.length&&!g.length)continue;
    a.push(essayRow(e,g));}}
  // 해제가 있는 창비 글은 두 검색에 다 걸린다 — 같은 글을 두 번 보이지 않는다
  const shown=new Set(a.map(x=>x[4][1]));
  if(cb.status==="fulfilled")for(const r of cb.value){
   if(r[7]&&shown.has(`cb${r[0]}`))continue;
   const hay=[r[3],r[4],r[5],r[6],r[7]].map(x=>Array.isArray(x)?x.join(" "):String(x||"")).join(" "),who=String(r[4]||"").split(/[,·\s]+/);
   if(names.length&&!names.every(w=>who.includes(w)||wordIn(hay,w)))continue;
   // 해제가 있는 글만 태깅돼 있다: 인물·키워드는 글 자료에서, 글 자료에 없는 글(필자 보류 등)은 낱말 검색 색인의 키워드만
   const ce=r[7]?E.get(`cb${r[0]}`):null;
   b.push([r[3],[r[4],r[2],`『창작과비평』 ${r[1].replace(/^cb0*/,"")}호`,r[7]?"":"창비 웹진"].filter(Boolean).join(" · "),cbHref(r),!r[7],r[7]?["e",`cb${r[0]}`]:null,names.filter(w=>who.includes(w)).map(w=>`${w} 필자`).join(" · "),r[7]?tagsOf(ce,r[6]):null,
    {t:r[3],a:r[4],y:r[2],v:`『창작과비평』 ${r[1].replace(/^cb0*/,"")}호`,c:String(r[6]||"").split("|").map(x=>x.trim()).filter(Boolean).slice(0,6),g:r[7]?String(r[7]):""}]);}
  // 첫 화면은 예전 그대로(뜻 검색 20편 + 창비 10편을 번갈아), 나머지는 「더 보기」로 20편씩
  const weave=(x,y)=>{const o=[];for(let i=0;i<Math.max(x.length,y.length);i++){if(x[i])o.push(x[i]);if(y[i])o.push(y[i]);}return o;};
  const first=weave(a.slice(0,20),b.slice(0,10)),merged=[...first,...weave(a.slice(20),b.slice(10))];
  const slow=enc.status==="rejected"||enc.value.result.error;
  const only=names.length?` · ${quoted(names)} 이름이 필자·다룬 인물·제목·본문에서 확인된 글만`:"";
  const pg=pager("criticism",id,(list,[t,m,u,ext,rec,why,tags,,aiWhy])=>card(list,t,m,u,ext,rec,why,tags,aiWhy),st=>{
   ui("criticism-status").textContent=merged.length?`${st.shown<merged.length?`${names.length?"":"관련도순 "}${merged.length}편 가운데 ${st.shown}편 표시`:`${merged.length}편`} · 『문학과사회』·전집 ${a.length}편, 『창작과비평』 ${b.length}편${only}${slow?" · 일부 검색 기능 지연":""}${aiNote("e")}`:names.length?`${quoted(names)} 이름이 필자·다룬 인물·제목·본문에서 확인되는 비평 글이 없습니다.`:"관련 비평이 없습니다.";});
  cols.e={pg,key:r=>r[2],cand:r=>r[7],mark:(r,w)=>{r[8]=w;},link:r=>[r[0],r[2],r[3]],
   extra:!names.length&&D0?async q2=>(await FIND.find(q2,D0,20,async(query,words)=>getJson(`/api/find?q=${encodeURIComponent(query)}&w=${encodeURIComponent(words.join(","))}`))).results.map(r=>{const e=E.get(r.id);return e&&essayRow(e,grounds(r));}).filter(Boolean):null};
  pg.rows=merged;pg.show(first.length);
 })().catch(()=>{if(id===generation)ui("criticism-status").textContent="현장비평 검색을 불러오지 못했습니다. 다시 검색해 주세요.";});
 const research=(async()=>{
  // 검색 서버는 30편씩 준다(nextOffset) — 「더 보기」가 모자랄 때 다음 쪽을 받는다
  const ask=offset=>getJson("/theses/api/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(offset?{query:qn,options:{offset}}:{query:qn})});
  const [data,names,bib,matcher]=await Promise.all([ask(0).catch(()=>null),namesP,ResearchPublic.load().catch(()=>null),import('/thesis-catalog.js?v=20261227a').catch(()=>null)]);
  const direct=bib&&matcher?matcher.findTheses(bib.theses,q):[];
  if(!data&&!direct.length)throw Error('search unavailable');
  const seen=new Set(direct.map(r=>r.id));
  const unique=rows=>rows.filter(r=>{const key=ResearchPublic.thesisId(r)||r.title;if(seen.has(key))return false;seen.add(key);return true;});
  if(id!==generation)return;
  // match "name": 검색 서버가 이름뿐인 질문으로 읽었다 — 본문에서 그 인물이 확인된 논문(비중순)이거나, 그 이름의 저자·제목 논문이다.
  // 서버 색인에 없는 이름이면 제목·저자·주요 인물에 이름이 든 논문만 남긴다(이름 글자만 비슷한 논문을 버린다)
  const byName=data?.match==="name",strict=!byName&&names.length>0;
  const keep=rows=>strict?rows.filter(r=>{const title=String(r.title||"").replace(/\s/g,""),kw=r.keywords||[];return names.every(w=>title.includes(w)||r.author===w||kw.includes(w));}):rows;
  const pg=pager("research",id,(list,r)=>{let url=null;try{const u=new URL(r.riss_url);if(u.protocol==="https:"&&["riss.kr","www.riss.kr"].includes(u.hostname))url=u.href;}catch{}
   const sid=ResearchPublic.thesisId(r);
   card(list,r.title,[r.author,r.year,r.university,r.advisor&&"지도 "+r.advisor,r.in_search_corpus===false?"박사학위논문 · 서지 검색만":"박사학위논문"].filter(Boolean).join(" · "),sid?ResearchPublic.link("thesis",sid):url,!sid,sid?["t",sid]:null,"",null,r.aiWhy);},st=>{
   ui("research-status").textContent=direct.length?"서지 일치 "+direct.length.toLocaleString()+"편 우선 · "+(data?"본문 결과와 중복 제외":"본문 검색 지연")+" · "+st.shown+"편 표시":byName?(data.total?`${data.total.toLocaleString()}편 · 이름이 본문·제목·저자로 확인된 논문만 · ${st.shown}편 표시`:"그 이름이 확인되는 박사논문이 없습니다.")
    :strict?(st.rows.length?`${st.shown}편 표시 · ${quoted(names)} 이름이 제목·저자·주요 인물로 확인된 논문만`:`${quoted(names)} 이름이 제목·저자·주요 인물로 확인되는 박사논문이 없습니다.`)
    :data.total?`${data.total.toLocaleString()}편 후보 · ${data.mode==="semantic"?"관련도순":data.mode==="filtered"?"조건 일치":"낱말 검색 (의미 검색 지연)"} ${st.shown}편 표시`:"일치하는 학술연구가 없습니다.";ui("research-status").textContent+=via+aiNote("t");});
  cols.t={pg,key:r=>ResearchPublic.thesisId(r)||r.title,cand:r=>({t:r.title,a:r.author,y:r.year,v:"박사학위논문",c:(r.keywords||[]).slice(0,6)}),mark:(r,w)=>{r.aiWhy=w;},link:r=>{const sid=ResearchPublic.thesisId(r);return [r.title,sid?ResearchPublic.link("thesis",sid):null,false];},
   extra:!byName&&!strict?async q2=>(await getJson("/theses/api/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:q2})})).results||[]:null};
  const chain=offset=>Number.isInteger(offset)&&offset>0?async st=>{const d=await ask(offset);if(id!==generation)return;st.rows.push(...unique(keep(d.results||[])));st.next=chain(d.nextOffset);}:null;
  pg.rows=direct.concat(unique(keep(data?.results||[])));pg.next=chain(data?.nextOffset);if(!direct.length&&!strict&&Number.isInteger(data.total))pg.total=data.total;pg.show(STEP);
 })().catch(()=>{if(id===generation)ui("research-status").textContent="학술연구 검색을 불러오지 못했습니다. 다시 검색해 주세요.";});
 const references=(async()=>{
  if(ui("common-references").hidden)return;
  const data=await ResearchPublic.load();if(id!==generation)return;
  const works=data.works.filter(w=>w.citation_count>=2);
  ui("references-status").textContent=`${works.length}종 · 같은 박사논문은 1편으로 집계`;
  for(const w of works)card(ui("references-results"),w.title,`${w.author} · ${w.year} · 참고문헌 수록 ${w.citation_count}편`,ResearchPublic.link("reference",w.id));
 })().catch(()=>{if(id===generation)ui("references-status").textContent="인용 빈도를 불러오지 못했습니다. 다시 검색해 주세요.";});
 // 학술지 논문(KCI) — /api/kci 가 질문 벡터로 서버 색인을 묻고 제목·저자 낱말 일치를 섞어 공개 서지만 돌려준다 (2026-12-05).
 // 한 줄 = [KCI id, 제목, 저자, 학술지, 연도, 점수, 뜻 후보였는가, [제목에 든 질문 낱말], [맞은 저자 이름]]. 사이트에 논문 화면이 없어 KCI 로 연결한다.
 const kci=(async()=>{
  const data=await kciP;
  if(id!==generation)return;
  const names=Array.isArray(data.names)?data.names:[];
  const pg=pager("kci",id,(list,r)=>card(list,r[1],[r[2],r[3]?`『${r[3]}』`:"",r[4],"학술지 논문"].filter(Boolean).join(" · "),/^ART\d{6,12}$/.test(r[0])?KCI_URL+r[0]:null,true,null,[r[7]&&r[7].length?`제목에 ${r[7].slice(0,3).join("·")}`:"",r[8]&&r[8].length?`저자 ${r[8].slice(0,2).join("·")}`:""].filter(Boolean).join(" · "),null,r.aiWhy),st=>{
   ui("kci-status").textContent=names.length?(st.rows.length?`상위 ${st.shown}편 · ${quoted(names)} 이름이 제목에 그대로 있거나 저자인 논문만`:`${quoted(names)} 이름이 제목에 있거나 저자인 학술지 논문이 없습니다.`)
    :st.rows.length?`상위 ${st.shown}편 · ${data.sem?"관련도순(뜻 + 제목·저자 낱말)":"제목·저자 낱말 일치만 (뜻 검색 지연)"}`:(data.sem?"관련 학술지 논문이 없습니다.":"제목·저자에 질문 낱말이 든 논문이 없습니다. (뜻 검색 지연)");ui("kci-status").textContent+=via+aiNote("k");});
  cols.k={pg,key:r=>r[0],cand:r=>({t:r[1],a:r[2],y:r[4],v:r[3]}),mark:(r,w)=>{r.aiWhy=w;},link:r=>[r[1],/^ART\d{6,12}$/.test(r[0])?KCI_URL+r[0]:null,true],
   extra:!names.length?async q2=>(await getJson(`/api/kci?v=${KCI_API}&q=${encodeURIComponent(q2)}`)).rows||[]:null};
  // 처음에는 20편만 받는다. 더 있으면(more) 「더 보기」를 누를 때 100편까지 한 번 더 받아 이미 보인 것을 빼고 잇는다.
  // 뜻이 가까운 후보는 서버 색인이 한 번에 50편까지만 주므로, 그 뒤는 제목·저자 낱말이 맞은 논문이 잇는다.
  pg.rows=(data.rows||[]).slice();
  if(data.more)pg.next=async st=>{const d=await getJson(`/api/kci?v=${KCI_API}&q=${encodeURIComponent(qn)}&n=100`);if(id!==generation)return;const have=new Set(st.rows.map(r=>r[0]));for(const r of d.rows||[])if(!have.has(r[0]))st.rows.push(r);};
  pg.show(STEP);
 })().catch(()=>{if(id===generation)ui("kci-status").textContent="학술지 논문 검색을 불러오지 못했습니다. 다시 검색해 주세요.";});
 // ── AI 기반 검색: ① 질문 해석 ② (세 칸이 다 그려진 뒤) 보강한 검색어로 후보를 조금 더 모아 ③ 갈래마다 따로 다시 줄 세우고 이유를 붙인다.
 // Claude 로 가는 것은 질문과 줄의 후보 서지(cand)뿐이다. 실패·상한·키 없음이면 한 줄로 알리고 위에서 그린 기본 결과를 그대로 둔다.
 const aiFlow=ai?(async()=>{
  const bar=ui("ai-status"),say=t=>{if(id===generation){bar.hidden=false;bar.textContent=t;}};
  const send=body=>getJson("/api/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).catch(()=>({ai:false,why:"error"}));
  // 사람 확인이 켜진 서버(상태 응답에 사이트 키가 있다): 통행증을 붙여 보내고, 서버가 통행증을 받지 않으면(만료·IP 바뀜) 한 번 다시 확인받아 보낸다
  const post=async body=>{
   if(!AI_TS)return send(body);
   let pass=await aiPass(()=>say("사람인지 확인하고 있습니다…")).catch(()=>"");if(id!==generation)return {ai:false,why:"bad"};
   if(!pass)return {ai:false,why:"human"};
   let r=await send({...body,pass});
   if(r&&r.why==="human"){aiPassClear();pass=await aiPass(()=>say("사람인지 다시 확인하고 있습니다…")).catch(()=>"");if(!pass||id!==generation)return {ai:false,why:"human"};r=await send({...body,pass});}
   return r;};
  say("AI가 질문을 해석하고 있습니다…");
  const p=await post({op:"parse",q});if(id!==generation)return;
  if(!p.ai){say(AI_WHY[p.why]||AI_WHY.error);return;}
  const head=`AI 해석: ${p.topic}`+[(p.persons||[]).length?` · 인물 ${p.persons.join(", ")}`:"",(p.concepts||[]).length?` · 개념 ${p.concepts.join(", ")}`:"",p.years?` · 시기 ${p.years[0]}–${p.years[1]}`:""].join("");
  say(`${head} — 답변을 쓰고 결과를 다시 줄 세우고 있습니다…`);answerBox(null);
  await Promise.allSettled([field,research,kci]);if(id!==generation)return;
  const flat=x=>String(x||"").replace(/\s/g,"").toLowerCase(),q2=(p.queries||[]).find(x=>flat(x)&&flat(x)!==flat(q)&&flat(x)!==flat(qn));
  const picked={},body={op:"rerank",q,topic:p.topic,c:{}};
  await Promise.allSettled(Object.entries(cols).map(async([k,c])=>{
   let more=[];   // 검색어 보강: 해석이 내놓은 검색어로 한 번 더 찾아, 아직 없는 것을 8편까지 후보에 더한다
   if(q2&&c.extra){const have=new Set(c.pg.rows.map(c.key));more=(await c.extra(q2).catch(()=>[])).filter(r=>!have.has(c.key(r))&&have.add(c.key(r))).slice(0,8);}
   picked[k]=[...c.pg.rows.slice(0,AI_PER-more.length),...more];body.c[k]=picked[k].map(c.cand);}));
  if(id!==generation)return;
  if(!Object.values(picked).some(x=>x.length)){say(head);answerBox("");return;}
  const r=await post(body);if(id!==generation)return;
  if(!r.ai){say(`${head} — ${AI_WHY[r.why]||AI_WHY.error}`);answerBox("");return;}
  answerBox(r.answer||"",(k,n)=>{const c=cols[k],row=c&&picked[k]&&picked[k][n-1];return row?[...c.link(row),c.cand(row)]:null;});
  for(const [k,c] of Object.entries(cols)){
   const top=(r[k]||[]).map(([i,why])=>{const row=picked[k]&&picked[k][i];if(row)c.mark(row,why);return row;}).filter(Boolean),on=new Set(top);
   if(!top.length)continue;
   c.note=` · AI가 ${top.length}편을 앞에 세움`;c.pg.reorder([...top,...c.pg.rows.filter(x=>!on.has(x))]);}
  say(r.intro?`${head} — ${r.intro}`:head);
 })().catch(()=>{if(id===generation){ui("ai-status").hidden=false;ui("ai-status").textContent=AI_WHY.error;answerBox("");}}):null;
 await Promise.allSettled([field,research,references,kci,aiFlow]);
}
// ── AI 기반 검색 스위치(기본 꺼짐). 서버에 키가 없으면 스위치를 아예 보이지 않고, 하루 상한에 닿았으면 꺼 둔 채로 알린다.
// 켠 것은 이 탭에서만 기억한다(sessionStorage) — 다음에 다시 들르면 꺼진 채로 시작한다.
// AI 답변 칸(세 칸 위) — 스위치가 켜졌을 때만 쓰인다. text 가 null 이면 「쓰는 중」, 빈 문자열이면 감춘다.
// 답 속의 [비평 2]·[박사 1]·[학술지 3](번호 = 보낸 후보의 순서)을 나온 순서대로 1, 2, 3… 번호 단추로 바꾸고 아래에 그 자료를 저자·제목·연도(·지면)로 적는다. 글자는 모두 textContent 로만 넣는다.
const AI_COL={"비평":["e","현장비평"],"박사":["t","박사논문"],"학술지":["k","학술지 논문"]};
function answerBox(text,find){
 const box=ui("ai-answer");box.replaceChildren();
 if(text===""||(text!==null&&!String(text).trim())){box.hidden=true;return;}
 box.hidden=false;box.append(make("h2","AI 답변"));
 if(text===null){const w=make("p","답변을 쓰고 있습니다…");w.className="body wait";box.append(w);return;}
 const body=make("p",""),cited=[],seen=new Map();body.className="body";
 let last=0;const re=/\[(비평|박사|학술지) (\d{1,3})\]/g;
 for(const m of String(text).matchAll(re)){
  body.append(String(text).slice(last,m.index).replace(/\s+$/,""));last=m.index+m[0].length;
  const hit=find&&find(AI_COL[m[1]][0],+m[2]);if(!hit||!hit[0])continue;
  const key=m[1]+m[2];if(!seen.has(key)){seen.set(key,cited.length+1);cited.push([AI_COL[m[1]][1],...hit]);}
  const a=make(hit[1]?"a":"span",String(seen.get(key)));a.className="cite";a.title=[hit[3]&&hit[3].a,hit[0],hit[3]&&hit[3].y].filter(Boolean).join(", ");
  if(hit[1]){a.href=hit[1];if(hit[2]){a.target="_blank";a.rel="noopener noreferrer";}}
  body.append(a);}
 body.append(String(text).slice(last));box.append(body);
 if(cited.length){const ol=make("ol","");ol.setAttribute("aria-label","답변이 근거로 든 자료");
  cited.forEach(([label,title,url,ext,m],i)=>{const li=make("li",""),t=make(url?"a":"em",title);if(url){t.href=url;if(ext){t.target="_blank";t.rel="noopener noreferrer";}}
   const who=m&&m.a?String(m.a):"",when=[m&&m.y,m&&m.v&&m.v!=="박사학위논문"?m.v:""].filter(Boolean).join(" · "),ref=make("div","");ref.className="ref";
   if(who){const w=make("i",who);ref.append(w,", ");}ref.append(t);if(when)ref.append(", ",make("span",when));
   li.append(make("b",String(i+1)),make("span",label),ref);ol.append(li);});box.append(ol);}
 const c=make("p","AI(Claude)가 아래 후보의 서지·태그·공개 요지만 보고 쓴 답입니다. 글과 논문의 본문을 읽고 쓴 것이 아니어서 실제 내용과 다를 수 있습니다. 번호를 눌러 자료에서 확인해 주세요.");c.className="caveat";box.append(c);
}
// 사람 확인(Cloudflare Turnstile) — 서버가 사이트 키를 알려 줄 때만 쓴다. 스위치를 켠 뒤 첫 질문에서 한 번 확인하고, 서버가 내준 통행증을 이 탭에 2시간 기억한다.
// Turnstile 스크립트는 그때 처음 불러온다(AI 를 켜지 않는 방문자는 받지 않는다). 토큰은 서버로만 보내고 서버가 Cloudflare 에 확인한다.
let AI_TS="",aiTsLoad=null;
const aiPassClear=()=>{try{sessionStorage.removeItem("kc-ai-pass");}catch{}};
function aiPassSaved(){try{const v=JSON.parse(sessionStorage.getItem("kc-ai-pass")||"null");if(v&&v.pass&&v.exp*1000>Date.now()+60000)return v.pass;}catch{}return "";}
function aiTurnstile(){
 if(globalThis.turnstile)return Promise.resolve(globalThis.turnstile);
 return aiTsLoad||(aiTsLoad=new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";s.async=true;
  s.onload=()=>globalThis.turnstile?ok(globalThis.turnstile):no(Error("turnstile"));s.onerror=()=>{aiTsLoad=null;no(Error("turnstile"));};document.head.append(s);}));
}
async function aiPass(onWait){
 const have=aiPassSaved();if(have)return have;
 if(onWait)onWait();
 const ts=await aiTurnstile(),box=ui("ai-human");box.hidden=false;box.replaceChildren();
 let wid;
 try{
  const token=await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error("timeout")),90000);
   wid=ts.render(box,{sitekey:AI_TS,action:"ai-search",appearance:"interaction-only",language:"ko",callback:t=>{clearTimeout(timer);ok(t);},"error-callback":()=>{clearTimeout(timer);no(Error("challenge"));},"timeout-callback":()=>{clearTimeout(timer);no(Error("timeout"));}});});
  const r=await getJson("/api/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op:"verify",token})});
  if(!r||!r.ok||!r.pass)return "";
  try{sessionStorage.setItem("kc-ai-pass",JSON.stringify({pass:r.pass,exp:r.exp}));}catch{}
  return r.pass;
 }finally{try{if(wid!==undefined)ts.remove(wid);}catch{}box.hidden=true;box.replaceChildren();}
}
const AI_PER=20,AI_WHY={off:"AI 기반 검색이 아직 준비되지 않아 기본 검색 결과를 보입니다.",cap:"오늘의 AI 사용 한도가 다 차서 기본 검색 결과를 보입니다. 내일 다시 쓸 수 있습니다.",limit:"오늘 쓸 수 있는 AI 질문(한 사람 하루 20개)을 다 써서 기본 검색 결과를 보입니다. 내일 다시 쓸 수 있습니다.",
 busy:"요청이 잦아 AI 단계를 건너뛰고 기본 검색 결과를 보입니다. 잠시 뒤 다시 찾아 주세요.",scope:"자료 찾기에 맞는 질문이 아니어서 AI 단계를 건너뛰고 기본 검색 결과를 보입니다.",
 bad:"AI 응답을 받지 못해 기본 검색 결과를 보입니다.",error:"AI 응답을 받지 못해 기본 검색 결과를 보입니다.",human:"사람 확인을 마치지 못해 기본 검색 결과를 보입니다. 잠시 뒤 다시 찾아 주세요."};
const aiOn=()=>{const t=ui("ai-toggle");return !!t&&!ui("ai-switch").hidden&&!t.disabled&&t.checked;};
getJson("/api/ai").then(s=>{
 if(!s||(!s.on&&s.why!=="cap"&&s.why!=="limit"))return;   // 키가 없는 서버: 스위치를 보이지 않는다
 const box=ui("ai-switch"),t=ui("ai-toggle");box.hidden=false;AI_TS=typeof s.ts==="string"?s.ts:"";
 if(!s.on){t.disabled=true;ui("ai-note").textContent=s.why==="limit"?"오늘 쓸 수 있는 AI 질문(한 사람 하루 20개)을 다 썼습니다. 내일 다시 켤 수 있습니다.":"오늘의 AI 사용 한도가 다 찼습니다. 내일 다시 켤 수 있습니다.";return;}
 let saved=null;try{saved=sessionStorage.getItem("kc-ai");}catch{}
 if(saved==="1"){t.checked=true;if(ui("unified-query").value.trim())run();}
 t.addEventListener("change",()=>{try{sessionStorage.setItem("kc-ai",t.checked?"1":"0");}catch{}if(ui("unified-query").value.trim())run();});
}).catch(()=>{});
ui("unified-form").addEventListener("submit",run);
ui("unified-query").value=(new URLSearchParams(location.search).get("q")||"").slice(0,160);
if(ui("unified-query").value.trim())run();
// 질문이 없는 첫 화면: 연구 동향 띠의 예시로 「김수영」을 띄워 둔다(2026-12-06 연구자 「예시 대시보드를 김수영으로 해서 띄워두자」). 찾기 시작하면 지운다.
else if(globalThis.KcTrend)KcTrend.render("김수영",ui("trend"),()=>generation>0,{example:true}).catch(()=>{});
