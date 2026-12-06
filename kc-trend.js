/* 인물별 연구 동향 띠 (시안, 2026-12-06) — 통합검색에서 이름을 찾으면 그 인물이 어떻게 연구돼 왔는지를 함께 보인다.
   자료: site/data/trend/NN.json (build_name_trends.py — 세기만 한 집계, 생성형 모델 없음). 이름 하나에 작은 묶음 하나만 받는다.
   구성: 머리(이름·한 줄 요약·세 갈래 편수) → 연표(세 갈래를 한 연도 축에) → 키워드의 변화 표 · 함께 다뤄진 인물 · 많이 인용된 논문.
   한 줄 요약은 정해 둔 틀에 숫자를 넣은 것이다(지어내는 문장이 아니다).
   var 로 둔다(다른 스크립트가 globalThis.KcTrend 로 찾는다 — kc-recommend.js 와 같은 까닭). */
var KcTrend = (() => {
  const NS = 64, LAST = 2026;
  // 색은 사이트 체계(kc.css)를 그대로 쓴다: 흰 바탕·먹색·강조색 하나, 개체 유형별 고정 색.
  //   연표의 막대 = 먹색, 가장 많은 해만 강조색 · 키워드 = 개념어 색(--t-concept) · 함께 다뤄진 인물 = 작가 색(--t-writer) — 아래 현장비평 칸의 태그 색과 같다
  const KW = "var(--t-concept)", WHO = "var(--t-writer)";
  const PERIODS = ["2000년대", "2010년대", "2020년대"];          // build_name_trends.py 의 PERIODS 와 같은 순서
  const SERIES = [["k", "학술지 논문", 2000], ["t", "박사논문", 0], ["e", "현장비평", 0]];
  // build_name_trends.py 의 shard() 와 같아야 한다
  const shard = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0; return h % NS; };
  // 자료 주소에 이 스크립트의 판 번호(?v=)를 붙인다 — 자료 파일은 브라우저가 10분 + 일주일(옛 것을 먼저 보임) 동안 다시 쓰므로,
  // 묶음을 다시 만들어 배포할 때 화면의 판 번호를 올리면 자료도 새로 받는다(2026-12-06: 배포 전 묶음에 성(al)이 없어 「발터 벤야민」이 고쳐지지 않았다)
  const VER = (() => { try { return new URL(document.currentScript.src).searchParams.get("v") || ""; } catch { return ""; } })();
  const files = new Map();
  // 찾을 때의 열쇠: 한글·숫자·영문만 남기고 붙여 쓴다(「발터 벤야민」 → 발터벤야민). build_name_trends.py 의 key_of() 와 같아야 한다
  const key = s => String(s || "").toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
  const entry = async k => {
    const f = String(shard(k)).padStart(2, "0");
    if (!files.has(f)) files.set(f, fetch(`/site/data/trend/${f}.json${VER ? `?v=${VER}` : ""}`).then(r => r.ok ? r.json() : {}).catch(() => { files.delete(f); return {}; }));
    return (await files.get(f))[k] || null;
  };
  // 이름·주제어 → 묶음(없으면 null). {to} 는 다른 묶음을 가리킨다(벤야민 → 발터벤야민). 돌려주는 묶음에는 보일 이름(name)을 붙인다.
  const load = async name => {
    let k = key(name); if (k.length < 2) return null;
    let p = await entry(k);
    if (p && p.to) { k = p.to; p = await entry(k); }
    return p && p.n ? { ...p, name: p.nm || k } : null;
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (tag, attrs, text) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const q = s => `/search.html?q=${encodeURIComponent(s)}`;
  const num = n => Number(n).toLocaleString();
  const CSS = `
.kc-trend{margin:8px 0 44px;padding:0 0 26px;border-bottom:1px solid var(--line)}
.kc-trend[hidden]{display:none}
.kc-trend .tr-upper{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,8fr);gap:14px 30px;align-items:stretch}
.kc-trend .tr-head{display:flex;flex-direction:column;justify-content:space-between;gap:20px;padding:4px 0 0}
.kc-trend .tr-eye{font-size:13px;font-weight:600;letter-spacing:.04em;color:var(--accent);margin:0 0 6px;display:flex;align-items:center;gap:8px}
.kc-trend .tr-eye{flex-wrap:wrap}
.kc-trend .tr-eye[hidden]{display:none}
.kc-trend .tr-eye em{font-style:normal;font-weight:400;letter-spacing:0;color:var(--muted);font-size:12.5px}
.kc-trend .tr-eye a.tr-try{font-weight:500;letter-spacing:0;color:var(--ink);font-size:12.5px;white-space:nowrap}
.kc-trend .tr-eye a.tr-try:hover{color:var(--accent)}
.kc-trend .tr-eye span{font-size:11.5px;font-weight:500;letter-spacing:0;color:var(--muted);border:1px solid var(--line-2);border-radius:999px;padding:0 8px}
.kc-trend h2{font-size:32px;line-height:1.15;letter-spacing:-.8px;margin:0 0 10px}
.kc-trend h2.tr-embed{font-size:22px;letter-spacing:-.4px}
.kc-trend .tr-lead{font-size:15.5px;line-height:1.65;color:var(--ink);margin:0;max-width:34em}
.kc-trend .tr-lead b{font-weight:700}
.kc-trend .tr-stats{display:flex;gap:8px;margin:0}
.kc-trend .tr-stats div{border:1px solid var(--line);border-radius:var(--r);padding:12px 14px 11px;flex:1;min-width:0}
.kc-trend .tr-stats dd{margin:0;font-size:28px;line-height:1.1;font-weight:700;letter-spacing:-.6px;font-variant-numeric:tabular-nums}
.kc-trend .tr-stats dd small{font-size:13px;font-weight:500;letter-spacing:0;color:var(--muted);margin-left:2px}
.kc-trend .tr-stats dt{font-size:12.5px;color:var(--muted);margin-top:3px}
.kc-trend .tr-stats dt small{display:block;font-size:11.5px}
.kc-trend .tr-card{border:1px solid var(--line);border-radius:var(--r);padding:18px 20px 16px;min-width:0}
.kc-trend .tr-card>header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 16px;margin-bottom:10px}
.kc-trend h3{font-size:14px;font-weight:700;margin:0}
.kc-trend h3 small{font-size:12px;font-weight:400;color:var(--muted);margin-left:6px}
.kc-trend .tr-read{font-size:12.5px;color:var(--muted);margin:0;font-variant-numeric:tabular-nums;min-height:1.6em}
.kc-trend .tr-read b{color:var(--ink);font-weight:700}
.kc-trend .tr-read i{font-style:normal;margin-left:10px}
.kc-trend svg{display:block;width:100%;overflow:visible;touch-action:pan-y}
.kc-trend svg text{font:11.5px var(--sans,system-ui);fill:var(--muted)}
.kc-trend svg text.ln{fill:var(--ink);font-weight:700}
.kc-trend svg text.pk{fill:var(--ink);font-weight:700;font-size:11px}
.kc-trend details{font-size:12.5px;color:var(--muted)}
.kc-trend details summary{cursor:pointer;width:fit-content}
.kc-trend details summary:hover{color:var(--ink)}
.kc-trend details.tr-tbl{margin-top:8px}
.kc-trend details.tr-tbl table{border-collapse:collapse;margin-top:8px}
.kc-trend details.tr-tbl th,.kc-trend details.tr-tbl td{padding:2px 14px 2px 0;text-align:right;font-weight:400;font-variant-numeric:tabular-nums}
.kc-trend details.tr-tbl th{color:var(--ink);font-weight:600}
.kc-trend details.tr-fold{margin-top:14px}
.kc-trend details.tr-fold>summary{font-size:13px;font-weight:600;color:var(--ink);padding:2px 4px;list-style-position:inside}
.kc-trend details.tr-fold>summary small{font-weight:400;color:var(--muted);margin-left:6px}
.kc-trend details.tr-fold[open]>summary small{display:none}
.kc-trend .tr-low{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:14px;margin-top:10px}
.kc-trend table.tr-kw{width:100%;border-collapse:separate;border-spacing:0 3px;font-size:13px;table-layout:fixed}
.kc-trend table.tr-kw col.c{width:17%}.kc-trend table.tr-kw col.t{width:9%}
.kc-trend table.tr-kw thead th{font-size:11.5px;font-weight:600;color:var(--ink);text-align:center;padding:0 0 4px;line-height:1.3;white-space:nowrap;letter-spacing:-.3px}
.kc-trend table.tr-kw thead th small{display:block;font-weight:400;color:var(--muted)}
.kc-trend table.tr-kw tbody th{text-align:left;font-weight:500;padding:0 8px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kc-trend table.tr-kw tbody th a:hover{color:${KW}}
.kc-trend table.tr-kw td{padding:0 2px;text-align:center}
.kc-trend table.tr-kw td.tot{color:var(--muted);font-variant-numeric:tabular-nums;text-align:right;padding-right:0}
.kc-trend .tr-cell{display:block;height:24px;line-height:24px;border-radius:6px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--ink);background:var(--panel)}
.kc-trend .tr-cell.z{background:none;color:var(--line-2);font-weight:400}
.kc-trend .tr-cell.l1{background:color-mix(in oklab,${KW} 12%,white)}
.kc-trend .tr-cell.l2{background:color-mix(in oklab,${KW} 28%,white)}
.kc-trend .tr-cell.l3{background:color-mix(in oklab,${KW} 52%,white)}
.kc-trend .tr-cell.l4{background:${KW};color:#fff}
.kc-trend td:hover .tr-cell:not(.z){outline:2px solid var(--ink);outline-offset:1px}
.kc-trend .tr-key{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;font-size:11.5px;color:var(--muted);margin:10px 0 0}
.kc-trend .tr-key span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.kc-trend .tr-key i{display:inline-block;width:14px;height:10px;border-radius:3px}
.kc-trend .tr-more{font-size:12.5px;line-height:1.75;color:var(--muted);margin:10px 0 0}
.kc-trend .tr-more b{font-weight:600;color:var(--ink);margin-right:6px}
.kc-trend .tr-more a{color:var(--ink)}
.kc-trend .tr-more a:hover{color:${KW}}
.kc-trend ul.tr-who{list-style:none;margin:2px 0 0;padding:0;font-size:13.5px}
.kc-trend ul.tr-who li{display:grid;grid-template-columns:5.2em minmax(0,1fr) 2.4em;gap:10px;align-items:center;padding:4px 0}
.kc-trend ul.tr-who a{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kc-trend ul.tr-who a:hover{color:${WHO}}
.kc-trend ul.tr-who .track{height:8px;background:var(--panel);border-radius:4px;overflow:hidden}
.kc-trend ul.tr-who .bar{height:100%;border-radius:4px;background:${WHO};min-width:3px}
.kc-trend ul.tr-who .ct{text-align:right;color:var(--muted);font-size:12.5px;font-variant-numeric:tabular-nums}
.kc-trend ol.tr-top{list-style:none;margin:0;padding:0;font-size:13.5px;counter-reset:n}
.kc-trend ol.tr-top li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:8px 0;border-top:1px solid var(--line)}
.kc-trend ol.tr-top li:first-child{border-top:0;padding-top:2px}
.kc-trend ol.tr-top a{font-weight:500;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.kc-trend ol.tr-top a:hover{color:var(--accent)}
.kc-trend ol.tr-top small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
.kc-trend ol.tr-top .ct{text-align:right;font-size:18px;font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums}
.kc-trend ol.tr-top .ct small{font-size:11px;font-weight:400;margin:0}
.kc-trend details.tr-how{margin:14px 4px 0}
.kc-trend details.tr-how p{margin:6px 0 0;line-height:1.7;max-width:70em}
@media(max-width:1020px){.kc-trend .tr-upper{grid-template-columns:1fr}}
@media(max-width:760px){.kc-trend h2{font-size:26px}.kc-trend .tr-stats div{padding:10px 12px}.kc-trend .tr-stats dd{font-size:24px}.kc-trend .tr-card{padding:14px 14px 12px}.kc-trend .tr-low{grid-template-columns:1fr}}`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; const s = el("style"); s.textContent = CSS; document.head.append(s); };

  // 한 줄 요약: 정해 둔 틀에 숫자를 넣는다
  function lead(p) {
    const out = el("p", "tr-lead"), [nk, nt, ne] = p.n, yk = (p.y && p.y.k) || {}, topic = p.t === "c";
    const say = (...parts) => out.append(...parts.map(x => Array.isArray(x) ? el("b", "", x[0]) : x));
    if (nk >= 5) {
      const [py, pc] = Object.entries(yk).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      if (pc / nk >= .3) say(`학술지 논문 ${num(nk)}편 가운데 `, [`${pc}편이 ${py}년`], "에 나왔습니다.");
      else say("학술지 논문이 가장 많이 나온 해는 ", [`${py}년(${pc}편)`], "입니다.");
      const pn = p.pn || [], last = pn.length - 1;
      if (last > 0 && pn[last] && pn.slice(0, last).some(Boolean)) {
        const fresh = (p.kw || []).filter(([, , c]) => c[last] >= 2 && c.slice(0, last).every(x => !x)).slice(0, 3).map(x => x[0]);
        if (fresh.length) say(` ${PERIODS[last]}에 새로 붙은 키워드는 `, [fresh.map(k => `「${k}」`).join("·")], "입니다.");
        else if (pn.filter(Boolean).every(x => x >= 30) && pn[last - 1]) {   // 논문이 넉넉하면: 바로 앞 시기와 견줘 비중(그 시기 논문 가운데 비율)이 1.5%p 넘게 늘거나 준 키워드
          const d = (p.kw || []).map(([k, , c]) => [k, c[last] / pn[last] - c[last - 1] / pn[last - 1], c[last]]), names = a => a.slice(0, 2).map(x => `「${x[0]}」`).join("·");
          const up = d.filter(x => x[1] >= .015 && x[2] >= 3).sort((a, b) => b[1] - a[1]), down = d.filter(x => x[1] <= -.015).sort((a, b) => a[1] - b[1]);
          if (up.length && down.length) say(` ${PERIODS[last]}에는 `, [names(up)], "의 비중이 늘고 ", [names(down)], "의 비중이 줄었습니다.");
          else if (up.length) say(` ${PERIODS[last]}에는 `, [names(up)], "의 비중이 늘었습니다.");
          else if (down.length) say(` ${PERIODS[last]}에는 `, [names(down)], "의 비중이 줄었습니다.");
        }
      }
    } else say(topic ? `박사논문 ${num(nt)}편과 현장비평 ${num(ne)}편에 붙어 있고, 학술지 논문은 ${num(nk)}편입니다.` : `박사논문 ${num(nt)}편과 현장비평 ${num(ne)}편에서 다뤘고, 학술지 논문은 ${num(nk)}편입니다.`);
    return out;
  }

  // 연표: 세 갈래를 한 연도 축에 층층이. 세로 눈금은 갈래마다 따로(편수의 크기가 서로 달라 한 축에 놓지 않는다), 꼭대기는 적어도 5편.
  function timeline(card, p) {
    const rows = SERIES.filter(([k]) => p.y && p.y[k] && Object.keys(p.y[k]).length);
    if (!rows.length) return false;
    const all = rows.flatMap(([k]) => Object.keys(p.y[k]).map(Number));
    const x0 = Math.floor(Math.min(...all) / 10) * 10, x1 = Math.max(LAST, ...all), n = x1 - x0 + 1;
    const head = el("header"), read = el("p", "tr-read"), holder = el("div"), idle = "막대에 손을 올리면 그 해의 편수가 보입니다";
    head.append(el("h3", "", "연도별 편수"), read); read.textContent = idle; card.append(head, holder);
    const lanes = rows.map(([k, label, from], i) => {
      const data = p.y[k], total = Object.values(data).reduce((a, b) => a + b, 0), peak = Object.entries(data).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      // sole: 가장 많은 해가 하나뿐인가 — 같은 편수의 해가 여럿이면 어느 해도 강조색으로 칠하지 않는다
      return { k, label, from, data, total, max: peak[1], top: Math.max(5, peak[1]), peak: +peak[0], sole: Object.values(data).filter(c => c === peak[1]).length === 1, h: i === 0 ? 84 : 38 };
    });
    const LBL = 18, GAP = 12, AX = 20, uid = "trh" + Math.random().toString(36).slice(2, 8);
    const readout = y => {
      read.replaceChildren(el("b", "", `${y}년`));
      for (const l of lanes) { const i = el("i"); i.append(`${l.label} `, el("b", "", l.from && y < l.from ? "–" : String(l.data[y] || 0))); read.append(i); }
    };
    const draw = () => {
      const W = Math.max(240, Math.floor(holder.clientWidth)), step = W / n, bw = Math.max(1.5, Math.min(16, step - 2));
      const H = lanes.reduce((s, l) => s + LBL + l.h + GAP, 0) - GAP + AX, x = y => (y - x0) * step;
      const every = step * 10 >= 46 ? 10 : step * 20 >= 46 ? 20 : 50;
      const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": lanes.map(l => `${l.label} ${l.total}편, 가장 많은 해 ${l.peak}년 ${l.max}편`).join(" · ") });
      const defs = svg("defs", {}), pat = svg("pattern", { id: uid, width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
      pat.append(svg("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: "var(--line-2)", "stroke-width": 1.5 })); defs.append(pat); s.append(defs);
      const band = svg("rect", { x: 0, y: 0, width: Math.max(step, 3), height: H - AX, fill: "var(--accent)", opacity: 0, rx: 2 }); s.append(band);
      let top = 0;
      for (const l of lanes) {
        const y0 = top + LBL, base = y0 + l.h, lab = svg("text", { x: 0, y: top + 12, class: "ln" }, l.label);
        lab.append(svg("tspan", { dx: 6, "font-weight": 400, fill: "var(--muted)" }, `${num(l.total)}편`)); s.append(lab);
        if (l.from > x0) {   // 수집 범위 밖인 구간
          s.append(svg("rect", { x: 0, y: y0, width: x(l.from) - 1, height: l.h, fill: `url(#${uid})`, opacity: .55 }));
          if (x(l.from) > 190) s.append(svg("text", { x: x(l.from) - 8, y: base - 7, "text-anchor": "end" }, `${l.from}년 이전은 수집 범위 밖`));
        }
        for (let y = Math.ceil(x0 / every) * every; y <= x1; y += every) s.append(svg("line", { x1: x(y), x2: x(y), y1: y0, y2: base, stroke: "var(--line)", "stroke-width": 1 }));
        s.append(svg("line", { x1: 0, x2: W, y1: base + .5, y2: base + .5, stroke: "var(--line-2)", "stroke-width": 1 }));
        const scale = c => Math.max(2, c / l.top * (l.h - 14));
        for (const [yy, c] of Object.entries(l.data)) {
          const h = scale(c), bx = x(+yy) + (step - bw) / 2, r = Math.min(3, bw / 2, h);
          s.append(svg("path", { d: `M${bx},${base}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`, fill: l.sole && +yy === l.peak ? "var(--accent)" : "var(--ink)" }));
        }
        s.append(svg("text", { x: Math.min(W - 10, Math.max(10, x(l.peak) + step / 2)), y: base - scale(l.max) - 4, "text-anchor": "middle", class: "pk" }, l.max));
        top = base + GAP;
      }
      for (let y = Math.ceil(x0 / every) * every; y <= x1; y += every) s.append(svg("text", { x: x(y), y: H - 5, "text-anchor": y === x0 ? "start" : "middle" }, y));
      // 연표 어디든 손을 올리면 그 해의 세 갈래 편수를 한 줄로 읽는다(막대를 정확히 겨누지 않아도 된다)
      const hit = svg("rect", { x: 0, y: 0, width: W, height: H, fill: "transparent" });
      const move = e => { const b = s.getBoundingClientRect(), yy = Math.min(x1, Math.max(x0, x0 + Math.floor((e.clientX - b.left) / b.width * n)));
        band.setAttribute("x", x(yy)); band.setAttribute("opacity", .12); readout(yy); };
      hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
      hit.addEventListener("pointerleave", () => { band.setAttribute("opacity", 0); read.textContent = idle; });
      s.append(hit); holder.replaceChildren(s);
    };
    draw();
    if (globalThis.ResizeObserver) { let w = holder.clientWidth; new ResizeObserver(() => { if (Math.abs(holder.clientWidth - w) > 4) { w = holder.clientWidth; draw(); } }).observe(holder); }
    // 표로 보기(같은 숫자)
    const years = [...new Set(all)].sort((a, b) => a - b), d = el("details", "tr-tbl"), t = el("table"), hr = el("tr");
    d.append(el("summary", "", "표로 보기")); hr.append(el("th", "", "연도"), ...rows.map(r => el("th", "", r[1]))); t.append(hr);
    for (const y of years) { const tr = el("tr"); tr.append(el("td", "", y), ...rows.map(([k]) => el("td", "", p.y[k][y] || ""))); t.append(tr); }
    d.append(t); card.append(d);
    return true;
  }

  // 키워드의 변화: 줄 = 키워드(처음 나온 시기 순), 칸 = 시기. 칸의 숫자는 편수, 색은 그 시기 논문 가운데 비율(시기마다 논문 수가 달라서).
  function keywords(card, p, name) {
    const pn = p.pn || [], rows = (p.kw || []).filter(r => Array.isArray(r[2])).map(([k, c, per]) => ({ k, c, per, first: per.findIndex(Boolean) }))
      .slice(0, 8).sort((a, b) => a.first - b.first || b.c - a.c);
    if (!rows.length) return false;
    const head = el("header"), h = el("h3", "", p.t === "c" ? "함께 붙는 키워드의 변화" : "키워드의 변화"); h.append(el("small", "", "학술지 논문의 저자 키워드")); head.append(h); card.append(head);
    // 색: 시기마다 논문이 넉넉하면(30편 이상) 그 시기 논문 가운데 비율로 — 논문이 많은 시기가 통째로 진해지지 않게. 적으면 비율이 한두 편에 출렁이므로 편수 그대로.
    const byShare = pn.filter(Boolean).every(x => x >= 30);
    const share = (c, i) => pn[i] ? c / pn[i] : 0, tone = (c, i) => byShare ? share(c, i) : c, top = Math.max(...rows.flatMap(r => r.per.map(tone)), 1e-9);
    const t = el("table", "tr-kw"), cg = el("colgroup"), th = el("thead"), hr = el("tr"), tb = el("tbody");
    cg.append(el("col"), ...PERIODS.map(() => el("col", "c")), el("col", "t")); hr.append(el("th"));
    PERIODS.forEach((label, i) => { const c = el("th", "", label); c.scope = "col"; c.append(el("small", "", `${pn[i] || 0}편`)); hr.append(c); });
    hr.append(el("th", "", "계")); th.append(hr);
    for (const r of rows) {
      const tr = el("tr"), rh = el("th"), a = el("a", "", r.k); a.href = q(`${name} ${r.k}`); a.title = `「${name} ${r.k}」로 다시 찾기`; rh.scope = "row"; rh.append(a); tr.append(rh);
      r.per.forEach((c, i) => { const td = el("td"), s = share(c, i), cell = el("span", "tr-cell " + (c ? "l" + Math.max(1, Math.ceil(tone(c, i) / top * 4)) : "z"), c ? c : "·");
        if (c) td.title = `${PERIODS[i]} ${pn[i]}편 가운데 ${c}편 (${Math.round(s * 100)}%)`; td.append(cell); tr.append(td); });
      tr.append(el("td", "tot", r.c)); tb.append(tr);
    }
    t.append(cg, th, tb); card.append(t);
    const key = el("p", "tr-key"), sw = el("span");
    sw.append(byShare ? "낮음" : "적음", ...[12, 28, 52, 100].map(m => { const i = el("i"); i.style.background = `color-mix(in oklab,${KW} ${m}%,white)`; return i; }), byShare ? "높음" : "많음");
    key.append(sw, el("span", "", byShare ? "색은 그 시기 논문 가운데 비율 · 숫자는 편수" : "색과 숫자 모두 편수"));
    card.append(key);
    const more = (label, items) => { if (!items || !items.length) return; const m = el("p", "tr-more"); m.append(el("b", "", label));
      items.slice(0, 7).forEach(([k], i) => { const a = el("a", "", k); a.href = q(`${name} ${k}`); m.append(i ? " · " : "", a); }); card.append(m); };
    more("박사논문 태그", p.tc); more("비평 개념어", p.ec);
    return true;
  }

  function people(card, p) {
    if (!p.co || !p.co.length) return false;
    const head = el("header"), h = el("h3", "", p.t === "c" ? "많이 다뤄진 인물" : "함께 다뤄진 인물"); h.append(el("small", "", p.t === "c" ? "이 주제의 논문·글에서" : "같은 논문·글에서")); head.append(h); card.append(head);
    const ul = el("ul", "tr-who"), max = p.co[0][1];
    for (const [who, c] of p.co.slice(0, 7)) {
      const li = el("li"), a = el("a", "", who), wrap = el("div", "track"), bar = el("div", "bar"); a.href = q(who); a.title = `「${who}」 찾기`;
      bar.style.width = `${Math.max(2, c / max * 100)}%`; wrap.append(bar); li.append(a, wrap, el("span", "ct", c)); ul.append(li);
    }
    card.append(ul); return true;
  }

  function cited(card, p) {
    if (!p.top || !p.top.length) return false;
    const head = el("header"), h = el("h3", "", "많이 인용된 학술지 논문"); head.append(h); card.append(head);
    const ol = el("ol", "tr-top");
    for (const [id, title, authors, journal, year, c] of p.top.slice(0, 3)) {
      const li = el("li"), d = el("div"), a = el("a", "", title), ct = el("span", "ct", c); ct.append(el("small", "", "회 인용"));
      if (/^ART\d{6,12}$/.test(id)) { a.href = `https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=${id}`; a.target = "_blank"; a.rel = "noopener noreferrer"; }
      d.append(a, el("small", "", [authors, journal ? `『${journal}』` : "", year].filter(Boolean).join(" · "))); li.append(d, ct); ol.append(li);
    }
    card.append(ol); return true;
  }

  // name 의 묶음이 있으면 box 를 채우고 true. stale() 이 참이면(그사이 다른 질문) 그리지 않는다.
  // opts.example: 질문이 없는 첫 화면에 띄우는 예시 — 「예시」라고 밝히고 그 이름으로 찾아보는 링크를 단다.
  // opts.embed: 인물 화면에 끼워 넣을 때 — 큰 이름 대신 「연구 동향」을 제목으로 쓴다. opts.need: 묶음이 있어도 이 조건이 거짓이면 그리지 않는다.
  async function render(name, box, stale = () => false, opts = {}) {
    const p = await load(name);
    if (!p || stale() || (opts.need && !opts.need(p))) return false;
    name = p.name; const topic = p.t === "c";
    style(); box.classList.add("kc-trend"); box.replaceChildren(); box.hidden = false;
    const [nk, nt, ne] = p.n, head = el("div", "tr-head"), title = el("div"), eye = el("p", "tr-eye", "연구 동향"), stats = el("dl", "tr-stats");
    if (topic) eye.append(el("span", "", "주제")); eye.append(el("span", "", "시안"));
    if (opts.example) { const a = el("a", "tr-try", `「${name}」으로 찾아보기 →`); a.href = q(name); eye.append(el("em", "", "예시 · 사람 이름이나 주제어를 찾으면 연구 동향이 이렇게 함께 보입니다"), a); }
    if (opts.embed) { eye.hidden = true; title.append(eye, el("h2", "tr-embed", "연구 동향"), lead(p)); } else title.append(eye, el("h2", "", name), lead(p));
    const stat = (n, label, sub) => { const d = el("div"), dd = el("dd", "", num(n)), dt = el("dt", "", label); dd.append(el("small", "", "편")); if (sub) dt.append(el("small", "", sub)); d.append(dd, dt); stats.append(d); };
    stat(nk, "학술지 논문"); stat(nt, "박사논문", p.tm ? `본문 언급 ${num(p.tm)}편` : ""); stat(ne, "현장비평", topic ? "개념어로 붙은 글" : "다루거나 인용한 글");
    const upper = el("div", "tr-upper"), tl = el("section", "tr-card");
    head.append(title, stats); upper.append(head, tl); box.append(upper);   // 붙인 뒤에 그린다(연표가 제 너비를 재야 한다)
    if (!timeline(tl, p)) tl.remove();
    const low = el("div", "tr-low");
    for (const fn of [c => keywords(c, p, name), c => people(c, p), c => cited(c, p)]) { const c = el("section", "tr-card"); if (fn(c)) low.append(c); }
    if (low.childElementCount) {   // 아래 세 칸은 접힌 채로 시작한다(검색 결과가 멀리 밀리지 않게) — 접힌 줄에 키워드 몇 개를 맛보기로 보이고, 펼치거나 접은 선택은 기억한다
      const fold = el("details", "tr-fold"), sum = el("summary", "", "키워드 · 인물 · 많이 인용된 논문"), taste = (p.kw || []).slice(0, 5).map(x => x[0]).join(" · ");
      sum.append(el("small", "", taste ? `펼치기 — ${taste} …` : "펼치기"));
      let saved = null; try { saved = localStorage.getItem("kc-trend-fold"); } catch {}
      fold.open = saved === "open";
      sum.addEventListener("click", () => { try { localStorage.setItem("kc-trend-fold", fold.open ? "closed" : "open"); } catch {} });
      fold.append(sum, low); box.append(fold);
    }
    const how = el("details", "tr-how"); how.append(el("summary", "", "집계 방법과 한계"));
    how.append(el("p", "", (topic ? `저자 키워드가 이 말이거나 제목에 이 말이 낱말로 있는 학술지 논문(KCI 현대문학 논문, 2000년 이후), 공개 태그나 제목에 이 말이 있는 박사논문, 이 말이 개념어로 붙은 비평 글을 센 것입니다.`
      : `제목에 이름이 있거나 저자 키워드가 그 이름인 학술지 논문(KCI, 2000년 이후), 그 인물을 비중 있게 다룬 박사논문, 그 인물을 다루거나 인용한 비평 글을 센 것입니다. 띄어 쓴 외국 이름은 온이름과, 겹치지 않을 때의 성으로 셉니다.`)
      + (nk ? ` 저자 키워드는 ${num(nk)}편 가운데 ${num(p.kc || 0)}편에서 확인했습니다.` : "")
      + ` 인용 횟수는 수집한 현대문학 논문 안에서 센 값입니다. 같은 이름의 다른 사람은 가르지 못하고, 자동 집계라 빠지거나 잘못 든 글이 있을 수 있습니다. 한 줄 요약은 이 숫자를 정해 둔 틀에 넣은 것입니다.`));
    box.append(how);
    return true;
  }
  return { render, load, shard, key };
})();
