// 인물·주제별 연구 동향 묶음(시안, 2026-12-06) — site/data/trend/ 와 kc-trend.js
// · 묶음에는 집계(편수)와 이미 공개된 서지만 있다 — 논문별 키워드·초록·경로가 없다
// · 열쇠 규칙(key)·조각 번호 규칙(shard)이 빌더(build_name_trends.py)와 화면(kc-trend.js)에서 같다
// · 띄어 쓴 외국 이름은 온이름과 (근거가 있을 때만) 성으로 찾힌다. 주제어는 인물 이름과 겹치지 않는다
// · 통합검색·인물 화면이 띠를 그린다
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
const K = (() => { const ctx = { document: {}, fetch: async () => ({ ok: false }) }; vm.runInNewContext(T('kc-trend.js') + '\nthis.KcTrend = KcTrend;', ctx); return ctx.KcTrend; })();
const raw = k => shards[K.shard(k)][k];
const get = name => { let p = raw(K.key(name)); if (p && p.to) p = raw(p.to); return p || null; };
const all = shards.flatMap(s => Object.entries(s));

test('묶음: 조각 수·묶음 수가 안내와 같고, 열쇠는 제 조각에 있다', () => {
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['index.json', ...shards.map((_, i) => `${String(i).padStart(2, '0')}.json`)].sort());
  const real = all.filter(([, p]) => !p.to);
  assert.strictEqual(real.filter(([, p]) => p.t !== 'c').length, head.names);
  assert.strictEqual(real.filter(([, p]) => p.t === 'c').length, head.topics);
  assert.strictEqual(all.length - real.length, head.aliases);
  shards.forEach((s, i) => { for (const k of Object.keys(s)) { assert.strictEqual(K.shard(k), i, k); assert.strictEqual(K.key(k), k, `${k}: 열쇠는 이미 붙여 쓴 꼴`); } });
  for (const [k, p] of all) if (p.to) { assert.deepStrictEqual(Object.keys(p), ['to']); assert.ok(raw(p.to) && raw(p.to).n && raw(p.to).t !== 'c', `${k} → ${p.to}`); }
  // 빌더와 같은 규칙
  const py = T('build_name_trends.py');
  assert.match(py, /h = \(h \* 31 \+ ord\(ch\)\) & 0xFFFFFFFF/);
  assert.ok(py.includes('re.sub(r"[^0-9a-z가-힣]", "", str(s or "").lower())') && T('kc-trend.js').includes('.toLowerCase().replace(/[^0-9a-z가-힣]/g, "")'));
  assert.strictEqual(K.key('발터 벤야민'), '발터벤야민'); assert.strictEqual(K.key('T. S. 엘리엇'), 'ts엘리엇'); assert.strictEqual(K.key('4.19혁명'), '419혁명');
});

test('묶음: 정해진 칸만 있고 집계와 공개 서지뿐이다', () => {
  const pub = J('site/data/kci-citations-public.json').articles;
  const allowed = new Set(Object.keys(head.fields).concat('tm'));
  for (const [k, p] of all) {
    if (p.to) continue;
    for (const f of Object.keys(p)) assert.ok(allowed.has(f), `${k}.${f}`);
    assert.ok(p.n.length === 3 && p.n[0] + p.n[1] + p.n[2] >= 3, k);
    for (const s of Object.keys(p.y)) assert.ok(['k', 't', 'e'].includes(s));
    if (p.y.k) assert.strictEqual(Object.values(p.y.k).reduce((a, b) => a + b, 0), p.n[0], `${k}: 연도별 합 = 편수`);
    for (const [kw, c, per] of p.kw || []) {
      assert.ok(typeof kw === 'string' && kw.length <= 30 && c >= 2 && c <= p.n[0], `${k} ${kw}`); assert.ok(!K.key(kw).includes(k), `${k}: 제 이름이 든 키워드는 싣지 않는다`);
      assert.ok(per.length === head.periods.length && per.reduce((a, b) => a + b, 0) <= c && per.every((n, i) => n <= p.pn[i]), `${k} ${kw}: 시기별 편수`);
    }
    if (p.pn) assert.strictEqual(p.pn.reduce((a, b) => a + b, 0), p.n[0], `${k}: 시기별 논문 수의 합 = 학술지 논문 편수`);
    for (const [id, title, authors, journal, year, c] of p.top || []) {   // 이미 공개된 서지 그대로
      assert.ok(pub[id] && pub[id].title === title && pub[id].authors === authors && pub[id].journal === journal && String(pub[id].year) === year && pub[id].cited_by_in_corpus === c, id);
    }
    for (const [who, c] of p.co || []) { assert.notStrictEqual(K.key(who), k); assert.ok(c >= 2 && (!get(who) || get(who).t !== 'c'), `${k}: 함께 다뤄진 인물 ${who}`); }
  }
  const blob = shards.map(s => JSON.stringify(s)).join('');
  assert.ok(!/[A-Za-z]:[\\/]|onedrive|abstract|초록/i.test(blob));
  assert.ok(head.not_included.includes('논문별 키워드') && head.status === '시안');
});

test('인물: 김규동의 2025년 급증, 김수영 예시, 보통명사와 같은 두 글자 이름', () => {
  const p = get('김규동');
  assert.ok(p && p.n[0] >= 25 && p.tm >= 100);
  assert.ok((p.y.k['2025'] || 0) >= 10);
  assert.ok(['모더니즘', '실향민', '분단'].every(k => p.kw.some(x => x[0] === k)));
  assert.ok(p.co.some(x => x[0] === '박인환'));
  assert.ok(get('김수영').n[0] >= 300);
  // 보통명사와 같은 두 글자 이름은 인물이 아니라 주제어로 센다
  assert.strictEqual(get('은유').t, 'c');
  assert.ok(!get('이상').t && !get('한강').t, '이상·한강은 인물');
});

test('띄어 쓴 외국 이름: 온이름과 성으로 같은 묶음을 찾고, 근거 없는 성은 쓰지 않는다', () => {
  for (const [full, last] of [['발터 벤야민', '벤야민'], ['미셸 푸코', '푸코'], ['자크 랑시에르', '랑시에르'], ['제임스 조이스', '조이스']]) {
    const a = get(full), b = get(last);
    assert.ok(a && a.nm === full && a.n[0] >= 15, full); assert.strictEqual(a, b, `${last} → ${full}`);
    assert.deepStrictEqual(raw(K.key(last)), { to: K.key(full) });
  }
  assert.ok(get('발터 벤야민').kw.some(x => x[0] === '알레고리'));
  // 성으로도 세는 인물은 그 성(al)을 싣는다 — 통합검색이 온이름 질문을 학술지·박사논문 칸에서 성으로 찾는다(온이름의 두 낱말을 따로 읽으면 박사논문 칸이 빈다)
  assert.strictEqual(get('발터 벤야민').al, '벤야민'); assert.strictEqual(get('미셸 푸코').al, '푸코');
  for (const [k, p] of all) if (p.al) assert.deepStrictEqual(raw(K.key(p.al)), { to: k }, `${k}.al`);
  assert.ok(!get('와다 하루키').al && !get('T. S. 엘리엇').al && !get('김수영').al);
  const js = T('search.js');
  assert.ok(js.includes('who.al&&KcTrend.key(q)===KcTrend.key(who.name))qn=who.al') && js.includes('query:qn') && js.includes('encodeURIComponent(qn)}&n=100') && js.includes('"로":"으로"} 찾음'));
  assert.ok(js.includes('FIND.find(q,D,200') && js.includes('cbSearch(q,rows,100,true)'), '현장비평 칸은 온이름 그대로 찾는다');
  // 「와다 하루키」의 하루키는 무라카미 하루키 글을 가져가지 않는다(따로 올라 있는 「하루키」와 Wikidata 번호가 다르다)
  assert.ok(!raw('하루키').to && get('와다 하루키').n[0] === 0);
  // 흔한 말과 같은 성(「러시 도시」의 도시, 「아나톨 프랑스」의 프랑스)은 그 인물로 세지 않는다
  assert.strictEqual(get('도시').t, 'c'); assert.ok(!get('프랑스') || get('프랑스').t === 'c');
});

test('주제: 저자 키워드·개념어로 세고, 인물 이름·너무 흔한 말은 주제가 아니다', () => {
  const m = get('모더니즘'), r = get('리얼리즘'), d = get('디아스포라');
  for (const p of [m, r, d]) assert.ok(p && p.t === 'c' && p.n[0] >= 100);
  assert.ok(m.co.some(x => x[0] === '김기림') && m.kw.some(x => x[0] === '리얼리즘'));
  assert.ok(get('4.19혁명') && get('4.19혁명').nm === '4.19혁명', '기호가 든 주제어는 보이는 꼴을 따로 싣는다');
  for (const w of ['연구', '소설', '문학', '양상']) assert.ok(!get(w), w);
  for (const [k, p] of all) if (p.t === 'c') assert.ok(p.n[0] + p.n[1] + p.n[2] >= 10 && p.n[0] <= 2500 && !p.tm, k);
});

test('화면: 통합검색과 인물 화면이 띠를 그리고, 판 번호를 함께 쓴다', () => {
  const html = T('search.html'), js = T('search.js'), tr = T('kc-trend.js'), ent = T('entity.html');
  assert.ok(html.includes('<section id="trend"') && html.indexOf('id="trend"') < html.indexOf('class="search-columns"'));
  const v = [...html.matchAll(/\/(search\.js|kc-trend\.js)\?v=(\w+)/g)].map(m => m[2]);
  assert.ok(v.length === 2 && v[0] === v[1]);
  // 질문 그대로 먼저 찾고, 없으면 서버가 조사를 떼고 알아본 이름으로 — 찾기 시작하면 앞의 띠를 지운다
  assert.ok(js.includes('await KcTrend.render(q,ui("trend"),stale)') && js.includes('KcTrend.key(alt)!==KcTrend.key(q)') && js.includes('ui("trend").hidden=true'));
  // 질문이 없는 첫 화면에는 「김수영」을 예시로 띄운다 — 예시라고 밝힌다
  assert.ok(js.includes('KcTrend.render("김수영",ui("trend"),()=>generation>0,{example:true})') && tr.includes('예시 · 사람 이름이나 주제어를 찾으면'));
  // 인물 화면: 학술지 논문이나 박사논문이 있는 인물에만 끼워 넣는다
  assert.ok(ent.includes('kc-trend.js?v=') && ent.includes('<section id="trend"') && ent.includes('{ embed: true, need: t => t.n[0] + t.n[1] > 0 }'));
  assert.ok(tr.includes('/site/data/trend/') && tr.includes('표로 보기') && tr.includes('가르지 못하고'));
  // 자료 주소에 스크립트의 판 번호를 붙인다(묶음을 다시 만들면 화면의 판 번호를 올려 브라우저가 옛 자료를 다시 쓰지 않게) — 두 화면이 같은 판을 부른다
  assert.ok(tr.includes('document.currentScript.src') && tr.includes('.json${VER ? `?v=${VER}` : ""}'));
  assert.strictEqual(ent.match(/kc-trend\.js\?v=(\w+)/)[1], v[1]);
  // 첫 화면에도 같은 판의 스크립트로 김수영 예시를 띄운다(통합검색의 빈 화면과 같은 것)
  const home = T('index.html');
  assert.strictEqual(home.match(/kc-trend\.js\?v=(\w+)/)[1], v[1]);
  assert.ok(home.includes('<section id="trend"') && home.includes('KcTrend?.render("김수영", document.getElementById("trend"), () => false, { example: true })'));
  // 띠의 구성: 머리(한 줄 요약·세 갈래 편수) → 연표 → 키워드의 변화 표 · 함께 다뤄진 인물 · 많이 인용된 논문(접힌 채 시작). 요약은 틀에 숫자를 넣은 것이라고 밝힌다
  for (const w of ['tr-lead', 'tr-stats', '연도별 편수', '키워드의 변화', '함께 다뤄진 인물', '많이 인용된 학술지 논문', '정해 둔 틀', 'fold.open = saved === "open"']) assert.ok(tr.includes(w), w);
  assert.strictEqual((tr.match(/innerHTML/g) || []).length, 0, '자료의 글자는 textContent 로만 넣는다');
  // 색은 사이트 체계(kc.css)의 것만 쓴다 — 흰색 말고는 색 값을 직접 적지 않는다
  assert.deepStrictEqual([...new Set(tr.match(/#[0-9a-fA-F]{3,8}(?![0-9a-fA-F])/g) || [])], ['#fff']);
  for (const c of ['var(--accent)', 'var(--ink)', 'var(--t-concept)', 'var(--t-writer)']) assert.ok(tr.includes(c), c);
  new vm.Script(tr);
});
