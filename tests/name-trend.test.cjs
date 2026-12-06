// 인물별 연구 동향 묶음(시안, 2026-12-06) — site/data/trend/ 와 kc-trend.js
// · 묶음에는 집계(편수)와 이미 공개된 서지만 있다 — 논문별 키워드·초록·경로가 없다
// · 이름 → 조각 번호 규칙이 빌더(build_name_trends.py)와 화면(kc-trend.js)에서 같다
// · 통합검색이 이름 하나뿐인 질문에서만 띠를 그린다
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const T = f => fs.readFileSync(path.join(root, f), 'utf8');
const J = f => JSON.parse(T(f));
const dir = path.join(root, 'site/data/trend');
const head = J('site/data/trend/index.json');
const shards = Array.from({ length: head.shards }, (_, i) => J(`site/data/trend/${String(i).padStart(2, '0')}.json`));
const load = () => { const ctx = { document: {}, fetch: async () => ({ ok: false }) }; vm.runInNewContext(T('kc-trend.js') + '\nthis.KcTrend = KcTrend;', ctx); return ctx.KcTrend; };

test('묶음: 조각 수·인물 수가 안내와 같고, 이름은 제 조각에 있다', () => {
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['index.json', ...shards.map((_, i) => `${String(i).padStart(2, '0')}.json`)].sort());
  assert.strictEqual(shards.reduce((n, s) => n + Object.keys(s).length, 0), head.names);
  const K = load();
  shards.forEach((s, i) => { for (const name of Object.keys(s)) assert.strictEqual(K.shard(name), i, name); });
  assert.match(T('build_name_trends.py'), /h = \(h \* 31 \+ ord\(ch\)\) & 0xFFFFFFFF/);
});

test('묶음: 정해진 칸만 있고 집계와 공개 서지뿐이다', () => {
  const pub = J('site/data/kci-citations-public.json').articles;
  const allowed = new Set(Object.keys(head.fields).concat('tm'));
  for (const s of shards) for (const [name, p] of Object.entries(s)) {
    assert.match(name, /^[가-힣]{2,6}$/);
    for (const k of Object.keys(p)) assert.ok(allowed.has(k), `${name}.${k}`);
    assert.ok(p.n.length === 3 && p.n[0] + p.n[1] + p.n[2] >= 3, name);
    for (const k of Object.keys(p.y)) assert.ok(['k', 't', 'e'].includes(k));
    if (p.y.k) assert.strictEqual(Object.values(p.y.k).reduce((a, b) => a + b, 0), p.n[0], `${name}: 연도별 합 = 편수`);
    for (const [kw, c, per] of p.kw || []) {
      assert.ok(typeof kw === 'string' && kw.length <= 30 && c >= 2 && c <= p.n[0], `${name} ${kw}`); assert.ok(!kw.includes(name));
      assert.ok(per.length === head.periods.length && per.reduce((a, b) => a + b, 0) <= c && per.every((n, i) => n <= p.pn[i]), `${name} ${kw}: 시기별 편수`);
    }
    if (p.pn) assert.strictEqual(p.pn.reduce((a, b) => a + b, 0), p.n[0], `${name}: 시기별 논문 수의 합 = 학술지 논문 편수`);
    for (const [id, title, authors, journal, year, c] of p.top || []) {   // 이미 공개된 서지 그대로
      assert.ok(pub[id] && pub[id].title === title && pub[id].authors === authors && pub[id].journal === journal && String(pub[id].year) === year && pub[id].cited_by_in_corpus === c, id);
    }
    for (const [who] of p.co || []) assert.notStrictEqual(who, name);
  }
  const blob = shards.map(s => JSON.stringify(s)).join('');
  assert.ok(!/[A-Za-z]:[\\/]|onedrive|abstract|초록/i.test(blob));
  assert.ok(head.not_included.includes('논문별 키워드') && head.status === '시안');
});

test('김규동: 탄생 100주년 무렵의 급증과 실향·분단 키워드가 잡힌다', () => {
  const K = load(), p = shards[K.shard('김규동')]['김규동'];
  assert.ok(p && p.n[0] >= 25 && p.tm >= 100);
  assert.ok((p.y.k['2025'] || 0) >= 10);
  assert.ok(['모더니즘', '실향민', '분단'].every(k => p.kw.some(x => x[0] === k)));
  assert.ok(p.co.some(x => x[0] === '박인환'));
  // 보통명사와 같은 두 글자 이름은 제목·키워드 낱말로 세지 않는다
  for (const n of ['은유', '이성', '정원']) assert.ok(!shards[K.shard(n)][n], n);
});

test('화면: 통합검색이 이름 하나뿐인 질문에서만 띠를 그리고, 판 번호를 함께 쓴다', () => {
  const html = T('search.html'), js = T('search.js'), tr = T('kc-trend.js');
  assert.ok(html.includes('<section id="trend"') && html.indexOf('id="trend"') < html.indexOf('class="search-columns"'));
  const v = [...html.matchAll(/\/(search\.js|kc-trend\.js)\?v=(\w+)/g)].map(m => m[2]);
  assert.ok(v.length === 2 && v[0] === v[1]);
  assert.ok(js.includes('await KcTrend.render(q,ui("trend"),stale)') && js.includes('ns.length===1&&ns[0]!==q') && js.includes('ui("trend").hidden=true'));
  // 질문이 없는 첫 화면에는 「김수영」을 예시로 띄운다 — 예시라고 밝히고, 그 묶음이 실제로 있어야 한다
  assert.ok(js.includes('KcTrend.render("김수영",ui("trend"),()=>generation>0,{example:true})') && tr.includes('예시 · 사람 이름을 찾으면'));
  assert.ok(shards[load().shard('김수영')]['김수영'].n[0] >= 300);
  assert.ok(tr.includes('/site/data/trend/') && tr.includes('표로 보기') && tr.includes('가르지 못하고'));
  // 띠의 구성: 머리(한 줄 요약·세 갈래 편수) → 연표 → 키워드의 변화 표 · 함께 다뤄진 인물 · 많이 인용된 논문. 요약은 틀에 숫자를 넣은 것이라고 밝힌다
  for (const w of ['tr-lead', 'tr-stats', '연도별 편수', '키워드의 변화', '함께 다뤄진 인물', '많이 인용된 학술지 논문', '정해 둔 틀']) assert.ok(tr.includes(w), w);
  assert.strictEqual((tr.match(/innerHTML/g) || []).length, 0, '자료의 글자는 textContent 로만 넣는다');
  // 색은 사이트 체계(kc.css)의 것만 쓴다 — 흰색 말고는 색 값을 직접 적지 않는다
  assert.deepStrictEqual([...new Set(tr.match(/#[0-9a-fA-F]{3,8}(?![0-9a-fA-F])/g) || [])], ['#fff']);
  for (const v of ['var(--accent)', 'var(--ink)', 'var(--t-concept)', 'var(--t-writer)']) assert.ok(tr.includes(v), v);
  new vm.Script(tr);
});
