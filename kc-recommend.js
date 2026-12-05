// 「함께 읽을 글·논문」 — 글 화면(entity.html)과 박사논문 화면(study.html)이 함께 쓴다 (2026-12-05).
// 화면용 묶음 site/data/recommend/view/<e|t>/NN.json 하나만 받는다(recommend/export_public.py 가 만든다).
// 묶음에는 갈래별 상위 이웃과 표시용 서지가 들어 있다. 점수는 정렬에만 쓰고 화면에 보이지 않는다.
// var 로 둔다 — const 는 window 속성이 되지 않아 다른 스크립트의 globalThis.KcRecommend?.… 가 못 찾는다.
var KcRecommend = (() => {
  const NS = 64;
  const KCI = "https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // recommend/export_public.py 의 shard() 와 같아야 한다
  const shard = id => { let h = 0; for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0; return h % NS; };
  const cache = new Map();
  const load = (type, id) => {
    const url = `/site/data/recommend/view/${type}/${String(shard(id)).padStart(2, "0")}.json`;
    if (!cache.has(url)) cache.set(url, fetch(url).then(r => { if (!r.ok) throw Error("recommend"); return r.json(); }).catch(e => { cache.delete(url); throw e; }));
    return cache.get(url).then(m => m[id] || null);
  };
  const GROUP = {
    e: { title: "함께 읽을 현장비평 글", row: r => ({ year: r[4], href: `/entity.html?t=essay&id=${encodeURIComponent(r[0])}`, title: r[2], meta: [r[3], r[5]] }) },
    t: { title: "함께 읽을 박사논문", row: r => ({ year: r[4], href: `/study.html?type=thesis&id=${encodeURIComponent(r[0])}`, title: r[2], meta: [r[3], (r[5] ? r[5] + " " : "") + "박사학위논문"] }) },
    k: { title: "함께 읽을 학술지 논문", row: r => ({ year: r[5], href: KCI + encodeURIComponent(r[0]), title: r[2], meta: [r[3], r[4] ? `『${r[4]}』` : ""], out: true }) },
  };
  const rowHtml = x => `<article class="row"><div class="yr num">${esc(x.year || "—")}</div><div>
      <h4><a href="${esc(x.href)}"${x.out ? ' target="_blank" rel="noopener"' : ""}>${esc(x.title)}${x.out ? " ↗" : ""}</a></h4>
      <div class="meta">${x.meta.filter(Boolean).map(m => `<span>${esc(m)}</span>`).join("")}</div></div><div class="side"></div></article>`;
  const html = (entry, order) => {
    const groups = order.filter(d => entry[d]?.length);
    if (!groups.length) return "";
    return groups.map(d => `<div class="block" data-rec="${d}"><h3>${GROUP[d].title} <span>${entry[d].length}</span></h3>
      <div class="rows">${entry[d].map(r => rowHtml(GROUP[d].row(r))).join("")}</div></div>`).join("") +
      `<p class="note" data-rec-note>글의 내용·낱말·인물·인용 관계가 가까운 순으로 자동 계산한 목록입니다. 사람이 고른 추천이 아니며 관련이 약한 항목이 섞일 수 있습니다. <a href="/data.html">계산 방법과 출처</a></p>`;
  };
  // type: "e"(현장비평 글) | "t"(박사논문). el: 채울 자리. 이웃이 없거나 받지 못하면 아무것도 그리지 않는다.
  const render = (type, id, el, order) => {
    if (!el || !id) return Promise.resolve(false);
    return load(type, id).then(entry => {
      const out = entry ? html(entry, order || (type === "e" ? ["t", "k", "e"] : ["e", "k", "t"])) : "";
      el.innerHTML = out;
      return Boolean(out);
    }).catch(() => false);
  };
  return { render, load, shard, html };
})();
if (typeof module !== "undefined") module.exports = KcRecommend;
