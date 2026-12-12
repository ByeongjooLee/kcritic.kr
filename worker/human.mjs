// 사람 확인(Cloudflare Turnstile) — 「AI 기반 검색 켜기」에만 쓴다 (2026-12-12, 연구자 결정 「Turnstile 붙이기」).
//
// 흐름: 화면이 스위치를 켠 뒤 첫 질문에서 Turnstile 위젯을 띄워 토큰을 받는다 → POST /api/ai {op:"verify", token}
//   → 여기서 Cloudflare 의 siteverify 로 토큰을 확인한다(성공 · 정해 둔 action · 이 사이트의 호스트 이름) → 통과하면 「통행증」을 내준다
//   → 그 뒤의 해석·답변 요청은 통행증을 함께 보낸다(2시간, 그날의 같은 IP 에서만 통한다).
// 토큰은 한 번만 쓸 수 있어서 질문마다(요청 두 번) 새 토큰을 받게 하는 대신, 한 번 확인한 뒤 서버가 서명한 통행증으로 잇는다.
// 통행증 = `만료시각.HMAC(만료시각|한 사람 열쇠)` — 서명 키는 Turnstile 비밀값에서 만든다(비밀값을 바꾸면 통행증도 모두 무효).
// 브라우저가 siteverify 를 직접 부르는 길은 없다. 비밀값은 Worker 비밀값 TURNSTILE_SECRET 로만 읽는다.
export const ACTION = "ai-search";
export const PASS_TTL = 7200;            // 통행증 수명(초)
export const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const hostSet = s => new Set(String(s || "").split(",").map(x => x.trim()).filter(Boolean));

// Turnstile 토큰 확인. 통신 오류·2xx 아님·JSON 아님은 모두 「실패」로 닫는다.
export async function siteverify({ secret, hostnames, token, ip, fetchImpl = fetch }) {
  const hosts = hostSet(hostnames);
  if (!secret || typeof token !== "string" || token.length === 0 || token.length > 2048 || hosts.size === 0) return false;
  let result;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const r = await fetchImpl(SITEVERIFY, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(10000), body });
    if (!r.ok) throw Error(`siteverify ${r.status}`);
    result = await r.json();
  } catch { return false; }
  return !!result && result.success === true && result.action === ACTION && hosts.has(result.hostname);
}

async function mac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("kcritic-ai-pass|" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
export async function passIssue(secret, uk, now = Date.now()) {
  const exp = Math.floor(now / 1000) + PASS_TTL;
  return { pass: `${exp}.${await mac(secret, `${exp}|${uk}`)}`, exp };
}
export async function passOk(secret, pass, uk, now = Date.now()) {
  const m = /^(\d{10})\.([0-9a-f]{40})$/.exec(String(pass || ""));
  if (!m || !secret || !uk) return false;
  const exp = +m[1], t = Math.floor(now / 1000);
  if (exp <= t || exp > t + PASS_TTL) return false;
  const want = await mac(secret, `${exp}|${uk}`);
  let diff = 0;
  for (let i = 0; i < 40; i++) diff |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0;
}
