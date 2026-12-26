// 공개 이웃 목록(site/data/recommend/) — 번호·점수·인용 확인 표시만 싣는지, 번호표가 공개 서지와 맞는지 (2026-12-05)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'site/data/recommend');
const J = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const head = J('site/data/recommend/index.json');
const N = { e: head.e.length, t: head.t.length, k: head.k.length };

function citedOk(cited, count, label) {
  for (const d of ['e', 't', 'k']) {
    assert.strictEqual(cited[d].length, count, `${label}.cited.${d} 줄 수`);
    for (const c of cited[d]) for (const x of c) assert.ok(Number.isInteger(x) && x >= 0 && x < head.n, `${label}.cited.${d} 자리`);
  }
}

function rows(to, count, label) {
  for (const d of ['e', 't', 'k']) {
    assert.strictEqual(to[d].length, count, `${label}.${d} 줄 수`);
    for (const r of to[d]) {
      assert.strictEqual(r.length, head.n * 2, `${label}.${d} 줄 길이`);
      for (let i = 0; i < r.length; i += 2) {
        assert.ok(Number.isInteger(r[i]) && r[i] >= 0 && r[i] < N[d], `${label}.${d} 번호`);
        assert.ok(Number.isInteger(r[i + 1]) && r[i + 1] >= 0 && r[i + 1] <= 999, `${label}.${d} 점수`);
        if (i >= 2) assert.ok(r[i + 1] <= r[i - 1], `${label}.${d} 점수 높은 순`);
      }
    }
  }
}

test('번호표가 공개 서지의 id 와 같다', () => {
  assert.deepStrictEqual(head.e, J('site/data/v2/essays.json').map(e => e.id));
  const theses = new Set(J('site/data/research-public.json').theses.map(t => t.id));
  assert.strictEqual(head.t.length, theses.size);
  for (const id of head.t) assert.ok(theses.has(id), id);
  const kci = J('site/data/kci-citations-public.json').articles;
  assert.strictEqual(head.k.length, Object.keys(kci).length);
  for (const id of head.k) assert.ok(kci[id], id);
  assert.deepStrictEqual(head.counts, N);
});

test('이웃 줄은 번호와 점수(정수)뿐이고 자기 자신을 가리키지 않는다', () => {
  for (const s of ['e', 't']) {
    const f = J(`site/data/recommend/${s}.json`);
    assert.deepStrictEqual(Object.keys(f), ['to', 'cited']);
    rows(f.to, N[s], s); citedOk(f.cited, N[s], s);
    f.to[s].forEach((r, n) => { for (let i = 0; i < r.length; i += 2) assert.notStrictEqual(r[i], n, `${s} ${n} 자기 자신`); });
  }
  const shards = fs.readdirSync(path.join(dir, 'k')).sort();
  assert.strictEqual(shards.length, 64);
  shards.forEach((name, sh) => {
    const f = J(`site/data/recommend/k/${name}`);
    assert.deepStrictEqual(Object.keys(f), ['to', 'cited']);
    const count = Math.ceil((N.k - sh) / 64);
    rows(f.to, count, name); citedOk(f.cited, count, name);
    f.to.k.forEach((r, row) => { for (let i = 0; i < r.length; i += 2) assert.notStrictEqual(r[i], row * 64 + sh, `${name} 자기 자신`); });
  });
});

test('화면용 묶음: 제 묶음에 들어 있고, 줄 꼴과 문턱·편수가 맞다', () => {
  const K = require('../kc-recommend.js');
  const known = { e: new Set(head.e), t: new Set(head.t), k: new Set(head.k) };
  const { top, min_score: min, shards } = head.view;
  // 방향(질의 갈래+이웃 갈래)마다 문턱을 따로 둘 수 있다(2026-12-27, 맞춤 모델로 계산한 방향)
  const minOf = pair => head.view.min_score_by_pair?.[pair] ?? min;
  assert.strictEqual(shards, 64);
  for (const s of ['e', 't']) {
    let items = 0, ncited = 0;
    for (let sh = 0; sh < shards; sh++) {
      const f = J(`site/data/recommend/view/${s}/${String(sh).padStart(2, '0')}.json`);
      for (const [id, entry] of Object.entries(f)) {
        items++;
        assert.ok(known[s].has(id), `${s} ${id}`);
        assert.strictEqual(K.shard(id), sh, `${id} 는 ${sh} 묶음이 아니다`);
        for (const [d, rows] of Object.entries(entry)) {
          assert.ok(['e', 't', 'k'].includes(d) && rows.length >= 1 && rows.length <= top, `${id}.${d} 편수`);
          for (const r of rows) {
            const cited = r.length === 7;
            assert.ok(r.length === 6 || (cited && r[6] === 1), `${id}.${d} 줄 길이`);
            if (cited) { ncited++; assert.notStrictEqual(d + s, 'ee', '글끼리는 인용 확인이 없다'); }
            assert.ok(known[d].has(r[0]), `${id}.${d} 이웃 id ${r[0]}`);
            assert.ok(Number.isInteger(r[1]) && r[1] <= 999 && (r[1] >= minOf(s + d) || cited), `${id}.${d} 점수(문턱 미만은 인용 확인된 것만)`);
            assert.ok(typeof r[2] === 'string' && r[2].length, `${id}.${d} 제목`);
            assert.ok(!(d === s && r[0] === id), `${id} 자기 자신`);
          }
        }
      }
    }
    assert.strictEqual(items, head.view.shown[s].items, `${s} 항목 수`);
    assert.strictEqual(ncited, head.view.shown[s].cited, `${s} 인용 확인 수`);
  }
});

test('글 화면과 박사논문 화면이 함께 읽을 글·논문을 부른다', () => {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const entity = read('entity.html'), study = read('study.html'), studyJs = read('study.js'), rec = read('kc-recommend.js');
  const v = entity.match(/kc-recommend\.js\?v=(\d+)/);
  assert.ok(v, 'entity.html 이 kc-recommend.js 를 판 번호와 함께 부른다');
  assert.ok(study.includes(`/kc-recommend.js?v=${v[1]}`) && study.includes(`/study.js?v=${v[1]}`), 'study.html 도 같은 판 번호');
  assert.strictEqual((entity.match(/id="rec-box"/g) || []).length, 2, '글 갈래 둘(창비·그 밖)에 자리');
  assert.strictEqual((entity.match(/KcRecommend\?\.render\("e"/g) || []).length, 2);
  assert.ok(studyJs.includes("KcRecommend?.render('t'") && studyJs.includes('id="tab-recommend"') && studyJs.includes('id="panel-recommend"'));
  assert.ok(/^var KcRecommend/m.test(rec), '전역 이름은 var (다른 스크립트가 globalThis 로 찾는다)');
  // 점수는 화면에 드러내지 않는다. 인용 확인은 방향을 적어 표시한다
  const K = require('../kc-recommend.js');
  const html = K.html({ k: [['ART000000001', 321, '제목 <b>', '저자', '학술지', '2020']] }, ['k']);
  assert.ok(!html.includes('321') && html.includes('제목 &lt;b&gt;') && html.includes('rel="noopener"') && !html.includes('data-cited'));
  const row = ['ART000000001', 90, '제목', '저자', '학술지', '2020', 1];
  assert.ok(K.html({ k: [row] }, ['k'], 'e').includes('>이 글을 인용<'));
  assert.ok(K.html({ k: [row] }, ['k'], 't').includes('>이 논문이 인용<'));
  assert.ok(K.html({ t: [['x', 300, '제목', '저자', '2020', '대학', 1]] }, ['t'], 't').includes('>인용 관계<'));
  assert.strictEqual(K.html({}, ['e', 't', 'k']), '');
});

test('어느 모델로 계산했는지가 목록·자료 설명에 같게 적혀 있다', () => {
  // 맞춤 모델(bge-m3 미세조정)을 쓴 방향은 index.json 의 method.dense 에 적는다. 다시 내보낼 때 --dense-dir 를 빼먹으면
  // 목록은 bge-m3 로 돌아가는데 자료 설명은 그대로 남으므로, 둘이 어긋나면 여기서 멈춘다.
  const dense = head.method.dense;
  const card = J('site/data/datasets.json').datasets.find(d => d.id === 'recommend-neighbors');
  assert.strictEqual(card.processing.includes('미세조정'), Boolean(dense), '자료 설명과 index.json 의 모델 표기가 다르다');
  const pairs = new Set(['e', 't', 'k'].flatMap(a => ['e', 't', 'k'].map(b => a + b)));
  for (const p of Object.keys(head.view.min_score_by_pair || {})) assert.ok(pairs.has(p) && p[0] !== 'k', `문턱 방향 ${p}`);
  if (!dense) return;
  assert.ok(typeof dense.name === 'string' && dense.name.length && dense.weights_public === false);
  assert.ok(dense.pairs.length && dense.pairs.every(p => pairs.has(p)), '방향 부호');
  assert.ok(!dense.pairs.includes('ee'), '글 → 글은 견줄 정답이 없어 bge-m3 그대로 둔다');
  assert.ok(head.method.model.includes('bge-m3') && head.method.model.includes(dense.name));
});

test('초록·경로가 들어 있지 않다', () => {
  const sub = d => fs.readdirSync(path.join(dir, d)).map(f => d + '/' + f);
  const files = ['index.json', 'e.json', 't.json', ...sub('k'), ...sub('view/e'), ...sub('view/t')];
  for (const f of files) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    // 화면용 묶음에는 논문 제목이 들어가므로 흔한 낱말이 아니라 필드 이름·경로 꼴만 본다
    for (const bad of ['abstract_', 'onedrive', 'c:/', ':\\']) assert.ok(!t.toLowerCase().includes(bad.toLowerCase()), `${f} 에 ${bad}`);
  }
  assert.ok(!fs.existsSync(path.join(dir, 'kci_lookup.json')), '표시용 서지표는 아직 내보내지 않는다');
});
