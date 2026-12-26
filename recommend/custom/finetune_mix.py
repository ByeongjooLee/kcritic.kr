# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 본 실험 — 세 갈래(KCI·박사논문·현장비평)의 쌍을 섞어 bge-m3 를 미세조정한다.

판별 실험(finetune_kci.py)에서 달라진 것
  - 과제를 여럿 섞는다. 걸음마다 과제 하나를 골라 그 과제의 쌍으로만 묶음을 만든다(묶음 안 부정 예가 같은 갈래가 되도록).
      --tasks "cite_kk:200,cite_kt:60,cite_tk:40,distill_ke:40,…"   이름:걸음 수. 이름의 끝 두 글자가 (질의 갈래, 후보 갈래).
      cite_*    인용 쌍 (pairs.npz, cite_kt 는 pairs2.npz)
      distill_* 조합 점수(뜻 + 낱말 + 인물·개념어)의 가까운 이웃 — 인용 정답을 쓰지 않는 약한 신호
  - 박사논문은 평가할 때와 같은 꼴로 만든다: (제목 + 공개 태그) ⊕ 본문 조각 평균. 학습할 때는 논문마다 조각 --t-chunks 개를 무작위로 뽑는다.
  - --init 으로 앞서 미세조정한 모델에서 이어서 학습할 수 있다.
  - --hard-neg N: cite_kk 걸음에만, 인용하는 글마다 bge 이웃 10~100위 가운데 인용하지 않은 글 N편을 부정 예로 더한다.
      --hard-neg-file 을 주면 build_hardneg.py 가 만든 목록에서 뽑는다(--hard-neg-kind w 같은 작가·비인용 / n 지금 모델의 이웃 / wn).
      후보가 N편보다 적은 질의에는 아무 글이나 N편을 넣는다(묶음 안 부정 예와 같은 구실).
모든 쌍은 1단계의 엄격한 나눔을 따른다 — val·test 글은 어느 쪽으로도, 부정 예로도 쓰지 않는다.
조각·초록은 학습할 때만 읽고 어디에도 쓰지 않는다.

정해진 걸음마다 val 을 잰다: KCI → KCI(전체 다시 임베딩), KCI ↔ 현장비평 글, 박사논문 → KCI(val 논문만 조각 96개로).
출력(저장소 밖): <out>/<name>/{model.safetensors, config.json, kci_abs.f16.npy, essay_plain.f16.npy, log.json, train.txt} — 마지막 걸음의 것.
실행(torch·transformers 가 있는 파이썬, GPU):
  python -X utf8 recommend/custom/finetune_mix.py --priv … --kci-base … --thesis-docvec … --index <비공개 색인 폴더> \
      --pairs <pairs.npz 폴더> --pairs2 <pairs2.npz> --model <bge-m3 PyTorch 폴더> [--init <이어서 학습할 모델 폴더>] \
      --tokenizer <tokenizer.json> --out <비공개 폴더> --name <이름> --tasks …
"""
import argparse, json, os, sys, time
import numpy as np
import torch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import ft_encoder as F  # noqa: E402
from finetune_kci import hard_negatives  # noqa: E402
from evaluate import evaluate, dense  # noqa: E402
C = B.C

KEEP = 96   # 논문마다 학습·검증에 들고 있을 조각 수(고르게 뽑는다)


def thesis_chunks(index, D, rows, keep=KEEP):
    """비공개 색인에서 주어진 박사논문(글 번호)의 본문 조각을 고르게 keep 개까지. {글 번호: [조각 글…]}"""
    want = {k: D.t_pos[i] for k, i in D.truth["thesis_key_to_id"].items() if i in D.t_pos and D.t_pos[i] in rows}
    buf = {}
    with open(os.path.join(index, "chunks.jsonl"), encoding="utf-8") as f:
        for line in f:
            key = line[9:line.index('"', 9)]                      # {"doc": "<열쇠>", …
            if key not in want: continue
            r = json.loads(line)
            if r["kind"] in ("body", "quote"): buf.setdefault(want[key], []).append(r["text"])
    out = {}
    for r, ts in buf.items():
        if len(ts) > keep: ts = [ts[i] for i in np.linspace(0, len(ts) - 1, keep).round().astype(int)]
        out[r] = ts
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--index", required=True); ap.add_argument("--pairs", required=True); ap.add_argument("--pairs2")
    ap.add_argument("--model", required=True); ap.add_argument("--init"); ap.add_argument("--tokenizer", required=True)
    ap.add_argument("--out", required=True); ap.add_argument("--name", required=True); ap.add_argument("--tasks", required=True)
    ap.add_argument("--batch", type=int, default=128); ap.add_argument("--batch-t", type=int, default=64, help="박사논문이 낀 과제의 묶음 크기")
    ap.add_argument("--t-chunks", type=int, default=3); ap.add_argument("--chunk", type=int, default=8)
    ap.add_argument("--max-len", type=int, default=384); ap.add_argument("--lr", type=float, default=1e-5); ap.add_argument("--wd", type=float, default=0.01)
    ap.add_argument("--tau", type=float, default=0.02); ap.add_argument("--warmup", type=float, default=0.1); ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--hard-neg", type=int, default=0); ap.add_argument("--eval-every", type=int, default=0)
    ap.add_argument("--hard-neg-file", help="build_hardneg.py 가 만든 오답 목록(npz). 주면 bge 이웃 대신 이것을 쓴다")
    ap.add_argument("--hard-neg-kind", default="w", choices=["w", "n", "wn"], help="w 같은 작가·비인용 · n 지금 모델의 이웃 · wn 작가 오답, 없으면 이웃")
    ap.add_argument("--max-steps", type=int, default=0, help="시험용"); ap.add_argument("--no-eval", action="store_true")
    a = ap.parse_args(); t0 = time.time()
    out = os.path.join(os.path.abspath(a.out), a.name)
    assert not out.startswith(os.path.abspath(C.REPO) + os.sep), "출력 폴더는 저장소 밖이어야 한다"
    os.makedirs(out, exist_ok=True)
    logf = open(os.path.join(out, "train.txt"), "a", encoding="utf-8")

    def say(*xs):
        s = " ".join(str(x) for x in xs); print(s, flush=True); logf.write(s + "\n"); logf.flush()

    torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed)
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    dirs, G = B.directions(D); mask = B.splits(D, dirs); by = {d.key: d for d in dirs}
    Z = dict(np.load(os.path.join(a.pairs, "pairs.npz")))
    assert all((Z[f"mask_{t}"] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"
    if a.pairs2: Z.update(np.load(a.pairs2))
    n = {"k": len(D.k_ids), "t": len(D.t_ids), "e": len(D.e_ids)}

    # ---- 과제
    tasks, plan = {}, []
    for spec in a.tasks.split(","):
        name, steps = spec.split(":"); s, d = name[-2], name[-1]
        pa, pp = Z[name + "__a"].astype(np.int64), Z[name + "__p"].astype(np.int64)
        assert (mask[s][pa] == 0).all() and (mask[d][pp] == 0).all(), f"{name}: 학습 쌍에 val·test 글이 들어 있다"
        if "t" in (s, d):
            ok = (D.t_corpus[pa] if s == "t" else True) & (D.t_corpus[pp] if d == "t" else True)
            pa, pp = pa[ok], pp[ok]
        bs = min(a.batch_t if "t" in (s, d) else a.batch, len(pa))
        tasks[name] = {"s": s, "d": d, "a": pa, "p": pp, "bs": bs, "perm": rng.permutation(len(pa)), "at": 0,
                       "known": torch.tensor(np.unique(pa * n[d] + pp), device="cuda")}
        plan += [name] * int(steps)
    plan = [plan[i] for i in rng.permutation(len(plan))]
    if a.max_steps: plan = plan[:a.max_steps]
    total = len(plan)

    # ---- 글
    E = F.Encoder(a.init or a.model, a.tokenizer)
    full = {"k": E.tokenize(D.text["k"], 512), "e": E.tokenize(D.text["e"], 512), "t": E.tokenize(D.text["t"], 512)}
    cut = {t: [E.cut(s, a.max_len) for s in v] for t, v in full.items()}
    t_train = set(int(i) for T in tasks.values() for side, ty in (("a", T["s"]), ("p", T["d"])) if ty == "t" for i in T[side])
    t_val = set(int(q) for q in B.val_queries(by["tk"], mask))
    chunks = {}
    if t_train or (t_val and not a.no_eval):
        texts = thesis_chunks(a.index, D, t_train | (t_val if not a.no_eval else set()))
        for r, ts in texts.items(): chunks[r] = [E.cut(s, a.max_len) for s in E.tokenize(ts, 512)]
        assert t_train <= set(chunks), "본문 조각이 없는 박사논문이 학습 쌍에 있다"
        del texts
    for p in E.model.embeddings.parameters(): p.requires_grad_(False)
    params = [p for p in E.model.parameters() if p.requires_grad]
    desc = ", ".join("{}: {}쌍×{}걸음(묶음 {})".format(k, len(v["a"]), plan.count(k), v["bs"]) for k, v in tasks.items())
    shown = {k: v for k, v in vars(a).items() if k not in ("priv", "kci_base", "thesis_docvec", "index", "pairs", "pairs2", "model", "init", "tokenizer", "out", "tasks", "hard_neg_file")}
    say(f"과제 {desc} · 모두 {total}걸음 · 조각을 읽은 박사논문 {len(chunks)} · 이어서 학습 {'예' if a.init else '아니오'} · 인자 {shown}")

    hn = None
    if a.hard_neg and "cite_kk" in tasks:
        if a.hard_neg_file:
            import build_hardneg as HN
            hn = HN.load(a.hard_neg_file, a.hard_neg_kind)
            assert set(int(q) for q in np.unique(tasks["cite_kk"]["a"])) <= set(hn), "오답 목록이 학습 쌍의 질의를 다 덮지 않는다"
        else:
            hn = hard_negatives(D, C.center(D.K["abs"]), np.unique(tasks["cite_kk"]["a"]), G["A"])
        ok = mask["k"] == 0; hn = {q: v[ok[v]] for q, v in hn.items()}
        say(f"어려운 부정 예({a.hard_neg_kind if a.hard_neg_file else 'bge 이웃'}): 글마다 후보 {np.mean([len(v) for v in hn.values()]):.1f}편 · 후보가 있는 질의 {sum(len(v) >= a.hard_neg for v in hn.values())}/{len(hn)}")

    opt = torch.optim.AdamW(params, lr=a.lr, weight_decay=a.wd)
    wu = max(1, int(total * a.warmup))
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / wu if s < wu else max(0.0, (total - s) / max(1, total - wu)))
    scaler = torch.amp.GradScaler("cuda"); dev = E.dev
    every = a.eval_every or max(1, total // 3)
    kk, ke, ek, tk = by["kk"], by["ke"], by["ek"], by["tk"]
    vq = {d.key: list(B.val_queries(d, mask)) for d in (kk, ke, ek, tk)}

    def val(tag):
        Xk, Xe = E.embed(full["k"]), E.embed(full["e"]); Vk, Ve = C.center(Xk), C.center(Xe)
        res = {}
        for d, Vs, Vd in ((kk, Vk, Vk), (ke, Vk, Ve), (ek, Ve, Vk)):
            res[d.key] = evaluate(vq[d.key], {"m": dense(Vs, Vd)}, {"m": {"m": 1.0}}, d.rel, d.mask)["m"]
        rows = sorted(t_val & set(chunks))
        if rows:      # val 박사논문만 조각 평균으로 만들어 본다(유형 평균은 이 논문들만으로 뺀다 — 지켜보기용)
            T = np.zeros((n["t"], 1024), np.float32); tg = E.embed([full["t"][r] for r in rows])
            for i, r in enumerate(rows): T[r] = tg[i] + C.unit(E.embed(chunks[r]).mean(axis=0, keepdims=True))[0]
            T[rows] = C.center(T[rows])
            res["tk"] = evaluate(rows, {"m": dense(T, Vk)}, {"m": {"m": 1.0}}, tk.rel, tk.mask)["m"]
        say(f"[val {tag}] " + " · ".join(f"{k} hit@10 {r['hit@10']:.4f} r@20 {r['r@20']:.4f} (n={r['n']})" for k, r in res.items()) + f" ({time.time() - t0:.0f}s)")
        return res, Xk, Xe

    def save(Xk, Xe):
        np.save(os.path.join(out, "kci_abs.f16.npy"), Xk.astype(np.float16)); np.save(os.path.join(out, "essay_plain.f16.npy"), Xe.astype(np.float16))
        E.save(out, a.model)

    log = {"args": {k: v for k, v in vars(a).items() if k in ("tasks", "batch", "batch_t", "t_chunks", "max_len", "lr", "tau", "warmup", "seed", "hard_neg", "hard_neg_kind")},
           "init": bool(a.init), "val": []}
    if not a.no_eval:
        r, _, _ = val("시작"); log["val"].append({"step": 0, **r})

    def draw(T):
        if T["at"] + T["bs"] > len(T["perm"]): T["perm"] = rng.permutation(len(T["a"])); T["at"] = 0
        ix = T["perm"][T["at"]:T["at"] + T["bs"]]; T["at"] += T["bs"]
        return T["a"][ix], T["p"][ix]

    def parts(ty, ids, seqs, owner, kind):
        """글 번호들을 토큰 줄 목록에 얹는다. owner = 줄마다 어느 문서 칸인지, kind = 0 통글·태그 / 1 본문 조각."""
        base = len(set(owner)) if owner else 0
        for j, i in enumerate(ids):
            seqs.append(cut[ty][int(i)]); owner.append(base + j); kind.append(0)
            if ty == "t":
                c = chunks[int(i)]
                for x in rng.choice(len(c), min(a.t_chunks, len(c)), replace=False):
                    seqs.append(c[int(x)]); owner.append(base + j); kind.append(1)

    def assemble(R, owner, kind, ndoc):
        """줄 벡터 → 문서 벡터. 박사논문 = 길이1(태그 + 길이1(조각 평균)), 나머지 = 그 줄 그대로."""
        own = torch.as_tensor(owner, device=dev); kd = torch.as_tensor(kind, device=dev)
        head = torch.zeros(ndoc, R.shape[1], device=dev).index_add_(0, own[kd == 0], R[kd == 0])
        if (kd == 1).any():
            body = torch.zeros(ndoc, R.shape[1], device=dev).index_add_(0, own[kd == 1], R[kd == 1])
            has = body.abs().sum(dim=1, keepdim=True) > 0
            head = head + torch.where(has, torch.nn.functional.normalize(body, dim=-1), torch.zeros_like(body))
        return torch.nn.functional.normalize(head, dim=-1)

    step = 0; run = {}
    for name in plan:
        T = tasks[name]; s, d = T["s"], T["d"]
        ai, pi = draw(T); b = len(ai); cand = pi; nneg = 0
        if hn is not None and name == "cite_kk":
            neg = np.array([rng.choice(hn[int(q)], a.hard_neg, replace=False) if len(hn[int(q)]) >= a.hard_neg
                            else rng.integers(0, n["k"], a.hard_neg) for q in ai]).reshape(-1)
            neg = neg[mask["k"][neg] == 0]; cand = np.concatenate([pi, neg]); nneg = len(neg)
        seqs, owner, kind = [], [], []
        parts(s, ai, seqs, owner, kind); parts(d, cand, seqs, owner, kind)
        ndoc = b + len(cand)
        order = np.argsort([-len(x) for x in seqs]); gchunks = [order[c:c + a.chunk] for c in range(0, len(order), a.chunk)]
        R = torch.zeros(len(seqs), 1024, device=dev)
        with torch.no_grad(), torch.autocast("cuda", dtype=torch.float16):       # ① 기울기 없이 전체
            for c in range(0, len(order), a.chunk * 4):
                ix = order[c:c + a.chunk * 4]
                R[torch.as_tensor(ix, device=dev)] = E.forward([seqs[i] for i in ix])
        R.requires_grad_(True)                                                    # ② 줄 벡터에 대한 기울기
        X = assemble(R, owner, kind, ndoc); Ra, Rc = X[:b], X[b:]
        at = torch.as_tensor(ai, device=dev); ct = torch.as_tensor(cand, device=dev)
        bad = torch.isin(at[:, None] * n[d] + ct[None, :], T["known"]) | (ct[:b][:, None] == ct[None, :])
        if s == d: bad |= at[:, None] == ct[None, :]
        eye = torch.zeros_like(bad); eye[torch.arange(b), torch.arange(b)] = True
        tgt = torch.arange(b, device=dev)
        S1 = (Ra @ Rc.T / a.tau).masked_fill(bad & ~eye, -1e4)
        bad2 = torch.isin(at[None, :] * n[d] + ct[:b][:, None], T["known"]) | (at[:, None] == at[None, :])
        if s == d: bad2 |= at[None, :] == ct[:b][:, None]
        S2 = (Rc[:b] @ Ra.T / a.tau).masked_fill(bad2 & ~eye[:, :b], -1e4)
        loss = (torch.nn.functional.cross_entropy(S1, tgt) + torch.nn.functional.cross_entropy(S2, tgt)) / 2
        loss.backward(); g = R.grad.detach()
        opt.zero_grad(set_to_none=True)
        for ix in gchunks:                                                        # ③ 조각마다 다시 임베딩하며 기울기를 흘려보냄
            with torch.autocast("cuda", dtype=torch.float16):
                r = E.forward([seqs[i] for i in ix])
            scaler.scale((r * g[torch.as_tensor(ix, device=dev)]).sum()).backward()
        scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(params, 1.0)
        scaler.step(opt); scaler.update(); sched.step(); step += 1
        acc = float((S1.argmax(1) == tgt).float().mean())
        run.setdefault(name, []).append((float(loss.detach()), acc))
        if step % 10 == 0 or step == 1:
            say(f"step {step}/{total} {name} loss {float(loss.detach()):.4f} 묶음 안 적중 {acc:.3f} 줄 {len(seqs)} 부정 예 {nneg} lr {sched.get_last_lr()[0]:.2e} "
                f"GPU {torch.cuda.max_memory_allocated() / 2 ** 30:.1f}GB {time.time() - t0:.0f}s")
        last = step == total
        if (not a.no_eval and (step % every == 0 or last)) or (a.no_eval and last):
            summ = {k: [round(float(np.mean([x[j] for x in v[-20:]])), 4) for j in (0, 1)] for k, v in run.items()}
            say("최근 손실·묶음 안 적중 " + json.dumps(summ, ensure_ascii=False))
            if a.no_eval:
                if not a.max_steps: save(E.embed(full["k"]), E.embed(full["e"]))
            else:
                r, Xk, Xe = val(f"step {step}"); log["val"].append({"step": step, "train": summ, **r}); save(Xk, Xe)
            json.dump(log, open(os.path.join(out, "log.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    log["seconds"] = round(time.time() - t0)
    json.dump(log, open(os.path.join(out, "log.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    say(f"끝 · {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
