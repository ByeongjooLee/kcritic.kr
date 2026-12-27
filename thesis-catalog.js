// Search only public bibliographic fields, independently of paragraph coverage.
const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const index = new WeakMap();
function fields(d) {
  if (!index.has(d)) {
    const v = d.variants || {};
    const authors = [d.author,d.author_raw,v.author].map(norm);
    const titles = [d.title,d.title_raw,v.title].map(norm);
    const advisors = [d.advisor,d.advisor_raw].map(norm);
    const schools = [d.institution,d.university,d.university_raw,v.university].map(norm);
    index.set(d,{authors,titles,advisors,schools,all:[...authors,...titles,...advisors,...schools,norm(d.year),norm(v.year)]});
  }
  return index.get(d);
}
export function findTheses(docs,query) {
  const text=query.trim(), q=norm(text);
  if (!text) return [...docs].sort((a,b)=>b.year-a.year||a.title.localeCompare(b.title,'ko'));
  if (!q) return [];
  const role=text.match(/^(지도교수|저자|제목|대학)\s*[:：]?\s*(.+)$/);
  const terms=text.split(/\s+/).map(norm).filter(Boolean);
  const matches=[];
  for(const d of docs) {
    const f=fields(d);
    const has=w=>f.all.some(x=>x.includes(w)||w.endsWith('대학교')&&f.schools.includes(w.slice(0,-2)));
    const score=f.authors.includes(q)?6:f.titles.includes(q)?5:f.titles.some(x=>x.includes(q))?4:
      f.authors.some(x=>x.includes(q))?3:has(q)?2:
      role&&norm(role[2])&&f[({'지도교수':'advisors','저자':'authors','제목':'titles','대학':'schools'})[role[1]]].some(x=>x.includes(norm(role[2])))?1:
      terms.length>1&&terms.every(has)?1:0;
    if(score) matches.push({d,score});
  }
  return matches.sort((a,b)=>b.score-a.score||b.d.year-a.d.year||a.d.title.localeCompare(b.d.title,'ko')).map(x=>x.d);
}
