# -*- coding: utf-8 -*-
"""맞춤 임베딩 1단계 — bge-m3 벡터 위에 얹는 변환층(어댑터) 학습.

bge-m3 는 그대로 두고, 이미 만들어 둔 문서 벡터 x 를 f(x) = normalize(x + A·x) 로 옮기는 행렬 A 만 배운다(처음에는 A = 0, 곧 bge 그대로).
손실: 같은 묶음 안의 다른 글을 부정 예로 쓰는 대조 학습(InfoNCE, 양방향). 한 묶음은 한 과제의 쌍으로만 채운다
(갈래가 섞이면 「갈래가 다르다」는 것만 배워도 풀리기 때문).
모델 고르기: 검증 질의(val)에서 세 묶음(KCI끼리 · 박사논문 → 학술 · 현장비평이 낀 방향)의 재현율@20 평균이 가장 높은 시점의 A 를 남긴다. test 질의는 여기서 보지 않는다.

출력(저장소 밖): <name>.npz (A — 선형일 때), <name>.vec.npz (--dump-vectors: 변환한 세 갈래 벡터), <name>.log.json

실행(torch 가 있는 파이썬):
  python -X utf8 recommend/custom/train_adapter.py --priv <시안 비공개 폴더> --thesis-docvec <doc_vectors.json> --pairs <build_pairs 출력 폴더> \
      --name <실행 이름> --tasks cite,weak_k_title,distill [--rank 0] [--steps 3000] [--lr 3e-4] [--wd 0.05] [--batch 2048] [--tau 0.05]
"""
import argparse, json, os, sys, time
import numpy as np
import torch
import torch.nn.functional as F

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import base as B  # noqa: E402
from evaluate import evaluate, dense  # noqa: E402
C = B.C

SPACE = {  # 과제 → (anchor 쪽 벡터, positive 쪽 벡터). 이름이 없는 인용·이웃 과제는 끝 두 글자가 갈래다
    "weak_k_title": ("k_title", "k"), "weak_e_title": ("e_title", "e"), "weak_e_concepts": ("e_concepts", "e"),
    "weak_t_title": ("t_title", "t"), "weak_t_tags": ("t_tags", "t_body"), "weak_cocite": ("k", "k"),
}
TYPE = lambda space: space[0]          # 벡터 이름의 첫 글자 = 갈래(k·t·e)


class Adapter(torch.nn.Module):
    def __init__(self, dim=1024, rank=0, mlp=0, per_type=False):
        super().__init__()
        self.kinds = ["k", "t", "e"] if per_type else ["all"]
        self.rank, self.mlp = rank, mlp
        P = torch.nn.ParameterDict
        if mlp:
            self.W1 = P({k: torch.nn.Parameter(torch.randn(mlp, dim) / dim ** 0.5) for k in self.kinds})
            self.b1 = P({k: torch.nn.Parameter(torch.zeros(mlp)) for k in self.kinds})
            self.W2 = P({k: torch.nn.Parameter(torch.zeros(dim, mlp)) for k in self.kinds})
        elif rank:
            self.U = P({k: torch.nn.Parameter(torch.zeros(dim, rank)) for k in self.kinds})
            self.V = P({k: torch.nn.Parameter(torch.randn(dim, rank) / dim ** 0.5) for k in self.kinds})
        else:
            self.A = P({k: torch.nn.Parameter(torch.zeros(dim, dim)) for k in self.kinds})

    def forward(self, x, kind, drop=0.0):
        k = kind if len(self.kinds) > 1 else "all"
        h = F.dropout(x, drop, self.training) if drop else x
        if self.mlp: d = F.gelu(h @ self.W1[k].T + self.b1[k]) @ self.W2[k].T
        elif self.rank: d = (h @ self.V[k]) @ self.U[k].T
        else: d = h @ self.A[k].T
        return F.normalize(x + d, dim=-1)

    def matrix(self, k="all"):
        return (self.U[k] @ self.V[k].T) if self.rank else self.A[k]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--priv", required=True); ap.add_argument("--thesis-docvec", required=True)
    ap.add_argument("--pairs", required=True); ap.add_argument("--out"); ap.add_argument("--name", required=True)
    ap.add_argument("--tasks", default="cite", help="쉼표로 나눈 과제 머리말(cite, relaxed, weak_k_title, weak_cocite, distill, distill_ek …)")
    ap.add_argument("--rank", type=int, default=0); ap.add_argument("--mlp", type=int, default=0); ap.add_argument("--per-type", action="store_true")
    ap.add_argument("--steps", type=int, default=3000); ap.add_argument("--eval-every", type=int, default=250)
    ap.add_argument("--lr", type=float, default=3e-4); ap.add_argument("--wd", type=float, default=0.05)
    ap.add_argument("--batch", type=int, default=2048); ap.add_argument("--tau", type=float, default=0.05)
    ap.add_argument("--drop", type=float, default=0.0); ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--task-weight", default="", help="과제 머리말=배수,… (뽑힐 확률에 곱한다)")
    ap.add_argument("--dump-vectors", action="store_true")
    a = ap.parse_args(); t0 = time.time()
    out = a.out or a.pairs; os.makedirs(out, exist_ok=True)
    torch.manual_seed(a.seed); rng = np.random.default_rng(a.seed)
    dev = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    D = C.load(a.priv, None, a.thesis_docvec)
    V, aux = B.base_vectors(D)
    L = B.essay_layers(C.REPO, len(D.e_ids))
    X = {**V, **aux, "e_title": C.center(L["title"]), "e_concepts": C.center(L["concepts"])}
    Xg = {k: torch.tensor(v, device=dev) for k, v in X.items()}
    dirs, G = B.directions(D)
    Z = np.load(os.path.join(a.pairs, "pairs.npz"))
    mask = {t: Z[f"mask_{t}"] for t in "kte"}
    assert all((B.splits(D, dirs)[t] == mask[t]).all() for t in "kte"), "pairs.npz 의 나눔이 지금 자료와 다르다"

    names = sorted({k.split("__")[0] for k in Z.files if "__" in k})
    want = [n for n in names if any(n == p or n.startswith(p + "_") for p in a.tasks.split(","))]
    if "relaxed" not in a.tasks: want = [n for n in want if not n.startswith("relaxed")]
    mult = dict((kv.split("=")[0], float(kv.split("=")[1])) for kv in a.task_weight.split(",") if kv)
    tasks = []
    for n in want:
        ai, pi = Z[n + "__a"], Z[n + "__p"]
        if not len(ai): continue
        s, d = SPACE.get(n) or (n[-2], n[-1])
        if not n.startswith("relaxed"):      # 엄격 나눔 확인: val·test 글이 쌍에 없어야 한다
            assert (mask[TYPE(s)][ai] == 0).all() and (mask[TYPE(d)][pi] == 0).all(), n
        nd = len(X[d])
        known = torch.tensor(np.unique(ai.astype(np.int64) * nd + pi), device=dev)
        w = len(ai) ** 0.5 * next((m for p, m in mult.items() if n == p or n.startswith(p)), 1.0)
        tasks.append(dict(name=n, s=s, d=d, a=torch.tensor(ai, device=dev, dtype=torch.long), p=torch.tensor(pi, device=dev, dtype=torch.long),
                          known=known, nd=nd, w=w, same=(s == d)))
    prob = np.array([t["w"] for t in tasks]); prob /= prob.sum()
    print("과제:", ", ".join(f"{t['name']}({len(t['a'])}, {p:.2f})" for t, p in zip(tasks, prob)), flush=True)

    model = Adapter(rank=a.rank, mlp=a.mlp, per_type=a.per_type).to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=a.wd)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=a.steps, pct_start=0.1)
    vq = {d.key: B.val_queries(d, mask) for d in dirs if d.key not in ("kk_graph", "tk_graph")}
    vdirs = [d for d in dirs if d.key in vq and len(vq[d.key])]

    @torch.no_grad()
    def adapted():
        model.eval()
        return {t: model(Xg[t], t).cpu().numpy() for t in "kte"}

    def validate():
        Va = adapted(); res = {}
        for d in vdirs:
            r = evaluate(list(vq[d.key]), {"x": dense(Va[d.src], Va[d.dst])}, {"x": {"x": 1.0}}, d.rel, d.mask)["x"]
            res[d.key] = {"n": r["n"], "hit@10": r["hit@10"], "r@10": r["r@10"], "r@20": r["r@20"], "mrr": r["mrr"]}
        res["_macro_r@20"] = round(float(np.mean([res[d.key]["r@20"] for d in vdirs])), 4)
        res["_macro_hit@10"] = round(float(np.mean([res[d.key]["hit@10"] for d in vdirs])), 4)
        # 고르는 기준: 세 묶음(KCI끼리 · 박사논문 → 학술 · 현장비평이 낀 방향)의 평균. 현장비평 쪽은 질의가 적어 한 묶음으로 합친다
        grp = lambda ks: float(np.mean([res[k]["r@20"] for k in ks if k in res]))
        res["_sel"] = round((grp(["kk"]) + grp(["tk", "tt"]) + grp(["te", "ke", "et", "ek"])) / 3, 4)
        return res

    log = {"args": vars(a), "tasks": {t["name"]: len(t["a"]) for t in tasks}, "val": []}
    best = (-1, None, None)
    def check(step):
        nonlocal best
        r = validate(); r["_step"] = step; log["val"].append(r)
        print(f"step {step:5d} sel {r['_sel']:.4f} macro r@20 {r['_macro_r@20']:.4f} hit@10 {r['_macro_hit@10']:.4f} | " +
              " ".join(f"{d.key} {r[d.key]['r@20']:.3f}" for d in vdirs) + f" | {time.time() - t0:.0f}s", flush=True)
        if r["_sel"] > best[0]:
            best = (r["_sel"], step, {k: v.detach().clone() for k, v in model.state_dict().items()})
    check(0)
    for step in range(1, a.steps + 1):
        model.train()
        t = tasks[rng.choice(len(tasks), p=prob)]
        n = len(t["a"]); sel = torch.tensor(rng.choice(n, size=min(a.batch, n), replace=False), device=dev)
        ai, pi = t["a"][sel], t["p"][sel]
        za = model(Xg[t["s"]][ai], TYPE(t["s"]), a.drop); zp = model(Xg[t["d"]][pi], TYPE(t["d"]), a.drop)
        logits = za @ zp.T / a.tau
        # 부정 예에서 뺄 칸: 알려진 긍정 쌍, 같은 글이 겹친 칸
        bad = torch.isin(ai[:, None] * t["nd"] + pi[None, :], t["known"]) | (pi[:, None] == pi[None, :]) | (ai[:, None] == ai[None, :])
        if t["same"]: bad |= (ai[:, None] == pi[None, :]) | torch.isin(pi[:, None] * t["nd"] + ai[None, :], t["known"])
        bad.fill_diagonal_(False)
        logits = logits.masked_fill(bad, -1e4)
        y = torch.arange(len(sel), device=dev)
        loss = (F.cross_entropy(logits, y) + F.cross_entropy(logits.T, y)) / 2
        opt.zero_grad(set_to_none=True); loss.backward(); opt.step(); sched.step()
        if step % a.eval_every == 0 or step == a.steps: check(step)
    model.load_state_dict(best[2])
    log["best"] = {"step": best[1], "sel": best[0], **next(v for v in log["val"] if v["_step"] == best[1])}; log["seconds"] = round(time.time() - t0)
    if not a.mlp and not a.per_type:
        np.savez(os.path.join(out, a.name + ".npz"), A=model.matrix().detach().cpu().numpy().astype(np.float32))
    if a.dump_vectors or a.mlp or a.per_type:
        Va = adapted(); np.savez(os.path.join(out, a.name + ".vec.npz"), **{t: v.astype(np.float16) for t, v in Va.items()})
    json.dump(log, open(os.path.join(out, a.name + ".log.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    b = log["best"]; z = log["val"][0]
    print(f"best step {best[1]} sel {best[0]:.4f} (bge {z['_sel']:.4f}) | " + " ".join(f"{d.key} {z[d.key]['r@20']:.3f}→{b[d.key]['r@20']:.3f}" for d in vdirs) + f" | {time.time() - t0:.0f}s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
