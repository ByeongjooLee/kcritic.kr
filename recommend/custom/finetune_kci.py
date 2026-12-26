# -*- coding: utf-8 -*-
"""맞춤 임베딩 2단계 판별 실험 — bge-m3 자체를 KCI 인용 쌍으로 미세조정한다(KCI 논문만).

물음: 미세조정한 임베딩 「단독」이 지금의 조합 점수(뜻 + 낱말 + 인물·개념어)를 넘는가.
학습 쌍 = 1단계의 엄격한 나눔에서 남은 KCI → KCI 인용 쌍(pairs.npz 의 cite_kk). test·val 글은 어느 쪽으로도 들어 있지 않다.
글 = 제목 + 초록(1단계·시안의 KCI 벡터와 같은 글). 초록은 학습할 때만 읽고 어디에도 쓰지 않는다.

방법
  - 대조 학습(양방향 InfoNCE), 묶음 안의 다른 글이 부정 예. 알려진 인용 쌍·같은 글은 부정 예에서 뺀다.
  - 12GB GPU 에서 묶음을 크게 쓰려고 기울기 캐시를 쓴다: ① 기울기 없이 묶음 전체를 임베딩 → ② 벡터에 대한 기울기를 구함
    → ③ 조각마다 다시 임베딩하면서 그 기울기를 흘려보냄. 두 번 임베딩한 값이 같도록 드롭아웃은 끈다.
  - 낱말 임베딩 층은 얼린다(모델의 절반이며 얼려야 메모리에 들어간다).
  - --hard-neg N: 인용하는 글마다 bge 이웃 10~100위 가운데 인용하지 않았고 더 늦게 나오지 않은 글 N편을 부정 예로 더한다.
  - 정해진 걸음마다 KCI 전체를 다시 임베딩해 val 질의로 잰다. 가장 좋은 시점의 벡터와 가중치를 남긴다.

출력(저장소 밖): <out>/<name>/{model.safetensors, config.json, kci_abs.f16.npy, log.json}
실행(torch·transformers 가 있는 파이썬, GPU):
  python -X utf8 recommend/custom/finetune_kci.py --priv … --kci-base … --thesis-docvec … --pairs <pairs.npz 폴더> \
      --model <bge-m3 PyTorch 폴더> --tokenizer <tokenizer.json> --out <비공개 폴더> --name <이름>
"""
import argparse, json, math, os, sys, time
import numpy as np
import torch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
import ft_encoder as F  # noqa: E402
from evaluate import evaluate, dense  # noqa: E402
C = B.C


def hard_negatives(D, V, anchors, A, lo=10, hi=100, dev="cuda"):
    """인용하는 글마다 bge 이웃 lo~hi 위 가운데 인용하지 않았고 더 늦게 나오지 않은 글. {글 번호: 후보 배열}"""
    X = torch.tensor(V, device=dev); year = torch.tensor(D.k_year, device=dev)
    out = {}
    for s in range(0, len(anchors), 2048):
        idx = torch.tensor(anchors[s:s + 2048], device=dev)
        S = X[idx] @ X.T
        S[(year[None, :] > year[idx][:, None]) | (year[None, :] <= 0)] = -2.0
        S[torch.arange(len(idx), device=dev), idx] = -2.0
        top = torch.topk(S, hi, dim=1).indices[:, lo:].cpu().numpy()
        for a, row in zip(anchors[s:s + 2048], top):
            cited = set(A[a].indices)
            out[int(a)] = np.array([j for j in row if j not in cited], np.int64)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--kci-base", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--model", required=True); ap.add_argument("--tokenizer", required=True)
    ap.add_argument("--out", required=True); ap.add_argument("--name", required=True)
    ap.add_argument("--epochs", type=float, default=3.0); ap.add_argument("--batch", type=int, default=128); ap.add_argument("--chunk", type=int, default=8)
    ap.add_argument("--max-len", type=int, default=384); ap.add_argument("--lr", type=float, default=1e-5); ap.add_argument("--wd", type=float, default=0.01)
    ap.add_argument("--tau", type=float, default=0.02); ap.add_argument("--warmup", type=float, default=0.1); ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--hard-neg", type=int, default=0); ap.add_argument("--freeze-layers", type=int, default=0)
    ap.add_argument("--eval-every", type=int, default=0, help="걸음 수. 0 이면 한 바퀴마다")
    ap.add_argument("--max-steps", type=int, default=0, help="시험용: 이만큼만 돌고 멈춘다"); ap.add_argument("--no-eval", action="store_true")
    a = ap.parse_args(); t0 = time.time()
    out = os.path.join(os.path.abspath(a.out), a.name)
    assert not out.startswith(os.path.abspath(C.REPO) + os.sep), "출력 폴더는 저장소 밖이어야 한다"
    os.makedirs(out, exist_ok=True)
    logf = open(os.path.join(out, "train.txt"), "a", encoding="utf-8")

    def say(*xs):
        s = " ".join(str(x) for x in xs); print(s, flush=True); logf.write(s + "\n"); logf.flush()

    torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed)
    D = C.load(a.priv, a.kci_base, a.thesis_docvec)
    dirs, G = B.directions(D); mask = B.splits(D, dirs)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    assert (Z["mask_k"] == mask["k"]).all(), "pairs.npz 의 나눔이 지금 자료와 다르다"
    pa, pp = Z["cite_kk__a"].astype(np.int64), Z["cite_kk__p"].astype(np.int64)
    assert (mask["k"][pa] == 0).all() and (mask["k"][pp] == 0).all(), "학습 쌍에 val·test 글이 들어 있다"
    kk = next(d for d in dirs if d.key == "kk"); vq = list(B.val_queries(kk, mask))
    nk = len(D.k_ids)

    E = F.Encoder(a.model, a.tokenizer)
    seqs = E.tokenize(D.text["k"], 512)
    train_seqs = [E.cut(s, a.max_len) for s in seqs]
    for p in E.model.embeddings.parameters(): p.requires_grad_(False)
    for layer in E.model.encoder.layer[:a.freeze_layers]:
        for p in layer.parameters(): p.requires_grad_(False)
    params = [p for p in E.model.parameters() if p.requires_grad]
    say(f"학습 쌍 {len(pa)} · val 질의 {len(vq)} · 학습하는 값 {sum(p.numel() for p in params) / 1e6:.0f}M · 인자 {vars(a)}")

    hn = None
    if a.hard_neg:
        V0 = C.center(D.K["abs"]); hn = hard_negatives(D, V0, np.unique(pa), G["A"])
        ok = mask["k"] == 0
        hn = {q: v[ok[v]] for q, v in hn.items()}                    # 부정 예로도 val·test 글은 쓰지 않는다
        say(f"어려운 부정 예: 글마다 후보 {np.mean([len(v) for v in hn.values()]):.1f}편")

    steps_per_epoch = len(pa) // a.batch
    total = a.max_steps or int(steps_per_epoch * a.epochs)
    every = a.eval_every or steps_per_epoch
    opt = torch.optim.AdamW(params, lr=a.lr, weight_decay=a.wd)
    wu = max(1, int(total * a.warmup))
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: (s + 1) / wu if s < wu else max(0.0, (total - s) / max(1, total - wu)))
    scaler = torch.amp.GradScaler("cuda")
    known = torch.tensor(np.unique(pa * nk + pp), device=E.dev)
    dev = E.dev

    def val(tag):
        X = E.embed(seqs); Vc = C.center(X)
        r = evaluate(vq, {"m": dense(Vc, Vc)}, {"m": {"m": 1.0}}, kk.rel, kk.mask)["m"]
        say(f"[val {tag}] hit@10 {r['hit@10']:.4f} r@20 {r['r@20']:.4f} mrr {r['mrr']:.4f} ({time.time() - t0:.0f}s)")
        return r, X

    log = {"args": vars(a), "val": []}
    best = (-1.0, None)
    if not a.no_eval:
        Vb = C.center(D.K["abs"])
        r0 = evaluate(vq, {"m": dense(Vb, Vb)}, {"m": {"m": 1.0}}, kk.rel, kk.mask)["m"]
        say(f"[val bge] hit@10 {r0['hit@10']:.4f} r@20 {r0['r@20']:.4f} mrr {r0['mrr']:.4f}")
        log["val"].append({"step": 0, **r0})

    step = 0; run = []
    while step < total:
        perm = rng.permutation(len(pa))
        for s in range(0, len(perm) - a.batch + 1, a.batch):
            if step >= total: break
            ai, pi = pa[perm[s:s + a.batch]], pp[perm[s:s + a.batch]]
            docs = np.concatenate([ai, pi]); nneg = 0
            if hn is not None:
                neg = np.array([rng.choice(hn[int(q)], a.hard_neg, replace=False) if len(hn[int(q)]) >= a.hard_neg
                                else rng.integers(0, nk, a.hard_neg) for q in ai]).reshape(-1)
                neg = neg[mask["k"][neg] == 0]; docs = np.concatenate([docs, neg]); nneg = len(neg)
            order = np.argsort([-len(train_seqs[d]) for d in docs])
            chunks = [order[c:c + a.chunk] for c in range(0, len(order), a.chunk)]
            # ① 기울기 없이 전체 임베딩
            R = torch.zeros(len(docs), 1024, device=dev)
            with torch.no_grad(), torch.autocast("cuda", dtype=torch.float16):
                for c in range(0, len(order), a.chunk * 4):
                    ix = order[c:c + a.chunk * 4]
                    R[torch.as_tensor(ix, device=dev)] = E.forward([train_seqs[docs[i]] for i in ix])
            # ② 벡터에 대한 기울기
            R.requires_grad_(True)
            b = len(ai); Ra, Rc = R[:b], R[b:]                      # Rc = 정답 b 편 + 어려운 부정 예
            at = torch.as_tensor(ai, device=dev); ct = torch.as_tensor(docs[b:], device=dev)
            S = Ra @ Rc.T / a.tau
            bad = torch.isin(at[:, None] * nk + ct[None, :], known) | (at[:, None] == ct[None, :])
            bad |= ct[:b][:, None] == ct[None, :]                    # 같은 글이 다른 줄의 정답이면 부정 예가 아니다
            eye = torch.zeros_like(bad); eye[torch.arange(b), torch.arange(b)] = True
            S1 = S.masked_fill(bad & ~eye, -1e4)
            tgt = torch.arange(b, device=dev)
            loss = torch.nn.functional.cross_entropy(S1, tgt)
            # 반대 방향: 인용되는 글 → 인용하는 글
            S2 = (Rc[:b] @ Ra.T / a.tau)
            bad2 = torch.isin(at[None, :] * nk + ct[:b][:, None], known) | (at[None, :] == ct[:b][:, None]) | (at[:, None] == at[None, :])
            S2 = S2.masked_fill(bad2 & ~eye[:, :b], -1e4)
            loss = (loss + torch.nn.functional.cross_entropy(S2, tgt)) / 2
            loss.backward(); g = R.grad.detach()
            # ③ 조각마다 다시 임베딩하며 기울기를 흘려보냄
            opt.zero_grad(set_to_none=True)
            for ix in chunks:
                with torch.autocast("cuda", dtype=torch.float16):
                    r = E.forward([train_seqs[docs[i]] for i in ix])
                scaler.scale((r * g[torch.as_tensor(ix, device=dev)]).sum()).backward()
            scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(params, 1.0)
            scaler.step(opt); scaler.update(); sched.step(); step += 1
            run.append(float(loss.detach()))
            if step % 10 == 0 or step == 1:
                acc = float((S1.argmax(1) == tgt).float().mean())
                say(f"step {step}/{total} loss {np.mean(run[-10:]):.4f} 묶음 안 적중 {acc:.3f} 부정 예 {nneg} lr {sched.get_last_lr()[0]:.2e} 눈금 {scaler.get_scale():.0f} "
                    f"GPU {torch.cuda.max_memory_allocated() / 2 ** 30:.1f}GB {time.time() - t0:.0f}s")
            if not a.no_eval and (step % every == 0 or step == total):
                r, X = val(f"step {step}")
                log["val"].append({"step": step, "loss": round(float(np.mean(run[-every:])), 4), **r})
                if r["r@20"] > best[0]:
                    best = (r["r@20"], step)
                    np.save(os.path.join(out, "kci_abs.f16.npy"), X.astype(np.float16)); E.save(out, a.model)
                json.dump(log, open(os.path.join(out, "log.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    log["best"] = {"r@20": best[0], "step": best[1]}; log["seconds"] = round(time.time() - t0)
    json.dump(log, open(os.path.join(out, "log.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    say(f"끝. 가장 좋은 시점 step {best[1]} r@20 {best[0]} · {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
