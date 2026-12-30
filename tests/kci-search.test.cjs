// KCI 학술지 논문 찾기(통합검색의 셋째 칸, 2026-12-05)
// · 공개 파일(site/data/kci/)은 서지와 낱말 색인만 — 초록·벡터·경로가 없다
// · 낱말 열쇠 규칙이 빌더(build_kci_search.py)와 Worker(worker/kci.mjs)에서 같다
// · worker/kci.mjs 의 순위 규칙, /api/kci 응답 꼴, 화면·설정 연결
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const T = f => fs.readFileSync(path.join(root, f), 'utf8');
const J = f => JSON.parse(T(f));
const head = J('site/data/kci/index.json');
const kci = () => import(pathToFileURL(path.join(root, 'worker/kci.mjs')).href);
const readJson = async p => { try { return J('site/data/kci/' + p); } catch { return null; } };
const allRows = () => Array.from({ length: head.blocks }, (_, b) => J(`site/data/kci/bib/${String(b).padStart(3, '0')}.json`)).flat();

test('공개 서지 묶음: 공개 서지와 같은 논문, 정해진 칸만', () => {
  const pub = J('site/data/kci-citations-public.json').articles;
  const rows = allRows();
  assert.strictEqual(rows.length, head.count);
  assert.strictEqual(rows.length, Object.keys(pub).length);
  assert.deepStrictEqual(rows.map(r => r[0]), Object.keys(pub).sort(), '번호 = KCI id 를 정렬한 순서');
  for (const r of rows) {
    assert.ok(r.length === 5 || r.length === 6, r[0]);
    assert.ok(r.every(x => typeof x === 'string'), r[0]);
    assert.match(r[0], /^ART\d{6,12}$/);
    const a = pub[r[0]];
    assert.strictEqual(r[1], a.title.replace(/[\u00ad\u200b-\u200d]/g, '').split(/\s+/).filter(Boolean).join(' '));
    assert.doesNotMatch(r.join(''), /[\u00ad\u200b-\u200d\ufeff]/, '보이지 않는 글자 없음');
    assert.strictEqual(r[3], a.journal || '');
    assert.strictEqual(r[4], String(a.year || ''));
  }
  assert.strictEqual(fs.readdirSync(path.join(root, 'site/data/kci/bib')).length, head.blocks);
  assert.strictEqual(fs.readdirSync(path.join(root, 'site/data/kci/lex')).length, head.lex_shards);
});

test('공개 파일에 초록·벡터·로컬 경로가 없다', () => {
  assert.deepStrictEqual(Object.keys(head).sort(), ['as_of', 'author_indexed', 'author_mark', 'author_scope', 'block', 'blocks', 'count', 'df_cap', 'kci_url_template', 'keys', 'keys_over_cap', 'lex_shards', 'name_mark', 'names', 'not_included', 'row', 'source', 'version', 'what']);
  for (const dir of ['bib', 'lex']) for (const f of fs.readdirSync(path.join(root, 'site/data/kci', dir))) {
    const s = T(`site/data/kci/${dir}/${f}`);
    assert.ok(!/onedrive|[A-Za-z]:[\\/]Users|\/Users\//i.test(s), f + ' 에 로컬 경로');
    if (dir === 'lex') for (const [k, v] of Object.entries(JSON.parse(s))) {
      assert.ok(k.length >= 2 && k.length <= 17 && (k.length <= 16 || k[0] === '@' || k[0] === '~'), k);
      if (k[0] === '~') assert.strictEqual(v, 1, k);
      else if (Array.isArray(v)) { assert.ok(v.length && v.length <= head.df_cap, k); assert.ok(v.every(n => Number.isInteger(n) && n >= 0 && n < head.count), k); }
      else assert.ok(Number.isInteger(v) && v > head.df_cap, k);
    }
  }
});

test('낱말 열쇠 규칙이 빌더와 Worker 에서 같다', async () => {
  const K = await kci();
  assert.strictEqual(K.LEX_SHARDS, head.lex_shards);
  assert.strictEqual(K.BLOCK, head.block);
  const rows = allRows(), shards = new Map();
  const shard = s => { if (!shards.has(s)) shards.set(s, J(`site/data/kci/lex/${s}.json`)); return shards.get(s); };
  let checked = 0;
  const off = new Set(J('kci_offfield.json').ids);
  assert.strictEqual(K.AUTHOR_MARK, head.author_mark);
  assert.strictEqual(head.author_indexed, rows.filter(r => !off.has(r[0])).length);
  let inField = 0, outField = 0;
  for (let n = 0; n < rows.length; n += 97) {           // 표본: 제목·한글 제목의 모든 열쇠가 색인에 있고 그 논문을 가리킨다
    const r = rows[n];
    for (const text of [r[1], r[5] || '']) for (const tok of K.tokens(text)) for (const key of K.keysOf(tok)) {
      const v = shard(K.shardOf(key))[key];
      assert.ok(v !== undefined, `${r[0]} 열쇠 ${key}`);
      if (Array.isArray(v)) assert.ok(v.includes(n), `${r[0]} 열쇠 ${key} 에 번호 ${n}`);
      checked++;
    }
    // 저자는 「@이름」 하나뿐이고, 현대문학으로 판정된 논문만 들어 있다
    for (const tok of K.tokens(r[2])) {
      const key = K.AUTHOR_MARK + tok.slice(0, 16), v = shard(K.shardOf(key))[key];
      if (off.has(r[0])) { assert.ok(!Array.isArray(v) || !v.includes(n), `${r[0]} 는 저자 열쇠에 없어야 한다`); outField++; }
      else { assert.ok(Array.isArray(v) ? v.includes(n) : Number.isInteger(v), `${r[0]} 저자 열쇠 ${key}`); inField++; }
    }
  }
  assert.ok(checked > 5000 && inField > 100 && outField > 100);
  assert.deepStrictEqual(K.keysOf('김수영의'), ['김수', '김수영', '김수영의']);
  assert.deepStrictEqual(K.keysOf('modernism'), ['modernism']);
  assert.deepStrictEqual(K.queryTerms('김수영의 자유에 관한 논문 찾아줘'), ['김수영', '자유']);
  assert.deepStrictEqual(K.queryTerms('1930년대 모더니즘 소설'), ['1930', '모더니즘', '소설']);
  assert.deepStrictEqual(K.queryTerms('백석 시의 방언과 고향'), ['백석', '방언', '고향']);
  assert.deepStrictEqual(K.queryTerms('정의와 작가'), ['정의', '작가'], '두 글자 낱말은 그대로');
});

test('같은 이름 거르기: 저자는 글자까지 같을 때만, 연구 대상의 이름이면 저자 일치를 쓰지 않는다', async () => {
  const K = await kci();
  const rows = allRows(), off = new Set(J('kci_offfield.json').ids);
  const R = q => K.resolveTerms(K.termsOf(q), readJson, head.count);
  // 김수영: 제목에 390편쯤, 같은 이름의 저자 몇 편 → 연구 대상 → 저자 일치 없음
  const [ks] = await R('김수영');
  assert.strictEqual(ks.key, '김수영'); assert.strictEqual(ks.aname, null); assert.strictEqual(ks.name, true);
  assert.strictEqual(K.NAME_MARK, head.name_mark);
  for (const [w, isName] of [['한강', true], ['염상섭', true], ['이상', true], ['모더니즘', false], ['인류세', false], ['자유', false]])
    assert.strictEqual((await R(w))[0].name, isName, `${w} 이름 여부`);
  // 황종연: 제목에 없고 저자로만 → 저자 이름
  const [hj] = await R('황종연');
  assert.strictEqual(hj.key, null); assert.strictEqual(hj.aname, '황종연'); assert.ok(hj.adf >= 5);
  // 김현: 저자 「김현주」「김현정」… 에 맞지 않는다
  const [kh] = await R('김현');
  assert.strictEqual(kh.aname, null);
  // 낱말만으로 찾았을 때(색인 없음) 김수영·김현 결과에 저자만 같은 논문이 없다
  for (const q of ['김수영', '김현', '김기림']) {
    const res = await K.kciSearch({ q, v: null, index: null, readJson });
    assert.ok(res.rows.length >= 10, q);
    for (const r of res.rows) { assert.deepStrictEqual(r[8], [], `${q}: 저자 일치 없음`); assert.ok(K.tokens(r[1] + ' ' + (rows.find(x => x[0] === r[0])[5] || '')).some(d => d === q || d.startsWith(q)), `${q}: 제목에 이름`); }
  }
  // 저자 이름으로 찾을 때도 현대문학이 아니라고 판정된 논문은 나오지 않는다
  const hjRes = await K.kciSearch({ q: '황종연', v: null, index: null, readJson });
  assert.ok(hjRes.rows.length >= 5);
  for (const r of hjRes.rows) { assert.strictEqual(r[2], '황종연'); assert.ok(!off.has(r[0])); assert.deepStrictEqual(r[8], ['황종연']); }
  // 이름뿐인 질문: 뜻 후보에 낀 「앞머리만 같은 다른 이름」과 관계없는 논문은 버린다
  const other = rows.find(r => /김현구/.test(r[1])), plain = rows.find(r => !/김현/.test(r[1] + r[2]));
  const sem = [other, plain].map((r, i) => ({ id: r[0], score: 0.7 - i * 0.05, metadata: { n: rows.indexOf(r), t: r[1], a: r[2], j: r[3], y: r[4] } }));
  const strict = await K.kciSearch({ q: '김현', v: [0], readJson, index: { query: async () => ({ matches: sem }) } });
  assert.ok(strict.rows.length >= 10);
  assert.ok(!strict.rows.some(r => r[0] === other[0] || r[0] === plain[0]), '김현구·관계없는 논문이 빠진다');
  assert.deepStrictEqual(strict.names, ['김현'], '이름뿐인 질문이라고 알린다(통합검색의 다른 칸이 쓴다)');
  assert.deepStrictEqual(hjRes.names, ['황종연']);
  // 이름이 제목에도 저자에도 없으면 비슷한 이름의 논문을 내놓지 않고 없다고 답한다 (2026-12-06 「김규동」 보고)
  const absent = (await readJson('lex/' + K.shardOf(K.NAME_MARK + '김규동') + '.json'));
  assert.strictEqual(absent[K.NAME_MARK + '김규동'], 1, '김규동은 이름으로 표시돼 있다');
  const kd = await K.kciSearch({ q: '김규동', v: [0], readJson, index: { query: async () => ({ matches: sem }) } });
  assert.deepStrictEqual(kd.names, ['김규동']); assert.ok(kd.rows.length >= 10);
  for (const r of kd.rows) assert.ok(r[1].includes('김규동') && r[7].includes('김규동'), r[1]);
  const ghost = rows.map(r => r[2]).find(a => /^[가-힣]{3}$/.test(a) && !rows.some(x => x[1].includes(a)) && off.has(rows.find(x => x[2] === a)[0]) && rows.filter(x => x[2] === a).every(x => off.has(x[0])));
  if (ghost) {   // 현대문학 밖 논문만 쓴 저자: 이름 표시는 있으나 저자 열쇠가 없다 → 뜻 후보만으로는 아무것도 내놓지 않는다
    const g = await K.kciSearch({ q: ghost, v: [0], readJson, index: { query: async () => ({ matches: sem }) } });
    assert.deepStrictEqual(g.names, [ghost]); assert.deepStrictEqual(g.rows, []);
  }
  // 이름이 아닌 낱말이 섞인 질문은 뜻 후보를 버리지 않는다
  const mixed = await K.kciSearch({ q: '김현 비평의 방법', v: [0], readJson, index: { query: async () => ({ matches: [...sem, { id: rows[5][0], score: 0.1, metadata: { n: 5, t: rows[5][1], a: rows[5][2], j: rows[5][3], y: rows[5][4] } }] }) } });
  assert.ok(mixed.rows.some(r => r[0] === plain[0]));
  assert.deepStrictEqual(mixed.names, []);
});

test('순위: 뜻 후보에 낱말 일치를 더하고, 저자 이름처럼 뜻으로 못 찾는 논문을 낱말로 더한다', async () => {
  const K = await kci();
  const rows = allRows();
  const author = '황종연', own = rows.filter(r => r[2] === author);
  assert.ok(own.length >= 5, '시험용 저자의 논문');
  // 뜻 검색 대역: 관계없는 논문 셋을 돌려준다
  const fake = [rows[10], rows[20], rows[30]].map((r, i) => ({ id: r[0], score: 0.6 - i * 0.05, metadata: { n: 0, t: r[1], a: r[2], j: r[3], y: r[4] } }));
  let asked = null;
  const index = { query: async (v, o) => { asked = o; return { matches: fake }; } };
  const res = await K.kciSearch({ q: author, v: new Array(1024).fill(0), index, readJson });
  assert.deepStrictEqual(asked, { topK: 50, returnValues: false, returnMetadata: 'all' });
  assert.strictEqual(res.sem, true); assert.strictEqual(res.error, null);
  assert.ok(res.rows.length <= 20);
  const top = res.rows.slice(0, 5);
  for (const r of top) { assert.strictEqual(r[2], author); assert.strictEqual(r[6], 0, '낱말로만 찾음'); assert.deepStrictEqual(r[7], []); assert.deepStrictEqual(r[8], [author]); }
  for (const r of res.rows) { assert.strictEqual(r.length, 9); assert.ok(Number.isInteger(r[5]) && r[5] >= 0 && r[5] <= 999); }
  for (let i = 1; i < res.rows.length; i++) assert.ok(res.rows[i][5] <= res.rows[i - 1][5], '점수 높은 순');
  assert.ok(res.rows.every(r => r[2] === author), '이름뿐인 질문: 관계없는 뜻 후보는 빠진다');
  // 뜻 후보 가운데서는 제목에 질문 낱말이 든 쪽이 위로
  const a = rows.find(r => /(^|[^가-힣])김수영/.test(r[1])), b = rows.find(r => !/김수영/.test(r[1]) && !/김수영/.test(r[2]));
  // 띄어 쓰지 않아 낱말 가운데에 든 이름도 (덜) 맞은 것으로 친다
  const glued = ['ARTX', '근대의 아이러니김수영 시의 모더니티', '남기택', '어문학', '2003'];
  const one = [{ t: '김수영', key: '김수영', df: 400, docs: null, w: 1 }];
  assert.deepStrictEqual(K.lexMatch(one, glued), { score: 0.5, words: ['김수영'], authors: [], exact: false });
  assert.deepStrictEqual(K.lexMatch(one, ['ARTY', '김수영론의 자리', '아무개', '', '']), { score: 1, words: ['김수영'], authors: [], exact: true });
  assert.strictEqual(K.lexMatch([{ t: '김현', key: '김현', w: 1 }], ['ARTZ', '김현구 시집의 문제점', '허영만', '', '']).score, 0.7, '앞머리만 같은 더 긴 낱말');
  assert.strictEqual(K.lexMatch(one, a).score, 1);
  assert.strictEqual(K.lexMatch(one, b).score, 0);
  const res2 = await K.kciSearch({ q: '김수영', v: [0], readJson,
    index: { query: async () => ({ matches: [{ id: b[0], score: 0.55, metadata: { t: b[1], a: b[2], j: b[3], y: b[4] } }, { id: a[0], score: 0.5, metadata: { t: a[1], a: a[2], j: a[3], y: a[4] } }] }) } });
  assert.strictEqual(res2.rows[0][0], a[0]);
  // 더 보기: 처음 20편에는 「더 있다」는 표시가 붙고, top 을 키우면 같은 규칙으로 더 준다(100편까지, 겹치지 않게)
  assert.strictEqual(res2.rows.length, 20); assert.strictEqual(res2.more, true);
  const big = await K.kciSearch({ q: '김수영', v: null, index: null, readJson, top: 100 });
  assert.ok(big.rows.length > 60 && big.rows.length <= 100, String(big.rows.length));
  assert.strictEqual(new Set(big.rows.map(r => r[0])).size, big.rows.length);
  assert.ok(big.rows.every(r => r[1].includes('김수영') || (r[5] && r[7].includes('김수영'))), '이름뿐인 질문의 규칙은 그대로다');
  assert.strictEqual((await K.kciSearch({ q: '김수영', v: null, index: null, readJson, top: 5000 })).rows.length, big.rows.length, '상한은 100편');
  // 색인이 없거나 실패해도 낱말 일치로는 찾는다
  const res3 = await K.kciSearch({ q: author, v: null, index: null, readJson });
  assert.strictEqual(res3.sem, false); assert.ok(res3.rows.length >= 5 && res3.rows.every(r => r[2] === author));
  const res4 = await K.kciSearch({ q: author, v: [0], index: { query: async () => { throw Error('down'); } }, readJson });
  assert.strictEqual(res4.sem, false); assert.strictEqual(res4.error, 'semantic unavailable'); assert.ok(res4.rows.length >= 5);
  // 찾을 낱말이 없는 질문 + 색인 없음 → 빈 목록
  assert.deepStrictEqual((await K.kciSearch({ q: '논문 찾아줘', v: null, index: null, readJson })).rows, []);
});

test('Worker: /api/kci 는 공개 서지와 점수만 돌려주고 /api/find 응답은 그대로다', async () => {
  // worker/index.js 는 저장소에 없는 비공개 조각과 HTML 을 가져오므로 그 두 줄만 바꿔 임시 파일로 읽는다
  const src = T('worker/index.js')
    .replace('import ADMIN_HTML from "./admin.html";', 'const ADMIN_HTML = "";')
    .replace('import METHODS from "./private/methods.bin";', 'const METHODS = null;')
    .replace('import RESEARCH_VECTORS from "./private/research-v1.bin";', 'const RESEARCH_VECTORS = null;')
    .replace('import SHARDS from "./private/shards.js";', 'const SHARDS = [""];')
    .replace('"./kci.mjs"', JSON.stringify(pathToFileURL(path.join(root, 'worker/kci.mjs')).href))
    .replace('"./ai.mjs"', JSON.stringify(pathToFileURL(path.join(root, 'worker/ai.mjs')).href))
    .replace('"./sol.mjs"', JSON.stringify(pathToFileURL(path.join(root, 'worker/sol.mjs')).href))
    .replace('"./human.mjs"', JSON.stringify(pathToFileURL(path.join(root, 'worker/human.mjs')).href));
  assert.ok(!src.includes('./private/') && !src.includes('./admin.html'));
  const tmp = path.join(os.tmpdir(), `kc-worker-${process.pid}.mjs`);
  fs.writeFileSync(tmp, src);
  try {
    const W = (await import(pathToFileURL(tmp).href)).default;
    const asked = [], rows = allRows();
    const hit = rows.find(r => /(^|[^가-힣])김수영/.test(r[1]) && /자유/.test(r[1]));
    const env = {
      AI: { run: async () => ({ data: [Array.from({ length: 1024 }, (_, i) => (i % 7) - 3)] }) },
      ASSETS: { fetch: async req => { const p = new URL(req.url).pathname; asked.push(p); const f = path.join(root, p); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); } },
      KCI_INDEX: { query: async () => ({ matches: [{ id: hit[0], score: 0.61, metadata: { n: 1, t: hit[1], a: hit[2], j: hit[3], y: hit[4] } }] }) },
    };
    const puts = [];
    globalThis.caches = { default: { match: async () => null, put: async k => { puts.push(k.url); } } };
    const ctx = { waitUntil() {} };
    const get = (u, e = env) => W.fetch(new Request('https://kcritic.kr' + u, { headers: { 'user-agent': 'Mozilla/5.0 test', 'cf-connecting-ip': '1.2.3.4' } }), e, ctx);
    const r = await get('/api/kci?q=' + encodeURIComponent('김수영 시의 자유'));
    assert.strictEqual(r.status, 200);
    const j = await r.json();
    assert.deepStrictEqual(Object.keys(j).sort(), ['error', 'more', 'names', 'rows', 'sem']);
    assert.strictEqual(j.sem, true); assert.deepStrictEqual(j.names, []);
    const mine = j.rows.find(x => x[0] === hit[0]);
    assert.ok(mine && mine[6] === 1 && mine[7].includes('김수영'), '뜻 후보가 서지와 함께 돌아온다');
    for (const x of j.rows) assert.ok(x.length === 9 && /^ART\d+$/.test(x[0]));
    assert.ok(!JSON.stringify(j).includes('"v"'), '질문 벡터를 싣지 않는다');
    assert.ok(asked.length && asked.every(p => /^\/site\/data\/kci\/(index|lex\/[0-9a-f]{2}|bib\/\d{3})\.json$/.test(p)), '공개 KCI 파일만 읽는다');
    assert.strictEqual(puts.length, 1);
    assert.match(puts[0], /^https:\/\/kcritic\.kr\/api\/kci\?c=\d+&n=20&q=/, '결과 캐시 열쇠에 판 번호가 있다');
    assert.ok(puts[0].endsWith('&q=' + encodeURIComponent('김수영 시의 자유')));
    assert.strictEqual((await get('/api/kci')).status, 400);
    // 색인 바인딩이 없으면 낱말로만 — 오류가 아니라 sem:false
    const j2 = await (await get('/api/kci?q=' + encodeURIComponent('김수영'), { ...env, KCI_INDEX: undefined })).json();
    assert.strictEqual(j2.sem, false); assert.ok(j2.rows.length > 0);
    // 글 찾기 응답은 예전 그대로(v·body·error)
    const f = await (await get('/api/find?q=' + encodeURIComponent('김수영'))).json();
    assert.deepStrictEqual(Object.keys(f).sort(), ['body', 'error', 'v']);
    assert.strictEqual(f.v.length, 1024); assert.strictEqual(f.error, null);
  } finally { fs.unlinkSync(tmp); }
});

test('화면·설정 연결', () => {
  const html = T('search.html'), js = T('search.js');
  for (const id of ['criticism-results', 'research-results', 'kci-results', 'kci-status']) assert.ok(html.includes(`id="${id}"`), id);
  const v = [...html.matchAll(/\/(search\.js|search\.css|kc-recommend\.js)\?v=(\w+)/g)];
  assert.strictEqual(v.length, 3, '세 파일 모두 판 번호');
  assert.strictEqual(new Set(v.map(m => m[2])).size, 1, '판 번호가 같다');
  // 주소에 판 번호를 넣어 브라우저가 예전 응답을 다시 쓰지 않게 하고, 응답은 브라우저에 5분만 둔다
  assert.ok(js.includes('/api/kci?v=${KCI_API}&q=') && !js.includes('/api/kci?q='));
  assert.ok(T('worker/index.js').includes('"public, max-age=300, s-maxage=86400"'));
  assert.ok(js.includes('KcRecommend.render'));
  // 이름뿐인 질문: 세 칸이 같은 판정(/api/kci 의 names)을 쓰고, 뜻이 비슷하다는 것만으로는 남기지 않는다
  assert.ok(js.includes('d.names') && js.includes('주제 유사|관련 어휘') && js.includes('data.match==="name"'));
  assert.strictEqual((js.match(/getJson\(`\/api\/kci\?v=\$\{KCI_API\}&q=\$\{encodeURIComponent\(qn\)\}`\)/g) || []).length, 1, '처음에는 /api/kci 를 한 번만 부른다');
  // 더 보기: 칸마다 단추가 있고, 박사논문은 다음 쪽(offset), 학술지 논문은 n=100 을 누를 때만 받는다
  for (const t of ['criticism', 'research', 'kci']) assert.ok(html.includes(`id="${t}-next" hidden`), t);
  assert.ok(js.includes('function pager(') && js.includes('options:{offset}') && js.includes('&n=100') && js.includes('data.more'));
  assert.ok(T('search.css').includes('.more-btn[hidden]{display:none}'));
  // 현장비평 줄에는 그 글에 태깅한 인물·개념어를 붙인다 (2026-12-06) — 글 자료의 subjects·theorists·concepts, 인물·개념어 화면으로 잇는다
  assert.ok(js.includes('e?.subjects') && js.includes('e?.theorists') && js.includes('e.concepts') && js.includes('href.person(') && js.includes('href.concept('));
  assert.ok(js.includes('다룬 인물') && js.includes('인용 인물') && js.includes('개념어'));
  assert.ok(T('search.css').includes('.search-columns .tg a.hl'));
  const E1 = J('site/data/v2/essays.json')[0];
  for (const k of ['subjects', 'theorists', 'concepts']) assert.ok(Array.isArray(E1[k]), k);
  assert.match(js, /kci\.go\.kr/);
  assert.doesNotMatch(js, /innerHTML/, '검색 결과는 textContent 로만 그린다');
  const wr = T('wrangler.jsonc');
  assert.match(wr, /"binding":\s*"KCI_INDEX",\s*"index_name":\s*"kcritic-kci-abstracts-v1"/);
  assert.ok(T('worker/index.js').includes('env.KCI_INDEX'));
  // 올리기 스크립트: 메타데이터는 공개 서지 칸뿐, 저장소 안에는 쓰지 않는다
  const up = T('recommend/upload_kci_vectorize.py');
  assert.match(up, /META_KEYS = \("n", "t", "a", "j", "y", "h"\)/);
  assert.ok(up.includes('--out 은 저장소 밖이어야 합니다'));
  assert.ok(up.includes('md = {"n": num, "t": row[1], "a": row[2], "j": row[3], "y": row[4]}'), '메타데이터는 서지 묶음의 칸에서만');
  const d = J('site/data/datasets.json').datasets.find(x => x.id === 'kci-search');
  assert.ok(d && d.files.includes('site/data/kci/bib/*.json') && d.screens.includes('/search.html'));
  assert.strictEqual(d.license_key, 'third_party');
  const ign = T('.assetsignore');
  assert.ok(/^\/worker$/m.test(ign) && /^\/recommend$/m.test(ign) && /^kci_offfield\.json$/m.test(ign), 'Worker 코드·스크립트·판정 표는 정적 자산이 아니다');
  // 판정 표: id 목록뿐 — 점수·벡터·초록 없음
  const offf = J('kci_offfield.json');
  assert.deepStrictEqual(Object.keys(offf).sort(), ['counts', 'cv_accuracy_by_journal', 'ids', 'made', 'model', 'threshold', 'what']);
  assert.ok(offf.ids.every(x => /^ART\d{6,12}$/.test(x)) && offf.ids.length === offf.counts.off_field);
});
