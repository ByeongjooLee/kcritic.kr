// kcritic Worker — 정적 사이트는 assets 가 그대로 내보내고, /api/* 만 이 코드가 받는다 (wrangler.jsonc run_worker_first).
//
// GET /api/find?q=질문&w=낱말,낱말
//   → { v: [1024 실수] (bge-m3 질문 벡터, 정규화), body: { 낱말: [글 번호…] } }
//   글 찾기 점수 계산은 브라우저(kc-find.js)가 공개 벡터(site/data/find/)로 한다. 여기서는
//   ① 질문 임베딩(Workers AI)과 ② 본문 희귀어 역색인 조회만 한다. 역색인은 원문에서 만든 것이라
//   공개 파일로 두지 않고 이 Worker 번들 안에만 둔다(worker/private/, git·자산 제외).
//   응답에는 질문에 들어 있던 낱말과 글 번호만 담긴다 — 원문 문장은 없다.
//
// GET /api/kci?q=질문   (통합검색의 학술지 논문 칸, 2026-12-05)
//   → { rows: [[KCI id, 제목, 저자, 학술지, 연도, 점수, 뜻 후보였는가, [맞은 낱말]]…], sem, error }
//   질문 벡터로 KCI 색인(Vectorize, 바인딩 KCI_INDEX — 제목+초록 벡터 42,575편과 공개 서지)을 묻고, 공개 서지의
//   낱말 색인(site/data/kci/)으로 제목·저자 일치를 섞는다(worker/kci.mjs). 응답에는 공개 서지와 점수만 담긴다 — 초록은 어디에도 없다.
//   방문 통계는 여기서 세지 않는다(통합검색은 같은 질문으로 /api/find 도 부르고, 거기서 센다).
//
// POST /api/hit   방문 통계 알림(kc-stat.js 가 sendBeacon 으로 보냄) → D1 tally 표의 날짜·누구·항목별 건수 +1
// 화면(HTML) 요청   봇·크롤러는 화면 스크립트를 돌리지 않는 일이 많아, Worker 가 화면 요청을 먼저 받아 User-Agent 로 센다
//   (wrangler.jsonc run_worker_first 의 화면 경로들). 사람의 화면 요청은 세지 않고 그대로 넘긴다(사람은 /api/hit 로 센다).
// GET  /api/admin  관리자 통계 화면(공개 화면에서 링크하지 않음, 검색엔진 색인 금지). 토큰으로 들어가면 이 브라우저에
//   관리자 쿠키(HttpOnly)가 붙고, 그 뒤로 이 브라우저의 방문은 '나'로 따로 센다.
// GET  /api/stats  통계 숫자 — 관리자 쿠키 또는 Authorization: Bearer <STATS_TOKEN> 이 맞을 때만.
//   관리자 컴퓨터의 HTML 파일(저장소 밖)에서도 부를 수 있게 CORS 허용(토큰이 있어야 답하므로 출처는 묻지 않는다)
// 누구 구분: me = 관리자 쿠키 또는 ?nostat=1 로 표시한 브라우저(kc-stat.js) · bot = User-Agent · user = 나머지. IP 로 추측하지 않는다.
//   IP·방문자 식별자는 저장하지 않는다. IP 는 아래 분당 요청 상한을 셀 때 메모리에서만 잠깐 쓴다.
import ADMIN_HTML from "./admin.html";
import SHARDS from "./private/shards.js";
import { kciSearch } from "./kci.mjs";
import { handleAi, aiStatus, selectProvider, OPENAI_DAILY_TOKENS, OPENAI_DAILY_QUESTIONS, OPENAI_LIFETIME_TOKENS, IP_PER_MIN, MAX_BODY } from "./ai.mjs";
import { siteverify, passIssue, passOk } from "./human.mjs";

const MODEL = "@cf/baai/bge-m3";
const MAX_Q = 200, MAX_WORDS = 40, MAX_W_LEN = 30;
const RATE = 30;                       // 같은 IP 분당 요청 (Worker 인스턴스별, 느슨한 상한)
const hits = new Map();

function fnv(s) {                      // find/build_find.py 의 fnv() 와 같아야 한다 (UTF-16 코드 단위)
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
function lookup(word) {
  const shard = SHARDS[fnv(word) % SHARDS.length];
  const key = "\n" + word + "\t";
  const at = shard.indexOf(key);
  if (at < 0) return null;
  const end = shard.indexOf("\n", at + key.length);
  return shard.slice(at + key.length, end < 0 ? undefined : end).split(",").map(Number);
}
function limited(ip) {
  const now = Date.now(), win = 60000;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > RATE;
}
// ── 방문 통계 ──
const DAY = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);   // 한국 날짜
// 봇 이름표: [User-Agent 패턴, 이름, 갈래]. 위에서부터 맞춰 본다. 사람 브라우저의 앱 표시(KAKAOTALK, NAVER(inapp))는 봇이 아니다.
const BOTS = [
  [/googlebot|google-inspectiontool|googleother|adsbot-google|mediapartners-google|storebot-google|google-extended|feedfetcher-google|apis-google/i, "Googlebot", "검색엔진"],
  [/bingbot|bingpreview|msnbot|adidxbot/i, "Bingbot", "검색엔진"],
  [/\byeti\b/i, "네이버 Yeti", "검색엔진"],
  [/daumoa|daum-?bot/i, "다음 Daumoa", "검색엔진"],
  [/applebot/i, "Applebot", "검색엔진"],
  [/duckduckbot|duckassistbot/i, "DuckDuckBot", "검색엔진"],
  [/baiduspider/i, "Baidu", "검색엔진"],
  [/yandex/i, "Yandex", "검색엔진"],
  [/seznambot|sogou|360spider|qwantbot|mojeekbot|coccocbot|petalbot/i, "기타 검색엔진", "검색엔진"],
  [/gptbot|chatgpt-user|oai-searchbot/i, "OpenAI", "AI"],
  [/claudebot|claude-user|claude-searchbot|anthropic-ai/i, "Anthropic", "AI"],
  [/perplexitybot|perplexity-user/i, "Perplexity", "AI"],
  [/bytespider/i, "ByteDance", "AI"],
  [/ccbot/i, "Common Crawl", "AI"],
  [/amazonbot/i, "Amazonbot", "AI"],
  [/meta-externalagent|meta-externalfetcher|facebookbot/i, "Meta AI", "AI"],
  [/elevenlabs/i, "ElevenLabs", "AI"],
  [/deepseekbot/i, "DeepSeek", "AI"],
  [/cohere-ai|diffbot|youbot|ai2bot|timpibot|imagesiftbot|omgili|keenablebot|shapbot|mistralai|novellum/i, "기타 AI 수집기", "AI"],
  [/facebookexternalhit|twitterbot|kakaotalk-scrap|slackbot|discordbot|telegrambot|linkedinbot|whatsapp|pinterest|line-poker|skypeuripreview|embedly|prefetch proxy/i, "링크 미리보기·미리 받기", "미리보기"],
  [/ahrefsbot|semrushbot|mj12bot|dotbot|dataforseobot|blexbot|serpstatbot|barkrowler|seokicks|zoominfobot/i, "SEO 수집기", "SEO 도구"],
  [/uptimerobot|pingdom|statuscake|site24x7|monitor|lighthouse|pagespeed|gtmetrix|paloaltonetworks|censys|expanse|zgrab|masscan|nmap|internet-measurement/i, "점검·보안 스캐너", "점검"],
  [/headless|phantomjs|puppeteer|playwright|selenium|python|curl|wget|go-http-client|okhttp|axios|node-fetch|undici|java\/|libwww|httpclient|scrapy|ruby|php\/|^node$/i, "스크립트·자동화 도구", "자동화"],
  [/bot\b|bot\/|crawl|spider|slurp|scraper|fetcher|preview/i, "기타 봇", "기타"],
];
function botOf(ua) {
  if (!ua) return ["User-Agent 없음", "자동화"];
  for (const [re, name, cat] of BOTS) if (re.test(ua)) return [name, cat];
  if (!/mozilla|opera/i.test(ua)) return ["기타 봇", "기타"];   // 브라우저라면 거의 모두 Mozilla/… 로 시작한다
  return null;
}
// 들어온 곳 → 검색엔진·AI 유입 이름(나머지는 ref 로만 센다)
const ENGINES = [
  [/^scholar\.google\./, "검색엔진", "Google 학술검색"], [/^gemini\.google\.com$/, "AI", "Gemini"],
  [/^(google\.[a-z.]+|com\.google\.android\.googlequicksearchbox)$/, "검색엔진", "Google"],
  [/(^|\.)search\.naver\.com$/, "검색엔진", "네이버"], [/(^|\.)search\.daum\.net$/, "검색엔진", "다음"],
  [/(^|\.)bing\.com$/, "검색엔진", "Bing"], [/(^|\.)duckduckgo\.com$/, "검색엔진", "DuckDuckGo"],
  [/(^|\.)search\.yahoo\.|^yahoo\./, "검색엔진", "Yahoo"], [/(^|\.)baidu\.com$/, "검색엔진", "Baidu"],
  [/(^|\.)yandex\./, "검색엔진", "Yandex"], [/(^|\.)ecosia\.org$/, "검색엔진", "Ecosia"],
  [/(^|\.)search\.nate\.com$/, "검색엔진", "네이트"], [/(^|\.)search\.zum\.com$/, "검색엔진", "ZUM"],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, "AI", "ChatGPT"], [/(^|\.)perplexity\.ai$/, "AI", "Perplexity"],
  [/^claude\.ai$/, "AI", "Claude"], [/^copilot\.microsoft\.com$/, "AI", "Copilot"],
];
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const VIEW_KEY = /^(\/[\w\-./%가-힣]{0,120}|entity:[a-z]{2,12}:[^\s]{1,100}|explore:[a-z]{1,20})$/;
const HOST = /^[a-z0-9.-]{3,80}$/;
function viewKey(url) {                 // kc-stat.js 의 화면 이름과 같은 규칙
  const q = url.searchParams;
  let k = url.pathname.replace(/\.html$/, "").replace(/\/index$/, "/") || "/";
  if (k === "/entity" && q.get("t") && q.get("id")) k = `entity:${q.get("t")}:${q.get("id")}`;
  else if (k === "/explore") k = `explore:${q.get("p") || "essays"}`;
  k = clean(k, 160);
  return VIEW_KEY.test(k) ? k : null;
}
function bump(env, ctx, who, rows) {      // rows: [[kind, k], …] — 오늘 날짜의 건수를 1씩 올린다
  if (!env.DB || !rows.length) return;
  const d = DAY(), st = env.DB.prepare("INSERT INTO tally (day, who, kind, k, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT (day, who, kind, k) DO UPDATE SET n = n + 1");
  ctx.waitUntil(env.DB.batch(rows.map(([kind, k]) => st.bind(d, who, kind, k))).catch(e => console.log("stats write failed", String(e))));
}
// 관리자 쿠키 — 값은 토큰 자체가 아니라 토큰에서 만든 해시(토큰을 바꾸면 예전 쿠키는 저절로 무효)
const COOKIE = "kc_admin";
let adminHash = null, adminHashOf = null;
async function adminValue(env) {
  if (!env.STATS_TOKEN) return null;
  if (adminHashOf !== env.STATS_TOKEN) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("kcritic-admin:" + env.STATS_TOKEN));
    adminHash = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); adminHashOf = env.STATS_TOKEN;
  }
  return adminHash;
}
async function isAdmin(request, env) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)kc_admin=([0-9a-f]{64})/);
  return !!m && sameToken(m[1], await adminValue(env));
}
async function handleHit(request, env, ctx) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (botOf(request.headers.get("user-agent") || "")) return new Response(null, { status: 204 });   // 봇은 화면 요청에서 이미 셌다
  if (limited(request.headers.get("cf-connecting-ip") || "?")) return new Response(null, { status: 204 });
  let b;
  try { const t = await request.text(); if (t.length > 2000) throw 0; b = JSON.parse(t); } catch { return new Response(null, { status: 400 }); }
  const who = b.a || await isAdmin(request, env) ? "me" : "user";
  const rows = [];
  if (b.t === "view") {
    const k = clean(b.k, 160);
    if (!VIEW_KEY.test(k)) return new Response(null, { status: 400 });
    rows.push(["view", k]);
    if (b.v) {                            // 이 탭에서 처음 연 화면 = 새 방문
      rows.push(["visit", ""], ["device", b.m ? "휴대폰" : "PC"], ["country", clean(request.cf?.country || "?", 4)]);
      const r = clean(b.r, 80).toLowerCase().replace(/^www\./, "");
      if (r && HOST.test(r) && !r.endsWith("kcritic.kr")) {
        rows.push(["ref", r]);
        const e = ENGINES.find(([re]) => re.test(r));
        rows.push(["engine", e ? `${e[1]}:${e[2]}` : "기타:다른 사이트"]);
      } else rows.push(["engine", "기타:직접 입력·북마크·알 수 없음"]);
    }
  } else if (b.t === "search") {
    const k = clean(b.k, 60);
    if (!k) return new Response(null, { status: 400 });
    rows.push(["search", k]);
  } else return new Response(null, { status: 400 });
  bump(env, ctx, who, rows);
  return new Response(null, { status: 204 });
}
function countPage(request, env, ctx, url) {   // 화면 요청: 봇만 센다
  if (request.method !== "GET" && request.method !== "HEAD") return;
  const bot = botOf(request.headers.get("user-agent") || "");
  if (!bot) return;
  const k = url.pathname === "/robots.txt" ? "/robots.txt" : viewKey(url);
  bump(env, ctx, "bot", [["agent", `${bot[1]}:${bot[0]}`], ...(k ? [["view", k]] : [])]);
}
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization", "access-control-allow-methods": "GET, OPTIONS", "access-control-max-age": "86400" };
async function pageNames(env, origin, keys) {   // 통계 키 → 사람이 읽는 이름(인물 이름·글 제목)
  if (!keys.some(k => /^entity:(person|essay):|^\/site\//.test(k))) return {};
  const get = async p => { try { const r = await env.ASSETS.fetch(new Request(origin + p)); return r.ok ? await r.json() : []; } catch { return []; } };
  const [people, essays] = await Promise.all([get("/site/data/v2/people.json"), get("/site/data/v2/essays.json")]);
  const P = new Map(people.map(x => [x.id, x.name])), E = new Map(essays.map(x => [x.id, x.title]));
  const out = {};
  for (const k of keys) {
    let m = k.match(/^entity:(person|essay):(.+)$/);
    if (m) { let id = m[2]; try { id = decodeURIComponent(id); } catch {} const v = m[1] === "person" ? P.get(id) : E.get(id); if (v) out[k] = v; continue; }
    m = k.match(/^\/site\/(critics|writers|thinkers|essays)\/(.+)$/);
    if (m) { let id = m[2]; try { id = decodeURIComponent(id); } catch {} const v = P.get(id) || E.get(id); if (v) out[k] = v; }
  }
  return out;
}
function sameToken(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
async function handleStats(request, env, ctx, url) {
  const tok = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const viaCookie = await isAdmin(request, env);
  if (!viaCookie && !sameToken(tok, env.STATS_TOKEN)) return json({ error: "관리자 토큰이 맞지 않습니다" }, 401, CORS);
  if (!env.DB) return json({ error: "통계 저장소(D1)가 연결되어 있지 않습니다" }, 500, CORS);
  const days = Math.max(1, Math.min(400, parseInt(url.searchParams.get("days") || "30", 10) || 30));
  const since = DAY(Date.now() - (days - 1) * 86400e3);
  let daily, tops;
  try {
    [daily, tops] = await Promise.all([
      env.DB.prepare("SELECT day, who, kind, SUM(n) AS n FROM tally WHERE day >= ?1 AND kind IN ('view','visit','agent') GROUP BY day, who, kind ORDER BY day").bind(since).all(),
      env.DB.prepare("SELECT who, kind, k, SUM(n) AS n FROM tally WHERE day >= ?1 AND kind NOT IN ('visit','aiu') GROUP BY who, kind, k ORDER BY n DESC").bind(since).all(),
    ]);
  } catch (e) {
    return json({ error: "통계 표(tally)를 읽지 못했습니다 — worker/stats.sql 을 D1 에 한 번 실행했는지 확인해 주세요", detail: String(e).slice(0, 200) }, 500, CORS);
  }
  const top = {};                         // top[who][kind] = [[k, n], …] (종류마다 많은 순 200개)
  for (const r of tops.results) { const w = (top[r.who] ||= {}); (w[r.kind] ||= []).length < 200 && w[r.kind].push([r.k, r.n]); }
  ctx.waitUntil(env.DB.prepare("DELETE FROM tally WHERE day < ?1").bind(DAY(Date.now() - 430 * 86400e3)).run().catch(() => {}));   // 14개월 넘은 기록은 지운다
  const keys = new Set(); for (const w of Object.values(top)) for (const [k] of w.view || []) keys.add(k);
  const names = await pageNames(env, url.origin, [...keys]);
  return json({ since, today: DAY(), days, me: viaCookie, daily: daily.results, top, names }, 200, CORS);
}
// 관리자 화면 — 껍데기 HTML 만 내보내고(숫자 없음), 숫자는 화면이 /api/stats 로 읽는다
const ADMIN_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer", "x-frame-options": "DENY" };
async function handleAdmin(request, env, url) {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  if (url.pathname === "/api/admin/login" && request.method === "POST") {
    if (limited(request.headers.get("cf-connecting-ip") || "?")) return new Response("잠시 후 다시 시도해 주세요", { status: 429 });
    let tok = "";
    try { tok = String((await request.formData()).get("token") || "").trim(); } catch {}
    if (!sameToken(tok, env.STATS_TOKEN)) return new Response(null, { status: 303, headers: { location: "/api/admin?e=1", "cache-control": "no-store" } });
    return new Response(null, { status: 303, headers: { location: "/api/admin", "cache-control": "no-store",
      "set-cookie": `${COOKIE}=${await adminValue(env)}; Path=/api; Max-Age=34560000; HttpOnly; SameSite=Strict${secure}` } });
  }
  if (url.pathname === "/api/admin/logout" && request.method === "POST")
    return new Response(null, { status: 303, headers: { location: "/api/admin", "cache-control": "no-store", "set-cookie": `${COOKIE}=; Path=/api; Max-Age=0; HttpOnly; SameSite=Strict${secure}` } });
  if (url.pathname === "/api/admin" && (request.method === "GET" || request.method === "HEAD")) return new Response(ADMIN_HTML, { headers: ADMIN_HEADERS });
  return new Response("not found", { status: 404 });
}

// KCI 공개 서지·낱말 색인(site/data/kci/)을 정적 자산에서 읽는다. 바뀌지 않는 공개 파일이라 인스턴스 메모리에 잠깐 둔다.
const kciFiles = new Map();
const KCI_CACHE = 4;   // 결과 캐시의 판 번호 — 색인(Vectorize)이나 site/data/kci 를 다시 만들면 올린다
function kciReader(env, origin) {
  return path => {
    if (!/^(index|lex\/[0-9a-f]{2}|bib\/\d{3})\.json$/.test(path)) return Promise.resolve(null);
    if (!kciFiles.has(path)) {
      if (kciFiles.size > 300) kciFiles.clear();
      // 못 읽은 것은 기억해 두지 않는다(다음 요청이 다시 읽는다)
      const drop = why => { kciFiles.delete(path); console.warn("kci file", path, why); return null; };
      kciFiles.set(path, env.ASSETS.fetch(new Request(`${origin}/site/data/kci/${path}`))
        .then(r => r.ok ? r.json() : drop(r.status)).catch(e => drop(String(e && e.message || e))));
    }
    return kciFiles.get(path);
  };
}

// 질문 → bge-m3 벡터(길이 1, 소수 5자리). 실패하면 null
async function embed(env, q) {
  try {
    const r = await env.AI.run(MODEL, { text: [q] });
    const x = r && r.data && r.data[0];
    if (!x) return null;
    let s = 0; for (const a of x) s += a * a; s = Math.sqrt(s) || 1;
    return x.map(a => Math.round(a / s * 1e5) / 1e5);
  } catch (e) { return null; }
}
async function handleKci(request, env, ctx, url) {
  if (request.method !== "GET") return json({ error: "GET only" }, 405);
  const q = (url.searchParams.get("q") || "").trim();
  if (!q || q.length > MAX_Q) return json({ error: `질문은 1~${MAX_Q}자` }, 400);
  if (limited(request.headers.get("cf-connecting-ip") || "?")) return json({ error: "잠시 후 다시 시도해 주세요" }, 429, { "retry-after": "30" });
  const top = url.searchParams.get("n") === "100" ? 100 : 20;   // 통합검색의 「더 보기」 — 두 가지만 받는다(캐시가 갈리지 않게)
  const cacheKey = new Request(`https://kcritic.kr/api/kci?c=${KCI_CACHE}&n=${top}&q=${encodeURIComponent(q)}`);
  const hit = await caches.default.match(cacheKey);
  if (hit) return hit;
  const v = await embed(env, q);
  let out;                                               // 색인이 없거나 장애여도 공개 서지의 낱말 일치로는 찾는다
  try { out = await kciSearch({ q, v, index: env.KCI_INDEX || null, readJson: kciReader(env, url.origin), top }); }
  catch (e) { out = { rows: [], sem: false, names: [], more: false, error: "kci unavailable" }; }
  // 브라우저에는 5분만 두게 한다(배포로 응답 꼴이 바뀌어도 옛 응답을 하루씩 다시 쓰지 않게). 서버 쪽 결과 캐시는 하루(s-maxage).
  const res = json(out, 200, { "cache-control": "public, max-age=300, s-maxage=86400" });
  if (out.sem && !out.error) ctx.waitUntil(caches.default.put(cacheKey, res.clone()));
  return res;
}

const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });

// ── AI 기반 검색 (/api/ai, 2026-12-12) — 통합검색의 스위치가 켜져 있을 때만 화면이 부른다. 규칙은 worker/ai.mjs 머리말.
// GET  → { on, why }  지금 쓸 수 있는가(키가 있고 하루 상한 아래인가) — 화면이 스위치를 보일지 정한다
// POST → { op: "parse" | "rerank", q, … } → { ai: true, … } 또는 { ai: false, why }
// 키는 선택된 제공자의 Worker 비밀값 OPENAI_API_KEY 또는 ANTHROPIC_API_KEY 로만 읽는다(코드·설정 파일·로그에 적지 않는다). 상한은 변수 AI_DAILY_TOKENS · AI_DAILY_QUESTIONS.
// 세는 값은 D1 tally 표의 who='ai' 줄(k = tok 토큰 · q 질문 · call 호출)에 날짜별 숫자로만 둔다 — IP·질문 글은 저장하지 않는다.
const AI_CACHE = 3;                    // 결과 캐시의 판 번호 — 프롬프트나 응답 꼴을 바꾸면 올린다
const aiHits = new Map();
// 제공자가 키를 받지 않으면(401·403) 10분 동안 키가 없는 것처럼 군다 — 스위치가 숨고, 부르지도 세지도 않는다.
// 인스턴스가 여럿이라 메모리만으로는 모자라(2026-12-12 라이브에서 확인) 표시를 Cache API 에도 둔다. 표시의 주소에는 Worker 버전 번호를 넣는다 —
// 비밀값을 다시 넣으면 새 버전이 되므로 바로 풀린다. 키에서 만든 값은 어디에도 쓰지 않는다.
const AI_AUTH_HOLD = 600000;
const aiAuthFailed = new Map();
const aiAuthFlag = env => new Request(`https://kcritic.kr/api/ai-cache/auth/${selectProvider(env).provider}/${String(env.CF_VERSION && env.CF_VERSION.id || "v").replace(/[^0-9a-zA-Z-]/g, "")}`);
// Provider/version scoped holding period. Do not inspect or log key contents.
async function aiKeyRejected(env) {
  const flag = aiAuthFlag(env), id = flag.url;
  if (Date.now() - (aiAuthFailed.get(id) || 0) < AI_AUTH_HOLD) return true;
  try { if (await caches.default.match(aiAuthFlag(env))) { aiAuthFailed.set(id, Date.now()); return true; } } catch {}
  return false;
}
function aiLimited(ip) {               // 같은 IP 분당 호출 상한(인스턴스 메모리에서만 센다)
  const now = Date.now(), arr = (aiHits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); aiHits.set(ip, arr);
  if (aiHits.size > 5000) aiHits.clear();
  return arr.length > IP_PER_MIN;
}
// 한 사람의 하루 몫을 세는 열쇠: IP 를 그날 날짜와 함께 서버의 비밀값으로 HMAC 한 값의 앞 16자. IP 자체는 저장하지 않고, 비밀값 없이는 되돌릴 수 없으며,
// 날짜가 들어가 다음 날에는 다른 값이 된다(다른 날의 기록·방문 통계와 이을 수 없다). 다음 날 지운다.
async function aiUserKey(env, ip) {
  const secret = env.STATS_TOKEN || env.ANTHROPIC_API_KEY || env.OPENAI_API_KEY;
  if (!secret || !ip) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("kcritic-ai-user|" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${DAY()}|${ip}`));
  return [...new Uint8Array(sig)].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
}
// D1 writes are atomic; a single INSERT/UPSERT checks daily and lifetime
// reservations before each call. No release: even timeout/unknown usage cannot
// accidentally re-spend the same allowance. This is separate from actual tally.
const OA_RESERVE = `INSERT INTO tally (day, who, kind, k, n)
SELECT ?1, 'ai', 'oa_reserved', 'tok', ?2
WHERE ?2 <= ?3
AND (SELECT COALESCE(SUM(n),0) FROM tally WHERE who = 'ai' AND kind = 'oa_reserved' AND k = 'tok' AND day = ?1) + ?2 <= ?3
AND (SELECT COALESCE(SUM(n),0) FROM tally WHERE who = 'ai' AND kind = 'oa_reserved' AND k = 'tok') + ?2 <= ?4
ON CONFLICT(day, who, kind, k) DO UPDATE SET n = n + excluded.n RETURNING n`;
const OA_STATUS = `SELECT COALESCE(SUM(CASE WHEN day = ?1 THEN n ELSE 0 END),0) AS daily,
COALESCE(SUM(n),0) AS lifetime FROM tally WHERE who = 'ai' AND kind = 'oa_reserved' AND k = 'tok'`;
const openaiExpired = env => !!env.OPENAI_PROMO_EXPIRES_AT && (!Number.isFinite(Date.parse(env.OPENAI_PROMO_EXPIRES_AT)) || Date.now() >= Date.parse(env.OPENAI_PROMO_EXPIRES_AT));
function openaiBudget(env) {
  if (!env.DB) return null;
  const daily = Math.min(OPENAI_DAILY_TOKENS, Math.max(1, Number(env.OPENAI_DAILY_TOKENS) || OPENAI_DAILY_TOKENS));
  const lifetime = Math.min(OPENAI_LIFETIME_TOKENS, Math.max(1, Number(env.OPENAI_LIFETIME_TOKENS) || OPENAI_LIFETIME_TOKENS));
  return {
    status: async () => {
      if (openaiExpired(env)) return { capped: true };
      const n = await env.DB.prepare(OA_STATUS).bind(DAY()).first();
      return n ? { capped: n.daily >= daily || n.lifetime >= lifetime } : null;
    },
    reserve: async n => {
      if (openaiExpired(env)) return false;
      return !!(await env.DB.prepare(OA_RESERVE).bind(DAY(), n, daily, lifetime).first());
    },
  };
}
function aiDeps(env, rejected, uk) {
  // 그날의 전체 사용량(kind ai)과 이 사람의 사용량(kind aiu)을 한 번에 읽는다
  let snap = null;
  const load = () => snap || (snap = env.DB.prepare("SELECT kind, k, n FROM tally WHERE day = ?1 AND who = 'ai' AND (kind = 'ai' OR (kind = 'aiu' AND k IN (?2, ?3)))").bind(DAY(), uk || "-", (uk || "-") + "c").all()
    .then(r => { const all = {}, me = { q: 0, call: 0 }; for (const x of r.results) { if (x.kind === "ai") all[x.k] = x.n; else if (x.k === uk) me.q = x.n; else me.call = x.n; } return { all, me }; }));
  const user = env.DB && uk ? {
    get: async () => (await load()).me,
    add: async o => {
      const d = DAY(), st = env.DB.prepare("INSERT INTO tally (day, who, kind, k, n) VALUES (?1, 'ai', 'aiu', ?2, ?3) ON CONFLICT (day, who, kind, k) DO UPDATE SET n = n + excluded.n");
      const rows = [[uk, o.q], [uk + "c", o.call]].filter(([, n]) => n > 0).map(([k, n]) => st.bind(d, k, n));
      if (o.q > 0) rows.push(env.DB.prepare("DELETE FROM tally WHERE who = 'ai' AND kind = 'aiu' AND day < ?1").bind(d));   // 어제까지의 것은 지운다
      if (rows.length) await env.DB.batch(rows);
    },
  } : null;
  // 분당 상한: Cloudflare 의 Rate Limiting(인스턴스와 무관하게 센다 — 우리 쪽에는 아무것도 저장하지 않는다), 없으면 인스턴스 메모리
  const limited = async ip => {
    if (env.AI_RATE) { try { if (!(await env.AI_RATE.limit({ key: String(ip) })).success) return true; } catch {} }
    return aiLimited(ip);
  };
  const counters = env.DB ? {
    get: async () => (await load()).all,
    add: async o => {
      const rows = Object.entries(o).filter(([, n]) => n > 0); if (!rows.length) return;
      const d = DAY(), st = env.DB.prepare("INSERT INTO tally (day, who, kind, k, n) VALUES (?1, 'ai', 'ai', ?2, ?3) ON CONFLICT (day, who, kind, k) DO UPDATE SET n = n + excluded.n");
      await env.DB.batch(rows.map(([k, n]) => st.bind(d, k, n)));
    },
  } : null;
  const at = key => new Request(`https://kcritic.kr/api/ai-cache/${AI_CACHE}/${key}`);
  const cache = {
    get: async key => { const r = await caches.default.match(at(key)); return r ? r.json() : null; },
    put: (key, value) => caches.default.put(at(key), json(value, 200, { "cache-control": "public, max-age=86400" })),
  };
  // 한 사람의 몫을 셀 수 없으면(열쇠를 못 만들면) AI 를 쓰지 않는다
  const selected = selectProvider(env);
  const isOpenAI = selected.provider === "openai";
  return { ...selected, apiKey: rejected || !user ? undefined : selected.apiKey, counters, cache, limited, user, budget: isOpenAI ? openaiBudget(env) : undefined,
    limits: {
      tokens: isOpenAI ? (Number(env.OPENAI_DAILY_TOKENS) || OPENAI_DAILY_TOKENS) : (Number(env.AI_DAILY_TOKENS) || 0),
      questions: isOpenAI ? (Number(env.OPENAI_DAILY_QUESTIONS) || OPENAI_DAILY_QUESTIONS) : (Number(env.AI_DAILY_QUESTIONS) || 0),
      user: Number(env.AI_USER_DAILY) || 0,
    } };
}
// 사람 확인(Turnstile, worker/human.mjs): 사이트 키(변수 TURNSTILE_SITEKEY)와 비밀값(TURNSTILE_SECRET)이 둘 다 있을 때만 켜진다.
// 켜져 있으면 해석·답변 요청은 통행증이 있어야 하고, 통행증은 {op:"verify", token} 으로 토큰을 확인받아 얻는다.
const humanOn = env => !!(env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY);
async function handleAiRoute(request, env, url) {
  // 봇·자동화 도구는 받지 않는다: 알려진 봇 UA, 브라우저 꼴이 아닌 UA. 상태 확인에도 「꺼짐」으로 답해 스위치가 보이지 않게 한다.
  const ua = request.headers.get("user-agent") || "", bot = !!botOf(ua) || !/^Mozilla\/5\.0 /.test(ua);
  if (request.method === "GET") {
    if (bot) return json({ on: false, why: "off" });
    if (selectProvider(env).provider === "openai" && env.OPENAI_ADMIN_ONLY === "true" && !(await isAdmin(request, env))) return json({ on: false, why: "off" });
    const st = await aiStatus(aiDeps(env, selectProvider(env).apiKey ? await aiKeyRejected(env) : false, await aiUserKey(env, request.headers.get("cf-connecting-ip"))));
    return json(st.on && humanOn(env) ? { ...st, ts: String(env.TURNSTILE_SITEKEY) } : st);   // 사이트 키는 공개 값이다
  }
  if (request.method !== "POST") return json({ ai: false, why: "bad" }, 405);
  // 이 사이트의 화면이 보낸 요청만 받는다: 브라우저는 POST 에 Origin 을 반드시 붙이고(없으면 브라우저가 아니다), 요즘 브라우저는 Sec-Fetch-Site 도 붙인다.
  // 다른 사이트가 방문자의 브라우저로 이 주소를 불러 사용료를 떠넘기는 것도 여기서 막힌다.
  const sfs = request.headers.get("sec-fetch-site");
  if (bot || request.headers.get("origin") !== url.origin || (sfs && sfs !== "same-origin") || !/^application\/json/i.test(request.headers.get("content-type") || "")) return json({ ai: false, why: "bad" }, 403);
  if (selectProvider(env).provider === "openai" && env.OPENAI_ADMIN_ONLY === "true" && !(await isAdmin(request, env))) return json({ ai: false, why: "off" });
  const rejected = selectProvider(env).apiKey ? await aiKeyRejected(env) : false;
  let body;
  try { const t = await request.text(); if (t.length > MAX_BODY) throw 0; body = JSON.parse(t); } catch { return json({ ai: false, why: "bad" }, 400); }
  const ip = request.headers.get("cf-connecting-ip") || "", uk = await aiUserKey(env, ip);
  if (humanOn(env)) {
    if (body && body.op === "verify") {                     // Turnstile 토큰 확인 → 통행증. 토큰은 한 번만 쓸 수 있다
      if (env.AI_RATE) { try { if (!(await env.AI_RATE.limit({ key: String(ip || "?") })).success) return json({ ok: false, why: "busy" }, 429); } catch {} }
      const ok = uk && await siteverify({ secret: env.TURNSTILE_SECRET, hostnames: env.TURNSTILE_HOSTNAMES, token: body.token, ip });
      return ok ? json({ ok: true, ...(await passIssue(env.TURNSTILE_SECRET, uk)) }) : json({ ok: false, why: "human" }, 403);
    }
    if (!(await passOk(env.TURNSTILE_SECRET, body && body.pass, uk))) return json({ ai: false, why: "human" });   // 화면이 사람 확인을 거쳐 다시 보낸다
  } else if (body && body.op === "verify") return json({ ok: true, pass: "", exp: 0 });
  const out = await handleAi(body, ip || "?", aiDeps(env, rejected, uk));
  if (out.why === "error" && (out.status === 401 || out.status === 403)) {
    aiAuthFailed.set(aiAuthFlag(env).url, Date.now());
    console.warn("ai key rejected:", out.status, selectProvider(env).provider);
    try { await caches.default.put(aiAuthFlag(env), new Response("1", { headers: { "cache-control": `public, max-age=${AI_AUTH_HOLD / 1000}` } })); } catch {}
  }
  return json(out);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/hit") return handleHit(request, env, ctx);
    if (url.pathname === "/api/stats") return request.method === "OPTIONS" ? new Response(null, { status: 204, headers: CORS }) : handleStats(request, env, ctx, url);
    if (url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/")) return handleAdmin(request, env, url);
    // Private service is optional. Never route requests to visitors' loopback.
    if (url.pathname === "/api/research/status")
      return Response.json({ enabled: !!env.RESEARCH_SERVICE }, { headers: { "Cache-Control": "no-store" } });
    if (url.pathname === "/api/research") {
      if (!env.RESEARCH_SERVICE) return new Response(null, { status: 503 });
      if (request.method !== "POST" || request.headers.get("Origin") !== url.origin ||
          !request.headers.get("Content-Type")?.startsWith("application/json") ||
          !(Number(request.headers.get("Content-Length")) > 0 && Number(request.headers.get("Content-Length")) <= 4096))
        return new Response(null, { status: 403 });
      return env.RESEARCH_SERVICE.fetch(new Request(request.url, {
        method: "POST", body: request.body, headers: {
          "Content-Type": "application/json", "Origin": url.origin,
          "CF-Connecting-IP": request.headers.get("CF-Connecting-IP") || "unknown"
        }
      }));
    }
    if (url.pathname === "/api/kci") return handleKci(request, env, ctx, url);
    if (url.pathname === "/api/ai") return handleAiRoute(request, env, url);
    if (url.pathname !== "/api/find") {
      if (!env.ASSETS) return new Response("not found", { status: 404 });
      const res = await env.ASSETS.fetch(request);
      if (!url.pathname.startsWith("/api/") && (res.status < 300 || res.status === 404)) countPage(request, env, ctx, url);   // 화면 요청(run_worker_first): 봇만 센다. .html→깨끗한 주소 넘김(307)은 한 번만 세려고 뺀다
      return res;
    }
    if (request.method !== "GET") return json({ error: "GET only" }, 405);
    const q = (url.searchParams.get("q") || "").trim();
    if (!q || q.length > MAX_Q) return json({ error: `질문은 1~${MAX_Q}자` }, 400);
    const words = [...new Set((url.searchParams.get("w") || "").split(",").map(s => s.trim())
      .filter(s => s.length >= 2 && s.length <= MAX_W_LEN))].slice(0, MAX_WORDS);
    const ip = request.headers.get("cf-connecting-ip") || "?";
    if (limited(ip)) return json({ error: "잠시 후 다시 시도해 주세요" }, 429, { "retry-after": "30" });
    if (!botOf(request.headers.get("user-agent") || "")) {   // 통합검색(search.html)과 글 찾기(explore)를 나눠 센다. ns=1: ?nostat=1 표시 브라우저
      let from = ""; try { from = new URL(request.headers.get("referer") || "").pathname; } catch {}
      bump(env, ctx, url.searchParams.has("ns") || await isAdmin(request, env) ? "me" : "user", [[/^\/search(\.html)?$/.test(from) ? "usearch" : "find", clean(q, 80)]]);
    }

    const cacheKey = new Request(`https://kcritic.kr/api/find?q=${encodeURIComponent(q)}&w=${encodeURIComponent(words.join(","))}`);
    const cache = caches.default;
    const hit = await cache.match(cacheKey);
    if (hit) return hit;

    const body = {};
    for (const w of words) { const d = lookup(w); if (d) body[w] = d; }
    const v = await embed(env, q);                          // null = Workers AI 한도·장애: 브라우저가 낱말·관계망만으로 계속한다
    const res = json({ v, body, error: v ? null : "embedding unavailable" }, 200, { "cache-control": "public, max-age=86400" });
    if (v) ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  },
};
