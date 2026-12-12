# -*- coding: utf-8 -*-
"""학풍 공개 파일에 「교수 사이 유사도」를 덧붙인다 (2026-12-12).

순서: export_school_style.py → export_school_style_k20.py → 이 스크립트 (두 번 돌려도 같다).

입력  --prelim  학풍 분석 폴더(vectors.npz 의 prof = 교수 KCI 묶음 벡터, pids). 저장소 밖, 읽기만 한다.
      --repo    site/data/school-style-public.json 이 있는 체크아웃.
출력  같은 JSON 에
      professors[].near = [[교수 id, z], …]   닮은 교수 TOP 명 (z 큰 순)
      edges[].w                                교수→교수 지도 간선 두 끝의 z (둘 다 묶음이 있을 때만)
      prof_sim = {as_of, top, pairs, sd, method, check}

유사도 = 교수 묶음 벡터끼리의 코사인에서 두 교수 각각의 평균을 뺀 잔차(이원 잔차)를 표준편차로 나눈 값(z).
코사인을 그대로 쓰지 않는 까닭: 묶음이 '일반적'인 교수는 누구와도 가깝게 나온다(논문×교수 분석과 같은 처리).
벡터·코사인 원값·논문 목록은 싣지 않는다. 이웃 TOP 명의 z 만으로는 벡터를 되짚을 수 없다.
"""
import argparse, io, json, sys
from pathlib import Path
import numpy as np

TOP = 8


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--prelim', required=True)
    ap.add_argument('--repo', default='.')
    ap.add_argument('--as-of', default=None)
    ap.add_argument('--dry', action='store_true', help='검증 수치만 찍고 파일은 쓰지 않는다')
    a = ap.parse_args()

    z = np.load(Path(a.prelim) / 'vectors.npz', allow_pickle=False)
    pids = [str(x) for x in z['pids']]
    V = z['prof'].astype(np.float64)
    V /= np.linalg.norm(V, axis=1, keepdims=True)
    n = len(pids)
    S = V @ V.T
    off = ~np.eye(n, dtype=bool)
    row = (S.sum(1) - 1.0) / (n - 1)                     # 자기 자신을 뺀 평균
    grand = S[off].mean()
    R = S - row[:, None] - row[None, :] + grand          # 이원 잔차
    sd = float(R[off].std())
    Z = R / sd
    np.fill_diagonal(Z, -np.inf)

    out = Path(a.repo) / 'site/data/school-style-public.json'
    D = json.load(io.open(out, encoding='utf-8'))
    P = {p['id']: p for p in D['professors']}
    idx = {pid: i for i, pid in enumerate(pids)}
    have = [pid for pid in pids if pid in P]
    assert len(have) == n == sum(1 for p in D['professors'] if p.get('source') == 'kci'), (len(have), n)

    # ── 관계별 평균 (검증): 지도 간선 · 동문 · 같은 계보 · 계보 밖 같은 대학 · 그 밖
    adv = {p['id']: p.get('advisor') for p in D['professors']}
    root = {p['id']: p.get('root') for p in D['professors']}
    unis = {p['id']: set(p.get('unis') or []) for p in D['professors']}
    edge_pairs = {frozenset((e['s'], e['t'])) for e in D['edges']}
    groups = {'advisor': [], 'sibling': [], 'lineage_other': [], 'same_uni_outside_lineage': [], 'other': []}
    for i in range(n):
        for j in range(i + 1, n):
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
    order = np.argsort(-Z, axis=1)[:, :TOP]
    near = {pids[i]: [[pids[j], round(float(Z[i, j]), 2)] for j in order[i]] for i in range(n)}
    zs = np.array([v[0][1] for v in near.values()]); zk = np.array([v[-1][1] for v in near.values()])
    print('nearest z: median', np.median(zs), 'min', zs.min(), '| %d-th z: median' % TOP, np.median(zk))
    mutual = sum(1 for a_, v in near.items() for b_, _ in v[:3] if a_ < b_ and a_ in [x for x, _ in near[b_][:3]])
    print('mutual top-3 pairs', mutual)
    # 이웃이 같은 계보·같은 대학인 비율 (우연과 견줌)
    same_root = np.mean([root[a_] == root[v[0][0]] and root[a_] is not None for a_, v in near.items()])
    base_root = np.mean([root[pids[i]] == root[pids[j]] and root[pids[i]] is not None for i in range(n) for j in range(n) if i != j])
    same_uni = np.mean([bool(unis[a_] & unis[v[0][0]]) for a_, v in near.items()])
    base_uni = np.mean([bool(unis[pids[i]] & unis[pids[j]]) for i in range(n) for j in range(n) if i != j])
    print('nearest in same lineage %.3f (chance %.3f) · same university %.3f (chance %.3f)' % (same_root, base_root, same_uni, base_uni))
    check['nearest_same_lineage'] = round(float(same_root), 3); check['chance_same_lineage'] = round(float(base_root), 3)
    check['nearest_same_uni'] = round(float(same_uni), 3); check['chance_same_uni'] = round(float(base_uni), 3)
    if a.dry: return

    for p in D['professors']:
        if p['id'] in near: p['near'] = near[p['id']]
        else: p.pop('near', None)
    n_w = 0
    for e in D['edges']:
        if e['s'] in idx and e['t'] in idx: e['w'] = round(float(Z[idx[e['s']], idx[e['t']]]), 2); n_w += 1
        else: e.pop('w', None)
    D['prof_sim'] = {
        'as_of': a.as_of or D.get('as_of'), 'top': TOP, 'professors': n, 'pairs': n * (n - 1) // 2, 'sd': round(sd, 5),
        'edges_weighted': n_w,
        'method': '교수 KCI 묶음 벡터(bge-m3, 논문 벡터의 평균)끼리의 코사인에서 두 교수 각각의 평균을 뺀 이원 잔차를 표준편차로 나눈 값(z). '
                  '묶음이 일반적인 교수가 누구와도 가깝게 나오는 것을 걷어낸다. 교수마다 z 가 큰 %d명만 싣는다. '
                  'KCI 묶음이 없는 상위 지도교수(제자 평균 위치)는 계산하지 않는다' % TOP,
        'check': check,
    }
    text = json.dumps(D, ensure_ascii=False, separators=(',', ':'))
    import re
    assert not re.search(r'(?<![A-Za-z])[A-Za-z]:[\\/]|onedrive|[\\/]Users[\\/]', text, re.I), '로컬 경로가 섞였다'
    io.open(out, 'w', encoding='utf-8', newline='\n').write(text)
    print('wrote', out, len(text), 'edges weighted', n_w)


if __name__ == '__main__':
    sys.exit(main())
