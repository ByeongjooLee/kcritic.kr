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
// 벡터 파일은 저장소 밖에서 읽기만 한다.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { kciSearch } from "../worker/kci.mjs";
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
