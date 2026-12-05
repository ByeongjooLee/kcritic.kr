// 공개 이웃 목록(site/data/recommend/) — 번호와 점수만 싣는지, 번호표가 공개 서지와 맞는지 (2026-12-05)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'site/data/recommend');
const J = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const head = J('site/data/recommend/index.json');
const N = { e: head.e.length, t: head.t.length, k: head.k.length };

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
    assert.deepStrictEqual(Object.keys(f), ['to']);
    rows(f.to, N[s], s);
    f.to[s].forEach((r, n) => { for (let i = 0; i < r.length; i += 2) assert.notStrictEqual(r[i], n, `${s} ${n} 자기 자신`); });
  }
  const shards = fs.readdirSync(path.join(dir, 'k')).sort();
  assert.strictEqual(shards.length, 64);
  shards.forEach((name, sh) => {
    const f = J(`site/data/recommend/k/${name}`);
    assert.deepStrictEqual(Object.keys(f), ['to']);
    const count = Math.ceil((N.k - sh) / 64);
    rows(f.to, count, name);
    f.to.k.forEach((r, row) => { for (let i = 0; i < r.length; i += 2) assert.notStrictEqual(r[i], row * 64 + sh, `${name} 자기 자신`); });
  });
});

test('인용 확인 표시·초록·경로가 들어 있지 않다', () => {
  const files = ['index.json', 'e.json', 't.json', ...fs.readdirSync(path.join(dir, 'k')).map(f => 'k/' + f)];
  for (const f of files) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const bad of ['"cited"', 'abstract', 'onedrive', 'Users', ':\\']) assert.ok(!t.toLowerCase().includes(bad.toLowerCase()), `${f} 에 ${bad}`);
  }
  assert.ok(!fs.existsSync(path.join(dir, 'kci_lookup.json')), '표시용 서지표는 아직 내보내지 않는다');
});
