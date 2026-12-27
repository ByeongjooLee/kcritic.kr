// 통합검색 로컬 미리보기 서버 (2026-12-05) — 배포하지 않는다.
//
//   node recommend/dev_server.mjs --private <추천_시안/private> [--port 8774] [--theses <학술연구 Worker 폴더>]
//
// · 정적 파일은 이 체크아웃에서 그대로 내보낸다.
// · GET /api/find  운영 /api/find 로 넘긴다(ns=1 — 통계 제외).
// · GET /api/kci   질문 벡터만 운영 /api/find 에서 받아 worker/kci.mjs 를 로컬 벡터(Vectorize 대역, kci_local.mjs)로 돌린다
//                  → 화면이 받는 응답의 꼴과 KCI 순위가 배포 뒤와 같다.
// · POST /theses/api/search  운영 학술연구 검색으로 넘긴다. --theses 를 주면 그 폴더(저장소 밖, 배포 전 Worker 소스)의 검색 엔진을 로컬에서 돌린다
//                  (질문 벡터만 운영 /api/find 에서 받고, 문단 색인은 묻지 않는다 — 이름뿐인 질문 같은 규칙을 배포 전에 화면으로 확인하려는 것).
// · /api/ai (AI 기반 검색)  기본은 「키 없음」으로 답한다(스위치가 안 보인다). --ai mock 이면 worker/ai.mjs 를 모의 응답으로 돌린다(Claude 를 부르지 않는다 —
//                  화면의 흐름·상한·캐시를 보려는 것). --ai live 는 환경변수 ANTHROPIC_API_KEY 로 실제 Claude 를 부른다(비용이 든다; 연구자가 직접 켤 때만).
//                  --ai-tokens N 으로 하루 토큰 상한을 바꿔 상한에 닿았을 때의 화면을 볼 수 있다.
//                  --turnstile test 는 사람 확인을 Cloudflare 가 공개한 시험용 키(언제나 통과)로 켠다 — 실제 위젯·비밀값은 쓰지 않는다.
// 벡터 파일은 저장소 밖에서 읽기만 한다.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { kciSearch } from "../worker/kci.mjs";
import { handleAi, aiStatus, selectProvider, COLS } from "../worker/ai.mjs";
import { passIssue, passOk, SITEVERIFY } from "../worker/human.mjs";
import { pathToFileURL } from "node:url";
import { REPO, localIndex, readJson } from "./kci_local.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PORT = +arg("--port", 8774), PRIV = arg("--private");
const LIVE = "https://kcritic.kr";
const index = PRIV ? localIndex(PRIV) : null;
if (!index) console.log("--private 가 없어 KCI 는 낱말 일치로만 찾습니다");
const liveVector = async q => { const r = await fetch(`${LIVE}/api/find?ns=1&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(20000) }); const j = r.ok ? await r.json() : {}; return Array.isArray(j.v) ? j.v : null; };
const THESES = arg("--theses");
let thesisSearch = null;
if (THESES) {
  const { createIndexedSearch } = await import(pathToFileURL(path.join(THESES, "indexed-search.mjs")).href);
  const J = n => JSON.parse(fs.readFileSync(path.join(THESES, "private", n), "utf8"));
  const b = fs.readFileSync(path.join(THESES, "private", "sentence-vectors.bin"));
  thesisSearch = createIndexedSearch(J("index.json"), J("sentence-metadata.json"), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), liveVector, async () => [], J("person-presence.json"));
  console.log("학술연구 검색은 로컬 엔진:", THESES);
}
// AI 기반 검색: 세는 값·캐시는 메모리에(Worker 에서는 D1·Cache API)
const AI = arg("--ai", ""), aiUsed = { tok: 0, q: 0, call: 0 }, aiCache = new Map();
const mockCall = async ({ user, system }) => {          // Claude 를 부르지 않는 모의 응답: 해석은 질문 앞 두 낱말, 재순위는 후보 앞 다섯 편을 거꾸로
  if (system.includes("질의 해석기")) return { tokens: 700, data: { topic: `「${user}」에 관한 글·논문(모의 해석)`, queries: [user.split(/\s+/).slice(0, 2).join(" ")], persons: [], concepts: [], years: null } };
  const data = { intro: "모의 응답입니다 — 실제 Claude 를 부르지 않았습니다.", answer: "모의 답변입니다. 이 질문은 현장비평에서 먼저 다뤄졌고 [비평 1], 박사논문에서는 주제별로 나뉘어 연구되었습니다 [박사 1][박사 2]. 학술지 논문은 최근의 관점을 보여 줍니다 [학술지 2]. 없는 번호는 지워집니다 [학술지 99]." };
  for (const [k, label] of COLS) { const sec = (user.split(`[${label}]`)[1] || "").split("\n[")[0], n = (sec.match(/^\d+\. /gm) || []).length;
    data[k] = Array.from({ length: Math.min(5, n) }, (_, i) => ({ n: Math.min(5, n) - i, why: "모의 이유: 서지가 질문과 맞닿아 있습니다" })); }
  return { tokens: 9000, data };
};
const selected = selectProvider(process.env);
let openaiReserved = 0;
const openaiPreviewBudget = {
  status: async () => ({ capped: openaiReserved >= 100000 }),
  reserve: async n => { if (openaiReserved + n > 100000) return false; openaiReserved += n; return true; },
};
const aiDeps = () => ({
  ...selected, budget: selected.provider === "openai" ? openaiPreviewBudget : undefined, apiKey: AI === "mock" ? "mock" : AI === "live" ? selected.apiKey : undefined,
  counters: { get: async () => ({ ...aiUsed }), add: async o => { for (const k in o) aiUsed[k] += o[k] || 0; } },
  cache: { get: async k => aiCache.get(k) || null, put: async (k, v) => { aiCache.set(k, v); } },
  limited: () => false, limits: { tokens: +arg("--ai-tokens", 0), questions: 0 }, call: AI === "live" ? selected.call : mockCall,
});
// 사람 확인 미리보기: Cloudflare 문서의 시험용 사이트 키·비밀값(언제나 통과). 시험용 응답은 action·hostname 이 실제와 달라 성공 여부만 본다(미리보기 전용).
const TS = arg("--turnstile", "") === "test" ? { sitekey: "1x00000000000000000000AA", secret: "1x0000000000000000000000000000000AA" } : null;
if (AI) console.log("AI 기반 검색:", AI === "mock" ? "모의 응답(Claude 를 부르지 않음)" : "실제 AI 모델 호출(서버 환경변수)");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".bin": "application/octet-stream", ".ttl": "text/turtle; charset=utf-8" };
const send = (res, status, body, type = "application/json; charset=utf-8") => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname === "/api/find" || url.pathname === "/api/kci") {
      const q = (url.searchParams.get("q") || "").trim().slice(0, 200);
      if (!q) return send(res, 400, JSON.stringify({ error: "질문은 1~200자" }));
      let out = { v: null, body: {}, error: "검색 서버 응답 없음" };
      try {
        const r = await fetch(`${LIVE}/api/find?ns=1&q=${encodeURIComponent(q)}&w=${encodeURIComponent(url.searchParams.get("w") || "")}`, { signal: AbortSignal.timeout(20000) });
        if (r.ok) { const j = await r.json(); out = { v: j.v, body: j.body || {}, error: j.error || null }; }
      } catch {}
      if (url.pathname === "/api/kci") out = await kciSearch({ q, v: out.v, index, readJson, top: url.searchParams.get("n") === "100" ? 100 : 20 });
      return send(res, 200, JSON.stringify(out));
    }
    if (url.pathname === "/theses/api/search" && req.method === "POST") {
      const chunks = []; for await (const c of req) chunks.push(c);
      if (thesisSearch) { const b = JSON.parse(Buffer.concat(chunks).toString("utf8")); return send(res, 200, JSON.stringify(await thesisSearch(b.query, b.options))); }
      const r = await fetch(`${LIVE}/theses/api/search`, { method: "POST", headers: { "content-type": "application/json" }, body: Buffer.concat(chunks), signal: AbortSignal.timeout(45000) });
      return send(res, r.status, await r.text());
    }
    if (url.pathname === "/api/ai") {
      if (req.method === "GET") { const st = await aiStatus(aiDeps()); return send(res, 200, JSON.stringify(st.on && TS ? { ...st, ts: TS.sitekey } : st)); }
      const chunks = []; for await (const c of req) chunks.push(c);
      let body = null; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch {}
      if (TS) {
        if (body && body.op === "verify") {
          const r = await fetch(SITEVERIFY, { method: "POST", body: new URLSearchParams({ secret: TS.secret, response: String(body.token || "") }) }).then(x => x.json()).catch(() => ({}));
          return send(res, r.success === true ? 200 : 403, JSON.stringify(r.success === true ? { ok: true, ...(await passIssue(TS.secret, "local")) } : { ok: false, why: "human" }));
        }
        if (!(await passOk(TS.secret, body && body.pass, "local"))) return send(res, 200, JSON.stringify({ ai: false, why: "human" }));
      } else if (body && body.op === "verify") return send(res, 200, JSON.stringify({ ok: true, pass: "", exp: 0 }));
      return send(res, 200, JSON.stringify(await handleAi(body, "local", aiDeps())));
    }
    if (url.pathname.startsWith("/api/")) return send(res, 204, "");
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    let file = path.join(REPO, rel);
    if (!file.startsWith(REPO)) return send(res, 403, "forbidden", "text/plain");
    if (!fs.existsSync(file) && fs.existsSync(file + ".html")) file += ".html";
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "not found", "text/plain");
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  } catch (e) { send(res, 500, JSON.stringify({ error: String(e) })); }
}).listen(PORT, "127.0.0.1", () => console.log(`통합검색 미리보기 http://127.0.0.1:${PORT}/search.html`));
