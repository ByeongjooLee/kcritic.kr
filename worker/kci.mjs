// KCI 학술지 논문 찾기 (2026-12-05) — GET /api/kci 가 부른다 (worker/index.js).
//
// 뜻:   질문 벡터(bge-m3)로 Vectorize 색인(제목+초록 벡터 42,575편)에서 가까운 50편. 색인에는 벡터와
//       공개 서지(제목·저자·학술지·연도)만 있다 — 초록 글은 어디에도 싣지 않는다.
// 낱말: 공개 서지의 낱말 색인(site/data/kci/lex/, build_kci_search.py)에서 제목·저자에 질문 낱말이 든 논문을
//       후보로 더한다. 저자 이름이나 드문 작품 이름처럼 뜻으로는 못 찾는 질문을 맡는다.
//       저자는 이름이 글자까지 같을 때만 맞은 것으로 친다(「김현」이 저자 「김현주」에 맞지 않는다). 그리고 질문의 이름이
//       연구 대상으로 쓰이는 이름이면(제목에 나오는 편수가 그 이름의 저자 논문 편수의 SUBJECT_RATIO 배 이상 —
//       김수영: 제목 390편·저자 22편) 저자 일치는 아예 쓰지 않는다. 같은 이름의 다른 연구자가 쓴 관계없는 논문을 거르려는 것이다.
//       저자 열쇠는 현대문학으로 판정된 논문에만 있다(kci_offfield.json) — 같은 이름의 국어학·고전·한국어교육 연구자가 빠진다.
//       질문이 이름뿐이면(모든 낱말이 「~」 표시가 있는 낱말 — 저자 이름이나 현장비평 인물 이름) 이름이 제목에 그대로 있거나 저자인 논문만 남긴다.
// 점수 = 코사인 + LEX_W × 낱말 일치(0~1). 낱말로만 찾은 논문의 코사인은 뜻 후보의 맨 아래 값으로 친다.
//
// 이 파일은 Cloudflare 에 기대지 않는다(색인·파일 읽기는 밖에서 넣어 준다) — tests/kci-search.test.cjs,
// recommend/dev_server.mjs(로컬 미리보기), recommend/eval_kci_search.mjs(평가)가 같은 코드를 쓴다.
// 낱말 열쇠 규칙은 build_kci_search.py 의 tokens()·keys_of()·fnv() 와 같아야 한다.

export const LEX_SHARDS = 256, BLOCK = 256;
export const SEM_K = 50;          // Vectorize: 메타데이터를 함께 받을 때의 상한
export const LEX_ONLY_MAX = 20;   // 낱말로만 찾은 후보를 몇 편까지 더할지 (top 이 더 크면 top 편까지)
export const TOP_MAX = 100;       // 한 번에 돌려주는 줄 수의 상한 (통합검색의 「더 보기」)
export const LEX_ONLY_MIN = 0.5;  // 낱말로만 찾은 후보는 질문 낱말 무게의 절반 이상이 맞아야 한다
export const LEX_W = 0.3;         // 낱말 일치 가중치 (recommend/eval_kci_search.mjs 로 고름)
export const SUBJECT_RATIO = 3;   // 제목 편수 ≥ 이 값 × 저자 편수 → 연구 대상의 이름으로 보고 저자 일치를 버린다
export const AUTHOR_MARK = "@";   // 색인의 저자 이름 열쇠 = "@" + 이름 (build_kci_search.py 와 같다)
export const NAME_MARK = "~";     // 색인의 「사람 이름으로 쓰이는 낱말」 표시 = "~" + 낱말 (저자 이름 전부 + 현장비평 인물 이름)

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

// 질문 → 찾을 낱말(조사 뗀 것, 찾아 달라는 말 뺀 것, 겹침 없이). raw 는 조사를 떼기 전 낱말(이름이 조사 꼴로 끝날 때 저자 이름으로 써 본다)
export function termsOf(q) {
  const out = [];
  for (const raw of tokens(q)) {
    if (STOP.has(raw) || oneSyllable(raw)) continue;
    const t = strip(raw);
    if (t.length < 2 || STOP.has(t) || out.some(x => x.t === t)) continue;
    out.push({ t, raw });
  }
  return out.slice(0, 12);
}
export const queryTerms = q => termsOf(q).map(x => x.t);

// 낱말마다 ① 제목 열쇠: 색인에 있는 가장 긴 앞머리 ② 저자 열쇠: 이름이 글자까지 같은 저자 — 를 고르고,
// 연구 대상의 이름이면 저자 열쇠를 버린다. 색인 값: 배열 = 논문 번호들, 숫자 = 편수만(흔한 열쇠), 없음 = 0편
// → [{ t, key, df, docs, aname, adf, adocs, w }]  (key 나 aname 가운데 하나는 있다)
//   돌려주는 배열의 names = 질문의 모든 낱말이 사람 이름으로 쓰이는 낱말인가(색인에 없는 이름도 센다) — 「이름뿐인 질문」 판정
export async function resolveTerms(terms, readJson, total) {
  terms = terms.map(x => typeof x === "string" ? { t: x, raw: x } : x);
  const need = new Map();
  const want = k => need.set(k, shardOf(k));
  for (const { t, raw } of terms) { keysOf(t).forEach(want); for (const n of new Set([raw, t])) { want(AUTHOR_MARK + n.slice(0, 16)); want(NAME_MARK + n.slice(0, 16)); } }
  const shards = new Map(await Promise.all([...new Set(need.values())].map(async s => [s, (await readJson(`lex/${s}.json`)) || {}])));
  const look = k => { const v = shards.get(need.get(k))[k]; return Array.isArray(v) ? [v.length, v] : [typeof v === "number" ? v : 0, null]; };
  const out = [];
  let names = terms.length > 0;
  for (const { t, raw } of terms) {
    const latin = /^[a-z0-9]/.test(t), fullLen = latin ? Math.min(t.length, 16) : Math.min(t.length, 4);
    let r = { t, key: null, df: 0, docs: null, aname: null, adf: 0, adocs: null, w: 0, name: false };
    for (const k of keysOf(t).reverse()) {          // 긴 것부터
      const [df, docs] = look(k);
      if (df) { r.key = k; r.df = df; r.docs = docs; break; }
    }
    for (const n of new Set([raw, t])) {
      const [adf, adocs] = look(AUTHOR_MARK + n.slice(0, 16));
      if (adf) { r.aname = n.slice(0, 16); r.adf = adf; r.adocs = adocs && new Set(adocs); break; }
    }
    r.name = [raw, t].some(n => shards.get(need.get(NAME_MARK + n.slice(0, 16)))[NAME_MARK + n.slice(0, 16)] === 1);   // 사람 이름으로 쓰이는 낱말인가
    names = names && r.name;
    const whole = r.key && r.key.length === fullLen;           // 낱말 전체가(4자까지) 제목에 있는가
    if (r.aname) {
      if (whole && r.df >= SUBJECT_RATIO * r.adf) { r.aname = null; r.adf = 0; r.adocs = null; }   // 연구 대상의 이름
      else if (!whole) { r.key = null; r.df = 0; r.docs = null; }                                 // 저자 이름 — 앞머리만 같은 제목 낱말은 버린다
    }
    if (!r.key && !r.aname) continue;
    r.w = Math.log(1 + total / (r.df + r.adf)) * (r.key ? r.key.length / fullLen : 1);
    out.push(r);
  }
  out.names = names;
  return out;
}

// 서지 한 줄에 질문 낱말이 얼마나 맞는가 (0~1).
//   제목(한글로 옮긴 제목 포함)의 낱말이 질문 낱말과 같으면(조사·「론」「적」을 뗀 뒤) 1,
//   질문 낱말로 시작하는 더 긴 낱말이면(「노동」→「노동소설」, 「김현」→「김현구」) COMPOUND,
//   띄어 쓰지 않아 낱말 가운데에 든 경우(「아이러니김수영」, 3자 이상 열쇠만) MID.
//   저자는 이름이 글자까지 같고, 그 논문이 저자 열쇠에 들어 있을 때만(n = 논문 번호) 1.
// exact = 모든 맞은 낱말 가운데 「같음」이나 저자 일치가 하나라도 있는가(이름뿐인 질문을 거를 때 쓴다)
const COMPOUND = 0.7, MID = 0.5;
const stem = d => { const s = strip(d); return /[론적]$/.test(s) && s.length >= 3 ? s.slice(0, -1) : s; };
export function lexMatch(resolved, row, n) {
  if (!resolved.length) return { score: 0, words: [], authors: [], exact: false };
  const toks = [...new Set([...tokens(row[1]), ...tokens(row[5] || "")])], names = new Set(tokens(row[2]));
  let got = 0, all = 0, exact = false; const words = [], authors = [];
  for (const r of resolved) {
    all += r.w;
    let hit = 0;
    if (r.key) for (const d of toks) {
      if (d === r.t || stem(d) === r.t) { hit = 1; break; }
      if (d.startsWith(r.key)) hit = Math.max(hit, COMPOUND);
      else if (r.key.length >= 3 && d.includes(r.key)) hit = Math.max(hit, MID);
    }
    if (hit) words.push(r.t);
    if (r.aname && names.has(r.aname) && (!r.adocs || n === undefined || r.adocs.has(n))) { hit = 1; authors.push(r.aname); }
    if (hit === 1) exact = true;
    got += r.w * hit;
  }
  return { score: all ? got / all : 0, words, authors, exact };
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Error("timeout")), ms))]);

// q: 질문, v: 질문 벡터(없으면 낱말만), index: Vectorize 바인딩(없으면 낱말만), readJson(path) → site/data/kci/<path> 의 JSON 또는 null
// → { rows: [[id, 제목, 저자, 학술지, 연도, 점수(0~999), 뜻 후보였는가(1/0), [제목에 맞은 낱말…], [맞은 저자 이름…]]], sem: 뜻 검색을 했는가,
//     names: 이름뿐인 질문이면 그 이름들, 아니면 [] (통합검색의 다른 칸도 이 판정을 쓴다), more: 돌려준 것 말고 후보가 더 있는가, error }
// top: 돌려줄 줄 수(20~TOP_MAX). 뜻 후보는 색인이 한 번에 SEM_K 편까지만 주므로, top 을 키우면 낱말로 찾은 후보가 그만큼 더 붙는다.
export async function kciSearch({ q, v, index, readJson, top = 20, lexW = LEX_W, total = 42575 }) {
  let error = null;
  top = Math.max(1, Math.min(TOP_MAX, Math.floor(top) || 20));
  const lexMax = Math.max(LEX_ONLY_MAX, top);
  const meta = await readJson("index.json").catch(() => null);
  if (meta && meta.count) total = meta.count; else error = "lexical unavailable";   // 공개 서지 색인을 못 읽었다 — 결과를 캐시하지 않게 알린다
  const terms = termsOf(q);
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
      cand.set(m.id, { row, cos: m.score, sem: 1, n: Number.isInteger(d.n) ? d.n : undefined });
      if (m.score < floor) floor = m.score;
    }
    floor -= 0.01;
  }
  // 낱말 후보: 열쇠가 맞은 무게의 합이 큰 순, 같으면 최근 논문(번호가 큰 쪽)부터
  const sum = resolved.reduce((s, r) => s + r.w, 0);
  if (sum) {
    const acc = new Map();
    for (const r of resolved) for (const n of new Set([...(r.docs || []), ...(r.adocs || [])])) acc.set(n, (acc.get(n) || 0) + r.w);   // 제목·저자 양쪽에 있어도 한 번만
    const pick = [...acc].filter(([, w]) => w / sum >= LEX_ONLY_MIN).sort((a, b) => b[1] - a[1] || b[0] - a[0]).slice(0, lexMax + SEM_K);
    const blocks = new Map(await Promise.all([...new Set(pick.map(([n]) => Math.floor(n / BLOCK)))].slice(0, 40)
      .map(async b => [b, await readJson(`bib/${String(b).padStart(3, "0")}.json`).catch(() => null)])));
    let added = 0;
    for (const [n] of pick) {
      const row = (blocks.get(Math.floor(n / BLOCK)) || [])[n % BLOCK];
      if (!row || cand.has(row[0])) continue;
      cand.set(row[0], { row, cos: floor, sem: 0, n });
      if (++added >= lexMax) break;
    }
  }
  let scored = [];
  for (const c of cand.values()) {
    const m = lexMatch(resolved, c.row, c.n);
    if (!c.sem && m.score < LEX_ONLY_MIN) continue;
    scored.push({ c, m, s: c.cos + lexW * m.score });
  }
  // 이름뿐인 질문: 이름이 제목에 그대로 있거나 저자인 논문만 남긴다(「김현」에 「김현구」, 이름 글자만 비슷한 논문이 끼지 않게).
  // 이름의 「뜻」은 글자 생김새라서 뜻 검색은 비슷한 이름을 끌어올 뿐이다 — 맞은 논문이 한 편도 없으면 없다고 답한다(2026-12-06).
  const names = resolved.names ? [...new Set(terms.map(x => x.t))] : [];
  if (names.length) scored = scored.filter(x => x.m.exact);
  scored.sort((a, b) => b.s - a.s || (a.c.row[0] < b.c.row[0] ? 1 : -1));
  const rows = scored.slice(0, top).map(({ c, m, s }) =>
    [c.row[0], c.row[1], c.row[2], c.row[3], c.row[4], Math.max(0, Math.min(999, Math.round(s * 1000))), c.sem, m.words, m.authors]);
  return { rows, sem: Boolean(semRes && semRes.matches), names, more: scored.length > rows.length, error };
}
