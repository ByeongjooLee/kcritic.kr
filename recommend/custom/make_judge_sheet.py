# -*- coding: utf-8 -*-
"""태깅 시범 ⓪ — 「못 찾는 정답」 판정표를 만든다 / 채운 판정을 집계한다.

지금 방식(맞춤 모델 조합 점수)이 100위 밖으로 밀어낸 인용 쌍은 「함께 읽을 글」로 추천할 만한 것인가를
연구자가 직접 본다. 추천할 만한 쌍이 많으면 태깅으로 올릴 여지가 크고, 이유의 분포가 어떤 태그 항목이 중요한지 알려 준다.

  대상   = KCI → KCI test 질의의 인용 쌍 가운데 「다룬 인물이 겹치지 않고」 순위가 100위 밖인 것에서 --n 쌍(기본 100).
  견줌   = 같은 조건에서 10위 안에 든 쌍 --anchors 쌍(기본 20). 판정의 엄격함을 가늠할 기준이며, 판정표에는 섞여서 구별 없이 나온다.
  조건   = 두 논문 모두 국문 초록이 있고, 한 논문은 한 쌍에만 나온다. 뽑기는 씨앗 고정.
  순위   = hit@10 을 잴 때와 같은 점수(뜻 + 낱말 + 공유 인물·개념어, 시안의 고정 가중치).

출력(--out, 저장소 밖에 둘 것 — 초록이 들어 있다):
  판정표_못찾는정답.html   읽으면서 고르는 화면. 고른 것은 브라우저에 저장되고 「판정 내려받기」로 CSV 를 받는다
  판정표_못찾는정답.xlsx   같은 내용의 엑셀(판정·이유 칸은 목록에서 고름)
  private/key.json         쌍 번호 → 논문 id · 어느 묶음인지 · 순위. 판정이 끝날 때까지 열지 않는다

만들기:  python -X utf8 recommend/custom/make_judge_sheet.py --priv … --kci-base … --thesis-docvec … --model <모델 폴더> --out <결과 폴더>
집계:    python -X utf8 recommend/custom/make_judge_sheet.py --summarize <판정 CSV 또는 xlsx> --out <결과 폴더>
"""
import argparse, collections, csv, hashlib, json, os, re, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import probe_keywords as PK  # noqa: E402
from build_truth import cloud_only  # noqa: E402
C = B.C

VERDICTS = ["추천할 만하다", "애매하다", "아니다", "판단 못 함"]
REASONS = ["같은 작가·작품을 다룬다", "같은 이론·이론가에 기댄다", "같은 개념·문제를 다룬다", "같은 시기·매체·단체·갈래를 다룬다",
           "방법·접근이 같다", "배경으로 한 번 언급한 정도로 보인다", "기타(메모에)"]
NAME = "판정표_못찾는정답"
HANGUL = re.compile("[가-힣]")


# ---------------------------------------------------------------- 쌍 고르기
def candidates(D, model_dir, kci_base):
    """KCI → KCI test 질의의 인용 쌍마다 (질의, 정답, 순위, 인물 겹침, 키워드 겹침, 개념어 겹침)."""
    TM = C.term_matrix(D); LF = C.lexical(D, full=True)
    people = C.vocabulary(D)[0]; npv = len(people)
    TP = TM["k"][:, :npv].tocsr(); TC = TM["k"][:, npv:].tocsr()
    dirs, _ = B.directions(D); B.splits(D, dirs)
    d = next(x for x in dirs if x.key == "kk"); w = B.W["kk"]
    rows, _ = PK.keywords(D, kci_base); KW, _ = PK.matrix(rows, len(D.k_ids), drop={PK.norm(p) for p in people})
    V = C.center(np.load(os.path.join(model_dir, "kci_abs.f16.npy")).astype(np.float32))
    qs = np.array(d.test); out = []
    for a in range(0, len(qs), 256):
        idx = qs[a:a + 256]
        S = V[idx] @ V.T + w[0] * np.asarray((LF["k"][idx] @ LF["k"].T).todense()) + w[1] * np.asarray((TM["k"][idx] @ TM["k"].T).todense())
        S[d.mask(idx)] = -np.inf
        for r, q in enumerate(idx):
            ans = d.rel[q]
            if not len(ans): continue
            rank = (S[r][None, :] > S[r, ans][:, None]).sum(axis=1) + 1
            pe = np.asarray((TP[q] @ TP[ans].T).todense()).ravel() > 0
            kw = np.asarray((KW[q] @ KW[ans].T).todense()).ravel() > 0
            co = np.asarray((TC[q] @ TC[ans].T).todense()).ravel() > 0
            for j in range(len(ans)):
                out.append((int(q), int(ans[j]), int(rank[j]), bool(pe[j]), bool(kw[j]), bool(co[j])))
    return out


def abstracts(D, kci_base):
    csv.field_size_limit(10 ** 9); out = {}
    with open(os.path.join(kci_base, "참고문헌_API", "source_articles.csv"), encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if r["kci_id"] in D.k_pos: out[r["kci_id"]] = (r.get("abstract_ko") or "").strip()
    return out


def raw_keywords(kci_base, aid):
    p = os.path.join(kci_base, "참고문헌_API", aid + ".xml")
    if not os.path.exists(p) or cloud_only(p): return []
    try: found = PK.KW.findall(open(p, encoding="utf-8").read())
    except Exception: return []
    seen, out = set(), []
    for k in found:
        k = " ".join(k.split())
        if k and k not in seen: seen.add(k); out.append(k)
    ko = [k for k in out if HANGUL.search(k)]      # 국문 키워드가 있으면 그것만 보인다(영문은 같은 말의 번역)
    return ko or out


def pick(cands, n, rng, used):
    out = []
    for i in rng.permutation(len(cands)):
        q, a = cands[i][0], cands[i][1]
        if q in used or a in used: continue
        out.append(cands[i]); used.add(q); used.add(a)
        if len(out) == n: break
    return out


def build(args):
    D = C.load(args.priv, args.kci_base, args.thesis_docvec)
    cand = candidates(D, args.model, args.kci_base)
    ab = abstracts(D, args.kci_base)
    ok = lambda i: len(ab.get(D.k_ids[i], "")) >= args.min_abstract
    nope = [c for c in cand if not c[3]]
    miss = [c for c in nope if c[2] > args.beyond]; found = [c for c in nope if c[2] <= 10]
    miss_ok = [c for c in miss if ok(c[0]) and ok(c[1])]; found_ok = [c for c in found if ok(c[0]) and ok(c[1])]
    rng = np.random.default_rng([20261207, args.seed]); used = set()
    chosen = [("miss", c) for c in pick(miss_ok, args.n, rng, used)] + [("found", c) for c in pick(found_ok, args.anchors, rng, used)]
    order = rng.permutation(len(chosen)); chosen = [chosen[i] for i in order]
    tpl = json.load(open(os.path.join(C.REPO, "site/data/kci-citations-public.json"), encoding="utf-8"))["kci_url_template"]

    def paper(i):
        aid = D.k_ids[i]; m = D.k_meta[aid]
        return {"title": C.clean(m["title"]), "authors": m.get("authors") or "", "journal": m.get("journal") or "", "year": str(m.get("year") or ""),
                "keywords": raw_keywords(args.kci_base, aid), "abstract": " ".join(ab[aid].split()), "url": tpl.replace("{kci_id}", aid)}

    notes = json.load(open(args.notes, encoding="utf-8")) if args.notes else {}
    ko = notes.get("ko", {}); skip = {int(k): v for k, v in notes.get("skip", {}).items()}
    pairs, key = [], []
    for no, (group, (q, a, rank, _, kw, co)) in enumerate(chosen, 1):
        pa, pb = paper(q), paper(a)
        for pp, i in ((pa, q), (pb, a)):
            if D.k_ids[i] in ko: pp["ko"] = ko[D.k_ids[i]]
        pairs.append({"no": no, "a": pa, "b": pb, **({"skip": skip[no]} if no in skip else {})})
        key.append({"no": no, "group": group, "citing": D.k_ids[q], "cited": D.k_ids[a], "rank": rank, "shares_keyword": kw, "shares_concept": co,
                    "year_gap": abs(int(D.k_year[q]) - int(D.k_year[a])), **({"skip": True} if no in skip else {})})
    sid = hashlib.sha1(json.dumps([(k["citing"], k["cited"]) for k in key]).encode()).hexdigest()[:10]
    kp = os.path.join(args.out, "private", "key.json")
    if args.notes and os.path.exists(kp): assert json.load(open(kp, encoding="utf-8"))["sheet_id"] == sid, "쌍이 달라졌다 — 같은 씨앗·모델로 다시 만들 것"
    stats = {"인용 쌍(test 질의)": len(cand), "인물이 겹치지 않는 쌍": len(nope), f"그중 {args.beyond}위 밖": len(miss), "그중 두 논문 모두 초록 있음": len(miss_ok),
             "그중 10위 안": len(found), "10위 안 · 두 논문 모두 초록 있음": len(found_ok),
             "뽑은 쌍": {"못 찾는 정답": sum(k["group"] == "miss" for k in key), "견줌(10위 안)": sum(k["group"] == "found" for k in key)},
             "뽑은 못 찾는 정답의 순위": {"1000위 안": sum(k["group"] == "miss" and k["rank"] <= 1000 for k in key), "1000위 밖": sum(k["group"] == "miss" and k["rank"] > 1000 for k in key)},
             "모집단의 1000위 밖 비율": round(float(np.mean([c[2] > 1000 for c in miss_ok])), 3),
             "뽑은 못 찾는 정답 중 키워드 겹침": sum(k["group"] == "miss" and k["shares_keyword"] for k in key),
             "모집단의 키워드 겹침 비율": round(float(np.mean([c[4] for c in miss_ok])), 3)}
    os.makedirs(os.path.join(args.out, "private"), exist_ok=True)
    json.dump({"sheet_id": sid, "seed": args.seed, "beyond": args.beyond, "model": os.path.basename(os.path.normpath(args.model)), "stats": stats, "pairs": key},
              open(os.path.join(args.out, "private", "key.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    write_html(os.path.join(args.out, NAME + ".html"), sid, pairs)
    write_xlsx(os.path.join(args.out, NAME + ".xlsx"), sid, pairs)
    print(json.dumps(stats, ensure_ascii=False, indent=1)); print("판정표 번호", sid, "·", len(pairs), "쌍")


# ---------------------------------------------------------------- 화면
PAGE = r"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>판정표 — 함께 읽을 글로 추천할 만한가</title>
<style>
:root{--ink:#1f2328;--sub:#59636e;--line:#d8dee4;--bg:#f6f8fa;--card:#fff;--acc:#2a78d6;--yes:#1a7f37;--mid:#9a6700;--no:#b3261e;--na:#6e7781}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.7 "Malgun Gothic","Apple SD Gothic Neo",sans-serif}
header{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--line);padding:10px 20px;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
header b{font-size:16px}
#prog{font-variant-numeric:tabular-nums;color:var(--sub)}
#bar{flex:1;min-width:120px;height:6px;background:var(--line);border-radius:3px;overflow:hidden}
#bar i{display:block;height:100%;width:0;background:var(--acc)}
button,.btn{font:inherit;font-size:14px;padding:5px 12px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink);cursor:pointer}
button.primary{background:var(--acc);border-color:var(--acc);color:#fff}
main{max-width:1240px;margin:0 auto;padding:18px 20px 80px}
.guide{background:#fff;border:1px solid var(--line);border-radius:8px;padding:14px 20px;margin-bottom:18px}
.guide h1{font-size:18px;margin:0 0 6px}
.guide ul{margin:6px 0 0;padding-left:20px}
.guide li{margin:2px 0}
.pair{background:var(--card);border:1px solid var(--line);border-left:5px solid var(--line);border-radius:8px;margin:0 0 18px;scroll-margin-top:64px}
.pair.v0{border-left-color:var(--yes)}.pair.v1{border-left-color:var(--mid)}.pair.v2{border-left-color:var(--no)}.pair.v3{border-left-color:var(--na)}
.pair>h2{font-size:14px;font-weight:600;color:var(--sub);margin:0;padding:8px 18px;border-bottom:1px solid var(--line)}
.cols{display:grid;grid-template-columns:1fr 1fr}
.cols>div{padding:14px 18px;min-width:0}
.cols>div+div{border-left:1px solid var(--line)}
.role{font-size:12.5px;color:var(--sub);letter-spacing:.02em}
.cols h3{font-size:16.5px;line-height:1.45;margin:2px 0 4px}
.bib{font-size:13.5px;color:var(--sub)}
.bib a{color:var(--acc);text-decoration:none;margin-left:6px}
.kw{font-size:13.5px;margin:8px 0 0;color:#3d4650}
.kw span{color:var(--sub)}
.abs{margin:8px 0 0;text-align:justify;word-break:keep-all;overflow-wrap:anywhere}
.ask{border-top:1px solid var(--line);padding:12px 18px;background:#fbfcfd;border-radius:0 0 8px 8px}
.ask .q{font-weight:600;margin-bottom:6px}
.opts{display:flex;flex-wrap:wrap;gap:6px 8px;margin-bottom:8px}
.opts label{border:1px solid var(--line);border-radius:16px;padding:2px 12px;background:#fff;cursor:pointer;font-size:14px;user-select:none}
.opts input{position:absolute;opacity:0;pointer-events:none}
.opts label:has(input:checked){background:var(--ink);border-color:var(--ink);color:#fff}
.opts label:has(input:focus-visible){outline:2px solid var(--acc);outline-offset:1px}
.why{font-size:13px;color:var(--sub);margin:2px 0 4px}
textarea{width:100%;font:inherit;font-size:14px;border:1px solid var(--line);border-radius:6px;padding:6px 10px;resize:vertical;min-height:36px}
body.todo .pair.done{display:none}
body.hideskip .pair.skip{display:none}
.pair.skip>h2{background:#fff8e5}
.pair>h2 em{font-style:normal;font-weight:400;color:var(--mid);margin-left:10px}
.ko{margin:8px 0 0;padding:8px 12px;background:#f3f7fc;border-radius:6px;text-align:justify;word-break:keep-all;overflow-wrap:anywhere}
.ko b{display:block;font-size:12.5px;font-weight:600;color:var(--sub);margin-bottom:2px}
.abs.orig{color:var(--sub);font-size:13.5px}
#msg{font-size:13px;color:var(--sub)}
@media (max-width:820px){.cols{grid-template-columns:1fr}.cols>div+div{border-left:0;border-top:1px solid var(--line)}}
@media print{header{position:static}button,.btn{display:none}}
</style></head><body>
<header><b>판정표</b><span id="prog"></span><div id="bar"><i></i></div>
<label class="btn"><input type="checkbox" id="todo" style="vertical-align:-2px"> 안 한 것만 보기</label>
<label class="btn" id="skipbox" hidden><input type="checkbox" id="hideskip" checked style="vertical-align:-2px"> 현대문학 아닌 쌍 숨기기</label>
<button id="next">다음 안 한 쌍으로</button>
<button id="save" class="primary">판정 내려받기</button>
<label class="btn">불러오기<input type="file" id="load" accept=".csv" hidden></label><span id="msg"></span></header>
<main>
<div class="guide"><h1>왼쪽 논문을 읽는 사람에게 오른쪽 논문을 함께 읽을 글로 권할 만한가</h1>
<ul>
<li>모든 쌍은 왼쪽 논문이 오른쪽 논문을 참고문헌에 올린 사이입니다. 인용했다는 사실은 접어 두고, 초록만 보고 판단해 주십시오.</li>
<li>「추천할 만하다」는 왼쪽 글의 화면 옆에 오른쪽 글이 「함께 읽을 글」로 떠 있어도 어색하지 않다는 뜻입니다.</li>
<li>이유는 「두 글이 무엇으로 이어져 있는가」입니다. 여러 개를 골라도 되고, 「아니다」일 때는 비워 두셔도 됩니다.</li>
<li>현대문학 연구가 아닌 것으로 보이는 쌍은 숨겨 두었습니다(위의 「현대문학 아닌 쌍 숨기기」를 끄면 보입니다). 초록이 영문뿐인 논문에는 AI가 옮긴 한글 번역을 원문 위에 붙였습니다.</li>
<li>고른 것은 이 브라우저에 바로 저장됩니다. 중간에 닫았다가 같은 파일을 같은 브라우저로 다시 열면 이어집니다.</li>
<li>다 하셨거나 중간에 보관하고 싶으면 위의 「판정 내려받기」를 눌러 CSV 파일을 받아 두십시오. 그 파일을 주시면 집계합니다.</li>
</ul></div>
<div id="list"></div>
</main>
<script>
const SID="__SID__", PAIRS=__DATA__, VERDICTS=__VERDICTS__, REASONS=__REASONS__;
const KEY="kc-judge0-"+SID;
let state={}; try{state=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}
const $=(s,r)=>(r||document).querySelector(s);
const el=(tag,cls,text)=>{const e=document.createElement(tag); if(cls)e.className=cls; if(text!=null)e.textContent=text; return e};
function paper(p,role){
  const d=el("div"); d.append(el("div","role",role), el("h3",null,p.title));
  const b=el("div","bib",[p.authors,p.journal,p.year].filter(Boolean).join(" · "));
  const a=el("a",null,"KCI에서 보기"); a.href=p.url; a.target="_blank"; a.rel="noopener"; b.append(a); d.append(b);
  if(p.keywords.length){const k=el("div","kw"); k.append(el("span",null,"저자 키워드  "), document.createTextNode(p.keywords.join(", "))); d.append(k)}
  if(p.ko){const k=el("div","ko"); k.append(el("b",null,"한글 번역 (AI가 옮김 · 원문은 아래)"), document.createTextNode(p.ko)); d.append(k); d.append(el("p","abs orig",p.abstract))}
  else d.append(el("p","abs",p.abstract)); return d;
}
function card(p){
  const s=state[p.no]||(state[p.no]={v:"",r:[],m:""});
  const c=el("section","pair"); c.id="p"+p.no; const h=el("h2",null,p.no+" / "+PAIRS.length); if(p.skip){c.classList.add("skip"); h.append(el("em",null,"현대문학 연구가 아닌 것으로 보여 뺐습니다 — "+p.skip))} c.append(h);
  const cols=el("div","cols"); cols.append(paper(p.a,"읽고 있는 논문"), paper(p.b,"함께 읽을 글 후보")); c.append(cols);
  const ask=el("div","ask"); ask.append(el("div","q","함께 읽을 글로 권할 만한가"));
  const o=el("div","opts");
  VERDICTS.forEach((v,i)=>{const l=el("label"); const inp=el("input"); inp.type="radio"; inp.name="v"+p.no; inp.checked=s.v===v;
    inp.onchange=()=>{s.v=v; paint(c,s); keep()}; l.append(inp, document.createTextNode(v)); o.append(l)});
  ask.append(o, el("div","why","두 글은 무엇으로 이어져 있는가 (여럿 고를 수 있음)"));
  const r=el("div","opts");
  REASONS.forEach(x=>{const l=el("label"); const inp=el("input"); inp.type="checkbox"; inp.checked=s.r.includes(x);
    inp.onchange=()=>{s.r=REASONS.filter(y=>y===x?inp.checked:s.r.includes(y)); keep()}; l.append(inp, document.createTextNode(x)); r.append(l)});
  const t=el("textarea"); t.placeholder="메모 (이 쌍을 이어 줄 태그가 있다면 무엇인지, 기타 이유 등)"; t.rows=2; t.value=s.m; t.oninput=()=>{s.m=t.value; keep()};
  ask.append(r,t); c.append(ask); paint(c,s); return c;
}
function paint(c,s){c.classList.remove("v0","v1","v2","v3","done"); const i=VERDICTS.indexOf(s.v); if(i>=0)c.classList.add("v"+i,"done"); progress()}
const hidden=()=>document.body.classList.contains("hideskip");
function progress(){const L=PAIRS.filter(p=>!(p.skip&&hidden())); const n=L.filter(p=>state[p.no]&&state[p.no].v).length; const k=PAIRS.length-L.length;
  $("#prog").textContent=n+" / "+L.length+"쌍"+(k?" (현대문학 아닌 "+k+"쌍 숨김)":""); $("#bar i").style.width=(100*n/L.length)+"%"}
let timer; function keep(){clearTimeout(timer); timer=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(state)); $("#msg").textContent="저장됨"}catch(e){$("#msg").textContent="브라우저 저장 실패 — 「판정 내려받기」로 보관하십시오"}},200)}
function render(){const L=$("#list"); L.textContent=""; PAIRS.forEach(p=>L.append(card(p))); progress()}
const q=x=>'"'+String(x==null?"":x).replace(/"/g,'""')+'"';
$("#save").onclick=()=>{
  const rows=[["판정표","번호","판정","이유","메모"].map(q).join(",")];
  PAIRS.forEach(p=>{const s=state[p.no]||{v:"",r:[],m:""}; rows.push([SID,p.no,s.v,s.r.join("; "),s.m].map(q).join(","))});
  const blob=new Blob(["﻿"+rows.join("\r\n")],{type:"text/csv"}); const a=el("a"); a.href=URL.createObjectURL(blob);
  const d=new Date(); a.download="판정_"+SID+"_"+d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0")+".csv"; a.click(); URL.revokeObjectURL(a.href)};
function parse(text){const out=[]; let row=[],cur="",inq=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(inq){if(ch==='"'){if(text[i+1]==='"'){cur+='"';i++}else inq=false}else cur+=ch}
    else if(ch==='"')inq=true; else if(ch===","){row.push(cur);cur=""} else if(ch==="\n"){row.push(cur);out.push(row);row=[];cur=""} else if(ch!=="\r")cur+=ch}
  if(cur||row.length){row.push(cur);out.push(row)} return out}
$("#load").onchange=e=>{const f=e.target.files[0]; if(!f)return; const rd=new FileReader();
  rd.onload=()=>{const rows=parse(String(rd.result).replace(/^﻿/,"")).slice(1); let n=0;
    if(rows.length&&rows[0][0]!==SID){$("#msg").textContent="다른 판정표의 파일입니다"; return}
    rows.forEach(r=>{const no=+r[1]; if(!no)return; state[no]={v:VERDICTS.includes(r[2])?r[2]:"",r:(r[3]||"").split("; ").filter(x=>REASONS.includes(x)),m:r[4]||""}; n++});
    keep(); render(); $("#msg").textContent=n+"쌍 불러옴"}; rd.readAsText(f,"utf-8"); e.target.value=""};
$("#todo").onchange=e=>document.body.classList.toggle("todo",e.target.checked);
if(PAIRS.some(p=>p.skip)){$("#skipbox").hidden=false; document.body.classList.add("hideskip"); $("#hideskip").onchange=e=>{document.body.classList.toggle("hideskip",e.target.checked); progress()}}
$("#next").onclick=()=>{const p=PAIRS.find(p=>!(state[p.no]&&state[p.no].v)&&!(p.skip&&hidden())); if(p)$("#p"+p.no).scrollIntoView({behavior:"smooth"}); else $("#msg").textContent="모두 판정했습니다"};
render();
</script></body></html>
"""


def write_html(path, sid, pairs):
    js = lambda x: json.dumps(x, ensure_ascii=False).replace("</", "<\\/")
    page = PAGE.replace("__SID__", sid).replace("__DATA__", js(pairs)).replace("__VERDICTS__", js(VERDICTS)).replace("__REASONS__", js(REASONS))
    open(path, "w", encoding="utf-8", newline="\n").write(page)


def write_xlsx(path, sid, pairs):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.worksheet.datavalidation import DataValidation
    wb = Workbook(); ws = wb.active; ws.title = "판정표"
    head = ["번호", "읽고 있는 논문", "초록", "함께 읽을 글 후보", "초록", "판정", "이유 1", "이유 2", "메모", "비고"]
    ws.append(head)
    for c in ws[1]: c.font = Font(bold=True); c.fill = PatternFill("solid", fgColor="E8EDF2"); c.alignment = Alignment(vertical="center", wrap_text=True)
    bib = lambda p: p["title"] + "\n" + " · ".join(x for x in (p["authors"], p["journal"], p["year"]) if x) + ("\n키워드: " + ", ".join(p["keywords"]) if p["keywords"] else "")
    ab = lambda p: ("[한글 번역 · AI가 옮김]\n" + p["ko"] + "\n\n[원문]\n" if p.get("ko") else "") + p["abstract"]
    for p in pairs: ws.append([p["no"], bib(p["a"]), ab(p["a"]), bib(p["b"]), ab(p["b"]), "", "", "", "", ("현대문학 아님(뺌): " + p["skip"]) if p.get("skip") else ""])
    for col, w in zip("ABCDEFGHIJ", (6, 34, 90, 34, 90, 16, 26, 26, 36, 30)): ws.column_dimensions[col].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row: c.alignment = Alignment(vertical="top", wrap_text=True)
        row[2].font = row[4].font = Font(size=10)
    n = len(pairs) + 1
    dv = DataValidation(type="list", formula1='"' + ",".join(VERDICTS) + '"', allow_blank=True); ws.add_data_validation(dv); dv.add(f"F2:F{n}")
    ws2 = wb.create_sheet("목록"); ws2.append(["이유"])
    for r in REASONS: ws2.append([r])
    dr = DataValidation(type="list", formula1=f"=목록!$A$2:$A${len(REASONS) + 1}", allow_blank=True); ws.add_data_validation(dr); dr.add(f"G2:H{n}")
    ws.freeze_panes = "B2"
    ws3 = wb.create_sheet("안내")
    for line in ("판정표 번호: " + sid, "", "왼쪽 논문을 읽는 사람에게 오른쪽 논문을 함께 읽을 글로 권할 만한가를 「판정」 칸에서 고릅니다.",
                 "모든 쌍은 왼쪽 논문이 오른쪽 논문을 참고문헌에 올린 사이입니다. 인용했다는 사실은 접어 두고 초록만 보고 판단해 주십시오.",
                 "이유는 두 글이 무엇으로 이어져 있는가입니다. 둘까지 고를 수 있고, 더 있으면 메모에 적어 주십시오.",
                 "같은 내용의 HTML 판정표가 있습니다. 둘 중 하나만 채우시면 됩니다. 엑셀은 한 칸의 높이에 한도가 있어 긴 초록은 끝이 잘려 보일 수 있습니다(칸을 누르면 수식 입력줄에 전부 보입니다)."):
        ws3.append([line])
    ws3.column_dimensions["A"].width = 110
    wb.save(path)


# ---------------------------------------------------------------- 집계
def read_judgments(path):
    out = {}
    if path.lower().endswith(".xlsx"):
        from openpyxl import load_workbook
        for r in load_workbook(path, read_only=True)["판정표"].iter_rows(min_row=2, values_only=True):
            if r[0]: out[int(r[0])] = {"v": (r[5] or "").strip(), "r": [x.strip() for x in (r[6], r[7]) if x], "m": (r[8] or "").strip()}
    else:
        with open(path, encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                out[int(r["번호"])] = {"v": r["판정"].strip(), "r": [x.strip() for x in r["이유"].split(";") if x.strip()], "m": r["메모"].strip()}
    return out


def summarize(args):
    key = json.load(open(os.path.join(args.out, "private", "key.json"), encoding="utf-8")); J = read_judgments(args.summarize)
    rows = [dict(k, **J[k["no"]]) for k in key["pairs"] if k["no"] in J and J[k["no"]]["v"] in VERDICTS and not k.get("skip")]
    res = {"판정표": key["sheet_id"], "판정한 쌍": len(rows), "전체 쌍": len(key["pairs"]), "현대문학이 아니라 뺀 쌍": sum(bool(k.get("skip")) for k in key["pairs"]),
           "남은 쌍": {"못 찾는 정답": sum(k["group"] == "miss" and not k.get("skip") for k in key["pairs"]), "견줌(10위 안)": sum(k["group"] == "found" and not k.get("skip") for k in key["pairs"])}}

    def share(sub):
        c = collections.Counter(r["v"] for r in sub); n = sum(c[v] for v in VERDICTS[:3])
        return {"쌍": len(sub), **{v: c[v] for v in VERDICTS}, "추천할 만하다 비율": round(c[VERDICTS[0]] / n, 3) if n else None,
                "애매하다를 반으로 친 비율": round((c[VERDICTS[0]] + 0.5 * c[VERDICTS[1]]) / n, 3) if n else None}
    miss = [r for r in rows if r["group"] == "miss"]; found = [r for r in rows if r["group"] == "found"]
    res["못 찾는 정답"] = share(miss); res["견줌(10위 안)"] = share(found)
    res["못 찾는 정답 · 순위"] = {"1000위 안": share([r for r in miss if r["rank"] <= 1000]), "1000위 밖": share([r for r in miss if r["rank"] > 1000])}
    res["못 찾는 정답 · 저자 키워드"] = {"겹침": share([r for r in miss if r["shares_keyword"]]), "안 겹침": share([r for r in miss if not r["shares_keyword"]])}
    for name, sub in (("이유(못 찾는 정답 · 추천할 만하다)", [r for r in miss if r["v"] == VERDICTS[0]]), ("이유(못 찾는 정답 · 아니다)", [r for r in miss if r["v"] == VERDICTS[2]]),
                      ("이유(견줌 · 추천할 만하다)", [r for r in found if r["v"] == VERDICTS[0]])):
        c = collections.Counter(x for r in sub for x in r["r"]); res[name] = {"쌍": len(sub), **{x: c[x] for x in REASONS if c[x]}, "이유 없음": sum(not r["r"] for r in sub)}
    res["메모가 있는 쌍"] = sum(bool(r["m"]) for r in rows)
    json.dump(res, open(os.path.join(args.out, "private", "judgment_summary.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv"); ap.add_argument("--kci-base"); ap.add_argument("--thesis-docvec"); ap.add_argument("--model")
    ap.add_argument("--out", required=True); ap.add_argument("--n", type=int, default=100); ap.add_argument("--anchors", type=int, default=20)
    ap.add_argument("--beyond", type=int, default=100); ap.add_argument("--min-abstract", type=int, default=200); ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--summarize"); ap.add_argument("--notes", help="덧붙일 것: {\"ko\": {논문 id: 한글 번역}, \"skip\": {쌍 번호: 까닭}} — 쌍과 판정표 번호는 그대로")
    args = ap.parse_args()
    summarize(args) if args.summarize else build(args)
