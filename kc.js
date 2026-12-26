// kcritic 사이트 2판 — 공통 머리글·바닥글·데이터·작은 시각화 (build_site_v2.py 가 site/data/v2/ 를 만든다)
const KC = "/";                                  // 사이트 뿌리 기준 (현행 프로필·관계망·질문하기 등)
const TYPE = {
  essay:    { label: "글", cls: "t-essay" },
  critic:   { label: "비평가", cls: "t-critic" },
  writer:   { label: "작가",   cls: "t-writer" },
  theorist: { label: "이론가", cls: "t-theorist" },
  concept:  { label: "개념어", cls: "t-concept" },
  venue:    { label: "지면",   cls: "t-venue" },
};
// 현장비평과 학술연구를 구분하고, 비평의 인물·개념·지면 탐색을 제공한다.
// 학맥·학풍(지도교수–제자 계보 · 연구 주제 · 학교·소속)은 네 번째 묶음이다(2026-11-27). kc-shell.js 의 NAV 와 항상 같게.
const NAV = [
  ["search", "통합검색", "/search.html"],
  ["find", "현장비평", "/explore.html?p=find"],
  ["theses", "학술연구", "/theses/"],
  ["lineage", "학맥·학풍", "/lineage-timeline.html"],
];

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = n => Number(n || 0).toLocaleString("ko-KR");
const ko = (a, b) => String(a).localeCompare(String(b), "ko");
const qs = new URLSearchParams(location.search);
// 현장비평 탭 줄 — explore.html 과 graph.html 이 같이 쓴다. 관계망은 화면이 따로(/graph.html)라 주소만 다르다 (2026-11-28, 연구자 요청).
const PERSP = { find: "글 찾기", essays: "글", people: "인물", concepts: "개념어", venues: "지면", graph: "관계망" };
const perspHref = k => k === "graph" ? "/graph.html" : `/explore.html?p=${k}`;
const perspTabs = (cur, counts = {}) => Object.entries(PERSP).map(([k, l]) =>
  `<a href="${perspHref(k)}" class="${k === cur ? "on" : ""}">${k === "find" ? `<span class="dot" style="background:var(--accent)"></span>` : ""}${l}${counts[k] != null ? ` <small class="num">${fmt(counts[k])}</small>` : ""}</a>`).join("");
function showPerspTabs(cur, counts) {   // 탭 줄(#ptabs)을 그리고, 좁은 화면에서 켜진 탭이 가려져 있으면 보이는 데까지 옆으로 민다
  const el = document.getElementById("ptabs"); if (!el) return;
  el.innerHTML = perspTabs(cur, counts);
  const on = el.querySelector(".on"); if (!on) return;
  const a = on.getBoundingClientRect(), b = el.getBoundingClientRect();
  if (a.right > b.right) el.scrollLeft += a.right - b.right + 12; else if (a.left < b.left) el.scrollLeft -= b.left - a.left + 12;
}

const _cache = {};
const load = name => (_cache[name] ??= fetch(`/site/data/v2/${name}.json`).then(r => r.json()));
async function db() {
  const [essays, people, concepts, issues, cb] = await Promise.all([...["essays", "people", "concepts", "issues"].map(load), load("issues_cb").catch(() => [])]);
  const E = new Map(essays.map(e => [e.id, e])), P = new Map(people.map(p => [p.id, p]));
  return { essays, people, concepts, issues, cb, E, P };
}
const href = {
  essay: id => `/entity.html?t=essay&id=${encodeURIComponent(id)}`,
  person: id => `/entity.html?t=person&id=${encodeURIComponent(id)}`,
  concept: n => `/entity.html?t=concept&id=${encodeURIComponent(n)}`,
  issue: id => `/entity.html?t=issue&id=${encodeURIComponent(id)}`,
};
// 잡지 원문 안내 (build.py JOURNAL_LINKS 와 같게) — 원문 대신 발행처 공식 페이지로 연결
const VENUE_LINK = { mhs: { url: "https://moonji.com/literatureAndSociety/intro", label: "문학과지성사 『문학과사회』 소개·구독" } };
// 『창작과비평』은 목차만 싣는다(D.cb = 호 목록 issues_cb.json, 항목은 호 화면에서만 issues_cb_items.json) — 기사·호는 창비 웹진으로 연결
const CB = { name: "창작과비평", pub: "창작과비평사", item: i => `https://magazine.changbi.com/MCQuarterly/Item/${i}`, list: n => `https://magazine.changbi.com/MCQuarterly/List/${n}` };
const cbNo = i => i.label === "창간호" ? "창간호" : `${i.no}호`;
// 글 목록 한 줄의 지면 표기 — 잡지 글은 호 화면으로 잇는다(『문학과사회』 쪽수·난, 『창작과비평』 난)
const venueLine = e => e.coll === "mhs" ? `<a href="${href.issue(String(e.issue).padStart(3, "0"))}">《문학과사회》 ${e.issue}호</a> · ${esc(e.pages)}면${e.section ? " · " + esc(e.section) : ""}`
  : e.coll === "cb" ? `<a href="${href.issue("cb" + String(e.issue).padStart(3, "0"))}">《창작과비평》 ${e.issue}호</a>${e.section ? " · " + esc(e.section) : ""}` : esc(e.venue);
// 『창작과비평』 낱말 검색(2026-11-10) — cb_search.json 한 줄 = [웹진 Item, 호 id, 연도, 표제, 필자, 난, 키워드("|"), 요지]
// (build_changbi_search.py, 비평·산문 4,558편, 키워드·요지는 검수 통과한 해제가 있는 글만). 띄어쓰기는 무시한다.
// loose: 문장 질문(통합검색)용 — 낱말마다 조사 떼고 맞은 낱말 수로 순위. 아니면 입력 전체가 한 칸에 들어 있어야 한다.
const CB_W = [[3, 4], [6, 3], [4, 2], [7, 1], [5, 1]];   // [칸, 가중치]: 표제 > 키워드 > 필자 > 요지·난
const cbNorm = s => String(s || "").toLowerCase().replace(/\s+/g, "");
function cbSearch(q, rows, n = 5, loose = false) {
  if (!rows?.length) return [];
  rows._n ??= rows.map(r => r.map(cbNorm));
  const words = loose ? [...new Set(q.split(/[\s,.?!·]+/).map(w => cbNorm(w).replace(/(으로|에서|에게|은|는|이|가|을|를|의|에|로|과|와|도|란|이란)$/, "")).filter(w => w.length >= 2))] : [cbNorm(q)];
  if (!words.length || !words[0]) return [];
  const out = [];
  rows._n.forEach((r, k) => {
    let sc = 0, hit = 0;
    for (const w of words) { const m = Math.max(0, ...CB_W.map(([f, wt]) => r[f].includes(w) ? wt : 0)); if (m) { sc += m; hit++; } }
    if (hit && (loose || hit === words.length)) out.push([hit, sc, rows[k]]);
  });
  return out.sort((a, b) => b[0] - a[0] || b[1] - a[1] || (b[2][7] ? 1 : 0) - (a[2][7] ? 1 : 0) || b[2][2] - a[2][2]).slice(0, n).map(x => x[2]);
}
// 해제가 있는 글은 이 사이트의 글 화면(entity.html?t=essay&id=cb<Item>)으로, 없는 글은 창비 웹진 기사로
const cbHref = r => r[7] ? href.essay(`cb${r[0]}`) : CB.item(r[0]);
const cbMeta = r => `${r[4]} · ${r[2]} · 『창작과비평』 ${r[1].replace(/^cb0*/, "")}호${r[7] ? " · 해제" : " · 창비 웹진"}`;
const LODN = { "W": "Wikidata", "NLK": "국중 LOD", "한": "민족문화대백과", "한(작품)": "민족문화대백과(작품)", "문학": "현대문학대사전" };
const lodName = b => LODN[b.label] || b.full || b.label;
const mainRole = p => p.wrote ? "critic" : (p.discussed >= p.cited ? "writer" : "theorist");

function shell(current) {
  if (["essays","people","concepts","venues","graph"].includes(current)) current="find";
  document.body.insertAdjacentHTML("afterbegin", `
  <header class="hd"><div class="wrap">
    <a class="brand" href="/index.html"><b>kcritic<i>.</i></b><span>한국 비평사 온톨로지</span></a>
    <nav class="nav">${NAV.map(([k, l, h]) => `<a href="${h}"${k === current ? ' class="on"' : ""}>${l}</a>`).join("")}</nav>
    <div class="hd-right">
      <div class="gsearch"><input id="gq" type="search" placeholder="글·인물·개념어·박사논문 찾기" autocomplete="off"><div class="suggest" id="gs"></div></div>
      <a class="btn dark" href="${KC}ask.html">질문하기</a>
      <button class="btn menu-btn" id="menu">메뉴</button>
    </div>
  </div></header>`);
  document.body.insertAdjacentHTML("beforeend", `
  <footer class="ft"><div class="wrap cols">
    <div><b style="color:var(--ink);font-size:15px">kcritic.</b><p style="margin-top:6px;max-width:360px">한국 현대 문학비평을 TEI XML로 인코딩해 비평가·작가·이론가·개념어의 관계를 연결 데이터로 공개합니다. 원문은 제공하지 않습니다.</p></div>
    <div><h6>분석</h6><a href="${KC}ask.html">질문하기 · SPARQL</a><a href="${KC}evaluate.html">태도 평가</a><a href="${KC}graph.html">관계망</a></div>
    <div><h6>참고 데이터</h6><a href="${KC}theses/">학술연구 · 박사논문 검색</a><a href="${KC}lineage-timeline.html">학맥·학풍 · 시계열</a><a href="${KC}criticism.html">2000년대 시 비평 목록</a></div>
    <div><h6>프로젝트</h6><a href="${KC}about.html">소개 · 방법</a><a href="${KC}data.html">데이터와 출처 · 이용 조건</a><a href="${KC}maker.html">만든 사람</a><a href="${KC}contribute.html">참여하기</a><a href="${KC}site/data/graph.ttl">데이터 내려받기 (TTL)</a><a href="${KC}critic_v8_schema.rdf">온톨로지 (OWL)</a><a href="${KC}list.html">전체 목록 (예전 화면)</a></div>
  </div></footer>`);
  document.getElementById("menu").onclick = () => document.querySelector(".nav").classList.toggle("show");
  const gq = document.getElementById("gq"), narrowQ = matchMedia("(max-width: 1180px)");   // 좁은 화면: 안내 글이 잘리지 않게 짧게
  const ph = () => { gq.placeholder = narrowQ.matches ? "이름·논문 찾기" : "글·인물·개념어·박사논문 찾기"; };
  narrowQ.addEventListener("change", ph); ph();
  globalSearch();
  const st = document.createElement("script"); st.src = "/kc-stat.js"; st.defer = true; document.head.appendChild(st);   // 방문 통계(IP 없음)
}

function globalSearch() {
  // 상단 검색: 현장비평(글·인물·개념어 이름)과 학술연구(박사논문 제목·저자)를 함께 보이고, 입력이 멈추면 학술연구 뜻 검색(/theses/api/search, bge-m3)도 덧붙인다 (2026-11-02).
  // Enter(선택 없음)는 통합검색(현장비평 + 학술연구 뜻 검색)으로 간다.
  const inp = document.getElementById("gq"), box = document.getElementById("gs");
  let D = null, R = null, sel = -1, gen = 0, timer = null; const sem = new Map();
  const thesisId = u => { try { return new URL(u).searchParams.get("control_no") || ""; } catch (e) { return ""; } };
  const thesisHref = (id, q) => `/study.html?type=thesis&id=${encodeURIComponent(id)}&q=${encodeURIComponent(q.slice(0, 160))}`;
  const loadResearch = () => R ??= fetch("/site/data/research-public.json").then(r => r.json())
    .then(d => d.theses.map(t => ({ id: thesisId(t.riss_url), title: t.title, author: t.author, year: t.year, uni: t.university, advisor: t.advisor })).filter(t => t.id)).catch(() => (R = null, []));
  inp.addEventListener("focus", async () => { D ??= await db(); loadResearch(); load("cb_search").catch(() => []); });
  const render = async (q, g) => {
    const has = s => (s || "").includes(q);
    const ess = D.essays.filter(e => has(e.title)).slice(0, 5);
    const cbr = cbSearch(q, await load("cb_search").catch(() => []), 5);   // 『창작과비평』 표제·필자·키워드·요지
    const ppl = D.people.filter(p => has(p.name) || has(p.en)).slice(0, 5);
    const con = D.concepts.filter(c => has(c.name)).slice(0, 5);
    const th = (await loadResearch()).filter(t => has(t.title) || has(t.author) || has(t.advisor)).slice(0, 4);   // 제목·저자·지도교수 이름
    if (g !== gen) return;
    const s = sem.get(q) || [];
    const grp = (h, items) => items.length ? `<h6>${h}</h6>` + items.join("") : "";
    box.innerHTML =
      grp("인물", ppl.map(p => `<a href="${href.person(p.id)}"><span class="dot ${TYPE[mainRole(p)].cls}"></span>${esc(p.name)}<small>${TYPE[mainRole(p)].label}</small></a>`)) +
      grp("글", ess.map(e => `<a href="${href.essay(e.id)}"><span class="dot t-essay"></span>${esc(e.title)}<small>${esc(e.critic_name)} ${e.year}</small></a>`)) +
      grp("『창작과비평』 글", cbr.map(r => `<a href="${cbHref(r)}"${r[7] ? "" : ' target="_blank" rel="noopener"'}><span class="dot t-essay"></span>${esc(r[3])}<small>${esc(cbMeta(r))}</small></a>`)) +
      grp("개념어", con.map(c => `<a href="${href.concept(c.name)}"><span class="dot t-concept"></span>${esc(c.name)}<small>${c.n}편</small></a>`)) +
      grp("박사논문 (학술연구)", th.map(t => `<a href="${thesisHref(t.id, q)}"><span class="dot t-venue"></span>${esc(t.title)}<small>${esc(t.author)} ${esc(t.year)}${t.advisor ? ' · 지도 ' + esc(t.advisor) : ''}</small></a>`)) +
      grp("학술연구 · 뜻으로 찾은 논문", s.map(t => `<a href="${thesisHref(t.id, q)}"><span class="dot t-venue"></span>${esc(t.title)}<small>${esc(t.author)} ${esc(t.year)}</small></a>`)) +
      `<h6>전체 검색</h6><a href="/search.html?q=${encodeURIComponent(q)}">“${esc(q)}” 통합검색 — 현장비평·학술연구를 뜻으로 찾기 →</a><a href="/explore.html?p=essays&q=${encodeURIComponent(q)}">“${esc(q)}” 현장비평 글에서만 찾기 →</a>`;
    box.classList.add("show"); sel = -1;
  };
  const semantic = async (q, g) => {   // 입력이 멈춘 뒤 한 번만. 응답은 제목·저자·연도·RISS 번호뿐(원문 없음). 실패하면 조용히 넘어간다
    if (q.length < 2 || sem.has(q)) return;
    try {
      const r = await fetch("/theses/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q }), signal: AbortSignal.timeout(12000) });
      if (!r.ok) return;
      const d = await r.json();
      sem.set(q, (d.results || []).map(t => ({ id: thesisId(t.riss_url), title: t.title, author: t.author, year: t.year })).filter(t => t.id).slice(0, 4));
    } catch (e) { return; }
    if (g === gen && inp.value.trim() === q) render(q, g);
  };
  inp.addEventListener("input", async () => {
    D ??= await db();
    const q = inp.value.trim(); const g = ++gen; clearTimeout(timer);
    if (!q) { box.classList.remove("show"); return; }
    render(q, g);
    timer = setTimeout(() => semantic(q, g), 600);
  });
  inp.addEventListener("keydown", e => {
    const items = [...box.querySelectorAll("a")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); sel = Math.max(0, Math.min(items.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      items.forEach((a, i) => a.classList.toggle("sel", i === sel));
    } else if (e.key === "Enter") {
      if (items[sel]) { window.kcStat?.("search", inp.value); location.href = items[sel].href; }   // 전체 검색(else)은 통합검색 화면이 센다
      else location.href = `/search.html?q=${encodeURIComponent(inp.value.trim())}`;
    } else if (e.key === "Escape") box.classList.remove("show");
  });
  box.addEventListener("click", e => { const a = e.target.closest("a"); if (a && !a.href.includes("explore.html") && !a.href.includes("search.html")) window.kcStat?.("search", inp.value); });
  document.addEventListener("click", e => { if (!e.target.closest(".gsearch")) box.classList.remove("show"); });
  document.addEventListener("keydown", e => { if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); inp.focus(); } });
}

// 연도 막대그래프 (SVG). years: 숫자 배열. opts: {from, to, sel:[a,b], h, onPick}
function histSVG(years, opts = {}) {
  const from = opts.from ?? 1950, to = opts.to ?? 2015, h = opts.h ?? 56, n = to - from + 1;
  const cnt = new Array(n).fill(0);
  years.forEach(y => { if (y >= from && y <= to) cnt[y - from]++; });
  const max = Math.max(1, ...cnt), W = 100 / n, sel = opts.sel;
  const bars = cnt.map((c, i) => {
    const y = from + i, bh = c ? Math.max(1.5, (h - 14) * c / max) : 0;
    const on = sel && y >= sel[0] && y <= sel[1];
    return `<g data-y="${y}"><title>${y}년 · ${c}편</title><rect class="hit" x="${i * W}%" y="0" width="${W}%" height="${h - 12}"></rect>` +
      `<rect class="b${on ? " on" : ""}" x="${i * W + W * 0.12}%" y="${h - 12 - bh}" width="${W * 0.76}%" height="${bh}" rx="1"></rect></g>`;
  }).join("");
  const ticks = [];
  for (let y = Math.ceil(from / 10) * 10; y <= to - 6; y += 10) ticks.push(`<text x="${(y - from) * W}%" y="${h}">${y}</text>`);
  return `<svg class="hist" height="${h}" role="img" aria-label="연도별 분포">${bars}${ticks.join("")}</svg>`;
}
function hbars(rows, opts = {}) {   // rows: [{label, href, v, cls}]
  const max = Math.max(1, ...rows.map(r => r.v));
  return rows.map(r => `<div class="hbar ${r.cls || ""}"><a href="${r.href || "#"}" title="${esc(r.label)}">${esc(r.label)}</a>` +
    `<div class="track"><i style="width:${100 * r.v / max}%"></i></div><span class="v num">${fmt(r.v)}</span></div>`).join("");
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}
