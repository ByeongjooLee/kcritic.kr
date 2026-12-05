// KCI 학술지 논문 찾기 (2026-12-05) — /api/find?…&k=1 이 부른다 (worker/index.js).
//
// 뜻:   질문 벡터(bge-m3)로 Vectorize 색인(제목+초록 벡터 42,575편)에서 가까운 50편. 색인에는 벡터와
//       공개 서지(제목·저자·학술지·연도)만 있다 — 초록 글은 어디에도 싣지 않는다.
// 낱말: 공개 서지의 낱말 색인(site/data/kci/lex/, build_kci_search.py)에서 제목·저자에 질문 낱말이 든 논문을
//       후보로 더한다. 저자 이름이나 드문 작품 이름처럼 뜻으로는 못 찾는 질문을 맡는다.
// 점수 = 코사인 + LEX_W × 낱말 일치(0~1). 낱말로만 찾은 논문의 코사인은 뜻 후보의 맨 아래 값으로 친다.
//
// 이 파일은 Cloudflare 에 기대지 않는다(색인·파일 읽기는 밖에서 넣어 준다) — tests/kci-search.test.cjs,
// recommend/dev_server.mjs(로컬 미리보기), recommend/eval_kci_search.mjs(평가)가 같은 코드를 쓴다.
// 낱말 열쇠 규칙은 build_kci_search.py 의 tokens()·keys_of()·fnv() 와 같아야 한다.

export const LEX_SHARDS = 256, BLOCK = 256;
export const SEM_K = 50;          // Vectorize: 메타데이터를 함께 받을 때의 상한
export const LEX_ONLY_MAX = 20;   // 낱말로만 찾은 후보를 몇 편까지 더할지
export const LEX_ONLY_MIN = 0.5;  // 낱말로만 찾은 후보는 질문 낱말 무게의 절반 이상이 맞아야 한다
export const LEX_W = 0.3;         // 낱말 일치 가중치 (recommend/eval_kci_search.mjs 로 고름)

const TOKEN = /[가-힣]+|[a-z0-9]+|[㐀-䶿一-鿿]+/g;
// 조사·어미: 긴 것부터 떼되 2자 이상 남을 때만 (kc-find.js 와 같은 방식)
const PARTS = ["에서의", "에서는", "으로는", "으로서", "이라는", "으로", "에서", "에게", "에는", "라는", "과의", "와의", "이란", "이다", "이며",
  "하는", "하고", "했다", "한다", "이나", "께서", "처럼", "보다", "부터", "까지", "란", "은", "는", "이", "가", "을", "를", "의", "과", "와",
  "도", "로", "에", "만", "들", "나"].sort((a, b) => b.length - a.length);
// 찾아 달라는 말 — 주제가 아니다
const STOP = new Set(["논문", "논문들", "학술지", "학술논문", "연구", "연구들", "글", "찾아", "찾아줘", "찾아주세요", "알려", "알려줘", "알려주세요", "보여줘",
  "있나요", "있을까", "있는", "관한", "대한", "관련", "관련된", "다룬", "어떤", "어떻게", "무엇", "무엇인가", "싶어", "싶다", "통해", "위한", "같은",
  "년대", "년"]);       // 「1970년대」는 숫자 1970 으로 맞춘다 — 「년대」만 맞는 다른 연대의 논문을 올리지 않게

export const norm = s => String(s ?? "").normalize("NFKC").toLowerCase();
export const tokens = s => (norm(s).match(TOKEN) || []).filter(t => t.length >= 2);
export const keysOf = t => /^[a-z0-9]/.test(t) ? [t.slice(0, 16)]
  : Array.from({ length: Math.min(t.length, 4) - 1 }, (_, i) => t.slice(0, i + 2));
export function fnv(s) {             // UTF-16 코드 단위 FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export const shardOf = key => (fnv(key) % LEX_SHARDS).toString(16).padStart(2, "0");
const strip = w => { if (/^[가-힣]/.test(w)) for (const p of PARTS) if (w.endsWith(p) && w.length - p.length >= 2) return w.slice(0, -p.length); return w; };
// 한 글자 낱말에 조사가 붙은 것(「시의」「삶과」)은 열쇠로 쓰지 않는다 — 한 글자는 색인하지 않고, 「시의」만 맞는 논문이 올라오면 안 된다
const ONE = new Set([..."시글책말삶몸길집꿈땅힘극"]);
const oneSyllable = w => /^[가-힣]/.test(w) && ONE.has(w[0]) && PARTS.includes(w.slice(1));

// 질문 → 찾을 낱말(조사 뗀 것, 찾아 달라는 말 뺀 것, 겹침 없이)
export function queryTerms(q) {
  const out = [];
  for (const raw of tokens(q)) {
    if (STOP.has(raw) || oneSyllable(raw)) continue;
    const t = strip(raw);
    if (t.length < 2 || STOP.has(t) || out.includes(t)) continue;
    out.push(t);
  }
  return out.slice(0, 12);
}

// 낱말마다 색인에 있는 가장 긴 열쇠를 고른다. 색인 값: 배열 = 논문 번호들, 숫자 = 편수만(흔한 열쇠), 없음 = 0편
export async function resolveTerms(terms, readJson, total) {
  const need = new Map();
  for (const t of terms) for (const k of keysOf(t)) need.set(k, shardOf(k));
  const shards = new Map(await Promise.all([...new Set(need.values())].map(async s => [s, (await readJson(`lex/${s}.json`)) || {}])));
  const out = [];
  for (const t of terms) {
    const keys = keysOf(t).reverse();              // 긴 것부터
    for (const k of keys) {
      const v = shards.get(need.get(k))[k];
      const df = Array.isArray(v) ? v.length : (typeof v === "number" ? v : 0);
      if (!df) continue;
      const full = /^[a-z0-9]/.test(t) ? 1 : k.length / Math.min(t.length, 4);
      out.push({ t, key: k, df, docs: Array.isArray(v) ? v : null, w: Math.log(1 + total / df) * full });
      break;
    }
  }
  return out;
}

// 서지 한 줄에 질문 낱말이 얼마나 맞는가 (0~1) — 제목·한글로 옮긴 제목·저자의 낱말이 열쇠로 시작하면 맞은 것.
// 띄어 쓰지 않아 낱말 가운데에 든 경우(「아이러니김수영」)는 3자 이상 열쇠만 0.6 으로 친다.
const MID = 0.6;
export function lexMatch(resolved, row) {
  if (!resolved.length) return { score: 0, words: [] };
  const toks = [...new Set([...tokens(row[1]), ...tokens(row[5] || ""), ...tokens(row[2])])];
  let got = 0, all = 0; const words = [];
  for (const r of resolved) {
    all += r.w;
    let hit = 0;
    for (const d of toks) {
      if (d.startsWith(r.key)) { hit = 1; break; }
      if (r.key.length >= 3 && d.includes(r.key)) hit = MID;
    }
    if (hit) { got += r.w * hit; words.push(r.t); }
  }
  return { score: all ? got / all : 0, words };
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Error("timeout")), ms))]);

// q: 질문, v: 질문 벡터(없으면 낱말만), index: Vectorize 바인딩(없으면 낱말만), readJson(path) → site/data/kci/<path> 의 JSON 또는 null
// → { rows: [[id, 제목, 저자, 학술지, 연도, 점수(0~999), 뜻 후보였는가(1/0), [맞은 낱말…]]], sem: 뜻 검색을 했는가, error }
export async function kciSearch({ q, v, index, readJson, top = 20, lexW = LEX_W, total = 42575 }) {
  let error = null;
  const meta = await readJson("index.json").catch(() => null);
  if (meta && meta.count) total = meta.count;
  const terms = queryTerms(q);
  const [semRes, resolved] = await Promise.all([
    (v && index) ? withTimeout(index.query(v, { topK: SEM_K, returnValues: false, returnMetadata: "all" }), 8000)
      .catch(() => { error = "semantic unavailable"; return null; }) : null,
    resolveTerms(terms, readJson, total).catch(() => { error = error || "lexical unavailable"; return []; }),
  ]);
  const cand = new Map();                          // id → { row, cos, sem }
  let floor = 0;
  if (semRes && semRes.matches && semRes.matches.length) {
    floor = Infinity;
    for (const m of semRes.matches) {
      const d = m.metadata || {};
      const row = [m.id, d.t || "", d.a || "", d.j || "", String(d.y || "")]; if (d.h) row.push(d.h);
      cand.set(m.id, { row, cos: m.score, sem: 1 });
      if (m.score < floor) floor = m.score;
    }
    floor -= 0.01;
  }
  // 낱말 후보: 열쇠가 맞은 무게의 합이 큰 순, 같으면 최근 논문(번호가 큰 쪽)부터
  const sum = resolved.reduce((s, r) => s + r.w, 0);
  if (sum) {
    const acc = new Map();
    for (const r of resolved) if (r.docs) for (const n of r.docs) acc.set(n, (acc.get(n) || 0) + r.w);
    const pick = [...acc].filter(([, w]) => w / sum >= LEX_ONLY_MIN).sort((a, b) => b[1] - a[1] || b[0] - a[0]).slice(0, LEX_ONLY_MAX + SEM_K);
    const blocks = new Map(await Promise.all([...new Set(pick.map(([n]) => Math.floor(n / BLOCK)))].slice(0, 40)
      .map(async b => [b, await readJson(`bib/${String(b).padStart(3, "0")}.json`).catch(() => null)])));
    let added = 0;
    for (const [n] of pick) {
      const row = (blocks.get(Math.floor(n / BLOCK)) || [])[n % BLOCK];
      if (!row || cand.has(row[0])) continue;
      cand.set(row[0], { row, cos: floor, sem: 0 });
      if (++added >= LEX_ONLY_MAX) break;
    }
  }
  const scored = [];
  for (const c of cand.values()) {
    const m = lexMatch(resolved, c.row);
    if (!c.sem && m.score < LEX_ONLY_MIN) continue;
    scored.push({ c, m, s: c.cos + lexW * m.score });
  }
  scored.sort((a, b) => b.s - a.s || (a.c.row[0] < b.c.row[0] ? 1 : -1));
  const rows = scored.slice(0, top).map(({ c, m, s }) =>
    [c.row[0], c.row[1], c.row[2], c.row[3], c.row[4], Math.max(0, Math.min(999, Math.round(s * 1000))), c.sem, m.words]);
  return { rows, sem: Boolean(semRes && semRes.matches), error };
}
