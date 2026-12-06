/* 인물별 연구 동향 띠 (시안, 2026-12-06) — 통합검색에서 이름을 찾으면 그 인물이 어떻게 연구돼 왔는지를 함께 보인다.
   자료: site/data/trend/NN.json (build_name_trends.py — 세기만 한 집계, 생성형 모델 없음). 이름 하나에 작은 묶음 하나만 받는다.
   var 로 둔다(다른 스크립트가 globalThis.KcTrend 로 찾는다 — kc-recommend.js 와 같은 까닭). */
var KcTrend = (() => {
  const NS = 64, BAR = "#2a78d6", LAST = 2026;
  // build_name_trends.py 의 shard() 와 같아야 한다
  const shard = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0; return h % NS; };
  const files = new Map();
  const load = async name => {
    const f = String(shard(name)).padStart(2, "0");
    if (!files.has(f)) files.set(f, fetch(`/site/data/trend/${f}.json`).then(r => r.ok ? r.json() : {}).catch(() => { files.delete(f); return {}; }));
    return (await files.get(f))[name] || null;
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const SERIES = [["k", "학술지 논문", 2000], ["t", "박사논문", 0], ["e", "현장비평", 0]];
  const CSS = `
.kc-trend{margin:8px 0 44px;padding:22px 24px 20px;border:1px solid var(--line);border-radius:14px;background:#fff}
.kc-trend[hidden]{display:none}
.kc-trend .tr-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;margin-bottom:4px}
.kc-trend h2{font-size:20px;margin:0;letter-spacing:-.3px}
.kc-trend .tr-draft{font-size:11.5px;color:var(--muted);border:1px solid var(--line-2);border-radius:999px;padding:0 8px}
.kc-trend .tr-sum{font-size:13.5px;color:var(--muted);margin:0 0 18px}
.kc-trend .tr-sum b{color:var(--ink);font-weight:600}
.kc-trend .tr-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:36px}
.kc-trend h3{font-size:13px;font-weight:600;margin:0 0 8px}
.kc-trend figure{margin:0 0 14px;position:relative}
.kc-trend figcaption{font-size:12.5px;color:var(--muted);margin-bottom:2px}
.kc-trend figcaption b{color:var(--ink);font-weight:600}
.kc-trend svg{display:block;width:100%;overflow:visible}
.kc-trend svg text{font:11px var(--sans,system-ui);fill:var(--muted)}
.kc-trend svg text.pk{fill:var(--ink);font-weight:600}
.kc-trend .tr-tip{position:absolute;top:0;pointer-events:none;background:var(--ink);color:#fff;font-size:12px;line-height:1.4;padding:3px 8px;border-radius:6px;white-space:nowrap;transform:translate(-50%,0);z-index:2}
.kc-trend .tr-tip[hidden]{display:none}
.kc-trend details.tr-tbl{font-size:12.5px;color:var(--muted)}
.kc-trend details.tr-tbl summary{cursor:pointer;width:fit-content}
.kc-trend details.tr-tbl table{border-collapse:collapse;margin-top:8px}
.kc-trend details.tr-tbl th,.kc-trend details.tr-tbl td{padding:2px 12px 2px 0;text-align:right;font-weight:400;font-variant-numeric:tabular-nums}
.kc-trend details.tr-tbl th{color:var(--ink);font-weight:600}
.kc-trend .tr-block{margin-bottom:18px}
.kc-trend .tr-row{display:flex;flex-wrap:wrap;gap:5px;align-items:baseline;margin:0 0 6px;font-size:12.5px;line-height:1.5}
.kc-trend .tr-row .lb{color:var(--muted);min-width:92px;white-space:nowrap;font-variant-numeric:tabular-nums}
.kc-trend .tr-row a{color:var(--ink);background:var(--panel);border:1px solid transparent;border-radius:999px;padding:1px 9px}
.kc-trend .tr-row a:hover{border-color:var(--ink)}
.kc-trend .tr-row a small{color:var(--muted);margin-left:4px;font-variant-numeric:tabular-nums}
.kc-trend .tr-row a.new{background:#fff;border-color:var(--line-2)}
.kc-trend .tr-row a.who{background:color-mix(in srgb,var(--c,#2a78d6) 8%,white);color:var(--c,var(--ink))}
.kc-trend ol.tr-top{list-style:none;margin:0;padding:0;font-size:13px}
.kc-trend ol.tr-top li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:5px 0;border-top:1px solid var(--line)}
.kc-trend ol.tr-top a:hover{text-decoration:underline}
.kc-trend ol.tr-top small{display:block;color:var(--muted);font-size:12px}
.kc-trend ol.tr-top .ct{color:var(--muted);font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.kc-trend .tr-foot{font-size:12px;color:var(--muted);margin:6px 0 0;line-height:1.6}
@media(max-width:1020px){.kc-trend .tr-grid{grid-template-columns:1fr;gap:20px}}
@media(max-width:760px){.kc-trend{padding:16px 14px}.kc-trend .tr-row .lb{min-width:0;width:100%}}`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; const s = el("style"); s.textContent = CSS; document.head.append(s); };

  // 연도별 편수: 갈래마다 작은 막대 그림 하나(세로 눈금은 갈래마다 따로 — 편수의 크기가 서로 달라 한 축에 놓지 않는다), 가로축(연도)은 함께 쓴다
  function chart(box, p) {
    const rows = SERIES.filter(([k]) => p.y && p.y[k] && Object.keys(p.y[k]).length);
    if (!rows.length) return;
    const all = rows.flatMap(([k]) => Object.keys(p.y[k]).map(Number));
    const x0 = Math.floor(Math.min(...all) / 10) * 10, x1 = Math.max(LAST, ...all), n = x1 - x0 + 1;
    const figs = rows.map(([k, label, from], ri) => {
      const data = p.y[k], total = Object.values(data).reduce((a, b) => a + b, 0), peak = Object.entries(data).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      const fig = el("figure"), cap = el("figcaption"), tip = el("div", "tr-tip");
      cap.append(el("b", "", label), ` ${total.toLocaleString()}편 · 가장 많은 해 ${peak[0]}년 ${peak[1]}편`);
      tip.hidden = true; fig.append(cap, tip);
      // 세로 눈금의 꼭대기는 적어도 5편 — 한두 편뿐인 갈래의 막대가 꽉 차 보이지 않게
      return { k, label, from, data, max: peak[1], top: Math.max(5, peak[1]), peak: +peak[0], fig, tip, last: ri === rows.length - 1 };
    });
    for (const f of figs) box.append(f.fig);
    const draw = () => {
      const W = Math.max(240, Math.floor(box.clientWidth)), step = W / n, bw = Math.max(1.5, Math.min(14, step - 2)), TOP = 15, PLOT = 40;
      const every = step * 10 >= 46 ? 10 : step * 20 >= 46 ? 20 : 50;
      for (const f of figs) {
        const H = TOP + PLOT + (f.last ? 18 : 3), s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": f.fig.firstChild.textContent });
        const x = y => (y - x0) * step, base = TOP + PLOT;
        if (f.from > x0) {   // 수집 범위 밖인 구간
          s.append(svg("rect", { x: 0, y: TOP, width: x(f.from), height: PLOT, fill: "var(--panel)" }));
          if (x(f.from) > 150) { const t = svg("text", { x: x(f.from) / 2, y: TOP + PLOT / 2 + 4, "text-anchor": "middle" }); t.textContent = `${f.from}년 이전은 수집 범위 밖`; s.append(t); }
        }
        for (let y = Math.ceil(x0 / every) * every; y <= x1; y += every) {
          s.append(svg("line", { x1: x(y), x2: x(y), y1: TOP, y2: base, stroke: "var(--line)", "stroke-width": 1 }));
          if (f.last) { const t = svg("text", { x: x(y) + 2, y: base + 14 }); t.textContent = y; s.append(t); }
        }
        s.append(svg("line", { x1: 0, x2: W, y1: base + .5, y2: base + .5, stroke: "var(--line-2)", "stroke-width": 1 }));
        for (const [yy, c] of Object.entries(f.data)) {
          const h = Math.max(2, c / f.top * (PLOT - 2)), bx = x(+yy) + (step - bw) / 2, r = Math.min(3, bw / 2, h);
          s.append(svg("path", { d: `M${bx},${base}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`, fill: BAR }));
        }
        const pk = svg("text", { x: Math.min(W - 10, Math.max(10, x(f.peak) + step / 2)), y: base - Math.max(2, f.max / f.top * (PLOT - 2)) - 4, "text-anchor": "middle", class: "pk" }); pk.textContent = f.max; s.append(pk);
        // 막대보다 넓은 자리(그 해의 세로 띠 전체)에 손을 올리면 연도와 편수를 보인다
        const hit = svg("rect", { x: 0, y: 0, width: W, height: H, fill: "transparent" });
        const show = e => { const b = s.getBoundingClientRect(), yy = Math.min(x1, Math.max(x0, x0 + Math.floor((e.clientX - b.left) / b.width * n)));
          if (f.from && yy < f.from) { f.tip.hidden = true; return; }
          f.tip.textContent = `${yy}년 · ${f.label} ${f.data[yy] || 0}편`; f.tip.hidden = false;
          f.tip.style.left = Math.min(b.width - 60, Math.max(60, (yy - x0 + .5) * b.width / n)) + "px"; };
        hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", () => { f.tip.hidden = true; });
        s.append(hit);
        f.fig.querySelector("svg")?.remove(); f.fig.append(s);
      }
    };
    draw();
    if (globalThis.ResizeObserver) { let w = box.clientWidth; new ResizeObserver(() => { if (Math.abs(box.clientWidth - w) > 4) { w = box.clientWidth; draw(); } }).observe(box); }
    // 표로 보기(같은 숫자)
    const years = [...new Set(all)].sort((a, b) => a - b), d = el("details", "tr-tbl"), t = el("table"), hr = el("tr");
    d.append(el("summary", "", "표로 보기")); hr.append(el("th", "", "연도"), ...rows.map(r => el("th", "", r[1]))); t.append(hr);
    for (const y of years) { const tr = el("tr"); tr.append(el("td", "", y), ...rows.map(([k]) => el("td", "", p.y[k][y] || ""))); t.append(tr); }
    d.append(t); box.append(d);
  }

  const q = s => `/search.html?q=${encodeURIComponent(s)}`;
  function chips(label, items, to, cls) {
    const row = el("p", "tr-row"); row.append(el("span", "lb", label));
    for (const [text, c, isNew] of items) { const a = el("a", [cls, isNew ? "new" : ""].filter(Boolean).join(" "), text); a.href = to(text); a.append(el("small", "", c)); if (isNew) a.title = "이 시기에 처음 나온 키워드"; row.append(a); }
    return row;
  }

  // name 의 묶음이 있으면 box 를 채우고 true. stale() 이 참이면(그사이 다른 질문) 그리지 않는다.
  async function render(name, box, stale = () => false) {
    const p = await load(name);
    if (!p || stale()) return false;
    style(); box.classList.add("kc-trend"); box.replaceChildren(); box.hidden = false;
    const [nk, nt, ne] = p.n, head = el("div", "tr-head"), sum = el("p", "tr-sum");
    head.append(el("h2", "", `「${name}」 연구 동향`), el("span", "tr-draft", "시안"));
    const part = (label, n, extra) => { const s = el("span"); s.append(`${label} `, el("b", "", `${n.toLocaleString()}편`), extra || ""); return s; };
    sum.append(part("학술지 논문", nk), " · ", part("박사논문", nt, p.tm ? ` (본문에 이름이 나오는 논문 ${p.tm.toLocaleString()}편)` : ""), " · ", part("현장비평", ne));
    const grid = el("div", "tr-grid"), left = el("div"), right = el("div");
    left.append(el("h3", "", "연도별 편수")); grid.append(left, right); box.append(head, sum, grid);
    chart(left, p);
    if (p.kw && p.kw.length) {
      const b = el("div", "tr-block"); b.append(el("h3", "", "학술지 논문의 저자 키워드"), chips("전체", p.kw.slice(0, 12), k => q(`${name} ${k}`)));
      for (const [label, n, items] of p.kp || []) if (items.length) b.append(chips(`${label} · ${n}편`, items, k => q(`${name} ${k}`)));
      right.append(b);
    }
    if ((p.tc && p.tc.length) || (p.ec && p.ec.length)) {
      const b = el("div", "tr-block"); b.append(el("h3", "", "박사논문·현장비평에서 함께 붙은 개념어"));
      if (p.tc && p.tc.length) b.append(chips("박사논문", p.tc, k => q(`${name} ${k}`)));
      if (p.ec && p.ec.length) b.append(chips("현장비평", p.ec, k => q(`${name} ${k}`)));
      right.append(b);
    }
    if (p.co && p.co.length) { const b = el("div", "tr-block"); b.append(el("h3", "", "함께 다뤄진 인물"), chips("세 갈래 합", p.co, k => q(k), "who t-writer")); right.append(b); }
    if (p.top && p.top.length) {
      const b = el("div", "tr-block"), ol = el("ol", "tr-top"); b.append(el("h3", "", "많이 인용된 학술지 논문"));
      for (const [id, title, authors, journal, year, c] of p.top) {
        const li = el("li"), d = el("div"), a = el("a", "", title);
        if (/^ART\d{6,12}$/.test(id)) { a.href = `https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=${id}`; a.target = "_blank"; a.rel = "noopener noreferrer"; }
        d.append(a, el("small", "", [authors, journal ? `『${journal}』` : "", year].filter(Boolean).join(" · "))); li.append(d, el("span", "ct", `인용 ${c}`)); ol.append(li);
      }
      b.append(ol); right.append(b);
    }
    const foot = el("p", "tr-foot");
    foot.textContent = `제목에 이름이 있거나 저자 키워드가 그 이름인 학술지 논문(2000년 이후), 그 인물을 비중 있게 다룬 박사논문, 그 인물을 다룬 비평 글을 센 것입니다.`
      + (nk ? ` 저자 키워드는 ${nk}편 가운데 ${p.kc || 0}편에서 확인했습니다.` : "")
      + ` 인용 수는 수집한 현대문학 논문 안에서 센 값입니다. 같은 이름의 다른 사람은 가르지 못하고, 자동 집계라 빠지거나 잘못 든 글이 있을 수 있습니다.`;
    box.append(foot);
    return true;
  }
  return { render, load, shard };
})();
