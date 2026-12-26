// 학풍 화면의 「논문 표본에서 따로 확인한 분석」 — 공개 자료가 집계값만 담고, 화면이 그 꼴을 그릴 수 있는지 본다.
// 실행: node --test tests/school-paper-checks.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const data = JSON.parse(read('site/data/school-paper-checks-public.json'));
const KINDS = ['text', 'int', 'sim', 'pct', 'share', 'x', 'num', 'num1', 'corr'];
const blocks = data.groups.flatMap(g => g.blocks);

test('자료는 허용한 항목만 담고 로컬 경로·식별자·원문이 없다', () => {
  const text = JSON.stringify(data);
  for (const bad of ['CRT0', 'KAC2', 'abstract', 'onedrive', 'OneDrive', 'hgohg', 'Codex', '\\Users', 'NaN', '초록 전문']) assert(!text.includes(bad), bad);
  assert(!/[A-Za-z]:[\\/](?!\/)/.test(text), '드라이브 경로');
  for (const k of Object.keys(data)) assert(['as_of', 'sample', 'note', 'terms', 'groups'].includes(k), k);
  for (const g of data.groups) for (const k of Object.keys(g)) assert(['id', 'title', 'source', 'blocks'].includes(k), k);
  for (const b of blocks) for (const k of Object.keys(b)) assert(['id', 'title', 'lead', 'columns', 'rows', 'foot', 'last_row_kind'].includes(k), `${b.id}.${k}`);
  assert.deepEqual(data.sample, { genealogy_as_of: '2026-11-22', theses: 1434, professors: 298, pairs: 427332, embedding: 'bge-m3' });
});

test('표마다 열의 꼴이 정해져 있고 줄의 칸이 열과 맞는다', () => {
  const ids = new Set();
  assert.equal(data.groups.length, 3);
  for (const b of blocks) {
    assert(!ids.has(b.id), b.id); ids.add(b.id);
    assert(b.title && b.lead && b.columns.length >= 2 && b.rows.length >= 1, b.id);
    assert.equal(b.columns[0].kind, 'text', `${b.id} 첫 열은 이름`);
    const keys = new Set(b.columns.map(c => c.key));
    for (const c of b.columns) { assert(KINDS.includes(c.kind), `${b.id}.${c.key} ${c.kind}`); for (const k of Object.keys(c)) assert(['key', 'label', 'kind', 'title'].includes(k)); }
    if (b.last_row_kind) assert(KINDS.includes(b.last_row_kind));
    b.rows.forEach((r, i) => {
      for (const k of Object.keys(r)) assert(keys.has(k), `${b.id} 열에 없는 칸 ${k}`);
      for (const c of b.columns) {
        const cell = r[c.key]; if (cell == null) continue;
        const v = typeof cell === 'object' ? cell.v : cell, kind = b.last_row_kind && i === b.rows.length - 1 && c !== b.columns[0] ? b.last_row_kind : c.kind;
        if (typeof cell === 'object') for (const k of Object.keys(cell)) assert(['v', 'ns', 'tip'].includes(k), `${b.id} 칸 ${k}`);
        if (kind === 'text') assert.equal(typeof v, 'string', `${b.id}.${c.key}`); else assert.equal(typeof v, 'number', `${b.id}.${c.key}`);
        if (['pct', 'share', 'corr'].includes(kind)) assert(v >= 0 && v <= 1, `${b.id}.${c.key} ${v}`);
        if (kind === 'sim') assert(Math.abs(v) < 0.2, `${b.id}.${c.key} 닮음 크기`);
      }
    });
  }
  assert.equal(blocks.length, 14);
});

test('요약 문장이 표의 값과 어긋나지 않는다', () => {
  const B = id => blocks.find(b => b.id === id), v = c => (typeof c === 'object' && c ? c.v : c), ns = c => !!(c && typeof c === 'object' && c.ns);
  const reg = B('regions'), row = n => reg.rows.find(r => r.rel === n);
  for (const g of ['전체', '서울대', '고려대', '그 밖 수도권', '비수도권']) { assert(v(row('지도교수')[g]) > 0 && !ns(row('지도교수')[g]), g); assert(ns(row('계보 밖 같은 대학 교수')[g]), '대학 효과 ' + g); }
  assert.equal(v(row('박사논문 수')['전체']), 1434);
  const io = B('inside-outside').rows.find(r => r.rel === '3촌 교수'); assert(ns(io.same) && !ns(io.other) && v(io.other) > 0);
  const un = B('universities'); assert.equal(un.rows.length, 20);
  for (const r of un.rows) { assert(v(r.advisor) > 0, r.uni); assert(!(v(r.outside) > 0 && !ns(r.outside)), '대학 고유의 닮음이 유의하게 큰 대학 ' + r.uni); assert(r.top1 > r.chance, r.uni); }
  for (const r of B('identify').rows) assert(r.top1 > r.chance, r.rep);
  const va = B('variance').rows[0]; assert(Math.abs(va.thesis + va.prof + va.resid - 1) < 0.001);
  for (const r of B('agreement').rows) for (const c of B('agreement').columns.slice(1)) assert(r[c.key] > 0);
  // 지도교수 한 사람씩의 값은 싣지 않는다 — 분위수 다섯 줄뿐
  assert.equal(B('advisors').rows.length, 5);
});

test('학풍 화면에 절이 있고, 자료를 받지 못하면 감춘 채 둔다', () => {
  const page = read('school.html'), js = read('school.js'), css = read('school.css');
  assert(page.includes('<section class="sc-sec" id="checksSec" aria-labelledby="pc-title" hidden>') && page.includes('id="checks"') && page.includes('id="checksNote"'));
  assert(js.includes("fetch('/site/data/school-paper-checks-public.json' + (VER ? '?v=' + VER : ''))") && js.includes('function renderChecks(C)') && js.includes('renderEffects(); loadChecks();'));
  assert(js.includes(".catch(() => {})"), '받지 못해도 화면이 멈추지 않는다');
  for (const k of KINDS.filter(k => !['text', 'int'].includes(k))) assert(js.includes(`kind === '${k}'`), 'kind ' + k);
  assert(css.includes('.sc-chk-table') && css.includes('.sc-chk-bar'));
  const cat = JSON.parse(read('site/data/datasets.json')).datasets.find(d => d.id === 'school-style');
  assert(cat.files.includes('site/data/school-paper-checks-public.json'), '데이터와 출처 목록');
});
