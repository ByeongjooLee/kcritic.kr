// KCI 질문형 검색 평가 — worker/kci.mjs 를 로컬 벡터로 돌린다 (2026-12-05).
//
//   node recommend/eval_kci_search.mjs --private <추천_시안/private> [--out <폴더>] [--n 600] [--live] [--query-ids <id 목록 json>]
//
// 1) 인용 찾기: 논문 A 의 제목을 질문 삼아(벡터 = 제목만 임베딩한 kci_title) A 가 인용한 KCI 논문을 찾는가.
//    A 자신은 뺀다. 질의를 번갈아 dev/test 로 나눠 낱말 가중치를 dev 에서 고르고 test 로 적는다.
// 2) 자기 찾기: 제목을 질문 삼아 그 논문이 몇 위에 나오는가(전체 경로).
// 3) --live: 표본 질문 20개의 질문 벡터를 운영 /api/find 에서 받아(ns=1, 통계 제외) 눈으로 볼 표를 만든다.
// 벡터·초록은 읽기만 하고 결과에는 공개 서지만 적는다.
import fs from "node:fs";
import path from "node:path";
import { kciSearch } from "../worker/kci.mjs";
import { REPO, loadNpyF16, normalizeRows, localIndex, readJson } from "./kci_local.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PRIV = arg("--private"), OUT = arg("--out"), N = +arg("--n", 600), LIVE = process.argv.includes("--live");
const ONLY_LIVE = process.argv.includes("--only-live");   // 표본 질문 표만 다시 만든다
if (!PRIV) { console.error("--private <벡터 폴더> 가 필요합니다"); process.exit(1); }

const index = localIndex(PRIV);
const T = loadNpyF16(path.join(PRIV, "kci_title.f16.npy")); normalizeRows(T);
const rowOf = new Map(index.ids.map((id, i) => [id, i]));
const pub = JSON.parse(fs.readFileSync(path.join(REPO, "site/data/kci-citations-public.json"), "utf8"));
const vec = r => T.M.subarray(r * T.dim, (r + 1) * T.dim);
let seed = 20261205; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const sample = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const report = { as_of: new Date().toISOString().slice(0, 10), n_docs: index.ids.length };

// ── 1) 인용 찾기 ──
const citing = Object.keys(pub.citing_by_article).filter(id => rowOf.has(id) && pub.citing_by_article[id].filter(c => rowOf.has(c)).length >= 2).sort();
const QIDS = arg("--query-ids");   // 질의로 쓸 논문 id 목록(JSON 배열) — 문서 벡터를 학습시킨 모델을 잴 때 학습에 쓰지 않은 논문만 질의로 삼으려는 것
const allow = QIDS ? new Set(JSON.parse(fs.readFileSync(QIDS, "utf8"))) : null;
const qs = sample(allow ? citing.filter(id => allow.has(id)) : citing, N);
const WS = [0, 0.1, 0.2, 0.3, 0.5, 0.8];
async function runCite(id, lexW, semantic = true) {
  const r = rowOf.get(id), title = pub.articles[id].title;
  const idx = { query: (v, o) => index.query(v, { ...o, exclude: r }) };
  const res = await kciSearch({ q: title, v: semantic ? vec(r) : null, index: semantic ? idx : null, readJson, top: 20, lexW });
  const got = res.rows.map(x => x[0]).filter(x => x !== id), truth = new Set(pub.citing_by_article[id].filter(c => rowOf.has(c)));
  const pos = got.findIndex(x => truth.has(x));
  return { hit10: got.slice(0, 10).some(x => truth.has(x)) ? 1 : 0, rec20: got.filter(x => truth.has(x)).length / truth.size, mrr: pos < 0 ? 0 : 1 / (pos + 1) };
}
const avg = (rows, k) => rows.reduce((s, x) => s + x[k], 0) / (rows.length || 1);
const fmt = rows => ({ n: rows.length, hit10: +avg(rows, "hit10").toFixed(3), recall20: +avg(rows, "rec20").toFixed(3), mrr: +avg(rows, "mrr").toFixed(3) });
report.citation = { queries: qs.length, note: "질문 = 인용하는 논문의 제목, 정답 = 그 논문이 인용한 KCI 논문(자기 제외)", dev: {}, test: {} };
for (const w of ONLY_LIVE ? [] : WS) {
  const all = []; for (const id of qs) all.push(await runCite(id, w));
  report.citation.dev["lexW=" + w] = fmt(all.filter((_, i) => i % 2 === 0));
  report.citation.test["lexW=" + w] = fmt(all.filter((_, i) => i % 2 === 1));
  console.log("인용 찾기 lexW", w, "dev", JSON.stringify(report.citation.dev["lexW=" + w]), "test", JSON.stringify(report.citation.test["lexW=" + w]));
}
if (!ONLY_LIVE) { const all = []; for (const id of qs) all.push(await runCite(id, 0.3, false));
  report.citation.lexical_only = fmt(all); console.log("인용 찾기 낱말만", JSON.stringify(report.citation.lexical_only)); }

// ── 2) 자기 찾기 ──
if (!ONLY_LIVE) { const ids = sample(index.ids, Math.min(1000, N * 2)); let top1 = 0, top10 = 0, top20 = 0;
  for (const id of ids) {
    const res = await kciSearch({ q: pub.articles[id].title, v: vec(rowOf.get(id)), index, readJson, top: 20 });
    const pos = res.rows.findIndex(x => x[0] === id);
    if (pos === 0) top1++; if (pos >= 0 && pos < 10) top10++; if (pos >= 0) top20++;
  }
  report.self = { queries: ids.length, top1: +(top1 / ids.length).toFixed(3), top10: +(top10 / ids.length).toFixed(3), top20: +(top20 / ids.length).toFixed(3) };
  console.log("자기 찾기", JSON.stringify(report.self)); }

// ── 3) 표본 질문 ──
const SAMPLES = ["김기림은 근대 문명을 어떻게 바라보았을까", "김수영 시의 자유와 사랑", "1930년대 모더니즘 소설의 도시 체험", "염상섭 만세전의 식민지 현실",
  "이상 날개의 자의식", "해방기 문학의 좌우 대립", "1970년대 노동소설", "여성 작가의 글쓰기와 젠더", "한강 소설의 폭력과 애도", "분단문학과 전쟁 기억",
  "백석 시의 방언과 고향", "근대 잡지와 독자", "문학과지성과 창작과비평의 비평 논쟁", "김현 비평의 방법", "천정환", "황종연",
  "번역과 근대 문학의 형성", "생태시와 인류세", "SF 소설과 포스트휴먼", "카프 해산 이후 전향소설"];
if (LIVE) {
  const out = [];
  for (const q of SAMPLES) {
    let v = null;
    try { const r = await fetch("https://kcritic.kr/api/find?ns=1&q=" + encodeURIComponent(q), { signal: AbortSignal.timeout(20000) }); v = (await r.json()).v; } catch {}
    console.log("표본", q, v ? "벡터 받음" : "벡터 없음");
    const res = await kciSearch({ q, v, index, readJson, top: 10 });
    out.push({ q, vector: Boolean(v), rows: res.rows });
    await new Promise(r => setTimeout(r, 2500));
  }
  report.samples = out;
  if (OUT) {
    const esc = s => String(s).replace(/\|/g, "\\|");
    let md = "# KCI 질문형 검색 — 표본 질문 20개의 상위 10편\n\n질문 벡터는 운영 `/api/find`(Workers AI bge-m3), 문서 벡터는 로컬 제목+초록 벡터, 순위는 `worker/kci.mjs`. 공개 서지만 적는다.\n「찾은 길」: 뜻 = 벡터 상위 50편 안, 낱말 = 제목·저자 낱말로만 찾음. 맞은 낱말은 제목·저자에 든 질문 낱말.\n";
    for (const s of out) {
      md += `\n## ${s.q}${s.vector ? "" : " (질문 벡터 없음 — 낱말만)"}\n\n| # | 제목 | 저자 | 학술지 | 연도 | 점수 | 찾은 길 | 맞은 낱말 |\n|---|---|---|---|---|---|---|---|\n`;
      s.rows.forEach((r, i) => { md += `| ${i + 1} | ${esc(r[1])} | ${esc(r[2])} | ${esc(r[3])} | ${r[4]} | ${r[5]} | ${r[6] ? "뜻" : "낱말"} | ${esc(r[7].join(", "))} |\n`; });
    }
    fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "표본_질문20_KCI.md"), md, "utf8");
  }
}
if (OUT && !ONLY_LIVE) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "eval_kci_search.json"), JSON.stringify(report, null, 1), "utf8"); }
