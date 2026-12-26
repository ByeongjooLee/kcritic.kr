# -*- coding: utf-8 -*-
"""학풍 공개 파일에 「교수 사이 유사도 · 연구 분야 군집 · 계보 사이 닮음」을 덧붙인다 (2026-12-12).

순서: export_school_style.py → export_school_style_k20.py → 이 스크립트 (두 번 돌려도 같다). numpy · networkx · scikit-learn.

입력  --prelim  학풍 분석 폴더(vectors.npz 의 prof = 교수 KCI 묶음 벡터, stu = 박사논문 벡터). 저장소 밖, 읽기만 한다.
      --repo    site/data/school-style-public.json 과 site/data/genealogy-library.json 이 있는 체크아웃.
출력  같은 JSON 에
      professors[].near = [[교수 id, z], …]   닮은 교수 TOP 명 (z 큰 순)
      professors[].cluster · theses[].cluster   연구 분야 군집 번호 (크기 순 0…)
      edges[].w                                 교수→교수 지도 간선 두 끝의 z
      clusters = [{i, n, n_theses, topics, lineages}]
      prof_sim = {as_of, top, professors, pairs, sd, edges_weighted, excluded, same_person_pairs, method, check, cluster}
      lineage_net = {as_of, min_theses, unit, nodes, matrix, check, method}

대상 교수 = KCI 묶음이 있고 **지금 학맥 자료(genealogy-library.json)에 있는** 교수. 학풍 표본은 2026-10-29 학맥 기준이라
그 뒤 「현대문학만」 결정으로 빠진 교수(국어학·국어교육·고전 등)가 남아 있는데, 이들은 서로만 닮아 가장 굵은 선을 만들었다.
지도의 점은 그대로 두고 닮음·군집 계산에서만 뺀다.

유사도 = 대상 교수 묶음 벡터에서 **평균 벡터를 뺀 뒤**의 코사인을 교수 쌍 전체의 평균 0·표준편차 1 로 맞춘 값(z).
처음(같은 날 오전)에는 코사인에서 두 교수 각각의 평균을 뺀 이원 잔차를 썼는데, 변두리 교수(누구와도 먼 교수)끼리의 값을 부풀렸다
(닮은 교수 8명 자리의 25%를 하위 15% 교수가 차지, 최대 z 10.8). 평균 벡터를 빼는 쪽은 그런 쏠림이 없고(13%) 지도 관계·동문 쌍의
평균도 더 높다. 같은 이름이고 묶음이 거의 같은(원 코사인 ≥ SAME_COS) 두 노드는 같은 사람이 두 번 들어간 것으로 보고 서로의 이웃에서 뺀다.

군집 = 닮은 교수끼리 이은 연결망(교수마다 z 가 큰 NEIGH 명, z > 0)에서 Louvain. 난수를 바꿔 RUNS 번 돌려 다른 실행과 가장 닮은 실행이 대표.
박사논문은 논문×교수 잔차 유사도의 군집별 평균(군집마다 표준화)이 가장 큰 군집에 둔다.

계보 사이 닮음 = 박사논문 벡터(평균 벡터를 뺀 뒤)끼리의 코사인 z 를 계보 묶음별로 평균한 값. 같은 계보 칸은 지도교수가 다른 논문 쌍만 센다.

벡터·코사인 원값·논문 목록은 싣지 않는다. 군집·계보 설명에 교수 개인의 이름은 싣지 않는다(계보 이름은 이미 공개된 뿌리 교수 이름).
"""
import argparse, io, json, re, sys
from pathlib import Path
import numpy as np

TOP = 8
NEIGH, RUNS, MAX_CLUSTERS = 12, 20, 8   # 군집: 이웃 수 · 실행 횟수 · 색이 여덟 가지뿐이라 군집도 여덟 개까지
SAME_COS = 0.95                         # 같은 이름 + 원 코사인이 이 이상이면 같은 사람의 두 노드
MIN_LIN = 15                            # 계보 연결망: 박사논문이 이만큼 이상인 계보만
PERM = 500


def centred_z(V):
    X = V - V.mean(0); X /= np.linalg.norm(X, axis=1, keepdims=True)
    C = X @ X.T; off = ~np.eye(len(V), dtype=bool)
    sd = float(C[off].std())
    return (C - C[off].mean()) / sd, sd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--prelim', required=True)
    ap.add_argument('--repo', default='.')
    ap.add_argument('--as-of', default=None)
    ap.add_argument('--dry', action='store_true', help='검증 수치만 찍고 파일은 쓰지 않는다')
    a = ap.parse_args()
    import networkx as nx
    from sklearn.metrics import adjusted_rand_score as ari, normalized_mutual_info_score as nmi

    z = np.load(Path(a.prelim) / 'vectors.npz', allow_pickle=False)
    all_pids = [str(x) for x in z['pids']]
    Vall = z['prof'].astype(np.float64); Vall /= np.linalg.norm(Vall, axis=1, keepdims=True)
    out = Path(a.repo) / 'site/data/school-style-public.json'
    D = json.load(io.open(out, encoding='utf-8'))
    P = {p['id']: p for p in D['professors']}
    assert len(all_pids) == sum(1 for p in D['professors'] if p.get('source') == 'kci') and all(p in P for p in all_pids)
    gnodes = {x['id'] for x in json.load(io.open(Path(a.repo) / 'site/data/genealogy-library.json', encoding='utf-8'))['nodes']}
    keep = np.array([p in gnodes for p in all_pids])
    pids = [p for p, k in zip(all_pids, keep) if k]; V = Vall[keep]; n = len(pids)
    idx = {pid: i for i, pid in enumerate(pids)}
    print('professors with a bundle', len(all_pids), '· in the current lineage data', n, '· left out', len(all_pids) - n)

    Z, sd = centred_z(V)
    S = V @ V.T
    same = {(i, j) for i in range(n) for j in range(n) if i != j and P[pids[i]]['name'] == P[pids[j]]['name'] and S[i, j] >= SAME_COS}
    W = Z.copy(); np.fill_diagonal(W, -np.inf)
    for i, j in same: W[i, j] = -np.inf
    print('same person entered twice (pairs):', len(same) // 2)

    # ── 관계별 평균 (검증)
    adv = {p['id']: p.get('advisor') for p in D['professors']}
    root = {p['id']: p.get('root') for p in D['professors']}
    unis = {p['id']: set(p.get('unis') or []) for p in D['professors']}
    edge_pairs = {frozenset((e['s'], e['t'])) for e in D['edges']}
    groups = {'advisor': [], 'sibling': [], 'lineage_other': [], 'same_uni_outside_lineage': [], 'other': []}
    for i in range(n):
        for j in range(i + 1, n):
            if (i, j) in same: continue
            a_, b_ = pids[i], pids[j]
            if frozenset((a_, b_)) in edge_pairs or adv[a_] == b_ or adv[b_] == a_: g = 'advisor'
            elif adv[a_] and adv[a_] == adv[b_]: g = 'sibling'
            elif root[a_] and root[a_] == root[b_]: g = 'lineage_other'
            elif unis[a_] & unis[b_]: g = 'same_uni_outside_lineage'
            else: g = 'other'
            groups[g].append(Z[i, j])
    check = {g: {'pairs': len(v), 'mean_z': round(float(np.mean(v)), 3) if v else None} for g, v in groups.items()}
    print('sd', round(sd, 5), 'pairs', n * (n - 1) // 2)
    for g, c in check.items(): print(' ', g, c)

    # ── 이웃
    order = np.argsort(-W, axis=1, kind='stable')[:, :TOP]
    near = {pids[i]: [[pids[j], round(float(Z[i, j]), 2)] for j in order[i]] for i in range(n)}
    zs = np.array([v[0][1] for v in near.values()])
    print('nearest z: median', np.median(zs), 'max', zs.max(), 'min', zs.min())
    top3 = {a_: {b_ for b_, _ in v[:3]} for a_, v in near.items()}
    print('mutual top-3 pairs', sum(1 for a_, s_ in top3.items() for b_ in s_ if a_ < b_ and a_ in top3[b_]))
    same_root = np.mean([root[a_] == root[v[0][0]] and root[a_] is not None for a_, v in near.items()])
    base_root = np.mean([root[pids[i]] == root[pids[j]] and root[pids[i]] is not None for i in range(n) for j in range(n) if i != j])
    check['nearest_same_lineage'] = round(float(same_root), 3); check['chance_same_lineage'] = round(float(base_root), 3)
    print('nearest in same lineage %.3f (chance %.3f)' % (same_root, base_root))

    # ── 군집 (Louvain, 대표 실행)
    nb = np.argsort(-W, axis=1, kind='stable')[:, :NEIGH]
    G = nx.Graph(); G.add_nodes_from(range(n))
    for i in range(n):
        for j in nb[i]:
            if Z[i, j] > 0: G.add_edge(i, int(j), weight=float(Z[i, j]))
    def labels(part):
        l = np.zeros(n, int)
        for c, mem in enumerate(sorted(part, key=lambda m: (-len(m), min(pids[x] for x in m)))):
            for m in mem: l[m] = c
        return l
    runs = [labels(nx.community.louvain_communities(G, weight='weight', seed=s_)) for s_ in range(RUNS)]
    A = np.array([[ari(runs[i], runs[j]) for j in range(RUNS)] for i in range(RUNS)])
    mean_ari = (A.sum(1) - 1) / (RUNS - 1)
    best = int(np.argmax(np.round(mean_ari, 6)))            # 같은 값이면 앞의 실행
    lab = runs[best]; K = int(lab.max()) + 1
    assert K <= MAX_CLUSTERS, K
    mod = nx.community.modularity(G, [set(np.where(lab == c)[0]) for c in range(K)], weight='weight')
    rng = np.random.default_rng(42)
    roots = [root[p_] or p_ for p_ in pids]
    tops = [P[p_]['topics'][0][0] if P[p_].get('topics') else -1 for p_ in pids]
    perm = lambda x: float(np.mean([nmi(rng.permutation(np.array(x, dtype=object)), lab) for _ in range(200)]))
    cl_check = {'nmi_lineage': round(float(nmi(roots, lab)), 3), 'nmi_lineage_chance': round(perm(roots), 3),
                'nmi_topic': round(float(nmi(tops, lab)), 3), 'nmi_topic_chance': round(perm(tops), 3)}
    print('clusters', K, 'sizes', np.bincount(lab).tolist(), 'modularity', round(mod, 3), 'stability', round(float(mean_ari[best]), 3), cl_check)

    # 박사논문 → 군집: 논문×교수 잔차의 군집별 평균(군집마다 표준화)이 가장 큰 곳
    stu = z['stu'].astype(np.float64); stu /= np.linalg.norm(stu, axis=1, keepdims=True)
    Rt = stu @ V.T
    Rt = Rt - Rt.mean(1, keepdims=True) - Rt.mean(0, keepdims=True) + Rt.mean()
    M = np.stack([Rt[:, lab == c].mean(1) for c in range(K)], axis=1)
    M = (M - M.mean(0)) / M.std(0)
    tlab = M.argmax(1)
    edge_ids = [str(x) for x in z['edge_ids']]
    T = {t['edge']: t for t in D['theses']}
    assert all(e in T for e in edge_ids) and len(T) == len(edge_ids), (len(T), len(edge_ids))
    pairs_adv = [(i, idx[T[e]['advisor']]) for i, e in enumerate(edge_ids) if T[e]['advisor'] in idx]
    same_adv = np.mean([tlab[i] == lab[j] for i, j in pairs_adv])
    base = float(sum((np.bincount(tlab, minlength=K) / len(tlab)) * (np.bincount(lab, minlength=K) / n)))
    print('thesis clusters', np.bincount(tlab, minlength=K).tolist(), 'same as advisor %.3f (chance %.3f)' % (same_adv, base))
    cl_check['thesis_same_as_advisor'] = round(float(same_adv), 3); cl_check['thesis_same_chance'] = round(base, 3)

    # ── 계보 사이 닮음 (박사논문 쌍의 z 를 계보 묶음별로 평균)
    Zs, sd_s = centred_z(stu)
    t_root = np.array([T[e].get('root') or '' for e in edge_ids], dtype=object)
    t_adv = np.array([T[e]['advisor'] for e in edge_ids], dtype=object)
    lin = [l for l in D['lineages'] if int((t_root == l['root']).sum()) >= MIN_LIN]
    lin.sort(key=lambda l: (-int((t_root == l['root']).sum()), l['root']))
    L = len(lin); members = [np.where(t_root == l['root'])[0] for l in lin]
    diff_adv = t_adv[:, None] != t_adv[None, :]
    def block_means(mem):
        B = np.zeros((L, L))
        for x in range(L):
            for y in range(x, L):
                blk = Zs[np.ix_(mem[x], mem[y])]
                if x == y:
                    m = diff_adv[np.ix_(mem[x], mem[x])]             # 같은 계보: 지도교수가 다른 논문 쌍만
                    B[x, x] = blk[m].mean() if m.any() else np.nan
                else: B[x, y] = B[y, x] = blk.mean()
        return B
    B = block_means(members)
    offL = ~np.eye(L, dtype=bool)
    same_advisor_mean = float(Zs[(~diff_adv) & ~np.eye(len(edge_ids), dtype=bool)].mean())
    # 논문 쌍 단위로: 같은 계보(지도교수 다름) 평균 − 다른 계보 평균. 우연 기준은 지도교수 단위로 계보를 섞는다(한 지도교수의 논문은 함께 움직인다)
    in_net = np.concatenate(members); Zn = Zs[np.ix_(in_net, in_net)]; dn = diff_adv[np.ix_(in_net, in_net)]
    advs = sorted(set(t_adv[in_net])); a_of = np.array([advs.index(x) for x in t_adv[in_net]])
    lin_of_adv = np.array([next(x for x in range(L) if t_root[np.where(t_adv == a_)[0][0]] == lin[x]['root']) for a_ in advs])
    def gap_of(la):
        lt = la[a_of]; sl = lt[:, None] == lt[None, :]
        return float(Zn[sl & dn].mean() - Zn[~sl].mean()), float(Zn[sl & dn].mean()), float(Zn[~sl].mean())
    gap, within, between = gap_of(lin_of_adv)
    gaps = [gap_of(rng.permutation(lin_of_adv))[0] for _ in range(PERM)]
    p_gap = float((np.sum(np.array(gaps) >= gap) + 1) / (PERM + 1))
    print('lineages', L, 'theses', [len(m) for m in members])
    print('thesis pairs: same advisor %.3f · same lineage, other advisor %.3f · other lineage %.3f · gap p %.4f (perm %d)' % (same_advisor_mean, within, between, p_gap, len(gaps)))
    # 자리: 닮음이 클수록 가깝게 놓는 고전 MDS(거리 = 가장 큰 닮음 − 닮음) → 0~1000 × 0~600, 그 뒤 겹치는 점을 밀어낸다(이름표 자리)
    Dm = np.where(offL, B[offL].max() - np.where(offL, B, 0), 0.0)
    J = np.eye(L) - 1.0 / L; ev, evec = np.linalg.eigh(-J @ (Dm ** 2) @ J / 2)
    o = np.argsort(-ev)[:2]; xy = evec[:, o] * np.sqrt(np.maximum(ev[o], 0))
    for c_ in range(2):                                              # 부호를 고정한다(고유벡터의 부호는 임의)
        if xy[np.argmax(np.abs(xy[:, c_])), c_] < 0: xy[:, c_] *= -1
    xy = (xy - xy.min(0)) / (xy.max(0) - xy.min(0)) * np.array([1000.0, 600.0])
    for _ in range(400):
        moved = False
        for x in range(L):
            for y in range(x + 1, L):
                dx, dy = xy[y] - xy[x]
                ox, oy = 125 - abs(dx), 78 - abs(dy)
                if ox > 0 and oy > 0:
                    moved = True
                    if ox / 125 < oy / 78: sh = ox / 2 * (1 if dx >= 0 else -1); xy[x, 0] -= sh; xy[y, 0] += sh
                    else: sh = oy / 2 * (1 if dy >= 0 else -1); xy[x, 1] -= sh; xy[y, 1] += sh
        if not moved: break
    xy = (xy - xy.min(0)) / (xy.max(0) - xy.min(0))
    for x in np.argsort(-B[offL].reshape(L, L - 1).max(1))[:6]:
        y = int(np.argmax(np.where(np.arange(L) == x, -9, B[x]))); print('  %s — %s %+.3f' % (lin[x]['name'], lin[y]['name'], B[x, y]))
    if a.dry: return

    # ── 쓰기
    for p in D['professors']:
        if p['id'] in idx: p['near'] = near[p['id']]; p['cluster'] = int(lab[idx[p['id']]])
        else: p.pop('near', None); p.pop('cluster', None)
    for i, e in enumerate(edge_ids): T[e]['cluster'] = int(tlab[i])
    n_w = 0
    for e in D['edges']:
        if e['s'] in idx and e['t'] in idx: e['w'] = round(float(Z[idx[e['s']], idx[e['t']]]), 2); n_w += 1
        else: e.pop('w', None)
    overall = {}; n_top_all = 0
    for pid in pids:
        if P[pid].get('topics'): n_top_all += 1
        for k_, v in P[pid].get('topics') or []: overall[k_] = overall.get(k_, 0) + v
    rootname = {l['root']: l['name'] for l in D['lineages']}
    clusters = []
    for c in range(K):
        mem = [pids[i] for i in range(n) if lab[i] == c]
        tw = {}; nt = 0
        for m in mem:
            if P[m].get('topics'): nt += 1
            for k_, v in P[m].get('topics') or []: tw[k_] = tw.get(k_, 0) + v
        # 주제: 군집 평균 비중과 전체 평균 비중의 차가 큰 순(이 군집을 다른 군집과 가르는 주제), 셋까지
        dist = sorted(((k_, v / max(1, nt), v / max(1, nt) - overall.get(k_, 0) / max(1, n_top_all)) for k_, v in tw.items()), key=lambda x: (-x[2], x[0]))
        dist = [d_ for d_ in dist if d_[2] > 0][:3]
        ln_ = {}
        for m in mem:
            if P[m].get('root') in rootname: ln_[P[m]['root']] = ln_.get(P[m]['root'], 0) + 1
        clusters.append({'i': c, 'n': len(mem), 'n_theses': int((tlab == c).sum()),
                         'topics': [[int(k_), round(sh, 4), round(d_, 4)] for k_, sh, d_ in dist],
                         'lineages': sorted(([r_, c_] for r_, c_ in ln_.items()), key=lambda x: (-x[1], x[0]))[:5]})
    D['clusters'] = clusters
    D['prof_sim'] = {
        'as_of': a.as_of or D.get('as_of'), 'top': TOP, 'professors': n, 'pairs': n * (n - 1) // 2, 'sd': round(sd, 5),
        'edges_weighted': n_w, 'excluded': len(all_pids) - n, 'same_person_pairs': len(same) // 2,
        'method': '대상 = KCI 묶음이 있고 지금 학맥 자료에 있는 교수. 교수 묶음 벡터(bge-m3, 논문 벡터의 평균)에서 평균 벡터를 뺀 뒤의 코사인을 교수 쌍 전체의 평균 0·표준편차 1 로 맞춘 값(z). '
                  '평균 벡터를 빼는 것은 묶음이 일반적인 교수가 누구와도 가깝게 나오는 것을 걷어내기 위해서다. 교수마다 z 가 큰 %d명만 싣는다. '
                  '같은 이름이고 묶음이 거의 같은 두 노드는 같은 사람으로 보고 서로의 이웃에서 뺀다. KCI 묶음이 없는 상위 지도교수와 지금 학맥 자료에 없는 교수는 계산하지 않는다' % TOP,
        'check': check,
        'cluster': {'neighbours': NEIGH, 'runs': RUNS, 'n': K, 'modularity': round(float(mod), 3), 'stability': round(float(mean_ari[best]), 3), 'check': cl_check,
                    'method': '닮은 교수끼리 이은 연결망(교수마다 z 가 큰 %d명, z > 0)에서 Louvain 으로 찾은 덩어리. 난수를 바꿔 %d번 돌려 다른 실행과 가장 닮은 실행을 대표로 삼았다(stability = 다른 실행과의 ARI 평균). '
                              '박사논문은 논문×교수 잔차 유사도의 군집별 평균이 가장 큰 군집에 둔다. 군집의 주제는 군집 평균 비중이 전체 평균보다 큰 순서로 셋' % (NEIGH, RUNS)},
    }
    D['lineage_net'] = {
        'as_of': a.as_of or D.get('as_of'), 'min_theses': MIN_LIN, 'unit': '박사논문 쌍 닮음의 표준편차',
        'nodes': [{'root': l['root'], 'n_theses': int(len(members[x])), 'n_advisors': int(len(set(t_adv[members[x]]))),
                   'x': round(float(xy[x, 0]) * 1000, 1), 'y': round(float(xy[x, 1]) * 600, 1),
                   'within': None if np.isnan(B[x, x]) else round(float(B[x, x]), 3)} for x, l in enumerate(lin)],
        'matrix': [[None if (x == y) else round(float(B[x, y]), 3) for y in range(L)] for x in range(L)],
        'check': {'same_advisor': round(same_advisor_mean, 3), 'same_lineage_other_advisor': round(within, 3), 'other_lineage': round(between, 3),
                  'gap_p': round(p_gap, 4), 'permutations': len(gaps)},
        'method': '박사논문 벡터(bge-m3)에서 평균 벡터를 뺀 뒤의 코사인을 논문 쌍 전체의 평균 0·표준편차 1 로 맞추고, 두 계보의 논문 쌍 평균을 그 계보 사이의 닮음으로 삼았다. '
                  'within = 같은 계보 안에서 지도교수가 다른 논문 쌍의 평균. 박사논문이 %d편 이상인 계보만 싣는다. gap_p = 지도교수 단위로 계보를 %d번 섞었을 때 '
                  '(같은 계보 − 다른 계보) 차이가 이만큼 나올 비율. 자리(x, y)는 닮은 계보가 가까이 오게 놓은 뒤(다차원 척도법) 겹치는 점을 밀어낸 것이라 거리는 상대적이다' % (MIN_LIN, PERM),
    }
    text = json.dumps(D, ensure_ascii=False, separators=(',', ':'))
    assert not re.search(r'(?<![A-Za-z])[A-Za-z]:[\\/]|onedrive|[\\/]Users[\\/]', text, re.I), '로컬 경로가 섞였다'
    io.open(out, 'w', encoding='utf-8', newline='\n').write(text)
    print('wrote', out, len(text), 'edges weighted', n_w)


if __name__ == '__main__':
    sys.exit(main())
