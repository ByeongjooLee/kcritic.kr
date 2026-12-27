/* Public bibliography and already-public keyword labels only. No source text.
   「주로 다룬 작가」(thesis-writers-public.json)는 본문에서 작가 이름을 센 자동 태그(검수 전) — 없거나 못 받아도 다른 탭은 그대로 뜬다. */
const ThesisBrowse=(()=>{
 const labels={find:'글 찾기',essays:'글',people:'인물',concepts:'개념어',institutions:'학위수여기관',advisors:'지도교수'};
 const params=new URLSearchParams(location.search),view=Object.hasOwn(labels,params.get('p'))?params.get('p'):'find';
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const catalog=import('/thesis-catalog.js?v=20261227a');
 // The separately deployed paragraph search owns #results and its sliders.
 // Keep the bibliography independent, including when that service is unavailable.
 function setupCatalog(){
   const area=document.querySelector('.result-area'), form=document.getElementById('search-form');
   if(!area||!form||document.getElementById('catalog-results'))return;
   const block=node('section'),heading=node('h3','전체 서지'),list=node('div',undefined,'rows');
   block.id='catalog-results';heading.setAttribute('aria-live','polite');
   const more=node('a','서지 결과 모두 보기 →','external');
   block.append(heading,list,more);more.hidden=true;
   area.before(block);area.prepend(node('h3','본문 검색 · 관련도 및 중심성 필터 적용'));
   document.querySelector('.thesis-results .intro').textContent='저자·제목·지도교수·대학·연도로 찾거나 연구 주제를 문장으로 질문하세요.';
   const input=document.getElementById('query');
   input.placeholder='예: 천정환, 서울대 2002, 김기림의 모더니티';
   let seq=0;
   async function refresh(){
     const id=++seq, q=input.value.trim();
     list.replaceChildren();more.hidden=true;
     heading.textContent='전체 서지를 불러오는 중…';
     try{
       const [docs,{findTheses}]=await Promise.all([load(),catalog]);
       if(id!==seq)return;
       const count=docs.length.toLocaleString(), indexed=docs.filter(d=>d.in_search_corpus!==false).length.toLocaleString();
       if(!q){
         heading.textContent='서지 '+count+'편 · 본문 검색 '+indexed+'편';
         more.textContent='박사논문 전체 목록 →';more.href=href('essays');more.hidden=false;
         return;
       }
       const found=findTheses(docs,q);
       heading.textContent='서지 일치 '+found.length.toLocaleString()+'편 / 전체 '+count+'편';
       for(const d of found.slice(0,4))list.append(card({...d,people:[],writers:[],concepts:[]},q));
       more.href=href('essays')+'&q='+encodeURIComponent(q);
       more.textContent='서지 결과 '+found.length.toLocaleString()+'편 모두 보기 →';more.hidden=found.length<=4;
     }catch{if(id===seq)heading.textContent='서지 자료를 불러오지 못했습니다. 다시 검색해 주세요.';}
   }
   form.addEventListener('submit',refresh);
   for(const b of document.querySelectorAll('[data-query]'))b.addEventListener('click',()=>queueMicrotask(refresh));
   queueMicrotask(refresh);
 }

 let pending;
 const load=()=>pending??=Promise.all(['/site/data/research-public.json?v=20261227b','/site/data/thesis-topics-public.json?v=20261227b'].map(async u=>{const r=await fetch(u);if(!r.ok)throw Error('서지정보를 불러오지 못했습니다.');return r.json();}).map((p,i)=>i?p.catch(()=>({topics:[]})):p)).then(async([b,t])=>{
   const w=await fetch('/site/data/thesis-writers-public.json').then(r=>r.ok?r.json():null).catch(()=>null),writers=new Map((w?.theses||[]).map(x=>[x.id,x.writers||[]]));
   const tags=new Map(t.topics.map(t=>[t.id,t]));return b.theses.map(d=>({...d,institution:t.institutions?.[d.university]||d.university,people:tags.get(d.id)?.people||[],concepts:tags.get(d.id)?.concepts||[],writers:writers.get(d.id)||[]}));
 }).catch(e=>{pending=null;throw e;});
 const href=(p,field='',term='')=>'/theses/?'+new URLSearchParams({p,...(field?{field,term}:{})});
 function tabs(){if(view==="find")setupCatalog();document.title=labels[view]+' · 학술연구 — kcritic';const nav=document.querySelector('.thesis-search .tabs');nav.replaceChildren();for(const [p,label] of Object.entries(labels)){const a=node('a',label,p===view?'on':'');a.href=href(p);if(p===view)a.setAttribute('aria-current','page');nav.append(a);}const chapter=node('a','학맥·학풍 →','out');chapter.href='/lineage-timeline.html';chapter.title='지도교수–제자 계보(학맥)와 연구 주제(학풍)는 「학맥·학풍」 묶음에서 봅니다';nav.append(chapter);/* 학맥·학풍은 2026-11-27 부터 별도 상단 묶음 — 탭 줄 끝에 넘어가는 링크 하나만 둔다 */document.querySelector('.ex-head h1').textContent='학술연구';}
 function card(d,query='',options={}){
   const item=node('article',undefined,'row'),year=node('div',String(d.year||'—'),'yr num'),body=node('div'),h=node('h4'),a=node('a',d.title);
   const p=new URLSearchParams({type:'thesis',id:d.id});if(query){p.set('q',query);for(const k of ['relevanceStrength','selectionStrength'])p.set(k,options[k]||0);}
   a.href='/study.html?'+p;h.append(a);body.append(h);
   const meta=node('div',undefined,'meta');
   for(const [field,value] of [['author',d.author],['institution',d.institution||d.university]])if(value){const l=node('a',value);l.href=href('essays',field,value);meta.append(l);}if(!query)meta.append(node('span','박사학위논문'));
   if(d.advisor)meta.append(node('span','지도 '+d.advisor));
   meta.append(node('span',d.in_search_corpus===false?'서지 검색만':'본문 검색 가능'));body.append(meta);
   if(d.supplemental||d.catalog_note)body.append(node('p',d.catalog_note||'학맥 보조 서지','note'));
   for(const [field,values,label,tip] of [['writer',d.writers,'주로 다룬 작가','본문에서 작가 이름을 세어 5회 이상이고 그 논문 작가 언급의 10% 이상인 이름입니다. 자동으로 붙인 것이며 연구자 검수 전입니다.'],['person',d.people,'인물'],['concept',d.concepts,'개념어']])if(values?.length){const tags=node('div',undefined,'tags');const tl=node('span',label,'tag-label');if(tip)tl.title=tip;tags.append(tl);for(const value of values){const l=node('a',value);l.href=href('essays',field,value);tags.append(l);}body.append(tags);}
   if(d.riss_url){const u=new URL(d.riss_url);if(u.protocol==='https:'&&['www.riss.kr','riss.kr'].includes(u.hostname)){const l=node('a','RISS에서 확인 ↗','external');l.href=u.href;l.target='_blank';l.rel='noopener noreferrer';body.append(l);}}
   item.append(year,body);return item;
 }
 const match=(d,field,term)=>!field||({author:()=>d.author===term,institution:()=>((d.institution||d.university)===term||d.university===term),advisor:()=>(d.advisor||'').split(/[,·、]/).map(x=>x.trim()).includes(term),person:()=>d.people.includes(term),writer:()=>(d.writers||[]).includes(term),concept:()=>d.concepts.includes(term)}[field]?.()??false);
 async function render(){
   const side=document.querySelector('.thesis-search .ex>aside'),main=document.querySelector('.thesis-results');
   side.replaceChildren();main.replaceChildren(node('p','서지정보를 불러오고 있습니다…','note'));
   try{
     const docs=await load(),field=params.get('field')||'',term=params.get('term')||'';
     const label=node('label','목록에서 찾기'),input=node('input');input.type='search';input.placeholder=view==='essays'?'제목·저자·지도교수·대학·연도':'이름으로 찾기';label.append(input);side.append(label);
     const note=node('p',view==='people'||view==='concepts'?'인물·개념어는 본문에서 자동 추출한 주요 태그입니다. 논문 저자와 연구 대상 인물을 구분합니다.'+(view==='people'?' 「주로 다룬 작가」는 본문에서 작가 이름을 세어 5회 이상이고 그 논문 작가 언급의 10% 이상인 이름으로, 자동으로 붙였고 연구자 검수 전입니다(인물 구분에서 고릅니다).':''):'확인된 서지정보를 기준으로 탐색합니다. 미확인 정보는 임의로 채우지 않습니다.','note');side.append(note);
     let kind='all';if(view==='people'){const l=node('label','인물 구분'),select=node('select');for(const [v,t] of [['all','전체'],['author','논문 저자'],['person','연구 대상 인물'],['writer','주로 다룬 작가(검수 전)']]){const o=node('option',t);o.value=v;select.append(o);}select.onchange=()=>{kind=select.value;draw();};l.append(select);side.append(l);}
     const {findTheses}=await catalog;if(view==='essays')input.value=params.get('q')||'';let limit=50;
     function draw(){main.replaceChildren();const q=input.value.trim().toLocaleLowerCase();
       const heading=node('h2',labels[view],'search-title');main.append(heading);
       if(field){const active=node('p',term+(field==='writer'?' · 주로 다룬 작가(자동 태그, 검수 전)':'')+' · 선택한 조건','note'),clear=node('a','조건 해제');clear.href=href('essays');active.append(' ',clear);main.append(active);}
       if(view==='essays'){
         const found=findTheses(docs.filter(d=>match(d,field,term)),q);
         main.append(node('p',found.length.toLocaleString()+(q?'편 · 서지 일치순':'편 · 최신 연도순'),'note'));const list=node('div',undefined,'rows');found.slice(0,limit).forEach(d=>list.append(card(d)));main.append(list);more(found.length);
       }else{
         const groups=new Map();const add=(f,t,id)=>{if(!t||t.includes('미확인'))return;const key=f+':'+t;if(!groups.has(key))groups.set(key,{field:f,name:t,ids:new Set()});groups.get(key).ids.add(id);};
         for(const d of docs){if(view==='people'){if(kind==='writer')(d.writers||[]).forEach(t=>add('writer',t,d.id));else{if(kind!=='person')add('author',d.author,d.id);if(kind!=='author')d.people.forEach(t=>add('person',t,d.id));}}else if(view==='concepts')d.concepts.forEach(t=>add('concept',t,d.id));else if(view==='institutions')add('institution',d.institution||d.university,d.id);else if(view==='advisors')(d.advisor||'').split(/[,·、]/).forEach(t=>add('advisor',t.trim(),d.id));}
         const found=[...groups.values()].filter(g=>!q||g.name.toLocaleLowerCase().includes(q)).sort((a,b)=>b.ids.size-a.ids.size||a.name.localeCompare(b.name,'ko'));
         main.append(node('p',found.length.toLocaleString()+'개 항목 · 연결된 논문 수순','note'));const list=node('div',undefined,'rows');
         const kinds={author:'논문 저자',person:'연구 대상 인물',writer:'주로 다룬 작가 · 자동, 검수 전',concept:'개념어',institution:'학위수여기관',advisor:'지도교수'};
         for(const g of found.slice(0,limit)){const row=node('article',undefined,'row'),n=node('div',g.ids.size+'편','yr num'),body=node('div'),h=node('h4'),a=node('a',g.name);a.href=href('essays',g.field,g.name);h.append(a);body.append(h,node('p',kinds[g.field],'meta'));row.append(n,body);list.append(row);}main.append(list);more(found.length);
       }
     }
     function more(n){if(n<=limit)return;const b=node('button','50개 더 보기','btn');b.type='button';b.onclick=()=>{limit+=50;draw();};main.append(b);}
     input.oninput=()=>{limit=50;draw();};draw();
   }catch(e){main.replaceChildren(node('p',e.message,'note'));}
 }
 return {view,tabs,load,card,render};
})();
