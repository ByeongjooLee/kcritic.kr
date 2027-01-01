// 학맥(學脈) 탭 — 박사 지도교수를 시작점으로 제자와 다음 세대를 시간축(학위 연도) 위에 펼치는 계보 트리
// 데이터: /site/data/genealogy-library.json (노드 교수·학위자, 간선 지도논문). 배치·지표 계산과 데이터는 분리되어 있다.
// 주소: ?person=<시작 교수 id>&focus=<선택한 인물 id>&view=radial|simple|time. person 이 제자(시작 교수가 될 수 없는 사람)이면 그 지도교수를 시작점으로 열고 그 사람을 선택한다.
(() => { 'use strict';
const el = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('ko-KR');
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';

// 배치 상수 (px, 화면 배율 1 기준)
const PX_YEAR = 32, PAD_L = 150, MENTOR_ZONE = 190, PAD_R = 210, PAD_TOP = 54, PAD_BOTTOM = 30;
const ROW = { student: 27, professor: 60, root: 80, mentor: 50 }, GAP = 12, MENTOR_GAP = 54;
const RADIUS = { student: 4.5, professor: 7.5, mentor: 7.5, root: 10 };
// 대학 색: 검증된 범주형 8색을 전체 자료에서 지도논문이 많은 대학 순으로 고정 배정. 나머지는 회색 '기타'.
const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'], OTHER = '#9aa6b8';

const COL = 250;                                       // 간단 보기: 세대 사이 열 간격
let D, N, adj, inc, root, selected, selectedEdge = null, highlight = null, uniFocus = null, view = null, uniColor = new Map(), metricsCache = new Map(), sortKey = 'descendants', sortDir = -1;
// 기본은 간단 보기. 시간축 보기는 ?view=time 이나 버튼으로 고르고, 마지막 선택은 localStorage 에 남긴다.
// 보기: 'radial' = 원형(기본, 세대 고리·역할 색), 'simple' = 세대 열·역할 색, 'time' = 시간축·대학 색. ?view= 가 우선, 없으면 마지막 선택.
const VIEWS = ['radial', 'simple', 'time'];
let mode = (() => { const q = new URLSearchParams(location.search).get('view'); if (VIEWS.includes(q)) return q; try { const s = localStorage.getItem('kc-lineage-view'); if (VIEWS.includes(s)) return s; } catch (_) {} return 'radial'; })();
const simple = () => mode === 'simple', radial = () => mode === 'radial', timeline = () => mode === 'time';
const polar = (r, t) => [r * Math.cos(t), r * Math.sin(t)];
const trail = [], Z = { k: 1, x: 0, y: 0 };
// 클릭해 펼치기(2026-10-28): 시작 교수의 직접 제자만 먼저 보이고, 접힌 교수를 누르면 그 아래 세대가 나타나며 화면이 그쪽으로 확대된다.
// expanded = 아래 세대를 펼친 교수 id. 시작 교수는 늘 펼쳐져 있다. 체크를 끄면 예전처럼 모든 세대를 한 번에 펼친다(이름은 어느 쪽이든 접지 않는다).
let expanded = new Set(), camAnim = null;
const stepwise = () => el('stepwise').checked;

// 소속·학위 대학 표기: 한자 교명을 한글로, 대학원·학과·전공을 떼고 대학명(+캠퍼스)만 남긴다. 서지 원표기는 상세에서 그대로 보존한다.
const HANJA = [['忠南', '충남'], ['高麗', '고려'], ['延世', '연세'], ['梨花女子', '이화여자'], ['慶熙', '경희'], ['漢陽', '한양'], ['東國', '동국'], ['全南', '전남'], ['西江', '서강'], ['成均館', '성균관'], ['中央', '중앙'], ['檀國', '단국'], ['釜山', '부산'], ['嶺南', '영남'], ['亞洲', '아주'], ['國民', '국민'], ['全州', '전주'], ['朝鮮', '조선'], ['昌原', '창원'], ['韓南', '한남'], ['淑明女子', '숙명여자'], ['韓國外國語', '한국외국어'], ['慶北', '경북'], ['崇實', '숭실'], ['弘益', '홍익'], ['世宗', '세종'], ['仁川', '인천'], ['蔚山', '울산'], ['公州', '공주'], ['東亞', '동아'], ['順天', '순천'], ['牧園', '목원'], ['忠北', '충북'], ['慶南', '경남'], ['鮮文', '선문'], ['大學校', '대학교'], ['大學院', '대학원']];
function affiliationName(value) {
  let s = String(value || '').trim().replace(/韓國學中央硏究院/g, '한국학중앙연구원').replace(/韓國學大學院/g, '');
  for (const [h, k] of HANJA) s = s.split(h).join(k);
  s = s.replace(/^국립\s*/, '').replace(/^경상국립대학교/, '경상대학교');
  const campus = s.match(/(?:[가-힣A-Za-z]+캠퍼스|\((?:강릉|원주|세종|천안|서울|용인|에리카|ERICA)[^)]*\))/)?.[0];
  const school = s.match(/^.*?(?:대학교|사관학교|과학기술원|중앙연구원)/)?.[0];
  return school ? school + (campus ? ' ' + campus : '') : s.replace(/\s*(?:일반|전문|특수|교육)?대학원.*$/, '').trim();
}
const shortUni = s => s.replace(/대학교/, '대').replace(/여자대/, '여대');
const nameOf = n => n.display_name || n.name;
// 동일인 판정 3단계(확정·추론·미확인, 2026-10-29). status 는 단계, status_raw 는 판정 경위(사용자 확인·교수 명단·추론 연결 …).
const levelText = (lv, raw) => raw && raw !== lv ? `${lv} (${raw})` : (lv || '미확인');
const unconfirmedEdge = e => e?.student_identity?.status === '미확인';
const affOf = n => n.kind === 'professor' ? n.affiliations.join(' / ') : '';
const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const urls = arr => [...new Set(arr || [])].filter(x => /^https?:\/\//.test(x)).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">근거 ${i + 1}</a>`).join(' · ');
const yearOf = e => { const y = Number(e?.year); return y > 1900 && y < 2100 ? y : null; };
const colorOf = u => uniColor.get(u) || OTHER;

const showInferred = () => el('inferred').checked, profOnly = () => el('profOnly').checked;
const kidsAll = id => (adj.get(id) || []).filter(e => showInferred() || !e.student_is_inferred_professor);
const studentCount = id => new Set((adj.get(id) || []).map(e => e.target)).size;
const incoming = id => D.edges.filter(e => e.target === id && (showInferred() || !e.student_is_inferred_professor));
function children(id) {
  return kidsAll(id).filter(e => !profOnly() || N.get(e.target).kind === 'professor')
    .sort((a, b) => (yearOf(a) || 9999) - (yearOf(b) || 9999)                      // 학위 연도순 (시간축과 같은 방향)
      || Number(N.get(b.target).kind === 'professor') - Number(N.get(a.target).kind === 'professor')
      || N.get(a.target).name.localeCompare(N.get(b.target).name, 'ko'));
}

// ── 학맥 지표 (Rossi 외 2018의 계보 지표를 이 자료에 맞게 줄인 것)
function metrics(id) {
  const key = id + '|' + Number(showInferred());
  if (metricsCache.has(key)) return metricsCache.get(key);
  const direct = kidsAll(id), byTarget = new Map();
  for (const e of direct) if (!byTarget.has(e.target) || (yearOf(e) || 0) < (yearOf(byTarget.get(e.target)) || 0)) byTarget.set(e.target, e);
  const years = direct.map(yearOf).filter(Boolean);
  const profs = [...byTarget.keys()].filter(t => N.get(t).kind === 'professor');
  const desc = new Set(); let generations = 0;
  (function walk(x, d, path) { for (const e of kidsAll(x)) { if (path.has(e.target)) continue; desc.add(e.target); generations = Math.max(generations, d); walk(e.target, d + 1, new Set([...path, e.target])); } })(id, 1, new Set([id]));
  const lags = [];
  for (const t of profs) { const e = byTarget.get(t), ys = kidsAll(t).map(yearOf).filter(Boolean); if (ys.length && yearOf(e)) lags.push(Math.min(...ys) - yearOf(e)); }
  const stay = profs.filter(t => N.get(t).affiliations.includes(affiliationName(byTarget.get(t).university))).length;
  const unis = new Map(); for (const e of direct) { const u = affiliationName(e.university); unis.set(u, (unis.get(u) || 0) + 1); }
  const m = { direct: byTarget.size, theses: direct.length, profs: profs.length, descendants: desc.size, generations,
    first: years.length ? Math.min(...years) : null, last: years.length ? Math.max(...years) : null,
    lag: lags.length ? lags.reduce((a, b) => a + b, 0) / lags.length : null, lagN: lags.length, stay, unis: unis.size,
    mainUni: [...unis.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '' };
  m.span = m.first ? m.last - m.first : null;
  metricsCache.set(key, m); return m;
}

// ── 배치: 가로는 학위 연도, 세로는 같은 지도교수의 제자를 쌓는 정돈 트리. 말단 이름은 접지 않고 모두 표시한다.
function layout() {
  const items = [], lines = []; let cycles = 0;
  function walk(id, depth, via, parent, path) {
    if (path.has(id)) { cycles++; return null; }
    const n = N.get(id), item = { id, n, depth, via, parent, kids: [], hidden: 0, kind: depth === 0 ? 'root' : n.kind, year: via ? yearOf(via) : null, uni: via ? affiliationName(via.university) : '' };
    items.push(item);
    const kids = children(id);
    if (stepwise() && depth > 0 && kids.length && !expanded.has(id)) { item.hidden = new Set(kids.map(e => e.target)).size; return item; }   // 접힌 교수: 제자 수만 적고 내려가지 않는다
    const next = new Set(path); next.add(id);
    for (const e of kids) { const c = walk(e.target, depth + 1, e, item, next); if (c) { item.kids.push(c); lines.push({ a: item, b: c, e }); } }
    return item;
  }
  const tree = walk(root, 0, null, null, new Set());
  const gapBetween = (a, b) => (a.kids.length || b.kids.length || a.kind !== 'student' || b.kind !== 'student') ? GAP : 0;
  function measure(it) {
    it.own = ROW[it.kind] || ROW.student; let kh = 0;
    it.kids.forEach((k, i) => { measure(k); kh += k.h; if (i) kh += gapBetween(it.kids[i - 1], k); });
    it.kh = kh; it.h = Math.max(it.own, kh);
  }
  function place(it, top) {
    if (it.kids.length) {
      let c = top + (it.h - it.kh) / 2;
      it.kids.forEach((k, i) => { if (i) c += gapBetween(it.kids[i - 1], k); place(k, c); c += k.h; });
      it.y = (it.kids[0].y + it.kids[it.kids.length - 1].y) / 2;
    } else it.y = top + it.h / 2;
  }
  measure(tree);
  // 시작 교수의 상위 지도교수(들)는 왼쪽 '지도교수' 구역에 둔다 (연도 미상)
  const mentors = [], seen = new Set();
  for (const e of incoming(root)) { if (seen.has(e.source) || e.source === root) continue; seen.add(e.source); mentors.push({ id: e.source, n: N.get(e.source), depth: -1, via: e, parent: null, kids: [], kind: 'mentor', year: null, uni: N.get(e.source).affiliations[0] || '' }); }
  const colOffset = mentors.length ? MENTOR_ZONE : 0, mh = mentors.length * MENTOR_GAP;
  const top = PAD_TOP + Math.max(0, (mh - tree.h) / 2);
  place(tree, top);
  // 시간축: 시작 교수의 학위 연도(상위 지도 간선에 있으면)부터, 없으면 첫 제자보다 4년 앞에서 시작
  const rootIn = incoming(root).map(yearOf).filter(Boolean);
  tree.year = rootIn.length ? Math.min(...rootIn) : null;
  tree.uni = rootIn.length ? affiliationName(incoming(root).find(e => yearOf(e) === tree.year).university) : (N.get(root).affiliations[0] || '');
  const known = items.map(x => x.year).filter(Boolean);
  const y0 = tree.year || (known.length ? Math.min(...known) - 4 : 2000), y1 = (known.length ? Math.max(...known) : y0 + 10) + 1;
  const x0 = PAD_L + colOffset, maxDepth = Math.max(...items.map(x => x.depth)), ticks = [];
  if (radial()) {
    // 원형 보기: 세로 트리의 겹치지 않는 행 간격을 그대로 각도로 옮기고(첫 제자가 12시 방향, 시계 방향), 세대는 고리.
    // 고리 간격은 1세대 고리에서 학위자 행(27px)의 호 길이가 24px 이상이 되도록 정한다 → 이름이 서로 겹치지 않는다.
    // 12시 방향에는 빈 쐐기(세로 트리 90px 상당)를 두어 고리 이름이 들어갈 자리를 만든다.
    const SEAM = 90, H = Math.max(tree.h, 1) + SEAM, ring = Math.max(170, Math.round(H * 24 / (2 * Math.PI * ROW.student)));
    const Rmax = Math.max(1, maxDepth) * ring, pad = 250, cx = Rmax + pad, cy = Rmax + pad;
    items.forEach(x => { x.theta = x.depth ? -Math.PI / 2 + 2 * Math.PI * (x.y - top + SEAM / 2) / H : 0; x.r = x.depth * ring; x.x = cx + x.r * Math.cos(x.theta); x.y = cy + x.r * Math.sin(x.theta); });
    for (let d = 1; d <= maxDepth; d++) ticks.push([d * ring, `제자 ${d}세대`]);
    return { items, tree, mentors, lines, cycles, maxDepth, ticks, ring, cx, cy, x0, y0, y1, width: cx * 2, height: cy * 2 };   // 상위 지도교수는 그리지 않고 버튼으로만 (mentorNav)
  }
  if (simple()) {                                       // 간단 보기: 세대마다 같은 간격의 열
    items.forEach(x => { x.x = x0 + x.depth * COL; });
    for (let d = 0; d <= maxDepth; d++) ticks.push([x0 + d * COL, d ? `제자 ${d}세대` : '시작 교수']);
  } else {                                              // 시간축 보기: 가로 = 학위 연도
    const xOf = y => x0 + (y - y0) * PX_YEAR;
    tree.x = xOf(tree.year || y0); tree.unknown = !tree.year;
    (function setX(it) { for (const k of it.kids) { if (k.year) k.x = xOf(k.year); else { k.x = it.x + 3 * PX_YEAR; k.unknown = true; } setX(k); } })(tree);
    for (let y = Math.ceil(y0 / 5) * 5; y <= y1; y += 5) ticks.push([xOf(y), String(y)]);
  }
  const maxX = Math.max(...items.map(x => x.x), ticks.length ? ticks[ticks.length - 1][0] : 0);
  mentors.forEach((m, i) => { m.x = PAD_L + 10; m.y = tree.y - (mentors.length - 1) * MENTOR_GAP / 2 + i * MENTOR_GAP; lines.push({ a: m, b: tree, e: m.via, mentor: true }); });
  const bottom = Math.max(top + tree.h, mentors.length ? mentors[mentors.length - 1].y + MENTOR_GAP / 2 : 0);
  return { items: [...mentors, ...items], tree, mentors, lines, cycles, maxDepth, ticks, x0, y0, y1, width: maxX + PAD_R, height: bottom + PAD_BOTTOM };
}

// ── 그리기
function draw() {
  const prev = new Map((view?.items || []).map(x => [x.id, x]));   // 직전 배치: 자리가 바뀐 인물은 그 자리에서 미끄러지고, 새로 나타난 인물은 자라난다
  view = layout(); const v = view, svg = el('network');
  svg.classList.toggle('simple', !timeline());          // 원형·간단 보기는 역할 색, 시간축 보기는 대학 색
  let s = '<g id="scene">';
  if (radial()) s += v.ticks.map(([r, t]) => `<circle class="ln-ring" cx="${v.cx}" cy="${v.cy}" r="${r}"/><text class="ln-col ln-ringlabel" x="${v.cx}" y="${v.cy - r + 4}" text-anchor="middle">${t}</text>`).join('');
  else s += v.ticks.map(([x]) => `<line class="ln-grid" x1="${x}" x2="${x}" y1="0" y2="${v.height - PAD_BOTTOM + 8}"/>`).join('');
  // 지도 기간 띠 (시간축 보기에서만: 제자를 둔 사람마다 첫 제자부터 마지막 제자까지)
  if (timeline()) s += v.items.filter(x => x.kids.length).map(x => { const xs = x.kids.map(k => k.x); return `<line class="ln-span" x1="${x.x}" x2="${Math.max(...xs)}" y1="${x.y}" y2="${x.y}" stroke="${colorOf(x.uni)}"/>`; }).join('');
  s += v.lines.map(({ a, b, e, mentor }, i) => {
    let d;
    if (radial()) {   // 반지름 방향으로 나갔다가 제자의 각도로 꺾이는 곡선 (제어점은 중간 반지름)
      const ta = a.depth ? a.theta : b.theta, rm = (a.r + b.r) / 2;
      const [x1, y1] = polar(a.r + RADIUS[a.kind] + 3, ta), [c1x, c1y] = polar(rm, ta), [c2x, c2y] = polar(rm, b.theta), [x2, y2] = polar(b.r - RADIUS[b.kind] - 3, b.theta);
      d = `M${v.cx + x1} ${v.cy + y1}C${v.cx + c1x} ${v.cy + c1y},${v.cx + c2x} ${v.cy + c2y},${v.cx + x2} ${v.cy + y2}`;
    } else {
      const x1 = a.x + RADIUS[a.kind] + 3, x2 = b.x - RADIUS[b.kind] - 3, mx = (x1 + x2) / 2;
      d = `M${x1} ${a.y}C${mx} ${a.y},${mx} ${b.y},${x2} ${b.y}`;
    }
    return `<path class="ln-link${e.student_is_inferred_professor ? ' inferred' : ''}${b.kind === 'professor' && unconfirmedEdge(e) ? ' unconfirmed' : ''}${mentor ? ' mentor' : ''}${b.kids.length ? ' toprof' : ''}" data-line="${i}" d="${d}"/>`;
  }).join('');
  s += v.items.map((x, i) => {
    const n = x.n, r = RADIUS[x.kind], inferred = x.kind !== 'mentor' && x.via?.student_is_inferred_professor;
    const unconfirmed = x.kind === 'professor' && unconfirmedEdge(x.via);   // 연구자 지시로 반영했으나 근거 없는 동일인 병합: 촘촘한 점선
    const aff = affOf(n), yr = x.kind === 'mentor' ? '' : (x.year ? String(x.year) : '연도 미상');
    const name = `${esc(nameOf(n))}${yr ? `<tspan class="yr"> ${esc(yr)}</tspan>` : ''}`;
    const sub = x.kind === 'student' ? '' : [cut(aff, 22) || (x.kind === 'root' ? shortUni(x.uni) : '소속 미확인'), x.hidden ? `▸ 제자 ${x.hidden}명` : n.advisee_thesis_count ? `지도 ${n.advisee_thesis_count}편` : ''].filter(Boolean).join(' · ');
    let label, transform = `translate(${x.x} ${x.y})`; x.deg = 0;
    if (radial() && x.depth > 0) {
      // 글자는 반지름 방향으로 바깥쪽에 눕힌다(안쪽은 부모의 선 다발이 모이는 곳). 왼쪽 반은 180° 뒤집어 거꾸로 읽히지 않게 한다.
      const flip = Math.cos(x.theta) < 0, deg = x.theta * 180 / Math.PI + (flip ? 180 : 0);
      const right = !flip;                                                 // 회전된 좌표계에서 오른쪽(= 바깥쪽)에 쓸지
      const tx = right ? r + 8 : -(r + 8), anchor = right ? 'start' : 'end';
      transform += ` rotate(${deg.toFixed(2)})`; x.deg = deg;
      label = sub ? `<text class="name" x="${tx}" y="${-2}" text-anchor="${anchor}">${name}</text><text class="sub" x="${tx}" y="14" text-anchor="${anchor}">${esc(sub)}</text>` : `<text class="name" x="${tx}" y="5" text-anchor="${anchor}">${name}</text>`;
    } else if (radial()) {   // 시작 교수: 가운데, 이름은 점 위·소속은 점 아래에 수평으로
      label = `<text class="name" x="0" y="${-r - 10}" text-anchor="middle">${name}</text><text class="sub" x="0" y="${r + 20}" text-anchor="middle">${esc(sub)}</text>`;
    } else {
      // 이름 자리: 시작 교수·상위 지도교수는 왼쪽(들어오는 선이 없는 쪽), 제자를 둔 교수는 시간축에서는 점 위(들어오는 선과 나가는 선 모두 피함), 간단 보기에서는 오른쪽(다음 열까지 여유가 있음), 말단은 오른쪽
      const left = x.kind === 'root' || x.kind === 'mentor', above = !left && timeline() && x.kids.length > 0;
      const tx = left ? -(r + 8) : above ? -r : r + 7, anchor = left ? 'end' : 'start';
      if (x.kind === 'student') label = `<text class="name" x="${tx}" y="5" text-anchor="${anchor}">${name}</text>`;
      else {
        const big = x.kind === 'root', ny = above ? -24 : big ? -4 : 5, sy = above ? -10 : big ? 17 : 22;
        label = `<text class="name" x="${tx}" y="${ny}" text-anchor="${anchor}">${name}</text><text class="sub" x="${tx}" y="${sy}" text-anchor="${anchor}">${esc(sub)}</text>`;
      }
    }
    const cls = ['ln-node', x.kind, inferred ? 'inferred' : '', unconfirmed ? 'unconfirmed' : '', x.id === selected ? 'selected' : '', x.hidden ? 'collapsed' : stepwise() && x.kids.length && x.depth > 0 ? 'open' : ''].filter(Boolean).join(' ');
    const tip = [nameOf(n), x.uni ? '학위 ' + x.uni : '', yr ? '박사 ' + yr : '', aff ? '재직 ' + aff : '', x.kind === 'professor' && x.via ? '동일인 ' + x.via.student_identity.status : '', x.hidden ? `클릭하면 제자 ${x.hidden}명 펼침` : ''].filter(Boolean).join(' · ');
    const ring = x.hidden ? `<circle class="more" r="${r + 4.5}"/>` : '';   // 접힌 교수: 점선 겉고리
    return `<g class="${cls}" transform="${transform}" tabindex="0" role="button" data-i="${i}" aria-label="${esc(tip)}${x.hidden ? '' : ' 상세 보기'}"><title>${esc(tip)}</title>${ring}<circle r="${r}" fill="${colorOf(x.uni)}"/>${label}</g>`;
  }).join('');
  // 연도 눈금·열 머리글은 화면 위에 고정(세로로는 따라 움직이지 않음). 가로 위치는 apply() 가 배율·이동에 맞춰 갱신한다. 원형 보기는 고리에 세대를 적으므로 없음.
  s += '</g>' + (radial() ? '' : '<g id="ruler"><rect class="ln-ruler-bg" x="0" y="0" width="100%" height="30"/>' + v.ticks.map(([x, t]) => `<text class="${simple() ? 'ln-col' : 'ln-tick'}" data-x="${x}" y="20" text-anchor="middle">${t}</text>`).join('') + (v.mentors.length ? `<text class="ln-col" data-x="${PAD_L + 10}" y="20" text-anchor="middle">지도교수</text>` : '') + '</g>');
  svg.innerHTML = s;
  const tween = prev.size > 0 && typeof Element.prototype.animate === 'function';
  svg.querySelectorAll('.ln-node').forEach(g => {
    const item = () => v.items[+g.dataset.i];
    g.onclick = e => { e.stopPropagation(); activate(item()); };
    g.ondblclick = e => { e.preventDefault(); e.stopPropagation(); reroot(item()); };
    g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (e.shiftKey) reroot(item()); else activate(item()); } };
    if (!prev.size) return;
    const x = item(), p = prev.get(x.id);
    if (!p) { g.classList.add('ln-new'); g.addEventListener('animationend', () => g.classList.remove('ln-new'), { once: true }); return; }
    // 자리가 바뀐 인물은 직전 자리에서 새 자리로 미끄러진다 (뒤집힘 각도가 크게 달라지면 그냥 옮긴다)
    const d0 = p.deg || 0, d1 = x.deg || 0;
    if (tween && (p.x !== x.x || p.y !== x.y || d0 !== d1) && Math.abs(d1 - d0) <= 180)
      g.animate([{ transform: `translate(${p.x}px, ${p.y}px) rotate(${d0}deg)` }, { transform: `translate(${x.x}px, ${x.y}px) rotate(${d1}deg)` }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
  });
  if (prev.size) svg.querySelectorAll('.ln-link, .ln-span').forEach(p => { p.classList.add('ln-new'); p.addEventListener('animationend', () => p.classList.remove('ln-new'), { once: true }); });
  el('mentorNav').innerHTML = v.mentors.map(m => `<button data-mentor="${esc(m.id)}">← 지도교수 ${esc(nameOf(m.n))}</button>`).join('');
  el('mentorNav').querySelectorAll('[data-mentor]').forEach(b => b.onclick = () => setRoot(b.dataset.mentor));
  const R = N.get(root), shown = v.items.filter(x => x.kind !== 'mentor').length, folded = v.items.filter(x => x.hidden);
  el('selected-title').textContent = nameOf(R) + '의 학맥';
  el('count').textContent = `표시 ${shown - 1}명 · ${v.maxDepth}세대${folded.length ? ` · 접힌 교수 ${folded.length}명(제자 ${folded.reduce((a, x) => a + x.hidden, 0)}명) — 클릭해 펼치기` : ''}${timeline() ? ` · 시간축 ${v.y0}–${v.y1 - 1}` : ''}${v.cycles ? ' · 순환 연결 제외' : ''}`;
  el('expandNext').disabled = !stepwise() || !folded.length;
  el('collapseAll').disabled = !stepwise() || !v.items.some(x => x.depth > 0 && x.kids.length);
  el('legendTime').hidden = !timeline(); el('uniLegend').hidden = !timeline(); el('legendSimple').hidden = timeline();
  for (const m of VIEWS) el('mode-' + m).setAttribute('aria-pressed', String(mode === m));
  svg.setAttribute('aria-label', `${nameOf(R)}의 학맥: 제자 ${shown - 1}명, ${v.maxDepth}세대, ${v.y0}년부터 ${v.y1 - 1}년`);
  renderUniLegend(); renderMetrics(); paint();
}

function renderUniLegend() {
  const counts = new Map();
  for (const x of view.items) if (x.kind !== 'mentor' && x.kind !== 'root' && x.uni) counts.set(x.uni, (counts.get(x.uni) || 0) + 1);
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
  el('uniLegend').innerHTML = rows.length ? `<span class="ln-legend-title">학위 수여 대학</span>` + rows.map(([u, c]) => `<button class="ln-chip${uniFocus === u ? ' on' : ''}" data-uni="${esc(u)}" aria-pressed="${uniFocus === u}"><i style="background:${colorOf(u)}"></i>${esc(shortUni(u))} <b>${c}</b></button>`).join('') : '';
  el('uniLegend').querySelectorAll('[data-uni]').forEach(b => b.onclick = () => { uniFocus = uniFocus === b.dataset.uni ? null : b.dataset.uni; renderUniLegend(); paint(); });
}
function tile(value, label, sub, cls = '') { return `<div class="ln-tile ${cls}"><b>${value}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`; }
function renderMetrics() {
  const m = metrics(root), n = N.get(root);
  el('metrics').innerHTML =
    tile(`${fmt(m.direct)}명`, '직접 제자', `지도논문 ${fmt(m.theses)}편`) +
    tile(`${fmt(m.profs)}명`, '교수가 된 제자', `직접 제자의 ${pct(m.profs, m.direct)}`) +
    tile(`${fmt(m.descendants)}명`, '후손', `${m.generations}세대`) +
    tile(m.first ? `${m.first}–${m.last}` : '—', '지도 기간', m.first ? `${m.span + 1}년` : '연도 미상', 'range') +
    tile(m.lag == null ? '—' : `${m.lag.toFixed(1)}년`, '다음 세대까지', m.lag == null ? '제자의 지도논문 없음' : `제자가 첫 제자를 내기까지 · ${m.lagN}명`) +
    tile(m.profs ? `${m.stay}/${m.profs}` : '—', '모교 잔류', '학위 대학에 재직 중인 교수 제자') +
    tile(`${m.unis}곳`, '학위 대학', m.mainUni ? shortUni(m.mainUni) + (m.unis > 1 ? ' 외' : '') : '');
  el('metrics-note').textContent = `${nameOf(n)} · 수집 자료 안에서 연결된 지도논문만 집계합니다. 실제 제자 전체나 교수 배출 총수가 아닙니다.`;
}

function lineageSet(id) {
  const set = new Set([id]); const item = view.items.find(x => x.id === id); if (!item) return set;
  for (let p = item.parent; p; p = p.parent) set.add(p.id);
  (function down(it) { for (const k of it.kids) { set.add(k.id); down(k); } })(item);
  if (item.kind === 'mentor') set.add(root);
  if (item.kind === 'root') view.mentors.forEach(m => set.add(m.id));
  return set;
}
function paint() {
  const on = highlight ? lineageSet(highlight) : null, svg = el('network');
  const vis = x => (!on || on.has(x.id)) && (!uniFocus || x.uni === uniFocus || x.kind === 'root' || x.kind === 'mentor');
  svg.querySelectorAll('.ln-node').forEach(g => { const x = view.items[+g.dataset.i], ok = vis(x); g.classList.toggle('dim', !ok); g.classList.toggle('hi', !!on && on.has(x.id) && ok); g.classList.toggle('selected', x.id === selected); });
  svg.querySelectorAll('.ln-link').forEach(p => { const l = view.lines[+p.dataset.line], k = !!on && on.has(l.a.id) && on.has(l.b.id); p.classList.toggle('dim', (!!on && !k) || (!!uniFocus && !vis(l.b))); p.classList.toggle('hi', k); });
  svg.querySelectorAll('.ln-span').forEach((p, i) => { p.style.opacity = on || uniFocus ? '.06' : ''; });
  el('clearHighlight').disabled = !highlight && !uniFocus;
}
function select(item) { selected = item.id; selectedEdge = item.kind === 'mentor' ? null : item.via; highlight = item.id; showDetail(); paint(); syncUrl(); }
function reroot(item) { if (item.n.kind === 'professor' && item.id !== root) setRoot(item.id); else select(item); }
// 클릭 한 번의 뜻(클릭해 펼치기 모드): 접힌 교수 → 그 아래 세대를 펼치고 그쪽으로 확대 · 이미 펼친 교수를 다시 클릭 → 접기 · 그 밖 → 계보 강조·상세와 함께 그 인물 쪽으로 확대
function activate(item) {
  if (!stepwise() || item.kind === 'mentor') { select(item); if (stepwise()) flyTo(item.id); return; }
  if (item.hidden) { expanded.add(item.id); focusNode(item); flyTo(item.id); return; }
  if (item.kids.length && item.depth > 0 && item.id === selected) { collapseBelow(item.id); focusNode(item); flyTo(item.parent ? item.parent.id : item.id); return; }
  select(item); flyTo(item.id);
}
function focusNode(item) { selected = item.id; selectedEdge = item.kind === 'mentor' ? null : item.via; highlight = item.id; draw(); showDetail(); syncUrl(); }
function collapseBelow(id) {   // 그 교수와 그 아래 모든 후손을 접는다
  const it = view.items.find(x => x.id === id); if (!it) return;
  (function down(x) { expanded.delete(x.id); x.kids.forEach(down); })(it);
}
function expandNext() {        // 지금 보이는 접힌 교수를 모두 한 세대 펼친다
  view.items.filter(x => x.hidden).forEach(x => expanded.add(x.id));
  draw(); showDetail(); flyAll();
}
function collapseAll() { expanded = new Set(); selected = root; selectedEdge = null; highlight = null; draw(); showDetail(); flyTo(root); syncUrl(); }
// 카메라: 그 인물과 (펼쳐진) 제자들이 화면에 들어오도록 부드럽게 확대·이동한다. 배율은 0.4~1.6 사이에서 정한다.
// withParent: 이름 검색·주소로 찾아온 인물은 지도교수와 함께 화면에 잡는다(혼자 확대되면 어디에 속한 사람인지 보이지 않는다). instant: 첫 화면은 움직임 없이.
function flyTo(id, withParent = false, instant = false) {
  const vp = el('viewport'), it = view.items.find(x => x.id === id); if (!it) return;
  const pts = [it, ...it.kids, ...(withParent && it.parent ? [it.parent] : [])], mx = radial() ? 170 : 130, my = radial() ? 170 : 50;
  const x0 = Math.min(...pts.map(p => p.x)) - mx, x1 = Math.max(...pts.map(p => p.x)) + (radial() ? mx : 230), y0 = Math.min(...pts.map(p => p.y)) - my, y1 = Math.max(...pts.map(p => p.y)) + my;
  const k = Math.max(.4, Math.min(1.6, (vp.clientWidth - 32) / (x1 - x0), (vp.clientHeight - 32) / (y1 - y0)));
  const to = { k, x: vp.clientWidth / 2 - (x0 + x1) / 2 * k, y: vp.clientHeight / 2 - (y0 + y1) / 2 * k };
  if (instant) { Object.assign(Z, to); apply(); } else animateZ(to);
}
function flyAll() {
  const vp = el('viewport'), k = Math.max(.2, Math.min(1.2, (vp.clientWidth - 24) / view.width, (vp.clientHeight - 24) / view.height));
  animateZ({ k, x: (vp.clientWidth - view.width * k) / 2, y: (vp.clientHeight - view.height * k) / 2 });
}
function animateZ(to, ms = 520) {
  if (camAnim) cancelAnimationFrame(camAnim);
  const from = { ...Z }, t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    Z.k = from.k + (to.k - from.k) * e; Z.x = from.x + (to.x - from.x) * e; Z.y = from.y + (to.y - from.y) * e; apply();
    camAnim = p < 1 ? requestAnimationFrame(step) : null;
  };
  camAnim = requestAnimationFrame(step);
}

// ── 화면 이동·배율
function apply() {
  el('scene')?.setAttribute('transform', `translate(${Z.x} ${Z.y}) scale(${Z.k})`);
  el('network').querySelectorAll('#ruler [data-x]').forEach(t => t.setAttribute('x', Z.x + t.dataset.x * Z.k));
  el('zoomLabel').textContent = Math.round(Z.k * 100) + '%';
}
function zoomTo(k, ax, ay) {
  const vp = el('viewport'); k = Math.max(.2, Math.min(3, k));
  if (ax == null) { ax = vp.clientWidth / 2; ay = vp.clientHeight / 2; }
  Z.x = ax - (ax - Z.x) * k / Z.k; Z.y = ay - (ay - Z.y) * k / Z.k; Z.k = k; apply();
}
function fitAll() {
  const vp = el('viewport'), k = Math.min(1.2, (vp.clientWidth - 24) / view.width, (vp.clientHeight - 24) / view.height);
  Z.k = k; Z.x = (vp.clientWidth - view.width * k) / 2; Z.y = (vp.clientHeight - view.height * k) / 2; apply();
}
function home() {   // 글자를 실제 크기(100%)로 두고, 왼쪽(시작 교수)부터 보이게 하며 시작 교수를 세로 중앙에 둔다
  const vp = el('viewport'), fit = Math.min((vp.clientWidth - 24) / view.width, (vp.clientHeight - 24) / view.height);
  const k = Math.max(1, Math.min(1.15, fit)); Z.k = k;
  if (radial()) { Z.x = vp.clientWidth / 2 - view.cx * k; Z.y = vp.clientHeight / 2 - view.cy * k; apply(); return; }   // 시작 교수를 화면 한가운데에
  Z.x = view.width * k <= vp.clientWidth ? (vp.clientWidth - view.width * k) / 2 : 0;
  Z.y = view.height * k <= vp.clientHeight ? (vp.clientHeight - view.height * k) / 2 : Math.min(8, vp.clientHeight / 2 - view.tree.y * k);
  apply();
}

// ── 상세
function metricLine(id) {
  const m = metrics(id);
  return `<p class="ln-mline">직접 제자 <b>${m.direct}</b> · 교수 배출 <b>${m.profs}</b> · 후손 <b>${m.descendants}</b> · <b>${m.generations}</b>세대 · 지도 기간 <b>${m.first ? `${m.first}–${m.last}` : '—'}</b> · 학위 대학 <b>${m.unis}</b>곳</p>`;
}
let authorityLinks = {};
function showDetail() {
  const t = N.get(selected), e = selectedEdge; if (!t) { el('detail').innerHTML = ''; return; }
  const professors = (adj.get(selected) || []).filter(x => N.get(x.target).kind === 'professor');
  const advisees = (adj.get(selected) || []).slice().sort((a, b) => (yearOf(a) || 0) - (yearOf(b) || 0));
  const profile = '/academic-network.html?name=' + encodeURIComponent(t.name) + '#faculty';
  const it = view?.items.find(x => x.id === selected), fold = stepwise() && it && it.depth > 0 ? (it.hidden ? `<button id="foldBtn" class="ln-btn" data-act="open">▸ 다음 세대 펼치기 (${it.hidden}명)</button>` : it.kids.length ? '<button id="foldBtn" class="ln-btn" data-act="close">▾ 접기</button>' : '') : '';
  el('detail').innerHTML = `
<div class="ln-detail-head"><div><h2>${esc(nameOf(t))}</h2>
${/^KAC[A-Z0-9]{9}$/.test(authorityLinks[t.id]?.[0]) ? `<p><a href="https://lod.nl.go.kr/data/${authorityLinks[t.id][0]}" target="_blank" rel="noopener">국립중앙도서관 전거 · ${authorityLinks[t.id][0]} ↗</a></p>` : ''}<p>${esc(affOf(t) || (t.kind === 'professor' ? '교수 소속 미확인' : '학위자 · 교수 여부 미확인'))}</p><p class="muted">${esc([t.faculty_statuses.join(' / '), '동일인 판정 ' + levelText(t.identity_status, t.identity_status_raw), t.own_thesis_identity ? '본인 박사논문 ' + levelText(t.own_thesis_identity.status, t.own_thesis_identity.status_raw) : ''].filter(Boolean).join(' · '))}</p></div>
<div class="ln-detail-actions">${fold}${t.kind === 'professor' && studentCount(t.id) > 0 && t.id !== root ? '<button id="makeRoot" class="ln-btn">이 교수부터 보기</button>' : ''}<a class="ln-btn" href="${profile}">학교·소속·사제관계 →</a>${t.kind === 'professor' ? `<a class="ln-btn" href="/school.html?prof=${encodeURIComponent(t.id)}">학풍(연구 주제) →</a>` : ''}</div></div>
${urls(t.urls) ? `<p>${urls(t.urls)}</p>` : ''}
${t.kind === 'professor' && studentCount(t.id) ? `<h3>학맥 지표</h3>${metricLine(t.id)}` : ''}
${t.kind === 'professor' ? `<h3>다음 세대</h3><p>지도논문 ${t.advisee_thesis_count}편 · 교수로 연결된 제자 ${professors.length}명</p>${advisees.length ? `<details><summary>지도논문 ${advisees.length}편 보기</summary><ol>${advisees.map(a => `<li>${esc(nameOf(N.get(a.target)))} · ${esc(a.year || '연도 미상')} · ${esc(affiliationName(a.university))} · ${esc(a.title)}</li>`).join('')}</ol></details>` : ''}` : ''}
<div class="callout">${esc(e?.student_identity.note || t.identity_note)}</div>
${(D.master_theses||[]).filter(m=>incoming(t.id).some(edge=>edge.thesis_id===m.doctoral_id)).map(m=>`<h3>석사 지도 관계</h3><p><b>${esc(m.advisor)} → ${esc(m.author)}</b> · ${esc(m.university)} ${esc(m.year)}</p><p>${esc(m.title)} · ${urls([m.url])}</p>`).join('')}
${e ? `<h3>박사 지도 관계</h3><p><b>${esc(nameOf(N.get(e.source)))} → ${esc(nameOf(t))}</b></p><p class="thesis">${esc(e.title)}</p>${e.title_raw ? `<p class="muted">제목 원표기 ${esc(e.title_raw)}</p>` : ''}<p class="muted">${esc(affiliationName(e.university))} · 서지 연도 ${esc(e.year || '미확인')} · 지도교수 원표기 ${esc(e.advisor_raw || '미확인')} · 수여기관 원표기 ${esc(e.university_raw || e.university || '미확인')}</p>${e.advisor_conflict ? '<p class="callout">근거 충돌 검토: 기존 관계와 도서관 기록이 달라 해당 학위논문의 확정 지도교수로 표시하지 않습니다.</p>' : ''}<p class="muted">관계 연결: ${esc(e.basis)} · 학생 동일인: ${esc(levelText(e.student_identity.status, e.student_identity.status_raw))}</p>${urls(e.urls) ? `<p>${urls(e.urls)}</p>` : ''}${e.degree_record ? '<p>'+esc(e.degree_record.basis)+' · '+urls([e.degree_record.url])+'</p>' : ''}<details><summary>저장된 지도교수 검수 근거</summary><pre>${esc(JSON.stringify(e.advisor_evidence, null, 2))}</pre></details>` : ''}
<h3 data-guide>표시 범위</h3><p data-guide class="muted">현재 수집자료에서 연결된 논문만 표시합니다. 다음 세대가 표시되지 않아도 실제 지도학생이 없다는 뜻은 아닙니다. 학생 이름만으로 교수 노드에 합치지 않았습니다.</p>`;
  const b = el('makeRoot'); if (b) b.onclick = () => setRoot(selected);
  const f = el('foldBtn'); if (f) f.onclick = () => { const x = view.items.find(y => y.id === selected); if (!x) return; if (f.dataset.act === 'open') { expanded.add(x.id); focusNode(x); flyTo(x.id); } else { collapseBelow(x.id); focusNode(x); flyTo(x.parent ? x.parent.id : x.id); } el('viewport').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
}

// ── 비교표: 지도논문이 있는 교수 전원
const COLS = [
  ['name', '교수', 'ko'], ['aff', '소속', 'ko'], ['direct', '직접 제자', 'num'], ['theses', '지도논문', 'num'], ['profs', '교수 배출', 'num'], ['profRate', '배출률', 'num'],
  ['descendants', '후손', 'num'], ['generations', '세대', 'num'], ['first', '지도 기간', 'num'], ['span', '연수', 'num'], ['lag', '다음 세대까지', 'num'], ['stay', '모교 잔류', 'num'], ['unis', '학위 대학', 'num']];
function compareRows() {
  return D.nodes.filter(n => n.kind === 'professor' && kidsAll(n.id).length).map(n => { const m = metrics(n.id); return { id: n.id, name: nameOf(n), aff: n.affiliations.join(' / '), ...m, profRate: m.direct ? m.profs / m.direct : 0, span: m.span == null ? null : m.span + 1 }; });
}
const median = a => { const s = a.filter(x => x != null).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
function cell(r, k) {
  switch (k) {
    case 'name': return `<b>${esc(r.name)}</b>`; case 'aff': return esc(r.aff || '—');
    case 'profRate': return pct(r.profs, r.direct); case 'first': return r.first ? `${r.first}–${r.last}` : '—';
    case 'lag': return r.lag == null ? '—' : r.lag.toFixed(1) + '년'; case 'stay': return r.profs ? `${r.stay}/${r.profs}` : '—';
    default: return r[k] == null ? '—' : fmt(r[k]);
  }
}
function renderCompare() {
  const rows = compareRows(), col = COLS.find(c => c[0] === sortKey);
  rows.sort((a, b) => { const x = a[sortKey], y = b[sortKey]; if (col[2] === 'ko') return sortDir * String(x).localeCompare(String(y), 'ko'); if (x == null) return 1; if (y == null) return -1; return sortDir * (x - y) || b.descendants - a.descendants || a.name.localeCompare(b.name, 'ko'); });
  const med = Object.fromEntries(['direct', 'theses', 'profs', 'descendants', 'generations', 'span', 'lag', 'unis'].map(k => [k, median(rows.map(r => r[k]))]));
  el('compare-count').textContent = `교수 ${rows.length}명 · 열 머리글을 누르면 정렬 · 행을 누르면 그 교수의 학맥으로 이동`;
  el('compare').innerHTML = `<table class="ln-table"><thead><tr>${COLS.map(([k, l]) => `<th data-sort="${k}" class="${k === sortKey ? (sortDir < 0 ? 'desc' : 'asc') : ''}${k === 'name' || k === 'aff' ? ' txt' : ''}" scope="col"><button type="button">${l}</button></th>`).join('')}</tr></thead>
<tbody>${rows.map(r => `<tr data-root="${esc(r.id)}" class="${r.id === root ? 'on' : ''}" tabindex="0">${COLS.map(([k]) => `<td class="${k === 'name' || k === 'aff' ? 'txt' : 'num'}">${cell(r, k)}</td>`).join('')}</tr>`).join('')}</tbody>
<tfoot><tr><td class="txt">중앙값</td><td class="txt muted">교수 ${rows.length}명</td><td class="num">${med.direct ?? '—'}</td><td class="num">${med.theses ?? '—'}</td><td class="num">${med.profs ?? '—'}</td><td class="num">—</td><td class="num">${med.descendants ?? '—'}</td><td class="num">${med.generations ?? '—'}</td><td class="num">—</td><td class="num">${med.span ?? '—'}</td><td class="num">${med.lag == null ? '—' : med.lag.toFixed(1) + '년'}</td><td class="num">—</td><td class="num">${med.unis ?? '—'}</td></tr></tfoot></table>`;
  el('compare').querySelectorAll('th[data-sort]').forEach(th => th.querySelector('button').onclick = () => { const k = th.dataset.sort; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = COLS.find(c => c[0] === k)[2] === 'ko' ? 1 : -1; } renderCompare(); });
  el('compare').querySelectorAll('tr[data-root]').forEach(tr => { const go = () => { setRoot(tr.dataset.root); el('selected-title').scrollIntoView({ block: 'start', behavior: 'smooth' }); }; tr.onclick = go; tr.onkeydown = e => { if (e.key === 'Enter') go(); }; });
}
function downloadCsv() {
  const rows = compareRows().sort((a, b) => b.descendants - a.descendants);
  const head = ['교수', '소속', '직접 제자', '지도논문', '교수 배출', '배출률', '후손', '세대', '지도 시작', '지도 끝', '지도 연수', '다음 세대까지 평균 연수', '모교 잔류', '학위 대학 수', '주요 학위 대학'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const body = rows.map(r => [r.name, r.aff, r.direct, r.theses, r.profs, r.direct ? (r.profs / r.direct).toFixed(3) : '', r.descendants, r.generations, r.first ?? '', r.last ?? '', r.span ?? '', r.lag == null ? '' : r.lag.toFixed(1), r.profs ? `${r.stay}/${r.profs}` : '', r.unis, r.mainUni].map(q).join(','));
  const blob = new Blob(['﻿' + [head.map(q).join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `kcritic_학맥지표_${D.as_of}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ── 왼쪽 목록 · 이름 검색
// 검색어가 없으면 지도교수 목록(학맥 인원 순). 검색어가 있으면 지도교수와 제자(학위자)를 함께 찾는다(2026-11-27, 연구자 요청).
// 제자는 이름으로만 찾고, 같은 이름이라도 노드(학위논문)가 다르면 합치지 않고 학위 대학·연도·지도교수를 붙여 따로 보인다.
const FOUND_MAX = 60;
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
const namesOf = n => [n.name, n.display_name, ...(n.aliases || [])].filter(Boolean);
const canRoot = id => N.get(id)?.kind === 'professor' && studentCount(id) > 0;        // 시작 교수가 될 수 있는 사람 = 지도논문이 있는 교수
// 그 사람이 학위를 받은 지도 간선(들). 여럿이면(공동지도·학위 둘) 연도순, 같은 해는 학맥이 큰 지도교수 먼저.
const degreeEdges = id => (inc.get(id) || []).slice().sort((a, b) => (yearOf(a) || 9999) - (yearOf(b) || 9999) || metrics(b.source).descendants - metrics(a.source).descendants || a.source.localeCompare(b.source));
function degreeInfo(id) {
  const es = degreeEdges(id); if (!es.length) return null;
  return { year: yearOf(es[0]), uni: shortUni(affiliationName(es[0].university)), advisors: [...new Set(es.map(e => nameOf(N.get(e.source))))], title: es[0].title || '', root: es[0].source };
}
function searchPeople(query) {
  const q = norm(query); if (!q) return { profs: [], others: [], total: 0 };
  const profs = D.nodes.filter(n => canRoot(n.id) && norm([...namesOf(n), ...n.affiliations].join(' ')).includes(q))
    .sort((a, b) => metrics(b.id).descendants - metrics(a.id).descendants || studentCount(b.id) - studentCount(a.id) || a.name.localeCompare(b.name, 'ko'));
  const rank = n => Math.min(...namesOf(n).map(x => { const s = norm(x); return s === q ? 0 : s.startsWith(q) ? 1 : s.includes(q) ? 2 : 9; }));
  const hits = D.nodes.filter(n => !canRoot(n.id)).map(n => ({ n, r: rank(n) })).filter(x => x.r < 9).map(x => ({ ...x, d: degreeInfo(x.n.id) }))
    .sort((a, b) => a.r - b.r || a.n.name.localeCompare(b.n.name, 'ko') || (a.d?.year || 9999) - (b.d?.year || 9999) || a.n.id.localeCompare(b.n.id));
  return { profs, others: hits.slice(0, FOUND_MAX), total: hits.length };
}
const profRow = n => `<button class="ln-person${n.id === root ? ' on' : ''}" data-root="${esc(n.id)}" aria-pressed="${n.id === root}" title="후손 ${metrics(n.id).descendants}명 · 직접 제자 ${studentCount(n.id)}명"><strong>${esc(nameOf(n))}</strong><span class="ln-n">${metrics(n.id).descendants}명</span><small>${esc(n.affiliations.join(' / ') || '소속 미확인')}</small></button>`;
function foundRow({ n, d }) {
  const line = [d ? `${d.uni || '대학 미상'} 박사` : '', d ? `지도 ${d.advisors.join('·')}` : '', n.kind === 'professor' ? `${n.affiliations.join(' / ') || '소속 미확인'} 교수` : ''].filter(Boolean).join(' · ');
  const tip = [nameOf(n), d ? `${d.uni} ${d.year || '연도 미상'} 박사` : '', d ? `지도교수 ${d.advisors.join('·')}` : '', d?.title].filter(Boolean).join(' · ');
  return `<button class="ln-person ln-found${n.id === selected ? ' on' : ''}" data-go="${esc(n.id)}" aria-pressed="${n.id === selected}" title="${esc(tip)}"><strong>${esc(nameOf(n))}</strong><span class="ln-n">${d?.year || '연도 미상'}</span><small>${esc(line)}</small>${d?.title ? `<small class="ln-thesis">${esc(d.title)}</small>` : ''}</button>`;
}
function options() {
  const box = el('people'), query = el('search').value.trim();
  if (!query) {
    const list = D.nodes.filter(n => canRoot(n.id))
      .sort((a, b) => metrics(b.id).descendants - metrics(a.id).descendants || studentCount(b.id) - studentCount(a.id) || a.name.localeCompare(b.name, 'ko'));   // 학맥 인원(후손 수) 순, 2026-10-28
    el('list-count').textContent = `지도교수 ${list.length}명 · 학맥 인원 순`;
    box.innerHTML = list.map(profRow).join('');
  } else {
    const f = searchPeople(query);
    el('list-count').textContent = `지도교수 ${f.profs.length}명 · 제자 ${fmt(f.total)}명`;
    box.innerHTML = (f.profs.length ? `<h4 class="ln-group">지도교수 <b>${f.profs.length}</b></h4>` + f.profs.map(profRow).join('') : '')
      + (f.total ? `<h4 class="ln-group">제자(학위자) <b>${fmt(f.total)}</b></h4>` + f.others.map(foundRow).join('') : '')
      + (f.total > f.others.length ? `<p class="ln-muted ln-more">${fmt(f.total)}명 중 ${f.others.length}명만 보입니다. 이름을 더 넣어 좁혀 주세요.</p>` : '')
      || '<p class="ln-muted ln-more">검색 결과가 없습니다. 수집한 박사논문 서지 안의 지도교수·학위자만 찾을 수 있습니다.</p>';
  }
  box.querySelectorAll('[data-root]').forEach(b => b.onclick = () => { setRoot(b.dataset.root); toStage(); });
  box.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { goPerson(b.dataset.go); toStage(); });
}
// 시작 교수에서 그 인물까지 가는 길(지도 간선들). 지금 켜진 거르기(교수만·추론 포함)를 따른다.
function pathTo(target) {
  const via = new Map([[root, null]]), queue = [root];
  while (queue.length && !via.has(target)) { const x = queue.shift(); for (const e of children(x)) if (!via.has(e.target)) { via.set(e.target, e); queue.push(e.target); } }
  if (!via.has(target)) return null;
  const path = []; for (let e = via.get(target); e; e = via.get(e.source)) path.unshift(e);
  return path;
}
// 그 인물이 보이도록 길 위의 교수를 펼치고(클릭해 펼치기가 켜져 있어도) 선택·강조한다. 거르기에 가려 있으면 거르기를 푼다.
function reveal(target) {
  let path = pathTo(target), changed = false;
  if (!path) {
    if (profOnly()) el('profOnly').checked = false;
    if (!showInferred()) { el('inferred').checked = true; metricsCache.clear(); changed = true; }
    path = pathTo(target);
  }
  if (!path || !path.length) return false;
  path.slice(0, -1).forEach(e => expanded.add(e.target));
  selected = target; selectedEdge = path[path.length - 1]; highlight = target;
  if (changed) renderCompare();
  return true;
}
// 이름 검색·주소에서 고른 인물로 간다: 지도논문이 있는 교수는 지금처럼 시작점으로, 제자는 지도교수를 시작점으로 열고 그 사람까지 펼쳐 강조한다.
function goPerson(id) {
  if (!N.has(id)) return false;
  if (canRoot(id)) { setRoot(id); return true; }
  const d = degreeInfo(id); if (!d) return false;
  setRoot(d.root, true, id); return true;
}
function setRoot(id, remember = true, focus = null) {
  if (!N.has(id)) return;
  if (remember && id !== root) trail.push(root);
  root = id; selected = id; selectedEdge = null; highlight = null; uniFocus = null; expanded = new Set();   // 새 시작 교수: 직접 제자부터 다시 펼친다
  const shown = !!focus && focus !== id && reveal(focus);
  options(); draw(); if (shown) flyTo(focus, true); else home(); showDetail(); revealInList(); markCompareRow(); syncUrl();
  el('backRoot').disabled = !trail.length;
}
function syncUrl() {   // 주소에 시작 교수(person)와 선택한 인물(focus)을 남겨 그대로 공유할 수 있게 한다
  const u = new URL(location.href); u.searchParams.set('person', root);
  if (selected && selected !== root) u.searchParams.set('focus', selected); else u.searchParams.delete('focus');
  history.replaceState(null, '', u);
}
function toStage() {   // 좁은 화면에서는 목록이 그림 위에 있으므로, 고른 뒤 그림이 보이게 내려 준다
  const r = el('viewport').getBoundingClientRect();
  if (r.top > innerHeight * .6 || r.bottom < 0) el('viewport').scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function markCompareRow() { el('compare').querySelectorAll('tr[data-root]').forEach(tr => tr.classList.toggle('on', tr.dataset.root === root)); }
function revealInList() {   // 목록 안에서만 스크롤 (페이지 전체는 움직이지 않는다)
  const list = el('people'), on = list.querySelector('.ln-person.on');
  if (on && (on.offsetTop < list.scrollTop || on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = on.offsetTop - list.clientHeight / 2 + on.offsetHeight / 2;
}

// ── 이벤트
// 찾은 사람이 딱 한 명이면 결과 줄을 누르지 않아도 0.6초 뒤 그 사람을 연다(제자면 지도교수의 학맥) — 2026-11-27 연구자 「이병주 검색하면 지도교수의 학맥이 나와야지」.
// 여럿이면(동명이인 포함) 고르게 둔다. 자동으로 열 때는 화면을 내리지 않는다(Enter·누르기만 toStage). 한글 조합 중에도 값이 0.6초 멈추면 연다.
let soloTimer = 0;
function soleMatch(query) { const f = searchPeople(query); return f.profs.length + f.total === 1 ? (f.profs[0]?.id || f.others[0].n.id) : null; }
function autoOpen() {
  clearTimeout(soloTimer);
  const q = el('search').value.trim(); if (!q) return;
  soloTimer = setTimeout(() => { if (el('search').value.trim() !== q) return; const id = soleMatch(q); if (id && id !== selected && id !== root) goPerson(id); }, 600);
}
el('search').oninput = () => { options(); autoOpen(); };
el('search').onkeydown = e => { if (e.key === 'Enter' && el('search').value.trim()) { e.preventDefault(); clearTimeout(soloTimer); el('people').querySelector('[data-root], [data-go]')?.click(); } };   // Enter = 첫 결과
el('profOnly').onchange = () => { draw(); home(); showDetail(); };
el('inferred').onchange = () => { metricsCache.clear(); draw(); home(); showDetail(); renderCompare(); };
el('minus').onclick = () => zoomTo(Z.k / 1.25); el('plus').onclick = () => zoomTo(Z.k * 1.25);
// 클릭해 펼치기 켜기/끄기 (마지막 선택은 localStorage). 끄면 모든 세대를 한 번에 펼친다.
try { const s = localStorage.getItem('kc-lineage-stepwise'); if (s !== null) el('stepwise').checked = s === '1'; } catch (_) {}
el('stepwise').onchange = () => { try { localStorage.setItem('kc-lineage-stepwise', stepwise() ? '1' : '0'); } catch (_) {} expanded = new Set(); draw(); home(); showDetail(); };
el('expandNext').onclick = expandNext; el('collapseAll').onclick = collapseAll;
el('zoomReset').onclick = fitAll; el('zoomHome').onclick = home;
function setMode(m) {
  mode = m; uniFocus = null; try { localStorage.setItem('kc-lineage-view', m); } catch (_) {}
  const u = new URL(location.href); u.searchParams.set('view', m); history.replaceState(null, '', u);
  draw(); home();
}
for (const m of VIEWS) el('mode-' + m).onclick = () => setMode(m);
el('clearHighlight').onclick = () => { highlight = null; uniFocus = null; renderUniLegend(); paint(); };
el('backRoot').onclick = () => { if (trail.length) setRoot(trail.pop(), false); };
el('csv').onclick = downloadCsv;
const vp = el('viewport'); let drag = null, suppressClick = false;
const pointers = new Map(); let pinch = null;                      // 두 손가락 집기(모바일·태블릿)
// 휠 = 확대·축소(페이지 스크롤은 막음). 트랙패드 집기는 ctrlKey 가 붙은 작은 휠 이벤트로 오므로 감도를 올린다. deltaMode 가 줄·쪽 단위인 브라우저도 맞춘다.
vp.addEventListener('wheel', e => {
  e.preventDefault(); const r = vp.getBoundingClientRect();
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vp.clientHeight : 1, dy = e.deltaY * unit;
  zoomTo(Z.k * Math.exp(-dy * (e.ctrlKey ? .01 : .0012)), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
// 포인터 캡처는 쓰지 않는다(캡처하면 click 대상이 바뀌어 노드 클릭이 먹지 않는다). 창 전체에서 이동·놓기를 받는다.
vp.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {                                        // 두 번째 손가락: 끌기를 멈추고 집기 시작
    const [a, b] = [...pointers.values()], r = vp.getBoundingClientRect();
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: Z.k, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, zx: Z.x, zy: Z.y };
    drag = null; return;
  }
  if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, zx: Z.x, zy: Z.y, moved: false };
});
window.addEventListener('pointermove', e => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()], r = vp.getBoundingClientRect(), d = Math.hypot(a.x - b.x, a.y - b.y);
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top, k = Math.max(.2, Math.min(3, pinch.k * d / pinch.d));
    Z.x = mx - (pinch.mx - pinch.zx) * k / pinch.k; Z.y = my - (pinch.my - pinch.zy) * k / pinch.k; Z.k = k; apply(); e.preventDefault(); return;
  }
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return; drag.moved = true; vp.classList.add('dragging'); Z.x = drag.zx + dx; Z.y = drag.zy + dy; apply(); e.preventDefault();
});
const endDrag = e => { if (e && pointers.has(e.pointerId)) pointers.delete(e.pointerId); if (pointers.size < 2) { if (pinch) suppressClick = true; pinch = null; } if (drag) suppressClick = !!drag.moved; drag = null; vp.classList.remove('dragging'); };
window.addEventListener('pointerup', endDrag); window.addEventListener('pointercancel', endDrag); window.addEventListener('blur', () => { pointers.clear(); endDrag(); });
vp.addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } else if (!e.target.closest('.ln-node')) { highlight = null; paint(); } }, true);
window.addEventListener('resize', () => { if (view) apply(); });

// ── 시작
Promise.all([
  fetch('/site/data/genealogy-library.json?v=lod1').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }),
  fetch('/site/data/lineage-authorities.json').then(r => r.ok ? r.json() : {}).catch(()=>({}))
]).then(([d,links]) => {
  authorityLinks = links;
  D = d; N = new Map(D.nodes.map(n => [n.id, n])); adj = new Map();
  D.nodes.forEach(n => { n.affiliations = [...new Set((n.affiliations || []).map(affiliationName).filter(Boolean))]; });
  D.edges.forEach(e => { if (!adj.has(e.source)) adj.set(e.source, []); adj.get(e.source).push(e); });
  inc = new Map(); D.edges.forEach(e => { if (!inc.has(e.target)) inc.set(e.target, []); inc.get(e.target).push(e); });   // 이름 검색용: 인물 → 학위를 받은 지도 간선
  // 대학 색: 전체 지도논문 수 상위 8개 대학에 고정 배정 (시작 교수가 바뀌어도 같은 대학은 같은 색)
  const uc = new Map(); D.edges.forEach(e => { const u = affiliationName(e.university); uc.set(u, (uc.get(u) || 0) + 1); });
  [...uc.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).slice(0, PALETTE.length).forEach(([u], i) => uniColor.set(u, PALETTE[i]));
  el('status').textContent = '';
  el('totals').textContent = `지도논문이 있는 교수 ${fmt(D.summary.faculty_with_advisees)}명 · 지도논문 연결 ${fmt(D.summary.advisor_thesis_edges)}건 · ${D.as_of} 기준`;
  const lv = D.summary.identity_levels;   // 동일인 판정 3단계 건수 (2026-10-29)
  if (lv && el('levelNote')) el('levelNote').textContent = `동일인 판정 — 교수 본인 박사논문: 확정 ${fmt(lv.professors_own_thesis['확정'])} · 추론 ${fmt(lv.professors_own_thesis['추론'])} · 미확인(연구자 지시 반영) ${fmt(lv.professors_own_thesis['미확인'])} / 지도논문 저자: 확정 ${fmt(lv.edges['확정'])} · 추론 ${fmt(lv.edges['추론'])} · 미확인 ${fmt(lv.edges['미확인'])}. 미확인은 교수 여부를 확인하지 못했다는 뜻이며 비교수 판정이 아닙니다.`;
  el('coverage').innerHTML = `<a href="/academic-network.html?degree=master#relations">석사 지도 ${D.master_theses?.length||0}건 별도 검색</a> · 박사 지도 ${fmt(D.summary.advisor_thesis_edges)}건 · 지도논문이 있는 교수 ${fmt(D.summary.faculty_with_advisees)}개 인물 ID. <a href="/site/data/genealogy-library.json">근거 포함 데이터</a> · 기본 교수 명단과 기존 학맥 검수의 교수 이력을 합쳤습니다. 동일인 미확정 교수행은 별도로 남아 있습니다. 지표는 Rossi 외(2018)의 계보 지표(직접 제자·후손·세대·교수 배출)를 이 자료에 맞게 줄인 것입니다.`;
  const q0 = new URLSearchParams(location.search), want = q0.get('person'), wantFocus = q0.get('focus');
  root = N.has(want) ? want : D.default_root; selected = root;
  let target = N.has(wantFocus) && wantFocus !== root ? wantFocus : null;
  if (!canRoot(root) && degreeInfo(root)) { target = root; root = degreeInfo(root).root; selected = root; }   // ?person= 이 제자면 지도교수를 시작점으로
  const shown = !!target && reveal(target);
  options(); draw(); if (shown) flyTo(target, true, true); else home(); showDetail(); revealInList(); renderCompare();
  if (target) syncUrl();
  window.lineageSearch = q => { const f = searchPeople(q), row = (n, d = degreeInfo(n.id)) => ({ id: n.id, name: nameOf(n), kind: n.kind, year: d?.year ?? null, university: d?.uni ?? '', advisors: d?.advisors ?? [], title: d?.title ?? '' }); return { professors: f.profs.map(n => row(n)), students: f.others.map(x => row(x.n, x.d)), total: f.total }; };
  window.lineageGo = goPerson;
  window.genealogyState = () => ({ root, selected, profOnly: profOnly(), stepwise: stepwise(), expanded: [...expanded], visible: view.items.map(x => ({ id: x.id, name: x.n.name, kind: x.n.kind, depth: x.depth, year: x.year, uni: x.uni, hidden: x.hidden })), metrics: metrics(root), summary: D.summary });
}).catch(err => { console.error(err); el('status').textContent = '학맥 데이터를 불러오지 못했습니다. 새로고침해 주세요.'; });
})();
