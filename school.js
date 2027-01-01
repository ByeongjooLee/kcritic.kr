// 학풍(學風) 탭 — 학맥 위에 연구 주제를 얹는다 (2026-11-02, 2026-11-22 「주제로 보기」를 기본 보기로)
// 데이터: /site/data/school-style-public.json (export_school_style.py → export_school_style_k20.py). 벡터·초록·본문은 들어 있지 않고,
// 2차원 좌표(t-SNE)·토픽 비중(정식 LDA 20개, 교수·논문마다 상위 5개)·잔차 유사도·지도교수 순위·공개 서지만 쓴다. 교수 간 지도 간선은 같은 파일의 edges.
// 보기 둘: topic = 주제를 골라 그 주제의 낱말·계보·박사논문을 본다(기본) / map = 교수·논문 지도 + 계보별 주제 분포 + 관계 효과 표(처음 만든 화면).
// 학풍을 열면 지도 보기·영역 16개가 기본이다(2026-12-26 연구자 「학풍 눌렀을 때 16개가 기본페이지로」). ?view=topic|map 으로 보기를 고르고(마지막 보기를 기억하던 localStorage 는 쓰지 않는다), ?topic= 만 있으면 주제 보기.
// 지도의 가중치(2026-12-12): 교수 점 크기 기준(sizeBy) · 고른 주제의 비중만큼 점 크기·진하기(topicFocus + topicGrade, 주소 ?tw=) ·
// 지도교수→논문 선 굵기 = 그 논문에서 지도교수 묶음의 순위(lineWeight) · 그 선을 모두 그리기(allLines). 모두 공개 JSON 에 이미 있는 값만 쓴다.
// 교수 사이 유사도(2026-12-12, export_school_style_profsim.py): professors[].near = 닮은 교수 8명과 z, edges[].w = 지도 간선 두 끝의 z.
// 연구 분야 군집(같은 스크립트): professors[].cluster · theses[].cluster · clusters[] — 색 기준 「군집」, 범례를 누르면 그 군집만(clusterFocus), 아래 「군집과 계보」 표.
// 계보 사이의 닮음(같은 스크립트): lineage_net = {nodes, matrix, check} — 지도 아래 「계보 사이의 닮음」 연결망(renderLnet).
// 영역(2026-12-26): export_school_style_areas.py 가 지도 좌표를 Ward 로 6·10·16개(층이 이어짐)로 나누고 연구자가 확인한 이름을 붙여 D.areas 와 점마다 area=[6,10,16 층 번호]로 싣는다.
//   이름표(placeLabels: 제 영역 테두리 안, 서로 안 겹침, 자리가 없으면 숨김) · 점 설명 · 점 상세 · 영역 요약(showArea: 이름 근거·위아래 층·이름 낱말이 든 논문)이 모두 이 이름을 쓴다.
//   「영역 고르기」(또는 Shift+끌기)로 네모를 그리면 그 안의 점을 토픽으로 요약한다.
// 교수 이름(상세·영역 요약·닮은 교수 목록)을 누르면 goProf: 지도가 그 교수 자리로 확대되고 고리와 큰 이름표(focusG)가 붙는다. 지도에서 교수 점을 눌러도 고리와 이름표가 붙는다.
// 학교 겹쳐 보기(2026-12-26): 학교(학위 대학)를 고르면 그 학교 박사논문이 지도 전체보다 빽빽한 자리를 빨간 선으로 긋고(drawSchool), 지도 아래 「학교별 주제 분포」 표(renderSchools)가 학교 × 영역 배수를 보인다.
// 논문 표본에서 따로 확인한 분석(2026-12-27): 관계 효과 표 아래 #checks — 학교·유사도 측정·김병준·천정환 서지 대조의 집계 표(renderChecks, 자료는 school-paper-checks-public.json).
// 선 굵기는 화면 픽셀 기준이다(CSS vector-effect: non-scaling-stroke) — 확대해도 굵어지지 않는다.
// 교수 간 지도 간선 굵기(edgeWeight) · 교수를 고르면 닮은 교수로 점선(sc-sim)과 상세의 목록 · 닮은 교수끼리 모두 잇기(simLinks: 서로 상위 3명 안, z ≥ SIM_MIN).
(() => {
const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'], OTHER = '#9aa6b8';
const SEQ = ["#fff4e8", "#ffe6cb", "#ffd6ad", "#ffc18a", "#ffad6b", "#ff954b", "#f57a29", "#e8590c", "#cb4907", "#b94006", "#a13605", "#882e07", "#702506"];
const REPS = [['bge', 'bge-m3'], ['ko_sroberta', 'ko-sroberta'], ['e5_large', 'e5-large'], ['mpnet_multilingual', 'MPNet'], ['tfidf', 'TF-IDF'], ['lsa300', 'LSA'], ['lda50', '토픽 50개'], ['lda20', '토픽 20개']];
const BAR = 'var(--accent)', VIEWS = ['topic', 'map'], PAGE = 20, MIN_LIN = 10, SMALL = .03;   // 막대 색(크기 = 한 가지 색) · 보기 · 논문 목록 한 번에 · 계보 최소 논문 수 · '작은 주제' 기준
const el = id => document.getElementById(id), fmt = n => Number(n).toLocaleString('ko-KR'), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = v => v == null ? '—' : (v * 100).toFixed(v * 100 >= 10 ? 0 : 1) + '%';
const sgn = v => v == null ? '—' : (v >= 0 ? '+' : '') + v.toFixed(4);
let D, P = new Map(), T = new Map(), L = new Map(), byAdv = new Map(), colorBy = 'root', lineageFocus = null, selected = null, showTheses = true, showEdges = true, query = '';
let topRoots = [], topUnis = [], rootColor = new Map(), uniColor = new Map();
let view = 'topic', topicSel = null, topicLin = null, topicShown = PAGE, showSmall = false, topicFocus = null, mapShown = false, TP = new Map();
let sizeBy = 'advisees', topicGrade = true, lineWeight = true, allLines = false, edgeWeight = true, simLinks = false;   // 가중치: 교수 점 크기 기준 · 주제 비중만큼 크고 진하게 · 선 굵기 = 닮음 순위 · 지도교수→논문 선 모두
const FULL = .5;   // 주제 비중이 이만큼이면 가장 크고 진하게
const SIM_MIN = 2, SIM_FULL = 4;   // 닮은 교수 잇기: z 가 이만큼 이상인 쌍만 · 이만큼이면 가장 굵게
let clusterFocus = null, CL = new Map();
let simPairs = [];   // 서로 상위 3명 안에 드는 교수 쌍 [a, b, z]
const svgNS = 'http://www.w3.org/2000/svg';
const VER = ((document.currentScript && document.currentScript.src || '').match(/[?&]v=([\w-]+)/) || [])[1];   // 자료도 이 스크립트의 판 번호로 받는다 — 다시 들른 브라우저가 캐시의 옛 자료를 새 화면에 붙이지 않게(2026-12-12)
const svg = el('map'), g = document.createElementNS(svgNS, 'g'); svg.append(g);
const adviseeG = document.createElementNS(svgNS, 'g'); adviseeG.setAttribute('class', 'sc-advisee-lines');   // 선택한 교수 → 그 제자 논문 선 (지도교수 효과가 '평균적 쏠림'임을 보이기 위해)
const simG = document.createElementNS(svgNS, 'g'); simG.setAttribute('class', 'sc-sim-lines');
const nameG = document.createElementNS(svgNS, 'g'); nameG.setAttribute('class', 'sc-pnames');   // 교수 이름은 모든 점 위 층에 둔다 — 뒤에 그린 점에 가리지 않게(2026-12-26 연구자 「노드 때문에 교수 이름이 가리지 않게」)
const focusG = document.createElementNS(svgNS, 'g'); focusG.setAttribute('class', 'sc-focus');   // 고른 교수의 자리를 크게: 고리와 큰 이름표(화면에서 늘 같은 크기)
let k = 1, tx = 0, ty = 0;   // 확대 배율·이동
const hullG = document.createElementNS(svgNS, 'g'); hullG.setAttribute('class', 'sc-region-hulls');   // 영역 테두리(점 아래)
const labelG = document.createElementNS(svgNS, 'g'); labelG.setAttribute('class', 'sc-region-labels');   // 영역 이름표(점 위)
let showRegions = true, regionK = 16, GTH = null, area = null, brushMode = false, brush = null;   // area = 지금 요약한 영역 {ids, title}

function colorOf(n) {
  if (colorBy === 'group') return n.group == null ? OTHER : (n.group === 7 ? OTHER : PALETTE[n.group]);
  if (colorBy === 'cluster') return n.cluster == null ? OTHER : PALETTE[n.cluster] || OTHER;
  if (colorBy === 'root') return rootColor.get(n.root) || OTHER;
  const u = n.unis ? n.unis[0] : n.uni; return uniColor.get(u) || OTHER;
}
function groupLabel(i) { const gr = D.groups.find(x => x.i === i); return gr ? gr.label : '기타'; }
function topicLabel(k, n = 3) { const t = TP.get(k); return t ? (t.name || t.words.slice(0, n).join('·')) : `t${k}`; }   // 번호(t2) 대신 상위 낱말. 연구자가 이름을 정하면 name 을 쓴다
function clusterLabel(i, n = 3) { const c = CL.get(i); return c ? `군집 ${i + 1} · ${topicLabel(c.topics[0][0], n)}` : ''; }   // 군집도 이름 없이 번호와 그 군집을 가르는 주제의 낱말로
function clusterTip(c) { return c.topics.map(([k, sh]) => `${topicLabel(k, 3)} ${pct(sh)}`).join(' / ') + ` · 교수 ${c.n}명 · 박사논문 ${fmt(c.n_theses)}편`; }
function nameOf(id) { return P.get(id)?.name || id; }
function share(n, k) { const h = n.topics && n.topics.find(([kk]) => kk === k); return h ? h[1] : 0; }   // 점마다 상위 5개 토픽만 실려 있어 그 밖은 0
function topicW(n) { return topicFocus != null && topicGrade ? Math.min(1, share(n, topicFocus) / FULL) : null; }   // 주제 비중 가중치(0~1), 가중치 보기가 아니면 null
function lineW(t) { return Math.max(0, 1 - Math.log(t.rank_all || D.summary.professors) / Math.log(D.summary.professors)); }   // 지도교수 묶음이 교수 전체 중 1위면 1, 꼴찌면 0 (순위의 로그)
function profR(p) {
  if (p.source === 'descendants') return 7;
  if (sizeBy === 'articles') return 4 + Math.min(6, Math.sqrt(p.n_articles || 0) * .65);
  if (sizeBy === 'resid') return 4 + 6 * Math.max(0, Math.min(1, (p.resid?.advisees ?? 0) / .07));
  return 5 + Math.min(4, Math.sqrt(p.n_advisees || 0));
}
function rootName(id) { return L.get(id)?.name || P.get(id)?.name || String(id ?? '').split(':').pop(); }   // 계보 이름: 뿌리 교수가 교수 목록에 없어도(표본 밖 상위 지도교수) 이름만 보인다

// ── 범례와 목록
function renderLegend() {
  el('legend').toggleAttribute('data-guide', colorBy !== 'cluster');   // 범례는 「설명 펼치기」 때만 보인다(2026-12-26 연구자 「그 설명 다 숨겨줘」). 군집 색일 때는 범례가 군집 고르기 단추라 늘 보인다
  const items = colorBy === 'group' ? D.groups.map(gr => [gr.i === 7 ? OTHER : PALETTE[gr.i], gr.label + (TP.get(gr.topic)?.review ? ' (검토 중)' : ''), gr.words.slice(0, 5).join(' · ')])
    : colorBy === 'root' ? [...topRoots.map(r => [rootColor.get(r), rootName(r) + ' 계보', '']), [OTHER, '그 밖의 계보', '']]
    : [...topUnis.map(u => [uniColor.get(u), u, '']), [OTHER, '그 밖의 대학', '']];
  const cl = colorBy === 'cluster' ? (D.clusters || []).map(c => `<button type="button" class="sc-leg${clusterFocus === c.i ? ' on' : clusterFocus != null ? ' off' : ''}" data-cluster="${c.i}" aria-pressed="${clusterFocus === c.i}" title="${esc(clusterTip(c))}"><i style="background:${PALETTE[c.i] || OTHER}"></i>${esc(clusterLabel(c.i))}${TP.get(c.topics[0][0])?.review ? ' (검토 중)' : ''} <small>${c.n}명</small></button>`).join('') + `<span><i style="background:${OTHER}"></i>군집 없음(KCI 묶음이 없거나 지금 학맥 자료에 없는 교수)</span>` : '';
  el('legend').innerHTML = (colorBy === 'cluster' ? cl : items.map(([c, l, t]) => `<span title="${esc(t)}"><i style="background:${c}"></i>${esc(l)}</span>`).join('')) +
    `<span><i class="small" style="background:${OTHER}"></i>박사논문(작은 점)</span><span><i class="virtual"></i>KCI 묶음 없는 상위 지도교수(제자 평균 위치)</span><span><s></s>교수→교수 지도 간선</span><span><s class="sim"></s>닮은 교수</span>`;
  el('legend').querySelectorAll('[data-cluster]').forEach(b => b.onclick = () => { const c = +b.dataset.cluster; clusterFocus = clusterFocus === c ? null : c; renderLegend(); paint(); markClusterCol(); });
}
function renderLineages() {
  const box = el('lineages'); box.innerHTML = '';
  for (const ln of D.lineages) {
    const b = document.createElement('button'); b.className = 'sc-lin' + (lineageFocus === ln.root ? ' on' : ''); b.type = 'button';
    b.innerHTML = `<i style="background:${rootColor.get(ln.root) || OTHER}"></i><strong>${esc(ln.name)} 계보</strong><span class="n">${fmt(ln.n_theses)}편</span><small>교수 ${ln.n_professors}명${ln.topics ? ' · ' + esc(ln.topics.slice(0, 2).map(([k]) => topicLabel(k, 2)).join(' / ')) : ''}</small>`;
    b.onclick = () => { lineageFocus = lineageFocus === ln.root ? null : ln.root; renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = !lineageFocus; };
    box.append(b);
  }
  el('lin-count').textContent = `계보 ${D.lineages.length}개 (박사논문 수 순)`;
}

// ── 지도 그리기
function draw() {
  nameG.innerHTML = '';
  g.innerHTML = '';
  if (showEdges) for (const e of D.edges) {
    const s = P.get(e.s), t = P.get(e.t); if (!s || !t) continue;
    const ln = document.createElementNS(svgNS, 'line'); ln.setAttribute('x1', s.x); ln.setAttribute('y1', s.y); ln.setAttribute('x2', t.x); ln.setAttribute('y2', t.y);
    ln.setAttribute('class', 'sc-edge ' + (e.status === '확정' ? 'confirmed' : e.status === '추론' ? 'inferred' : 'unconfirmed')); ln.dataset.s = e.s; ln.dataset.t = e.t;
    if (edgeWeight && e.w != null) { const w = Math.max(0, Math.min(1, e.w / SIM_FULL)); ln.style.strokeWidth = (.8 + 2 * w).toFixed(2); ln.style.strokeOpacity = (.35 + .65 * w).toFixed(2); ln.dataset.w = e.w; }
    g.append(ln);
  }
  if (showTheses) for (const t of D.theses) {
    const w = topicW(t), gr = node(t, 'thesis', w == null ? 2.6 : 1.8 + 4.2 * w); g.append(gr);
  }
  for (const p of D.professors) { const w = topicW(p); g.append(node(p, 'prof' + (p.source === 'descendants' ? ' virtual' : ''), profR(p) * (w == null ? 1 : .75 + .75 * w))); }
  g.append(nameG);
  drawRegions(); drawSchool();
  paint();
}

// ── 영역: 지도 조각과 이름 (export_school_style_areas.py 가 미리 나누고 이름을 붙여 D.areas 에 싣는다)
const LV = { 6: 0, 10: 1, 16: 2 };
function areaPoints() { return D.professors.filter(p => p.source !== 'descendants').concat([...T.values()]); }   // 제자 평균 위치에 둔 가상 교수는 넣지 않는다 · 공동지도 논문은 한 번만
function areaRows(K = regionK) { return D.areas?.levels?.[String(K)] || []; }
function areaOf(n, K = regionK) { const i = n && n.area ? n.area[LV[K]] : null; return i == null ? null : areaRows(K)[i] || null; }
function areaMembers(i, K = regionK) { return areaPoints().filter(n => n.area && n.area[LV[K]] === i); }
function evText(r) { return r.ev.map(([w, s, x]) => `${w} ${pct(s)}${x != null ? ` (전체의 ${x.toFixed(1)}배)` : ''}`).join(' · '); }
function theta(nodes) {   // 평균 토픽 비중(점마다 상위 5개만 실려 있어 그 밖은 0으로 센다) · 토픽이 붙은 점의 수
  const s = new Array(D.topics.length).fill(0); let n = 0;
  for (const x of nodes) { if (!x.topics) continue; n++; for (const [kk, v] of x.topics) s[kk] += v; }
  return { s: n ? s.map(v => v / n) : s, n };
}
function distinct(th) { return th.s.map((v, kk) => [kk, v, v - GTH.s[kk], GTH.s[kk] ? v / GTH.s[kk] : 0]).sort((a, b) => b[2] - a[2] || a[0] - b[0]); }   // 전체보다 앞서는 정도 순 [토픽, 비중, 차이, 배수]
function hull(ps) {   // 볼록 껍질 (단조 사슬)
  const p = ps.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function inPoly(x, y, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
let regionDrawn = [], placedK = null;   // 지금 그린 영역 {r, poly, gl, w} · 이름표를 마지막으로 놓은 배율
function drawRegions() {
  hullG.innerHTML = ''; labelG.innerHTML = ''; regionDrawn = []; placedK = null;
  if (!showRegions || !D.areas) { el('regionNote').textContent = ''; return; }
  for (const r of areaRows()) {
    const mem = areaMembers(r.i); if (!mem.length) continue;
    const cx = mem.reduce((s, n) => s + n.x, 0) / mem.length, cy = mem.reduce((s, n) => s + n.y, 0) / mem.length;
    const ds = mem.map(n => Math.hypot(n.x - cx, n.y - cy)).sort((a, b) => a - b), cut = ds[Math.floor(ds.length * .9)] ?? 0;   // 떨어진 점 10%는 테두리에서 뺀다
    const poly = hull(mem.filter(n => Math.hypot(n.x - cx, n.y - cy) <= cut).map(n => [n.x, n.y]));
    if (poly.length >= 3) { const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', 'M' + poly.map(q => q.map(v => v.toFixed(1)).join(',')).join('L') + 'Z'); path.setAttribute('class', 'sc-region-hull'); path.dataset.region = r.i; hullG.append(path); }
    const gl = document.createElementNS(svgNS, 'g'); gl.setAttribute('class', 'sc-region-label'); gl.dataset.region = r.i;
    gl.setAttribute('tabindex', '0'); gl.setAttribute('role', 'button'); gl.setAttribute('aria-label', `영역 ${r.name} — 박사논문 ${r.n_theses}편, 교수 ${r.n_professors}명. 눌러서 요약 보기`);
    const t1 = document.createElementNS(svgNS, 'text'); t1.setAttribute('text-anchor', 'middle'); t1.setAttribute('class', 'nm');
    const [w1, w2] = r.name.split('·'), s1 = document.createElementNS(svgNS, 'tspan'), s2 = document.createElementNS(svgNS, 'tspan');
    s1.setAttribute('x', 0); s1.textContent = w1 + '·'; s2.textContent = w2; t1.append(s1, s2);   // 좁은 영역에서는 두 낱말을 두 줄로 쌓는다(stack)
    const t2 = document.createElementNS(svgNS, 'text'); t2.setAttribute('text-anchor', 'middle'); t2.setAttribute('y', 15); t2.setAttribute('class', 'sub'); t2.textContent = `${fmt(r.n_theses)}편`;
    const tt = document.createElementNS(svgNS, 'title'); tt.textContent = `${r.name} — 박사논문 ${fmt(r.n_theses)}편 · 교수 ${fmt(r.n_professors)}명\n이름 근거(제목·본문 개념어에 그 낱말이 든 박사논문): ${evText(r)}`;
    gl.append(tt, t1, t2);
    const go = ev => { ev.stopPropagation(); showRegion(r); };
    gl.onclick = go; gl.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } };
    gl.onpointerdown = e => e.stopPropagation();
    // 이름표 자리 후보: 점이 빽빽한 자리(anchors) 다음에 테두리 안 격자점(빽빽한 자리에 가까운 순)
    const a0 = r.anchors[0] || [cx, cy], spots = r.anchors.concat([[cx, cy]]);
    if (poly.length >= 3) { const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]), grid = [];
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 12) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 12) if (inPoly(x, y, poly)) grid.push([x, y]);
      grid.sort((p1, p2) => Math.hypot(p1[0] - a0[0], p1[1] - a0[1]) - Math.hypot(p2[0] - a0[0], p2[1] - a0[1])); spots.push(...grid); }
    labelG.append(gl); regionDrawn.push({ r, poly: poly.length >= 3 ? poly : null, gl, t1, t2, s1, s2, cx, cy, spots });
  }
  g.prepend(hullG); g.append(labelG);
  placeLabels(); markRegion();
}
// 이름표 놓기: 이름표는 화면에서 늘 같은 크기라 배율이 바뀔 때마다 다시 놓는다. 큰 영역부터, 자리 후보(점이 빽빽한 곳 → 테두리 안 격자) 가운데
// ① 이름 한 줄과 「000편」 ② 두 줄로 쌓은 이름과 「000편」 ③ 이름 한 줄 ④ 두 줄로 쌓은 이름 ⑤ 작은 글자 한 줄 ⑥ 작은 글자 두 줄
// (여기까지는 이름표 전체가 제 테두리 안) ⑦~⑩ 그래도 자리가 없는 작은 영역은 같은 순서로, 가운데는 제 테두리 안이고 귀퉁이가 다른 영역 테두리에 닿지 않으면 빈자리로 조금 나가도 놓는다(2026-12-26 연구자 「확대하지 않아도 보이게」) — 이름표 전체가 제 영역 테두리 안에 드는 것만,
// 순서로 먼저 놓은 이름표와 겹치지 않는 첫 자리에 둔다. 어디에도 없으면 숨긴다(확대하면 나온다). 가운데는 늘 다른 영역 테두리 밖이다.
function stack(d, on) { if (on) { d.s2.setAttribute('x', 0); d.s2.setAttribute('dy', '1.15em'); } else { d.s2.removeAttribute('x'); d.s2.removeAttribute('dy'); } }
function placeLabels() {
  if (!regionDrawn.length) return;
  placedK = k;
  const pad = 3 / k, boxes = [];
  const guess = n => [...n].reduce((s, c) => s + (/[가-힣]/.test(c) ? 15.2 : /\d/.test(c) ? 8.6 : c === '·' ? 5 : 8), 0);   // 굵은 15px 글자 폭 어림(숨겨진 동안에는 잴 수 없다)
  for (const d of regionDrawn) if (!d.wpx) {   // 글자 폭은 한 번 재 둔다(한 줄 · 쌓은 두 줄)
    const keep = [d.gl.style.display, d.t1.parentNode && d.gl.classList.contains('sm')]; d.gl.style.display = ''; d.gl.classList.remove('sm'); stack(d, false);
    let a1 = 0, a2 = 0; try { a1 = d.s1.getComputedTextLength(); a2 = d.s2.getComputedTextLength(); } catch (_) {}
    if (a1 > 0 && a2 > 0) d.wpx = { one: a1 + a2, stack: Math.max(a1, a2) };
    d.gl.style.display = keep[0]; if (keep[1]) d.gl.classList.add('sm');
  }
  const order = regionDrawn.slice().sort((a, b) => (b.r.n_theses + b.r.n_professors) - (a.r.n_theses + a.r.n_professors) || a.r.i - b.r.i);
  // [쌓기, 글자 크기 비, 위, 아래(화면 픽셀), 「000편」 줄] — 앞의 것부터 시도한다
  const modes = [[false, 1, -14, 19, true], [true, 1, -14, 36, true], [false, 1, -14, 4, false], [true, 1, -14, 21, false], [false, .8, -11, 3, false], [true, .8, -11, 17, false],
    [true, 1, -14, 21, false, true], [false, 1, -14, 4, false, true], [true, .8, -11, 17, false, true], [false, .8, -11, 3, false, true]];   // 끝의 true = 테두리 밖 빈자리로 조금 나가도 됨(다른 영역 테두리에는 안 닿음)
  let hidden = 0;
  for (const d of order) {
    const [w1, w2] = d.r.name.split('·'), wp = d.wpx || { one: guess(d.r.name), stack: Math.max(guess(w1 + '·'), guess(w2)) }, oth = regionDrawn.filter(o => o !== d && o.poly);
    let done = null;
    for (const [st, sc, t0, b0, sub, edge] of modes) {
      const w = (Math.max(st ? wp.stack : wp.one, 30) * sc + 8) / k;
      for (const [x, y] of d.spots) {
        const b = [x - w / 2 - pad, y + t0 / k - pad, x + w / 2 + pad, y + b0 / k + pad];
        if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        if (oth.some(o => inPoly(x, y, o.poly))) continue;
        const corners = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]], [x, b[1]], [x, b[3]], [b[0], y], [b[2], y]];
        if (d.poly && !edge && !corners.every(([u, v]) => inPoly(u, v, d.poly))) continue;
        if (edge && corners.some(([u, v]) => oth.some(o => inPoly(u, v, o.poly)))) continue;
        done = { x, y, b, sub, sm: sc < 1, st, edge }; break;
      }
      if (done) break;
    }
    if (!done) { d.gl.style.display = 'none'; d.shown = false; hidden++; continue; }
    boxes.push(done.b); d.shown = true; d.gl.style.display = ''; d.t2.style.display = done.sub ? '' : 'none'; d.t2.setAttribute('y', done.st ? 32 : 15); d.gl.classList.toggle('sm', done.sm); stack(d, done.st);
    d.gl.setAttribute('transform', `translate(${done.x.toFixed(1)},${done.y.toFixed(1)})`); d.lx = done.x; d.ly = done.y; d.box = done.b; d.mode = (done.st ? 'stack' : 'one') + (done.sm ? '-small' : '') + (done.sub ? '+n' : '') + (done.edge ? '-edge' : '');
  }
  el('regionNote').textContent = hidden ? `이름표가 들어갈 자리가 없는 영역 ${hidden}곳은 이름을 숨겼습니다 — 확대하면 나옵니다(테두리는 그대로).` : '';
}

// ── 영역 요약 (이름표를 누르거나 네모를 그렸을 때)
function top(arr, n) { const m = new Map(); for (const x of arr) if (x != null && x !== '') m.set(x, (m.get(x) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n); }
function regionLink(n) { const r = showRegions ? areaOf(n) : null; return r ? ` · 영역 <a href="#" data-region="${r.i}">「${esc(r.name)}」</a>` : ''; }
function showRegion(r) { showArea(areaMembers(r.i), `영역 「${r.name}」`, r); }
function showArea(nodes, title, r = null) {
  if (!GTH) GTH = theta(areaPoints());
  selected = null; hideTip();
  const seen = new Set(); nodes = nodes.filter(x => !seen.has(x.id) && seen.add(x.id));   // 공동지도 논문(줄이 둘)은 한 번만
  const profs = nodes.filter(x => P.has(x.id)), ths = nodes.filter(x => T.has(x.id) && !P.has(x.id));
  area = { ids: new Set(nodes.map(x => x.id)), title, region: r, K: regionK };
  const box = el('detail');
  markRegion();
  if (!nodes.length) { box.innerHTML = `<div class="sc-detail-head"><div><h2>${esc(title)}</h2><p class="muted">고른 자리에 교수·논문 점이 없습니다.</p></div></div>`; paint(); return; }
  const th = theta(nodes), d = distinct(th), max = Math.max(...d.slice(0, 6).map(x => x[1]), .01);
  const rows = d.filter(x => x[1] > 0).slice(0, 6);
  const dec = top(ths.map(t => t.year ? String(t.year).slice(0, 3) + '0년대' : null), 6).sort((a, b) => a[0].localeCompare(b[0]));
  const lins = top(nodes.map(x => x.root).filter(x => x), 6), unis = top(profs.map(p => (p.unis || [])[0]).concat(ths.map(t => t.uni)), 6);
  const lead = profs.slice().sort((a, b) => (b.n_advisees || 0) - (a.n_advisees || 0) || (b.n_articles || 0) - (a.n_articles || 0) || a.name.localeCompare(b.name)).slice(0, 12);
  const chips = (arr, f) => arr.map(([kk, n]) => `<span class="sc-chip">${esc(f(kk))} <b>${n}</b></span>`).join('');
  const li = (t, extra) => `<li><a href="#" data-thesis="${esc(t.id)}">${esc(t.title)}</a> <span class="muted">${esc(t.year)} · ${esc(t.uni)} · ${esc(nameOf(t.advisor))}${extra || ''}</span></li>`;
  let head, ex;
  if (r) {   // 이름 붙은 영역: 이름 근거가 먼저, 위·아래 층의 영역, 이름 낱말이 든 박사논문
    const up = LV[regionK] > 0 ? areaRows([6, 10, 16][LV[regionK] - 1])[r.parent] : null;
    const down = LV[regionK] < 2 ? areaRows([6, 10, 16][LV[regionK] + 1]).filter(x => x.parent === r.i) : [];
    const same = x => x.n_theses === r.n_theses && x.n_professors === r.n_professors;
    head = `<p class="muted">이름 근거 — 제목이나 본문 개념어 태그에 그 낱말이 든 박사논문의 비율(괄호는 지도 전체와 견준 배수): ${r.ev.map(([w, s, x]) => `<b>${esc(w)}</b> ${pct(s)}${x != null ? ` (${x.toFixed(1)}배)` : ''}`).join(' · ')} · 둘 중 하나라도 든 논문 ${pct(r.any)}</p>`
      + (up && !same(up) ? `<p class="muted">영역 ${[6, 10, 16][LV[regionK] - 1]}개로 보면 「${esc(up.name)}」 영역 안입니다.</p>` : '')
      + (down.length > 1 ? `<p class="muted">영역 ${[6, 10, 16][LV[regionK] + 1]}개로 보면 ${down.map(x => `「${esc(x.name)}」 ${fmt(x.n_theses)}편`).join(' · ')}으로 나뉩니다.</p>` : '');
    const reps = r.rep.map(id => T.get(id)).filter(Boolean);
    ex = reps.length ? `<h3>이름 낱말이 든 박사논문 (영역의 중심에 가까운 순)</h3><ol>${reps.map(t => li(t)).join('')}</ol>` : '';
  } else {
    head = `<p class="muted">이 자리를 다른 곳과 가르는 주제(토픽): ${d.slice(0, 3).map(([kk, , , x]) => `<b>${esc(topicLabel(kk, 3))}</b> (전체 평균의 ${x.toFixed(1)}배)`).join(' · ')}</p>`;
    const k0 = d[0][0], e8 = ths.filter(t => t.topics).map(t => [t, share(t, k0)]).sort((a, b) => b[1] - a[1] || (a[0].year || '').localeCompare(b[0].year || '')).slice(0, 8);
    ex = e8.length ? `<h3>「${esc(topicLabel(k0, 2))}」 비중이 큰 박사논문</h3><ol>${e8.map(([t, v]) => li(t, ' · ' + pct(v))).join('')}</ol>` : '';
  }
  box.innerHTML = `<div class="sc-detail-head"><div><h2>${esc(title)}<span class="sc-badge">박사논문 ${fmt(ths.length)}편 · 교수 ${fmt(profs.length)}명</span></h2>${head}</div>
<div class="actions"><button class="sc-btn" id="areaClear" type="button">영역 해제</button></div></div>
<h3>주제 (토픽 모형 평균 비중 · 세로선은 지도 전체 평균)</h3><div class="sc-bars sc-area-bars">${rows.map(([kk, v, , x]) => `<span>${esc(topicLabel(kk, 3))}</span><div class="bar"><i style="width:${(v / max * 100).toFixed(0)}%;background:${BAR}"></i><b style="left:${(GTH.s[kk] / max * 100).toFixed(0)}%"></b></div><span class="v">${pct(v)} <small>${x.toFixed(1)}배</small></span>`).join('')}</div>
<p class="muted">본문 토픽이 붙은 점 ${fmt(th.n)}개의 평균입니다(본문이 없는 박사논문은 빠집니다). 「배」는 지도 전체 평균과 견준 값입니다.</p>
<h3>계보</h3><p class="sc-chips">${chips(lins, x => rootName(x) + ' 계보') || '<span class="muted">—</span>'}</p>
<h3>대학</h3><p class="sc-chips">${chips(unis, u => u) || '<span class="muted">—</span>'}</p>
${dec.length ? `<h3>박사논문 연대</h3><p class="sc-chips">${chips(dec, x => x)}</p>` : ''}
${lead.length ? `<h3>교수 ${profs.length > lead.length ? `(지도논문 많은 순 ${lead.length}명)` : ''}</h3><p class="sc-chips">${lead.map(p => `<a class="sc-chip" href="#" data-prof="${esc(p.id)}">${esc(p.name)} <small>${esc((p.unis || [])[0] || '')}</small></a>`).join('')}</p>` : ''}
${ex}
<div class="callout">${r ? '영역은 지도 위 자리로 나눈 것(16개를 합치면 10개, 10개를 합치면 6개)이고, 이름은 그 영역에서 다른 곳보다 두드러지는 낱말이지 모든 논문의 주제가 아닙니다. 경계 가까운 점은 옆 영역과 섞여 있습니다.' : '네모 안의 점만 센 것입니다.'} 주제 비중은 점마다 상위 5개 토픽만 센 값입니다.</div>`;
  el('areaClear').onclick = clearArea;
  box.querySelectorAll('[data-thesis]').forEach(x => x.onclick = e => { e.preventDefault(); area = null; select(x.dataset.thesis, 'thesis'); });
  box.querySelectorAll('[data-prof]').forEach(x => x.onclick = e => { e.preventDefault(); goProf(x.dataset.prof); });
  paint();
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function clearArea() { area = null; el('detail').innerHTML = ''; markRegion(); paint(); }
function markRegion() {   // 요약 중인 영역의 테두리·이름표를 진하게
  const on = area && area.region && area.K === regionK ? area.region.i : null;
  hullG.querySelectorAll('[data-region]').forEach(x => x.classList.toggle('on', +x.dataset.region === on)); labelG.querySelectorAll('[data-region]').forEach(x => x.classList.toggle('on', +x.dataset.region === on));
}

// ── 학교 겹쳐 보기 (2026-12-26, 연구자 「주제별로 학교의 군집도 겹쳐 보여줄 수 있으면」)
// 학교 = 박사논문의 학위 대학(재직 소속은 섞지 않는다). 고른 학교의 박사논문 밀도를 지도 전체 박사논문 밀도와 견주어
// 1.8배 이상 빽빽하고(SCH_LIFT) 그 학교 논문이 많은 곳(학교 밀도 상위 70% 안)을 「몰린 자리」로 삼아 테두리를 긋는다. 그 학교 논문이 3편 미만인 자리는 버린다.
// 밀도 = 10단위 격자(100×100)에 점을 세고 가우스 흐림(σ = 4칸 = 40단위). 공동지도 논문은 한 번만 센다. 공개 자료의 좌표·학위 대학·영역 번호만 쓴다.
const SCH_G = 100, SCH_SIG = 4, SCH_LIFT = 1.8, SCH_MASS = .7, SCH_MIN = 3, SCH_TABLE_MIN = 20;
const schoolG = document.createElementNS(svgNS, 'g'); schoolG.setAttribute('class', 'sc-school-zones');
let schoolSel = '', schoolZones = 0, DALL = null;
function blur(H) {   // 분리 가우스 흐림 (가장자리는 0)
  const r = Math.ceil(SCH_SIG * 3), w = []; for (let i = -r; i <= r; i++) w.push(Math.exp(-i * i / (2 * SCH_SIG * SCH_SIG)));
  const n = SCH_G, A = new Float64Array(n * n), B = new Float64Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) { const xx = x + i; if (xx >= 0 && xx < n) s += H[y * n + xx] * w[i + r]; } A[y * n + x] = s; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let i = -r; i <= r; i++) { const yy = y + i; if (yy >= 0 && yy < n) s += A[yy * n + x] * w[i + r]; } B[y * n + x] = s; }
  return B;
}
const cellOf = n => Math.min(SCH_G - 1, Math.max(0, Math.floor(n.y / 10))) * SCH_G + Math.min(SCH_G - 1, Math.max(0, Math.floor(n.x / 10)));
function density(nodes) { const H = new Float64Array(SCH_G * SCH_G); for (const n of nodes) H[cellOf(n)]++; const B = blur(H); let s = 0; for (const v of B) s += v; for (let i = 0; i < B.length; i++) B[i] /= s || 1; return B; }
function schoolList() { const c = new Map(); for (const t of T.values()) if (t.uni) c.set(t.uni, (c.get(t.uni) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); }
function schoolZoneMask(uni) {
  if (!DALL) DALL = density([...T.values()]);
  const mine = [...T.values()].filter(t => t.uni === uni), Du = density(mine), n = SCH_G;
  const srt = Array.from(Du).sort((a, b) => b - a); let cum = 0, thr = 0; for (const v of srt) { cum += v; if (cum >= SCH_MASS) { thr = v; break; } }
  const M = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) M[i] = DALL[i] > 0 && Du[i] >= thr && Du[i] / DALL[i] >= SCH_LIFT ? 1 : 0;
  // 이어진 덩어리마다 그 학교 논문 수를 세어 SCH_MIN 미만은 지운다
  const lab = new Int32Array(n * n).fill(-1), cnt = []; let k = 0;
  for (let i = 0; i < n * n; i++) { if (!M[i] || lab[i] >= 0) continue; const st = [i]; lab[i] = k; while (st.length) { const j = st.pop(), y = Math.floor(j / n), x = j % n; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue; const q = yy * n + xx; if (M[q] && lab[q] < 0) { lab[q] = k; st.push(q); } } } cnt.push(0); k++; }
  for (const t of mine) { const l = lab[cellOf(t)]; if (l >= 0) cnt[l]++; }
  let zones = 0; const keep = cnt.map(c => c >= SCH_MIN); keep.forEach(x => zones += x);
  for (let i = 0; i < n * n; i++) if (M[i] && !keep[lab[i]]) M[i] = 0;
  return { M, zones, mine };
}
function contourPath(M) {   // 행진 사각형: 칸 가운데 값으로 0.5 경계선을 긋는다
  const n = SCH_G, v = (x, y) => (x < 0 || y < 0 || x >= n || y >= n) ? 0 : M[y * n + x], P = (x, y) => `${(x * 10 + 5).toFixed(0)},${(y * 10 + 5).toFixed(0)}`, seg = [];
  for (let y = -1; y < n; y++) for (let x = -1; x < n; x++) {
    const a = v(x, y), b = v(x + 1, y), c = v(x + 1, y + 1), d = v(x, y + 1), code = a * 8 + b * 4 + c * 2 + d; if (code === 0 || code === 15) continue;
    const T_ = [x + .5, y], R_ = [x + 1, y + .5], B_ = [x + .5, y + 1], L_ = [x, y + .5], add = (p, q) => seg.push(`M${P(...p)}L${P(...q)}`);
    switch (code) { case 1: case 14: add(L_, B_); break; case 2: case 13: add(B_, R_); break; case 3: case 12: add(L_, R_); break; case 4: case 11: add(T_, R_); break;
      case 6: case 9: add(T_, B_); break; case 7: case 8: add(L_, T_); break; case 5: add(L_, T_); add(B_, R_); break; case 10: add(T_, R_); add(L_, B_); break; }
  }
  return seg.join('');
}
function drawSchool() {
  schoolG.innerHTML = ''; svg.classList.toggle('school-on', !!schoolSel); schoolZones = 0;
  g.querySelectorAll('.sc-node.thesis').forEach(x => x.classList.toggle('school-hi', !!schoolSel && T.get(x.dataset.id)?.uni === schoolSel));
  if (!schoolSel) { el('schoolNote').textContent = ''; markSchoolRow(); return; }
  const { M, zones, mine } = schoolZoneMask(schoolSel); schoolZones = zones;
  const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', contourPath(M)); path.setAttribute('class', 'sc-school-line'); schoolG.append(path);
  if (labelG.parentNode === g) g.insertBefore(schoolG, labelG); else g.append(schoolG);
  const rows = areaRows(), base = areaShares(), sh = areaShares(mine);
  const top = rows.map(r => [r, base[r.i] ? sh[r.i] / base[r.i] : 0]).filter(([, x]) => x >= 1.2).sort((a, b) => b[1] - a[1]).slice(0, 3);
  el('schoolNote').textContent = `${schoolSel} 박사논문 ${fmt(mine.length)}편 · 지도 전체보다 ${SCH_LIFT}배 이상 빽빽한 자리 ${zones}곳(빨간 선)` + (rows.length ? (top.length ? ` · 영역 ${regionK}개 기준 두드러진 영역: ${top.map(([r, x]) => `${r.name} ${x.toFixed(1)}배`).join(', ')}` : ` · 영역 ${regionK}개 기준 1.2배를 넘는 영역 없음`) : '') + '.';
  markSchoolRow();
}
function areaShares(nodes = [...T.values()]) { const rows = areaRows(), c = rows.map(() => 0); let n = 0; for (const t of nodes) { const i = t.area ? t.area[LV[regionK]] : null; if (i == null) continue; c[i]++; n++; } return c.map(v => n ? v / n : 0); }
function setSchool(u) { schoolSel = u || ''; el('schoolOverlay').value = schoolSel; drawSchool(); }
// 학교 × 영역 표: 그 학교 박사논문이 그 영역에 지도 전체보다 몇 배 많은지(지금 고른 영역 수 기준)
function renderSchools() {
  const box = el('schools'), rows = areaRows(); if (!box) return;
  if (!rows.length) { box.innerHTML = '<p class="sc-muted">영역 자료가 없습니다.</p>'; return; }
  const base = areaShares(), all = [...T.values()];
  const list = schoolList().filter(([, n]) => n >= SCH_TABLE_MIN);
  const cell = (x, s, c) => { const i = Math.max(0, Math.min(SEQ.length - 1, Math.round((x - 1) / 2 * (SEQ.length - 1)))); return `<td style="background:${x > 1 ? SEQ[i] : 'transparent'}" class="${x > 1 && i >= 8 ? 'dark' : ''}" title="${c}편 · 그 학교의 ${pct(s)} (지도 전체 기준의 ${x.toFixed(1)}배)">${c ? x.toFixed(1) : ''}</td>`; };
  box.innerHTML = `<table class="sc-heat sc-sch"><thead><tr><th></th>${rows.map(r => `<th data-region="${r.i}" title="${esc(r.name)} — 박사논문 ${fmt(r.n_theses)}편">${esc(r.name).split('·').join('<br>')}</th>`).join('')}</tr></thead><tbody>${list.map(([u, n]) => {
    const mine = all.filter(t => t.uni === u), cnt = rows.map(() => 0); for (const t of mine) cnt[t.area[LV[regionK]]]++;
    return `<tr data-uni="${esc(u)}"><th class="row" scope="row">${esc(u)} <span class="sc-muted">(${n})</span></th>${rows.map(r => cell(base[r.i] ? cnt[r.i] / n / base[r.i] : 0, cnt[r.i] / n, cnt[r.i])).join('')}</tr>`; }).join('')}</tbody></table>`;
  box.querySelectorAll('tr[data-uni] th.row').forEach(th => th.onclick = () => { const u = th.parentElement.dataset.uni; setSchool(schoolSel === u ? '' : u); el('viewport').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  box.querySelectorAll('th[data-region]').forEach(th => th.onclick = () => { const r = areaRows()[+th.dataset.region]; if (r) showRegion(r); });
  el('schoolsNote').textContent = `박사논문 ${SCH_TABLE_MIN}편 이상인 학교 ${list.length}곳, 영역 ${regionK}개 기준(왼쪽 「영역 수」를 따른다). 숫자는 그 학교 박사논문 가운데 그 영역 비율을 지도 전체 비율로 나눈 값이고, 1보다 크면 색이 짙어진다(3배 이상 가장 짙음).`;
  markSchoolRow();
}
function markSchoolRow() { el('schools')?.querySelectorAll('tr[data-uni]').forEach(tr => tr.classList.toggle('on', tr.dataset.uni === schoolSel)); }
function node(n, cls, r) {
  const gr = document.createElementNS(svgNS, 'g'); gr.setAttribute('class', 'sc-node ' + cls); gr.setAttribute('transform', `translate(${n.x},${n.y})`); gr.dataset.id = n.id; gr.dataset.kind = cls.startsWith('prof') ? 'prof' : 'thesis';
  const c = document.createElementNS(svgNS, 'circle'); c.setAttribute('r', r); c.setAttribute('fill', colorOf(n)); if (cls.includes('virtual')) c.setAttribute('stroke', colorOf(n)); gr.append(c);
  if (cls.startsWith('prof') && (n.source === 'descendants' || (n.n_advisees || 0) >= 8)) { const lb = document.createElementNS(svgNS, 'g'); lb.setAttribute('class', 'sc-pname'); lb.setAttribute('transform', `translate(${n.x},${n.y})`); const tx_ = document.createElementNS(svgNS, 'text'); tx_.setAttribute('x', r + 3); tx_.setAttribute('y', 4); tx_.textContent = n.name; lb.append(tx_); nameG.append(lb); gr._label = lb; }
  gr.onmouseenter = ev => tip(n, gr.dataset.kind, ev); gr.onmousemove = ev => moveTip(ev); gr.onmouseleave = hideTip;
  gr.onclick = ev => { ev.stopPropagation(); select(n.id, gr.dataset.kind); };
  return gr;
}
function visible(n, kind) {
  if (query) { const q = query.toLowerCase(); const hit = kind === 'prof' ? n.name.toLowerCase().includes(q) : (n.title.toLowerCase().includes(q) || nameOf(n.advisor).toLowerCase().includes(q)); if (!hit) return false; }
  if (clusterFocus != null && colorBy === 'cluster' && n.cluster !== clusterFocus) return false;
  if (lineageFocus && n.root !== lineageFocus && !(kind === 'prof' && n.id === lineageFocus)) return false;
  if (topicFocus != null && !topicGrade && !(n.topics && n.topics[0][0] === topicFocus)) return false;   // 주제 강조(가중치 끔): 그 주제가 가장 큰 교수·논문만
  return true;
}
function paint() {
  const sel = selected ? (P.get(selected.id) || T.get(selected.id)) : null;
  const related = new Set();
  if (sel) {
    if (selected.kind === 'prof') { related.add(sel.id); for (const t of byAdv.get(sel.id) || []) related.add(t.id); for (const e of D.edges) { if (e.s === sel.id) related.add(e.t); if (e.t === sel.id) related.add(e.s); } for (const [id] of sel.near || []) related.add(id); }
    else { related.add(sel.id); related.add(sel.advisor); }
  }
  g.querySelectorAll('.sc-node').forEach(x => {
    const n = x.dataset.kind === 'prof' ? P.get(x.dataset.id) : T.get(x.dataset.id); const vis = visible(n, x.dataset.kind);
    const ar = !sel && area ? area.ids : null, dim = !vis || (sel && !related.has(n.id)) || (ar && !ar.has(n.id)), w = topicW(n);
    x.classList.toggle('dim', !!dim); x.classList.toggle('hi', !!sel && related.has(n.id));
    x.classList.toggle('focus', !!sel && selected.kind === 'prof' && n.id === sel.id && x.dataset.kind === 'prof');   // 큰 이름표가 붙으면 점 옆 작은 이름은 감춘다
    if (x._label) { x._label.classList.toggle('dim', x.classList.contains('dim')); x._label.classList.toggle('focus', x.classList.contains('focus')); x._label.style.opacity = x.style.opacity; }
    x.style.opacity = !dim && !sel && w != null ? (.1 + .9 * Math.pow(w, .7)).toFixed(2) : '';   // 주제 비중만큼 진하게 (선택 중에는 선택한 관계가 먼저)
    x.querySelector('circle').setAttribute('fill', x.classList.contains('virtual') ? '#fff' : colorOf(n)); if (x.classList.contains('virtual')) x.querySelector('circle').setAttribute('stroke', colorOf(n));
  });
  g.querySelectorAll('.sc-edge').forEach(x => { const s = P.get(x.dataset.s), t = P.get(x.dataset.t); const vis = visible(s, 'prof') || visible(t, 'prof'); const hi = sel && (x.dataset.s === sel.id || x.dataset.t === sel.id); x.classList.toggle('dim', !vis || (sel && !hi)); x.classList.toggle('hi', !!hi); });
  simG.innerHTML = '';
  const simLine = (a, b, z) => { const ln = document.createElementNS(svgNS, 'line'), w = Math.max(0, Math.min(1, (z - 1) / (SIM_FULL - 1))); ln.setAttribute('x1', a.x); ln.setAttribute('y1', a.y); ln.setAttribute('x2', b.x); ln.setAttribute('y2', b.y); ln.setAttribute('class', 'sc-sim'); ln.style.strokeWidth = (.8 + 1.4 * w).toFixed(2); ln.style.strokeOpacity = (.35 + .5 * w).toFixed(2); ln.dataset.z = z; simG.append(ln); };
  if (sel && selected.kind === 'prof') { for (const [id, z] of sel.near || []) { const b = P.get(id); if (b) simLine(sel, b, z); } }
  else if (!sel && simLinks) { for (const [a, b, z] of simPairs) { const pa = P.get(a), pb = P.get(b); if (visible(pa, 'prof') && visible(pb, 'prof')) simLine(pa, pb, z); } }
  if (simG.childNodes.length) g.prepend(simG);
  focusG.innerHTML = '';
  if (sel && selected.kind === 'prof') {
    focusG.setAttribute('transform', `translate(${sel.x},${sel.y})`);
    const ring = document.createElementNS(svgNS, 'circle'); ring.setAttribute('class', 'ring'); ring.setAttribute('r', 16);
    const ring2 = document.createElementNS(svgNS, 'circle'); ring2.setAttribute('class', 'pulse'); ring2.setAttribute('r', 16);
    const tx_ = document.createElementNS(svgNS, 'text'); tx_.setAttribute('class', 'nm'); tx_.setAttribute('text-anchor', 'middle'); tx_.setAttribute('y', -24); tx_.textContent = sel.name;
    const sub = document.createElementNS(svgNS, 'text'); sub.setAttribute('class', 'sub'); sub.setAttribute('text-anchor', 'middle'); sub.setAttribute('y', 34); sub.textContent = (sel.unis || [])[0] || '';
    focusG.append(ring2, ring, tx_, sub); g.append(focusG);
  } else if (focusG.parentNode) focusG.remove();
  adviseeG.innerHTML = '';
  const link = (a, t, faint) => {   // 지도교수 → 논문 선. 굵기·진하기 = 그 논문에서 지도교수 묶음의 순위(lineWeight), 주제 가중치가 켜져 있으면 논문의 주제 비중을 곱한다
    const ln = document.createElementNS(svgNS, 'line'); ln.setAttribute('x1', a.x); ln.setAttribute('y1', a.y); ln.setAttribute('x2', t.x); ln.setAttribute('y2', t.y); ln.setAttribute('class', 'sc-advisee' + (faint ? ' all' : ''));
    if (lineWeight) { const w = lineW(t), tw = faint ? (topicW(t) ?? 1) : 1; ln.style.strokeWidth = (.5 + 1.7 * w).toFixed(2); ln.style.strokeOpacity = ((faint ? .06 + .6 * w : .2 + .7 * w) * (faint ? .25 + .75 * tw : 1)).toFixed(2); ln.dataset.w = w.toFixed(3); }
    adviseeG.append(ln);
  };
  if (sel && selected.kind === 'prof') { for (const t of byAdv.get(sel.id) || []) link(sel, t); g.prepend(adviseeG); }
  else if (sel && selected.kind === 'thesis') { const a = P.get(sel.advisor); if (a) { link(a, sel); g.prepend(adviseeG); } }
  else if (allLines && showTheses) { for (const t of D.theses) { const a = P.get(t.advisor); if (a && visible(t, 'thesis')) link(a, t, true); } g.prepend(adviseeG); }
}
function tip(n, kind, ev) {
  const t = el('tip');
  t.innerHTML = kind === 'prof' ? `<b>${esc(n.name)}</b><span class="k">${esc((n.unis || []).join(' · ') || '소속 미확인')}${n.source === 'descendants' ? ' · KCI 묶음 없음(제자 평균 위치)' : ` · KCI 논문 ${fmt(n.n_articles)}편`}</span><br>${esc(rootName(n.root))} 계보 · 표본 안 지도논문 ${n.n_advisees}편<br>${n.topics ? '주제 ' + esc(n.topics.slice(0, 2).map(([k, v]) => topicLabel(k, 2) + ' ' + pct(v)).join(', ')) : ''}`
    : `<b>${esc(n.title)}</b><span class="k">${esc(n.year)} · ${esc(n.uni)} · 지도 ${esc(nameOf(n.advisor))}</span><br>${n.rank_uni ? `지도교수 묶음 순위 같은 대학 ${n.rank_uni}/${n.n_uni} · 전체 ${n.rank_all}/${D.summary.professors}` : ''}${n.topics ? '<br>주제 ' + esc(n.topics.slice(0, 2).map(([k, v]) => topicLabel(k, 2) + ' ' + pct(v)).join(', ')) : ''}`;
  if (n.cluster != null && CL.size) t.innerHTML += `<br><span class="k">${esc(clusterLabel(n.cluster, 2))}${kind === 'thesis' ? ' (주제가 가장 닮은 교수 군집)' : ''}</span>`;
  { const r = showRegions ? areaOf(n) : null; if (r) t.innerHTML += `<br><span class="k">영역 「${esc(r.name)}」 (영역 ${regionK}개로 나눴을 때)</span>`; }
  if (topicFocus != null) t.innerHTML += `<br><span class="k">고른 주제(${esc(topicLabel(topicFocus, 3))}) 비중 ${n.topics ? pct(share(n, topicFocus)) + (share(n, topicFocus) ? '' : ' (상위 5개 밖)') : '— (토픽 없음)'}</span>`;
  t.style.display = 'block'; moveTip(ev);
}
function moveTip(ev) { const r = el('viewport').getBoundingClientRect(), t = el('tip'); let x = ev.clientX - r.left + 14, y = ev.clientY - r.top + 14; if (x + t.offsetWidth > r.width - 8) x = ev.clientX - r.left - t.offsetWidth - 10; if (y + t.offsetHeight > r.height - 8) y = ev.clientY - r.top - t.offsetHeight - 10; t.style.left = x + 'px'; t.style.top = y + 'px'; }
function hideTip() { el('tip').style.display = 'none'; }

// ── 확대·이동
function apply() { g.setAttribute('transform', `translate(${tx},${ty}) scale(${k})`); g.style.setProperty('--ks', (Math.max(1, k) ** -.7).toFixed(3));   // 확대할 때 점·이름표는 조금만 커진다(선은 그대로)
  g.style.setProperty('--kr', (1 / k).toFixed(3));   // 영역 이름표는 화면에서 늘 같은 크기
  el('zoomLabel').textContent = Math.round(k * 100) + '%';
  if (showRegions && placedK != null && placedK !== k) placeLabels(); }
function fitAll() { const r = svg.getBoundingClientRect(); k = Math.min(r.width, r.height) / 1080; tx = (r.width - 1000 * k) / 2; ty = (r.height - 1000 * k) / 2; apply(); }
function zoomTo(nk, ax, ay) { nk = Math.max(.3, Math.min(8, nk)); tx = ax - (ax - tx) * nk / k; ty = ay - (ay - ty) * nk / k; k = nk; apply(); }
svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoomTo(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
let drag = null;
const local = e => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
svg.addEventListener('pointerdown', e => {
  if (brushMode || e.shiftKey) {   // 영역 고르기: 네모를 그린다(화면 좌표)
    const [x, y] = local(e), rect = document.createElementNS(svgNS, 'rect'); rect.setAttribute('class', 'sc-brush'); svg.append(rect);
    brush = { x, y, rect }; svg.setPointerCapture(e.pointerId); e.preventDefault(); return;
  }
  drag = { x: e.clientX, y: e.clientY, tx, ty, moved: false }; svg.classList.add('drag'); svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove', e => {
  if (brush) { const [x, y] = local(e); brush.x2 = x; brush.y2 = y; const r = brush.rect; r.setAttribute('x', Math.min(x, brush.x)); r.setAttribute('y', Math.min(y, brush.y)); r.setAttribute('width', Math.abs(x - brush.x)); r.setAttribute('height', Math.abs(y - brush.y)); return; }
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; tx = drag.tx + dx; ty = drag.ty + dy; apply();
});
svg.addEventListener('pointerup', e => {
  if (brush) {
    const b = brush; brush = null; b.rect.remove();
    if (b.x2 != null && Math.abs(b.x2 - b.x) > 4 && Math.abs(b.y2 - b.y) > 4) {   // 화면 네모 → 지도 좌표
      const x0 = (Math.min(b.x, b.x2) - tx) / k, x1 = (Math.max(b.x, b.x2) - tx) / k, y0 = (Math.min(b.y, b.y2) - ty) / k, y1 = (Math.max(b.y, b.y2) - ty) / k;
      const inBox = n => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1;
      const nodes = D.professors.filter(p => p.source !== 'descendants' && inBox(p) && visible(p, 'prof')).concat(showTheses ? D.theses.filter(t => inBox(t) && visible(t, 'thesis')) : []);
      showArea(nodes, '고른 영역');
    }
    return;
  }
  if (drag && !drag.moved && e.target === svg) { selected = null; area = null; showDetail(); paint(); } drag = null; svg.classList.remove('drag');
});
svg.addEventListener('pointerleave', () => { drag = null; svg.classList.remove('drag'); });
el('brushBtn').onclick = () => { brushMode = !brushMode; el('brushBtn').setAttribute('aria-pressed', String(brushMode)); svg.classList.toggle('brush', brushMode); };
el('plus').onclick = () => { const r = svg.getBoundingClientRect(); zoomTo(k * 1.3, r.width / 2, r.height / 2); };
el('minus').onclick = () => { const r = svg.getBoundingClientRect(); zoomTo(k / 1.3, r.width / 2, r.height / 2); };
el('zoomReset').onclick = fitAll;
function goProf(id) {   // 목록·요약에서 교수 이름을 누르면: 고르고, 지도를 그 교수 자리로 크게 옮기고, 지도가 보이게 내린다
  const p = P.get(id); if (!p) return; area = null; markRegion(); select(id, 'prof', true); flyTo(p); el('viewport').scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function flyTo(n) { const r = svg.getBoundingClientRect(); const nk = Math.max(k, 2.2); k = nk; tx = r.width / 2 - n.x * k; ty = r.height / 2 - n.y * k; apply(); }

// ── 상세
function bars(topics, color) {
  if (!topics) return '<p class="muted">토픽 비중 없음(토픽 모형 표본 밖: 분야 거름을 통과한 논문이 3편 미만인 교수이거나 그 교수가 지도한 논문)</p>';
  const max = Math.max(...topics.map(([, v]) => v), .01);
  return `<div class="sc-bars">${topics.map(([kk, v]) => `<span>${esc(topicLabel(kk, 3))}</span><div class="bar"><i style="width:${(v / max * 100).toFixed(0)}%;background:${color}"></i></div><span class="v">${pct(v)}</span>`).join('')}</div>`;
}
function relOf(a, b) {   // 두 교수의 관계 (닮은 교수 목록의 꼬리표)
  if (a.advisor === b.id) return '지도교수'; if (b.advisor === a.id) return '제자';
  if (a.advisor && a.advisor === b.advisor) return '동문';
  if (a.root && a.root === b.root) return '같은 계보';
  const u = new Set(a.unis || []); return (b.unis || []).some(x => u.has(x)) ? '같은 대학' : '';
}
function tile(v, label, sub) { return `<div class="sc-tile"><b>${v}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`; }
function select(id, kind, stay) { selected = { id, kind }; area = null; markRegion(); showDetail(stay); paint(); }   // stay = 상세 쪽으로 내리지 않는다(지도를 보이게 할 때)
function showDetail(stay) {
  const box = el('detail'); if (!selected) { box.innerHTML = ''; return; }
  if (selected.kind === 'prof') {
    const p = P.get(selected.id), adv = (byAdv.get(p.id) || []).slice().sort((a, b) => (a.year || '').localeCompare(b.year || '')), col = colorOf(p), rs = p.resid;
    const edgesIn = D.edges.filter(e => e.t === p.id), edgesOut = D.edges.filter(e => e.s === p.id);
    box.innerHTML = `<div class="sc-detail-head"><div><h2>${esc(p.name)}<span class="sc-badge">${p.source === 'descendants' ? 'KCI 묶음 없음 · 제자 평균' : `KCI 논문 ${fmt(p.n_articles)}편 묶음`}</span></h2>
<p class="muted">${esc((p.unis || []).join(' · ') || '소속 미확인')} · ${esc(rootName(p.root))} 계보${p.advisor ? ` · 지도교수 ${esc(nameOf(p.advisor))}` : ''}${p.phd_year ? ` · 박사 ${esc(p.phd_year)}` : ''} · 동일인 판정 ${esc(p.identity || '—')}${p.cluster != null && CL.size ? ` · ${esc(clusterLabel(p.cluster, 2))}` : ''}${regionLink(p)}</p></div>
<div class="actions"><a class="sc-btn" href="/lineage.html?person=${encodeURIComponent(p.id)}">학맥에서 보기 →</a><a class="sc-btn" href="/academic-network.html?name=${encodeURIComponent(p.name)}#faculty">학교·소속 →</a><button class="sc-btn" id="flyBtn" type="button">지도에서 찾기</button></div></div>
<h3>연구 주제 (토픽 비중 상위 5)</h3>${bars(p.topics, col)}
${p.source === 'descendants' ? `<p class="muted">이 교수는 KCI 수집 범위(2000년 이후) 안에 본인 논문 묶음이 없어, 토픽은 ${esc(rootName(p.root))} 계보 박사논문의 평균이고 위치는 표본 안 제자 교수 ${p.n_student_profs}명의 평균입니다.</p>` : `
<h3>학풍 지표 (bge-m3, 수집 범위 안)</h3><div class="sc-tiles">${tile(fmt(p.n_advisees), '표본 안 지도논문', '본인이 지도한 박사논문')}${tile(p.top1_uni == null ? '—' : pct(p.top1_uni), '지도교수 묶음 1위 비율', `같은 대학 교수 묶음 중 · ${p.n_ranked}편 기준`)}${tile(sgn(rs?.advisees), '제자 논문과의 잔차', '지도한 논문 평균 (양수 = 더 닮음)')}${tile(sgn(rs?.sibling), '동문 교수 제자와의 잔차', '같은 지도교수에게서 배운 다른 교수의 제자')}${tile(sgn(rs?.same_uni), '계보 밖 같은 대학과의 잔차', '학위 대학만 같은 논문')}</div>`}
${adv.length ? `<h3>표본 안 지도논문 ${adv.length}편</h3><ol>${adv.map(t => `<li><a href="#" data-thesis="${esc(t.id)}">${esc(t.title)}</a> <span class="muted">${esc(t.year)} · ${esc(t.uni)}${t.rank_uni ? ` · 지도교수 묶음 순위 ${t.rank_uni}/${t.n_uni}` : ''}</span></li>`).join('')}</ol>` : ''}
${p.near ? `<h3>연구 주제가 닮은 교수 ${p.near.length}명</h3><p class="muted">KCI 논문 묶음끼리 견준 값입니다. 숫자는 교수 쌍 전체의 흩어짐(표준편차)을 1로 둔 닮음이고, 지도에서는 점선으로 이어집니다.</p><ol class="sc-near">${p.near.map(([id, z]) => { const q = P.get(id); if (!q) return ''; const r = relOf(p, q); return `<li><span class="w"><i style="width:${Math.round(Math.max(0, Math.min(1, z / SIM_FULL)) * 100)}%"></i></span><span class="pv">${z.toFixed(1)}</span><span class="tt"><a href="#" data-prof="${esc(id)}">${esc(q.name)}</a> <span class="muted">${esc((q.unis || []).join(' · ') || '소속 미확인')} · ${esc(rootName(q.root))} 계보</span>${r ? ` <span class="sc-badge">${r}</span>` : ''}</span></li>`; }).join('')}</ol>` : ''}
${!p.near && p.source !== 'descendants' && D.prof_sim ? '<p class="muted">이 교수는 지금 학맥 자료에 없어(현대문학 범위 밖으로 빠졌거나 연결이 풀린 교수) 닮은 교수와 군집을 계산하지 않았습니다.</p>' : ''}
${edgesIn.length || edgesOut.length ? `<h3>교수 간 지도 간선</h3><p>${edgesIn.map(e => `${esc(nameOf(e.s))} → <b>${esc(p.name)}</b> (${esc(e.year || '연도 미상')}, ${esc(e.status)}${e.w != null ? `, 닮음 ${e.w.toFixed(1)}` : ''})`).concat(edgesOut.map(e => `<b>${esc(p.name)}</b> → ${esc(nameOf(e.t))} (${esc(e.year || '연도 미상')}, ${esc(e.status)}${e.w != null ? `, 닮음 ${e.w.toFixed(1)}` : ''})`)).join('<br>')}</p>` : ''}
<div class="callout">잔차 유사도는 논문×교수 코사인에서 논문 평균과 교수 평균을 뺀 값이라 교수 묶음의 '일반성' 차이를 걷어낸 것입니다. 모두 수집 자료 안의 연결만 센 값입니다.</div>`;
    el('flyBtn').onclick = () => flyTo(p);
  } else {
    const t = T.get(selected.id), a = P.get(t.advisor), col = colorOf(t);
    box.innerHTML = `<div class="sc-detail-head"><div><h2>${esc(t.title)}</h2><p class="muted">${esc(t.year)} · ${esc(t.uni)} · 지도교수 <a href="#" data-prof="${esc(t.advisor)}">${esc(nameOf(t.advisor))}</a> · ${esc(rootName(t.root))} 계보 · 학위자 동일인 판정 ${esc(t.identity)}${t.cluster != null && CL.size ? ` · 주제가 가장 닮은 ${esc(clusterLabel(t.cluster, 2))}` : ''}${regionLink(t)}</p></div>
<div class="actions">${t.riss ? `<a class="sc-btn" href="${esc(t.riss)}" target="_blank" rel="noopener">RISS 서지 →</a>` : ''}<button class="sc-btn" id="flyBtn" type="button">지도에서 찾기</button></div></div>
<h3>연구 주제 (박사논문 본문 토픽 상위 5)</h3>${bars(t.topics, col)}
<h3>지도교수와의 닮음 (bge-m3)</h3><div class="sc-tiles">${tile(t.sim_advisor == null ? '—' : t.sim_advisor.toFixed(3), '지도교수 묶음과의 코사인', a ? `${esc(a.name)} 묶음 ${fmt(a.n_articles)}편` : '')}${tile(t.rank_uni ? `${t.rank_uni} / ${t.n_uni}` : '—', '같은 대학 교수 중 순위', '1위 = 지도교수 묶음이 가장 닮음')}${tile(t.rank_all ? `${t.rank_all} / ${D.summary.professors}` : '—', '교수 전체 중 순위', '')}</div>
<div class="callout">순위는 이 논문과 교수 묶음 전체의 코사인을 비교한 것입니다. 지도교수가 1위가 아니어도 지도 관계가 틀렸다는 뜻은 아니며, 주제가 넓거나 묶음이 작은 교수는 뒤로 밀립니다.</div>`;
    el('flyBtn').onclick = () => flyTo(t);
  }
  box.querySelectorAll('[data-thesis]').forEach(x => x.onclick = e => { e.preventDefault(); select(x.dataset.thesis, 'thesis'); });
  box.querySelectorAll('[data-prof]').forEach(x => x.onclick = e => { e.preventDefault(); goProf(x.dataset.prof); });
  box.querySelectorAll('[data-region]').forEach(x => x.onclick = e => { e.preventDefault(); const r = areaRows()[+x.dataset.region]; if (r) showRegion(r); });
  if (!stay) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// ── 계보 × 토픽 히트맵
let heatCols = [];
function renderHeat() {
  const lns = D.lineages.filter(l => l.theta && l.n_topic >= MIN_LIN).sort((a, b) => b.n_topic - a.n_topic).slice(0, 12); const cols = new Set(D.groups.filter(gr => gr.topic != null).map(gr => gr.topic));
  for (const ln of lns) ln.topics.slice(0, 3).forEach(([kk]) => cols.add(kk));
  heatCols = [...cols].sort((a, b) => lns.reduce((s, l) => s + l.theta[b], 0) - lns.reduce((s, l) => s + l.theta[a], 0)).slice(0, 14);
  const max = Math.max(...lns.flatMap(l => heatCols.map(c => l.theta[c])));
  const cell = v => { const i = Math.min(SEQ.length - 1, Math.round(v / max * (SEQ.length - 1))); return `<td style="background:${SEQ[i]}" class="${i >= 8 ? 'dark' : ''}" title="${pct(v)}">${(v * 100).toFixed(0)}</td>`; };
  el('heat').innerHTML = `<table class="sc-heat"><thead><tr><th></th>${heatCols.map(c => `<th title="${esc(TP.get(c)?.words.join(' '))}">${esc(topicLabel(c, 3)).split('·').join('<br>')}</th>`).join('')}</tr></thead><tbody>${lns.map(l => `<tr data-root="${esc(l.root)}"><th class="row" scope="row">${esc(l.name)} <span class="sc-muted">(${l.n_topic})</span></th>${heatCols.map(c => cell(l.theta[c])).join('')}</tr>`).join('')}</tbody></table>`;
  el('heat').querySelectorAll('th.row').forEach(th => th.onclick = () => { const r = th.parentElement.dataset.root; lineageFocus = lineageFocus === r ? null : r; renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = !lineageFocus; });
  markHeatRow();
}
function markHeatRow() { el('heat').querySelectorAll('tr[data-root]').forEach(tr => tr.classList.toggle('on', tr.dataset.root === lineageFocus)); }

// ── 군집 × 계보 (교수 수)
function renderClusters() {
  const box = el('clusters'), cs = D.clusters || []; if (!cs.length) { box.innerHTML = '<p class="sc-muted">군집 자료가 없습니다.</p>'; return; }
  const rows = new Map(); let none = cs.map(() => 0);
  for (const p of D.professors) { if (p.cluster == null) continue; const key = L.has(p.root) ? p.root : null; if (key == null) { none[p.cluster]++; continue; } if (!rows.has(key)) rows.set(key, cs.map(() => 0)); rows.get(key)[p.cluster]++; }
  const sum = a => a.reduce((x, y) => x + y, 0), big = [...rows.entries()].filter(([, a]) => sum(a) >= 5).sort((a, b) => sum(b[1]) - sum(a[1]) || rootName(a[0]).localeCompare(rootName(b[0])));
  const small = cs.map((_, i) => [...rows.entries()].filter(([, a]) => sum(a) < 5).reduce((x, [, a]) => x + a[i], 0));
  const cell = (v, tot) => { const sh = tot ? v / tot : 0, i = v ? Math.min(SEQ.length - 1, Math.round(sh * (SEQ.length - 1))) : 0; return `<td style="background:${v ? SEQ[i] : 'transparent'}" class="${i >= 8 ? 'dark' : ''}" title="${v}명 · 그 줄의 ${pct(sh)}">${v || ''}</td>`; };
  const line = (name, a, root) => `<tr${root ? ` data-root="${esc(root)}"` : ''}><th class="row" scope="row">${esc(name)} <span class="sc-muted">(${sum(a)})</span></th>${a.map(v => cell(v, sum(a))).join('')}</tr>`;
  box.innerHTML = `<table class="sc-heat sc-cl"><thead><tr><th></th>${cs.map(c => `<th data-cluster="${c.i}" title="${esc(clusterTip(c))}"><i style="background:${PALETTE[c.i] || OTHER}"></i>군집 ${c.i + 1}<br>${esc(topicLabel(c.topics[0][0], 3)).split('·').join('<br>')}</th>`).join('')}</tr></thead><tbody>${big.map(([r, a]) => line(rootName(r) + ' 계보', a, r)).join('')}${line('작은 계보', small)}${line('계보 없음', none)}<tr class="tot"><th class="row" scope="row">모두</th>${cs.map(c => `<td>${c.n}</td>`).join('')}</tr></tbody></table>`;
  box.querySelectorAll('th[data-cluster]').forEach(th => th.onclick = () => { const c = +th.dataset.cluster; el('colorBy').value = 'cluster'; colorBy = 'cluster'; clusterFocus = clusterFocus === c ? null : c; renderLegend(); renderLineages(); paint(); markClusterCol(); });
  box.querySelectorAll('tr[data-root] th.row').forEach(th => th.onclick = () => { const r = th.parentElement.dataset.root; lineageFocus = lineageFocus === r ? null : r; renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = !lineageFocus; });
  const k = D.prof_sim?.cluster; if (k) el('clusterNote').textContent = `연결망에서 찾은 ${k.n}개 군집입니다(다시 돌렸을 때 같은 정도 ${k.stability.toFixed(2)}, 1이면 똑같음). 군집과 주된 주제의 겹침은 ${k.check.nmi_topic.toFixed(2)}(우연 ${k.check.nmi_topic_chance.toFixed(2)})로 뚜렷하고, 계보와의 겹침은 ${k.check.nmi_lineage.toFixed(2)}(우연 ${k.check.nmi_lineage_chance.toFixed(2)})로 조금 높은 정도입니다. 박사논문이 지도교수와 같은 군집에 드는 비율은 ${pct(k.check.thesis_same_as_advisor)}(우연 ${pct(k.check.thesis_same_chance)})입니다.`;
  markClusterCol();
}
function markClusterCol() { el('clusters').querySelectorAll('th[data-cluster]').forEach(th => th.classList.toggle('on', colorBy === 'cluster' && +th.dataset.cluster === clusterFocus)); }

// ── 계보 사이의 닮음 (연결망)
let lnetSel = null;
function renderLnet() {
  const N = D.lineage_net, svgL = el('lnet'); if (!N) { el('lnetSec').hidden = true; return; }
  const ns = N.nodes, M = N.matrix, name = i => rootName(ns[i].root), X = i => 90 + ns[i].x * .82, Y = i => 50 + ns[i].y * .9;
  const pairs = []; for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) pairs.push([i, j, M[i][j]]);
  pairs.sort((a, b) => b[2] - a[2] || a[0] - b[0] || a[1] - b[1]);
  const topN = +el('lnetTop').value, max = pairs[0][2], sel = lnetSel == null ? -1 : ns.findIndex(n => n.root === lnetSel);
  const shown = sel >= 0 ? pairs.filter(p => (p[0] === sel || p[1] === sel) && p[2] > 0) : topN ? pairs.slice(0, topN) : pairs.filter(p => p[2] > 0);
  const touch = new Set(shown.flatMap(p => [p[0], p[1]]));
  const line = ([i, j, v]) => { const w = Math.max(0, v / max); return `<line x1="${X(i).toFixed(1)}" y1="${Y(i).toFixed(1)}" x2="${X(j).toFixed(1)}" y2="${Y(j).toFixed(1)}" class="sc-lnet-link" style="stroke-width:${(1 + 7 * w).toFixed(2)};stroke-opacity:${(.25 + .6 * w).toFixed(2)}"><title>${esc(name(i))} — ${esc(name(j))} ${v >= 0 ? '+' : ''}${v.toFixed(2)}</title></line>`; };
  const node = (n, i) => { const r = 7 + Math.sqrt(n.n_theses) * 1.25, dim = sel >= 0 && i !== sel && !touch.has(i); return `<g class="sc-lnet-node${i === sel ? ' on' : ''}${dim ? ' dim' : ''}" data-root="${esc(n.root)}" transform="translate(${X(i).toFixed(1)},${Y(i).toFixed(1)})" tabindex="0" role="button" aria-pressed="${i === sel}" aria-label="${esc(name(i))} 계보, 박사논문 ${n.n_theses}편"><circle r="${r.toFixed(1)}" fill="${rootColor.get(n.root) || OTHER}"></circle><text y="${(r + 17).toFixed(1)}" text-anchor="middle">${esc(name(i))} <tspan>${n.n_theses}</tspan></text></g>`; };
  svgL.innerHTML = shown.slice().reverse().map(line).join('') + ns.map(node).join('');
  svgL.querySelectorAll('.sc-lnet-node').forEach(g_ => { const go = () => { const r = g_.dataset.root; lnetSel = lnetSel === r ? null : r; lineageFocus = L.has(lnetSel) ? lnetSel : null; renderLnet(); renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = !lineageFocus; }; g_.onclick = go; g_.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
  const f = v => (v >= 0 ? '+' : '') + v.toFixed(2);
  if (sel >= 0) { const n = ns[sel], near = M[sel].map((v, j) => [j, v]).filter(([j]) => j !== sel).sort((a, b) => b[1] - a[1]);
    el('lnetDetail').innerHTML = `<b>${esc(name(sel))} 계보</b> — 박사논문 ${fmt(n.n_theses)}편, 지도교수 ${n.n_advisors}명${n.within == null ? '' : `, 계보 안(지도교수가 다른 논문끼리) ${f(n.within)}`}. 가장 닮은 계보: ${near.slice(0, 4).map(([j, v]) => `${esc(name(j))} ${f(v)}`).join(' · ')}. 가장 먼 계보: ${near.slice(-2).reverse().map(([j, v]) => `${esc(name(j))} ${f(v)}`).join(' · ')}. <button class="sc-btn sc-btn-sm" type="button" id="lnetClear">선택 해제</button>`;
    el('lnetClear').onclick = () => { lnetSel = null; lineageFocus = null; renderLnet(); renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = true; };
  } else el('lnetDetail').textContent = '계보를 누르면 그 계보와 닮은 계보가 모두 이어지고, 위 지도에서도 그 계보만 남습니다.';
  const c = N.check; el('lnetNote').textContent = `박사논문이 ${N.min_theses}편 이상인 계보 ${ns.length}개입니다. 점검: 같은 지도교수의 논문끼리 ${f(c.same_advisor)}, 같은 계보이되 지도교수가 다른 논문끼리 ${f(c.same_lineage_other_advisor)}, 다른 계보의 논문끼리 ${f(c.other_lineage)}(지도교수 단위로 계보를 ${fmt(c.permutations)}번 섞었을 때 이만한 차이가 날 비율 ${c.gap_p < .001 ? '0.001 미만' : c.gap_p.toFixed(3)}).`;
}

// ── 관계 효과 표
function renderEffects() {
  const rels = ['advisor', 'sibling', 'uncle', 'grand', 'lineage_other', 'same_uni_outside_lineage'];
  const cell = e => e ? `<td class="${e.p_holm < .05 ? '' : 'ns'}" title="t ${e.t} · Holm p ${e.p_holm < .001 ? '<0.001' : e.p_holm.toFixed(3)} · 쌍 ${fmt(e.n_pairs)}">${e.std >= 0 ? '+' : ''}${e.std.toFixed(2)}${e.p_holm < .05 ? '' : ' <small>n.s.</small>'}</td>` : '<td>—</td>';
  const table = (rows, cols) => { const get = (rep, tier, rel) => rows.find(e => e.rep === rep && e.tier === tier && e.relation === rel);
    const use = cols.filter(([rep, tier]) => rows.some(e => e.rep === rep && e.tier === tier)), n = ([rep, tier]) => rows.find(e => e.rep === rep && e.tier === tier)?.n_theses;
    return `<table class="sc-effects"><thead><tr><th>관계 (기준 = 다른 대학·계보 밖)</th>${use.map(c => `<th title="박사논문 ${fmt(n(c))}편에서 계산">${c[2]}</th>`).join('')}</tr></thead><tbody>${rels.map(r => `<tr><td>${esc(use.map(c => get(c[0], c[1], r)?.label).find(Boolean) || r)}</td>${use.map(c => cell(get(c[0], c[1], r))).join('')}</tr>`).join('')}</tbody></table>`; };
  // 지금 표본에서 다시 계산한 값. 예전 판(effects_paper 없이 effects 에 여러 표현이 든 자료)도 그대로 그린다
  const paper = D.effects_paper, all = REPS.map(([rep, l]) => [rep, 'all', l]).concat([['bge', 'confirmed', 'bge-m3 확정 간선만']]);
  if (!paper) { el('effects').innerHTML = table(D.effects, all); return; }
  // 지금 표본의 열: bge-m3(전체·확정 간선만) 다음에 다른 임베딩 모형, 낱말·토픽 표현. 자료에 있는 것만 그린다
  const cur = [['bge', 'all', 'bge-m3'], ['bge', 'confirmed', 'bge-m3 확정 간선만']].concat(REPS.filter(([rep]) => rep !== 'bge').map(([rep, l]) => [rep, 'all', l])), sp = paper.sample || {};
  const redone = D.effects.some(e => !['bge', 'lda20'].includes(e.rep));
  el('effects').innerHTML = table(D.effects, cur) + (paper.rows && paper.rows.length ? `<details class="sc-paper"><summary>${redone ? '예전 표본에서 본 값' : '다른 계산 방법으로 본 값'} — ${esc(sp.as_of || '')} 표본(교수 ${fmt(sp.professors || 0)}명·논문 ${fmt(sp.theses || 0)}편)</summary><p class="sc-muted">임베딩 모형 넷과 낱말·토픽 표현 넷으로 계산했던 값입니다. 학맥 ${esc(sp.genealogy_as_of || '')} 기준의 예전 표본에서 나온 것${redone ? '으로, 위 표와 견주어 볼 수 있게 남겨 둡니다(토픽 모형은 그때의 것).' : '이고, 지금 표본으로는 다시 계산하지 않았습니다.'}</p>${table(paper.rows, all)}</details>` : '');
}

// ── 논문 표본에서 따로 확인한 분석 (2026-12-27): /site/data/school-paper-checks-public.json ← export_school_paper_checks.py
// 자료가 표의 꼴(열의 kind)까지 정해 오고, 여기서는 그대로 그린다. 받지 못하면 절을 감춘 채 둔다.
function renderChecks(C) {
  const val = c => c != null && typeof c === 'object' ? c.v : c, heat = v => { const k = Math.max(0, Math.min(SEQ.length - 1, Math.round(v * (SEQ.length - 1)))); return [SEQ[k], k >= 8]; };
  const show = (v, kind) => v == null ? '—' : kind === 'int' ? fmt(v) : kind === 'sim' ? sgn(v) : kind === 'pct' || kind === 'share' ? pct(v) : kind === 'x' ? v.toFixed(2) + '배'
    : kind === 'num' ? v.toFixed(3) : kind === 'num1' ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : kind === 'corr' ? v.toFixed(2) : esc(v);
  const td = (c, kind) => { const v = val(c), o = c != null && typeof c === 'object' ? c : {}, tip = o.tip ? ` title="${esc(o.tip)}"` : '';
    if (v == null) return `<td${kind === 'text' ? ' class="t"' : ''}>—</td>`;
    if (kind === 'text') return `<td class="t"${tip}>${esc(v)}</td>`;
    if (kind === 'corr') { const [bg, dark] = heat(v); return `<td class="corr${dark ? ' dark' : ''}" style="background:${bg}"${tip}>${show(v, kind)}</td>`; }
    if (kind === 'share') return `<td class="chk-share"${tip}><span class="sc-chk-bar"><i style="width:${Math.max(0, Math.min(100, v * 100)).toFixed(1)}%"></i></span>${show(v, kind)}</td>`;
    return `<td class="${o.ns ? 'ns' : ''}"${tip}>${show(v, kind)}${o.ns ? ' <small>n.s.</small>' : ''}</td>`; };
  const table = b => `<table class="sc-effects sc-chk-table"><thead><tr>${b.columns.map(c => `<th${c.kind === 'text' ? ' class="t"' : ''}${c.title ? ` title="${esc(c.title)}"` : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r, i) =>
    `<tr>${b.columns.map((c, j) => td(r[c.key], j && b.last_row_kind && i === b.rows.length - 1 ? b.last_row_kind : c.kind)).join('')}</tr>`).join('')}</tbody></table>`;
  const s = C.sample || {};
  el('checksNote').textContent = `${C.note} ${C.terms} 값에 마우스를 올리면 t 값과 쌍 수가 보입니다. n.s. = 통계적으로 유의하지 않음. ${C.as_of} 계산.`;
  el('checks').innerHTML = C.groups.map(g => `<div class="sc-chk-group"><h3>${esc(g.title)}</h3>${g.source ? `<p class="sc-muted">견준 자료: ${esc(g.source)}</p>` : ''}${g.blocks.map((b, i) =>
    `<article class="sc-chk" id="chk-${esc(b.id)}"><h4>${esc(b.title)}</h4><p>${esc(b.lead)}</p><details${i ? '' : ' open'}><summary>표 보기 (${b.rows.length}줄)</summary><div class="sc-table-wrap">${table(b)}</div>${b.foot ? `<p class="sc-muted">${esc(b.foot)}</p>` : ''}</details></article>`).join('')}</div>`).join('')
    + `<p class="sc-muted sc-chk-end">표본: 박사논문 ${fmt(s.theses || 0)}편 × 교수 ${fmt(s.professors || 0)}명(학맥 자료 ${esc(s.genealogy_as_of || '')} 기준). <a href="/site/data/school-paper-checks-public.json">공개 데이터(JSON)</a></p>`;
  el('checksSec').hidden = false;
  window.schoolChecks = () => ({ groups: C.groups.length, blocks: document.querySelectorAll('#checks .sc-chk').length, tables: document.querySelectorAll('#checks table').length });
}
function loadChecks() {
  fetch('/site/data/school-paper-checks-public.json' + (VER ? '?v=' + VER : '')).then(r => r.ok ? r.json() : null).then(c => { if (c && c.groups) renderChecks(c); }).catch(() => {});
}

// ── 조작
el('colorBy').onchange = e => { colorBy = e.target.value; if (colorBy !== 'cluster') clusterFocus = null; renderLegend(); renderLineages(); paint(); markClusterCol(); };
el('showTheses').onchange = e => { showTheses = e.target.checked; draw(); };
el('showEdges').onchange = e => { showEdges = e.target.checked; draw(); };
el('sizeBy').onchange = e => { sizeBy = e.target.value; draw(); };
el('topicWeight').onchange = e => setTopicFocus(e.target.value === '' ? null : +e.target.value);
el('topicGrade').onchange = e => { topicGrade = e.target.checked; setTopicFocus(topicFocus); };
el('lineWeight').onchange = e => { lineWeight = e.target.checked; paint(); };
el('allLines').onchange = e => { allLines = e.target.checked; paint(); };
el('edgeWeight').onchange = e => { edgeWeight = e.target.checked; draw(); };
el('simLinks').onchange = e => { simLinks = e.target.checked; paint(); };
el('lnetTop').onchange = () => renderLnet();
el('search').oninput = e => { query = e.target.value.trim(); paint(); };
el('clearFocus').onclick = () => { lineageFocus = null; renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = true; };
el('clearSel').onclick = () => { selected = null; area = null; showDetail(); paint(); };
el('showRegions').onchange = e => { showRegions = e.target.checked; el('regionK').disabled = !showRegions; drawRegions(); };
el('regionK').onchange = e => { regionK = +e.target.value; if (area && area.region) clearArea(); drawRegions(); drawSchool(); renderSchools(); };
el('schoolOverlay').onchange = e => setSchool(e.target.value);
el('csv').onclick = () => {
  const rows = [['id', 'name', 'universities', 'lineage_root', 'source', 'n_kci_articles', 'n_advisees_in_sample', 'top1_share_same_uni', 'resid_advisees', 'resid_sibling', 'resid_uncle', 'resid_same_uni', 'top_topics', 'similar_professors', 'cluster', 'x', 'y']];
  for (const p of D.professors) rows.push([p.id, p.name, (p.unis || []).join(';'), rootName(p.root), p.source, p.n_articles, p.n_advisees, p.top1_uni ?? '', p.resid?.advisees ?? '', p.resid?.sibling ?? '', p.resid?.uncle ?? '', p.resid?.same_uni ?? '', (p.topics || []).map(([kk, v]) => `t${kk}:${v}`).join(' '), (p.near || []).map(([id, z]) => `${nameOf(id)}:${z}`).join(' '), p.cluster == null ? '' : p.cluster + 1, p.x, p.y]);
  const blob = new Blob(['﻿' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `학풍_교수_${D.as_of}.csv`; a.click(); URL.revokeObjectURL(a.href);
};

// ── 보기 전환 (주제로 보기 / 지도·표로 보기)
function setUrl(fn) { const u = new URL(location.href); fn(u.searchParams); history.replaceState(null, '', u); }
function showView(v) {
  view = v; el('view-topic').hidden = v !== 'topic'; el('view-map').hidden = v !== 'map';
  document.querySelectorAll('.sc-view button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  if (v === 'map' && !mapShown) requestAnimationFrame(() => { mapShown = true; fitAll(); const n = selected && (P.get(selected.id) || T.get(selected.id)); if (n) flyTo(n); });   // 숨겨진 동안에는 크기를 잴 수 없어, 보일 때 맞춘다
}
function setView(v) {
  showView(v);
  setUrl(q => { q.set('view', v); if (v === 'topic') { q.delete('prof'); q.delete('root'); q.delete('tw'); if (topicSel != null) q.set('topic', topicSel); } else { q.delete('topic'); if (topicFocus != null) q.set('tw', topicFocus); } });
}
document.querySelectorAll('.sc-view button').forEach(b => b.onclick = () => setView(b.dataset.view));

// ── 주제로 보기
function topicOrder() { const by = (a, b) => b.share_thesis - a.share_thesis || a.id - b.id; return { stable: D.topics.filter(t => t.stable).sort(by), rest: D.topics.filter(t => !t.stable).sort(by) }; }
function renderTopicList() {
  const { stable, rest } = topicOrder(), max = Math.max(...D.topics.map(t => t.share_thesis));
  const big = rest.filter(t => t.share_thesis >= SMALL), small = rest.filter(t => t.share_thesis < SMALL), open = showSmall || small.some(t => t.id === topicSel);
  const item = t => `<button type="button" class="sc-topic${t.id === topicSel ? ' on' : ''}" data-topic="${t.id}"${t.id === topicSel ? ' aria-current="true"' : ''}><strong>${esc(topicLabel(t.id, 3))}</strong><span class="n">${pct(t.share_thesis)}</span><small>${esc(t.words.slice(3, 7).join(' · '))}${t.review ? ' <em>검토 중</em>' : ''}</small><span class="bar"><i style="width:${(t.share_thesis / max * 100).toFixed(1)}%"></i></span></button>`;
  el('topicList').innerHTML = `<h4>되풀이되는 주제 <span>${stable.length}</span></h4><p class="sc-muted">모형을 스무 번 다시 맞춰도 거의 매번 나오는 주제입니다.</p>${stable.map(item).join('')}
<h4>그 밖의 주제 <span>${rest.length}</span></h4><p class="sc-muted">다시 맞추면 모습이 달라질 수 있는 낱말 묶음입니다.</p>${big.map(item).join('')}${open ? small.map(item).join('') : ''}
${small.length ? `<button type="button" class="sc-btn sc-more" id="smallToggle" aria-expanded="${open}">${open ? '작은 주제 접기' : `작은 주제 ${small.length}개 더 보기`}</button>` : ''}`;
  el('topicList').querySelectorAll('.sc-topic').forEach(b => b.onclick = () => selectTopic(+b.dataset.topic));
  const tg = el('smallToggle'); if (tg) tg.onclick = () => { showSmall = !open; renderTopicList(); el('smallToggle')?.focus(); };
  const opt = t => `<option value="${t.id}"${t.id === topicSel ? ' selected' : ''}>${esc(topicLabel(t.id, 3))} (${pct(t.share_thesis)})${t.review ? ' · 검토 중' : ''}</option>`;
  el('topicSelect').innerHTML = `<optgroup label="되풀이되는 주제">${stable.map(opt).join('')}</optgroup><optgroup label="그 밖의 주제">${rest.map(opt).join('')}</optgroup>`;
}
el('topicList').addEventListener('keydown', e => {   // 위·아래 화살표로 주제 사이를 옮긴다
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || !e.target.classList.contains('sc-topic')) return;
  const all = [...el('topicList').querySelectorAll('.sc-topic')], i = all.indexOf(e.target); e.preventDefault();
  (e.key === 'Home' ? all[0] : e.key === 'End' ? all[all.length - 1] : all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]).focus();
});
el('topicSelect').onchange = e => selectTopic(+e.target.value);
function selectTopic(k) {
  const had = document.activeElement && document.activeElement.classList.contains('sc-topic');
  topicSel = k; topicLin = null; topicShown = PAGE; renderTopicList(); renderTopicPanel();
  if (view === 'topic') setUrl(q => q.set('topic', k));
  if (had) el('topicList').querySelector('.sc-topic.on')?.focus();
}
function topicTheses(k) {   // 이 주제가 상위 5개 안에 들고 비중이 10% 이상인 논문, 비중 큰 순
  const out = []; for (const t of D.theses) { const hit = t.topics && t.topics.find(([kk]) => kk === k); if (hit && hit[1] >= .1) out.push([t, hit[1]]); }
  return out.sort((a, b) => b[1] - a[1] || (a[0].year || '').localeCompare(b[0].year || '') || a[0].id.localeCompare(b[0].id));
}
function renderTopicPanel() {
  const t = TP.get(topicSel), box = el('topicPanel'); if (!t) { box.innerHTML = ''; return; }
  const all = topicTheses(t.id), list = topicLin ? all.filter(([x]) => x.root === topicLin) : all;
  const lins = D.lineages.filter(l => l.theta && l.n_topic >= MIN_LIN).map(l => [l, l.theta[t.id]]).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).slice(0, 10);
  const max = Math.max(...lins.map(([, v]) => v), t.share_thesis, .01), avgX = (t.share_thesis / max * 100).toFixed(1);
  const runs = `다른 ${t.runs_other}번 중 ${t.runs_matched}번 다시 나옴`;
  const badge = t.stable ? `<span class="sc-badge ok">되풀이되는 주제 · ${runs}</span>` : `<span class="sc-badge">다시 맞추면 달라질 수 있음 · ${runs}</span>`;
  box.innerHTML = `<div class="sc-topic-head"><div><h2>${esc(topicLabel(t.id, 3))}</h2><p class="sc-badges">${badge}${t.review ? '<span class="sc-badge warn">검토 중</span>' : ''}</p></div>
<div class="actions"><button class="sc-btn" id="toMap" type="button">지도에서 이 주제 보기 →</button></div></div>
<p class="sc-words" aria-label="이 주제에 많이 나오는 낱말">${t.words.map(w => `<span>${esc(w)}</span>`).join('')}</p>
${t.review ? '<p class="callout">이 낱말 묶음은 다른 방식의 토픽 모형에서는 나오지 않아, 하나의 주제로 볼 수 있는지 검토하고 있습니다. 연구 주제의 이름이 아니라 함께 자주 쓰이는 낱말의 묶음으로 읽어 주세요.</p>' : ''}
${!t.stable && !t.review ? '<p class="callout">이 묶음은 모형을 다시 맞출 때마다 조금씩 다른 모습으로 나옵니다. 특정 작가·작품에 묶인 낱말일 수 있으니 참고로만 보세요.</p>' : ''}
<div class="sc-tiles">${tile(pct(t.share_thesis), '박사논문 평균 비중', `토픽이 붙은 ${fmt(D.summary.theses_with_topics)}편 기준`)}${tile(fmt(t.n_top) + '편', '이 주제가 가장 큰 논문', '')}${tile(fmt(all.length) + '편', '비중 10% 이상인 논문', '아래 목록')}</div>
<section class="sc-sec" aria-labelledby="tl-title"><h3 id="tl-title">이 주제를 많이 다루는 계보</h3><p class="sc-muted">계보는 지도교수를 거슬러 올라간 맨 위 교수의 이름으로 부릅니다. 막대는 그 계보 박사논문의 평균 비중, 세로선은 전체 평균(${pct(t.share_thesis)})입니다. 계보를 누르면 아래 목록에 그 계보의 논문만 남습니다.</p>
<div class="sc-linbars" role="group" aria-label="계보별 평균 비중">${lins.map(([l, v]) => `<button type="button" class="sc-linbar${topicLin === l.root ? ' on' : ''}" data-root="${esc(l.root)}" aria-pressed="${topicLin === l.root}" title="${esc(l.name)} 계보 · 평균 ${pct(v)} · 전체 평균의 ${(v / Math.max(t.share_thesis, 1e-6)).toFixed(1)}배 · 토픽이 붙은 논문 ${l.n_topic}편"><span class="nm">${esc(l.name)} <small>${l.n_topic}편</small></span><span class="track"><i style="width:${(v / max * 100).toFixed(1)}%"></i><b style="left:${avgX}%"></b></span><span class="v">${pct(v)}</span></button>`).join('')}</div>
<p class="sc-muted">토픽이 붙은 논문이 ${MIN_LIN}편 이상인 계보 가운데 위에서 열 개입니다.</p></section>
<section class="sc-sec" aria-labelledby="tt-title"><div class="sc-sec-head"><div><h3 id="tt-title">박사논문 <span class="sc-muted">${fmt(list.length)}편${topicLin ? ` · ${esc(rootName(topicLin))} 계보만` : ''}</span></h3><p class="sc-muted">이 주제의 비중이 큰 순서입니다. 제목을 누르면 RISS 서지가 새 창에서 열립니다.</p></div>${topicLin ? '<button class="sc-btn" id="linClear" type="button">계보 고르기 해제</button>' : ''}</div>
${list.length ? `<ol class="sc-tlist">${list.slice(0, topicShown).map(([x, v]) => `<li><span class="w" title="이 논문에서 이 주제의 비중 ${pct(v)}"><i style="width:${Math.round(v * 100)}%"></i></span><span class="pv">${pct(v)}</span><span class="tt">${x.riss ? `<a href="${esc(x.riss)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}<small>${esc(x.year)} · ${esc(x.uni)} · 지도교수 <a href="/school.html?view=map&amp;prof=${encodeURIComponent(x.advisor)}">${esc(nameOf(x.advisor))}</a> · ${esc(rootName(x.root))} 계보</small></span></li>`).join('')}</ol>` : '<p class="sc-muted">해당하는 논문이 없습니다.</p>'}
${list.length > topicShown ? `<button class="sc-btn sc-more" id="moreTheses" type="button">더 보기 (${fmt(list.length - topicShown)}편 남음)</button>` : ''}</section>`;
  box.querySelectorAll('.sc-linbar').forEach(b => b.onclick = () => { const r = b.dataset.root; topicLin = topicLin === r ? null : r; topicShown = PAGE; renderTopicPanel(); [...box.querySelectorAll('.sc-linbar')].find(x => x.dataset.root === r)?.focus(); });
  const lc = el('linClear'); if (lc) lc.onclick = () => { topicLin = null; topicShown = PAGE; renderTopicPanel(); };
  const mt = el('moreTheses'); if (mt) mt.onclick = () => { const from = topicShown; topicShown += PAGE; renderTopicPanel(); box.querySelectorAll('.sc-tlist li')[from]?.querySelector('a')?.focus(); };
  el('toMap').onclick = () => { setTopicFocus(t.id); setView('map'); el('view-map').scrollIntoView({ block: 'start' }); };
}
function setTopicFocus(k) {
  topicFocus = k; const note = el('topicFocusNote'); note.hidden = k == null; el('topicWeight').value = k == null ? '' : String(k); el('topicGrade').disabled = k == null;
  if (k != null) {
    const rv = TP.get(k)?.review ? ' <em>검토 중</em>' : '';
    note.innerHTML = (topicGrade ? `주제 비중: <b>${esc(topicLabel(k, 3))}</b>${rv} — 이 주제의 비중이 클수록 점이 크고 진합니다(${pct(FULL)} 이상이면 가장 진하게). 점마다 상위 5개 토픽만 실려 있어 그 밖의 비중은 0으로 보이고, 토픽이 붙지 않은 점은 흐립니다.`
      : `주제 강조: <b>${esc(topicLabel(k, 3))}</b>${rv} — 이 주제가 가장 큰 교수·논문만 진하게 보입니다.`) + ' <button class="sc-btn sc-btn-sm" type="button" id="topicFocusClear">해제</button>';
    el('topicFocusClear').onclick = () => setTopicFocus(null);
  }
  if (view === 'map') setUrl(q => k == null ? q.delete('tw') : q.set('tw', k));
  draw();   // 점 크기가 바뀌므로 다시 그린다
}

// ── 시작
fetch('/site/data/school-style-public.json' + (VER ? '?v=' + VER : '')).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(d => {
  D = d; P = new Map(D.professors.map(p => [p.id, p])); T = new Map(D.theses.map(t => [t.id, t])); L = new Map(D.lineages.map(l => [l.root, l])); TP = new Map(D.topics.map(t => [t.id, t])); CL = new Map((D.clusters || []).map(c => [c.i, c]));
  D.theses.forEach(t => { if (!byAdv.has(t.advisor)) byAdv.set(t.advisor, []); byAdv.get(t.advisor).push(t); });
  topRoots = D.lineages.slice(0, 7).map(l => l.root); topRoots.forEach((r, i) => rootColor.set(r, PALETTE[i]));
  const uc = new Map(); D.theses.forEach(t => uc.set(t.uni, (uc.get(t.uni) || 0) + 1)); topUnis = [...uc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([u]) => u); topUnis.forEach((u, i) => uniColor.set(u, PALETTE[i]));
  { const top3 = new Map(D.professors.filter(p => p.near).map(p => [p.id, new Map(p.near.slice(0, 3))])); simPairs = [];
    for (const [a, m] of top3) for (const [b, z] of m) if (a < b && z >= SIM_MIN && top3.get(b)?.has(a)) simPairs.push([a, b, z]); }
  const ps = D.prof_sim; el('edgeWeight').disabled = el('simLinks').disabled = !ps;
  if (ps) { const c = ps.check, f = k => c[k] && c[k].mean_z != null ? (c[k].mean_z >= 0 ? '+' : '') + c[k].mean_z.toFixed(2) : '—';
    el('simNote').textContent = ` 교수 사이 닮음 점검(교수 ${fmt(ps.professors)}명, 쌍 ${fmt(ps.pairs)}): 지도 관계인 교수 쌍 평균 ${f('advisor')}, 동문 ${f('sibling')}, 같은 계보의 그 밖 ${f('lineage_other')}, 계보 밖 같은 대학 ${f('same_uni_outside_lineage')}, 그 밖 ${f('other')}. 닮은 교수끼리 잇기는 서로 상위 3명 안에 들고 닮음이 ${SIM_MIN} 이상인 ${fmt(simPairs.length)}쌍입니다.` + (ps.excluded ? ` 지금 학맥 자료에 없는 교수 ${ps.excluded}명은 닮음과 군집 계산에서 뺐습니다.` : ''); }
  el('status').hidden = true;
  el('totals').textContent = `교수 ${fmt(D.summary.professors)}명 · 박사논문 ${fmt(D.summary.theses)}편 · 토픽 ${D.topics.length}개`;
  el('schoolOverlay').innerHTML = '<option value="">고르지 않음</option>' + schoolList().filter(([, n]) => n >= SCH_TABLE_MIN).map(([u, n]) => `<option value="${esc(u)}">${esc(u)} (${n}편)</option>`).join('');
  renderLegend(); renderLineages(); draw(); renderSchools(); renderHeat(); renderLnet(); renderClusters(); renderEffects(); loadChecks();
  if (!D.clusters) el('colorBy').querySelector('option[value=cluster]')?.remove();
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (view === 'map') fitAll(); else mapShown = false; }, 150); });
  const pc = D.projection_check; if (pc) el('projNote').textContent = `투영 점검: 2차원에서 논문과 가장 가까운 교수가 지도교수인 비율 ${pct(pc.nearest_is_advisor)}(우연 ${pct(pc.chance)}), 지도교수 묶음의 2차원 순위 중앙값 ${pc.median_rank_advisor_2d}/${D.summary.professors}. 원 공간에서도 지도교수 묶음이 1위인 논문은 ${pc.top1_full_space != null ? pct(pc.top1_full_space) : '4%'}뿐이라, 지도교수 효과는 '가장 가까움'이 아니라 다른 교수보다 평균적으로 더 닮는 쏠림입니다. 교수를 누르면 그 교수의 제자 논문으로 선이 그어져 이 쏠림을 볼 수 있습니다.`;
  el('coverage').innerHTML = `<p>교수 ${fmt(D.summary.professors)}명(KCI 논문 ${fmt(D.summary.kci_articles)}편 묶음) · 박사논문 ${fmt(D.summary.theses)}편 · 교수 간 지도 간선 ${fmt(D.summary.edges)}건 · ${esc(D.as_of)} 기준${D.topics_as_of ? `(토픽 모형 ${esc(D.topics_as_of)})` : ''}. ${D.caveats.map(esc).join('. ')}.</p><p>방법 — ${esc(D.method.embedding)}. ${esc(D.method.topics)}. ${esc(D.method.resid)}. <a href="/site/data/school-style-public.json">공개 데이터(JSON)</a> · 학맥 데이터 ${esc(D.summary.genealogy_as_of)} 기준.</p>`;
  { const o = topicOrder(), opt = t => `<option value="${t.id}">${esc(topicLabel(t.id, 3))} (${pct(t.share_thesis)})${t.review ? ' · 검토 중' : ''}</option>`;
    el('topicWeight').innerHTML = `<option value="">고르지 않음</option><optgroup label="되풀이되는 주제">${o.stable.map(opt).join('')}</optgroup><optgroup label="그 밖의 주제">${o.rest.map(opt).join('')}</optgroup>`; }
  const q = new URLSearchParams(location.search); const want = q.get('prof'), lin = q.get('root'), qv = q.get('view'), qt = q.get('topic'), qw = q.get('tw');
  const tw0 = qw != null && qw !== '' && TP.has(+qw) ? +qw : null;
  const first = topicOrder().stable[0] || D.topics[0];
  topicSel = qt != null && qt !== '' && TP.has(+qt) ? +qt : first.id; renderTopicList(); renderTopicPanel();
  const deep = (want && P.has(want)) || (lin && L.has(lin)) || tw0 != null;   // 교수·계보·주제 비중을 가리키는 주소는 지도 보기에서만 뜻이 있다
  const v0 = VIEWS.includes(qv) ? qv : deep ? 'map' : qt != null ? 'topic' : 'map';
  if (v0 === 'map') {
    if (want && P.has(want)) select(want, 'prof');
    if (lin && L.has(lin)) { lineageFocus = lin; renderLineages(); paint(); markHeatRow(); el('clearFocus').disabled = false; }
  }
  showView(v0);
  if (v0 === 'map' && tw0 != null) setTopicFocus(tw0);
  window.schoolState = () => ({ view, topic: topicSel, topicLineage: topicLin, topicFocus, colorBy, lineageFocus, selected, professors: D.professors.length, theses: D.theses.length, heatCols, sizeBy, topicGrade, lineWeight, allLines, lines: adviseeG.childNodes.length, edgeWeight, simLinks, clusterFocus, clusters: CL.size, lnetSel, lnetNodes: document.querySelectorAll('#lnet .sc-lnet-node').length, lnetLinks: document.querySelectorAll('#lnet .sc-lnet-link').length, simLines: simG.childNodes.length, simPairs: simPairs.length, showRegions, regionK, regions: regionDrawn.map(d => ({ name: d.r.name, n: d.r.n_theses, shown: !!d.shown, x: d.lx, y: d.ly, sub: d.t2.style.display !== 'none', mode: d.mode, box: d.shown ? d.box : null, inOwn: d.shown && d.poly ? inPoly(d.lx, d.ly, d.poly) : null, inOther: d.shown ? regionDrawn.some(o => o !== d && o.poly && inPoly(d.lx, d.ly, o.poly)) : null })), zoom: k, area: area ? { title: area.title, n: area.ids.size } : null, brushMode, school: schoolSel, schoolZones });
}).catch(err => { console.error(err); el('status').hidden = false; el('status').textContent = '학풍 데이터를 불러오지 못했습니다. 새로고침해 주세요.'; });
})();
