# -*- coding: utf-8 -*-
"""학풍 지도의 좌표를 다시 내고, 지도를 영역(6·10·16개)으로 나눠 이름을 붙인다 (2026-12-26).

연구자 결정(2026-12-26): ① 본문 없는 박사논문이 지도에서 한데 뭉치지 않게 좌표를 보정해 다시 계산한다
(export_school_style_current.py 의 map_coords — 교수·본문 있는 논문·제목만 있는 논문의 평균을 따로 뺀다).
② 영역 = 지도 조각. 2차원 좌표에 Ward 계층 군집을 해 6·10·16개에서 자른다 — 16개를 합치면 10개, 10개를 합치면 6개(층이 이어진다).
③ 이름 = 그 영역의 박사논문 제목·본문 개념어 태그에서 다른 곳보다 두드러지는 낱말 둘. 이 스크립트의 NAMES 표(연구자 확인)를 쓴다.
   한 층 안에서 같은 낱말을 두 이름에 쓰지 않는다. 같은 영역(층이 달라도 구성이 같으면)은 같은 이름이다.

순서: export_school_style_current.py → export_school_style_profsim.py → 이 스크립트 → build_site_meta.py (두 번 돌려도 같다).
      export_school_style_current.py 를 다시 돌리면 좌표가 같은 함수로 나오므로, 이 스크립트는 좌표를 다시 계산해 덮어써도 바뀌지 않는다.

입력  --prelim  학풍 분석 폴더(vectors.npz: stu = 박사논문 벡터(edges 순서), prof = 교수 KCI 묶음 벡터; 토픽20/vectors.npz 의 edge_ids =
               본문 토픽 표본에 든 논문). 저장소 밖, 읽기만 한다.
      --repo    site/data/school-style-public.json · site/data/thesis-topics-public.json 이 있는 체크아웃.
출력  같은 JSON 의 theses[].x,y · professors[].x,y(가상 교수 = 표본 안 제자 교수 평균 위치) · projection_check · method.embedding 을 고치고,
      theses[].area · professors[].area = [6개 층, 10개 층, 16개 층의 영역 번호] (가상 교수에는 없음),
      areas = {method, levels: {"6": [{i, name, parent, n_theses, n_professors, ev, any, rep, anchors}], "10": …, "16": …}}.
      ev = 이름 낱말마다 [낱말, 그 영역 박사논문 중 제목·개념어 태그에 그 낱말이 든 비율, 지도 전체 비율과 견준 배수], any = 두 낱말 중 하나라도 든 비율,
      rep = 이름 낱말이 든 박사논문 id(그 영역 임베딩 평균에 가까운 순 8편), anchors = 이름표를 놓을 후보 자리(그 영역 점이 빽빽한 곳부터).
벡터·초록·본문은 싣지 않는다.
"""
import argparse, json, re, sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_school_style_current import map_coords   # noqa: E402

LEVELS = (6, 10, 16)
# 층마다 영역 순서(위에서 아래, 같은 높이면 왼쪽부터; 아래 층은 위 층 영역 안에서 같은 순서)대로 (이름, 박사논문 수).
# 박사논문 수가 다르면 자료가 바뀐 것이니 이름을 다시 확인하라고 멈춘다.
# 2026-12-26 연구자 「겹치는 이름만 맞추기」: 연구자가 든 연구경향 10갈래 말과 겹치고 근거가 있는 곳은 그 말로(자연·서정, 식민지·조선, 전쟁·서사, 서사·영화; 해방·냉전은 근거가 22%→12%로 낮아져 연구자 결정으로 해방·민족으로 되돌림).
# 같은 날 연구자가 고른 이름: 무의미시·참여시 → 언어·무의식, 리얼리즘·고향 → 현실·실존, 전쟁·리얼리즘 → 전쟁·현실, 모더니즘·1980년대 → 1930년대·1980년대.
NAMES = {
    6: [('근대·번역', 180), ('1930년대·1980년대', 210), ('이미지·자연', 279), ('식민지·젠더', 239), ('전쟁·현실', 265), ('주체·윤리', 265)],
    10: [('근대·번역', 180), ('1930년대·1980년대', 210), ('언어·무의식', 105), ('자연·서정', 174), ('여성문학·젠더', 72),
         ('식민지·조선', 167), ('전쟁·서사', 120), ('현실·실존', 145), ('해방·민족', 60), ('주체·윤리', 205)],
    16: [('근대·번역', 180), ('1930년대·모더니즘', 87), ('1980년대·여성시', 123), ('시론·이미지즘', 20), ('언어·무의식', 85), ('리듬·전통', 58),
         ('자연·서정', 116), ('여성문학·젠더', 72), ('식민지·조선', 132), ('만주·이주', 35), ('서사·영화', 42), ('전쟁·폭력', 78),
         ('현실·실존', 145), ('해방·민족', 60), ('주체·윤리', 159), ('분단·1960년대', 46)],
}
BANNED = {'소설', '시', '글쓰기', '욕망', '타자', '환상', '풍자', '중국', '섞임', '여러'}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--prelim', required=True); ap.add_argument('--repo', default='.'); ap.add_argument('--seed', type=int, default=42)
    ap.add_argument('--show', action='store_true', help='영역 순서와 박사논문 수만 보이고 쓰지 않는다(NAMES 표를 만들 때)')
    a = ap.parse_args(); P0, repo = Path(a.prelim), Path(a.repo)
    out = repo / 'site/data/school-style-public.json'
    D = json.load(open(out, encoding='utf-8'))
    TG = {x['id']: x for x in json.load(open(repo / 'site/data/thesis-topics-public.json', encoding='utf-8'))['topics']}
    z = np.load(P0 / 'vectors.npz', allow_pickle=False); tz = np.load(P0 / '토픽20' / 'vectors.npz', allow_pickle=False)
    pids = [str(x) for x in z['pids']]; eids = [str(x) for x in z['edge_ids']]; n_p = len(pids)
    assert [t['edge'] for t in D['theses']] == eids, '공개 파일과 벡터의 논문 순서가 다르다'
    body_set = {str(x) for x in tz['edge_ids']}; body = np.array([e in body_set for e in eids])
    assert all((t['topics'] is not None) == b for t, b in zip(D['theses'], body)), '본문 표본과 토픽이 붙은 논문이 다르다'

    # ---------- 좌표
    Y = map_coords(z['prof'].astype(np.float64), z['stu'].astype(np.float64), body, a.seed)
    cp, ct = Y[:n_p], Y[n_p:]
    P = {p['id']: p for p in D['professors']}; real = [p for p in D['professors'] if p.get('source') != 'descendants']
    assert sorted(p['id'] for p in real) == sorted(pids)
    # 가상 교수 = 표본 안 제자 교수 평균 위치 (export_school_style_current.py 와 같은 규칙: 간선 s=가상 교수, t=표본 교수)
    studs = {}
    for e in D['edges']:
        if P.get(e['s'], {}).get('source') == 'descendants' and P.get(e['t'], {}).get('source') != 'descendants' and e['t'] in P:
            studs.setdefault(e['s'], []).append(e['t'])
    old = {p['id']: (p['x'], p['y']) for p in D['professors']}
    for vid, ss in studs.items():   # 지금 좌표로 규칙이 맞는지 먼저 확인
        m = np.mean([old[s] for s in ss], axis=0); assert np.abs(m - old[vid]).max() < 0.11, (vid, m, old[vid])
    assert len(studs) == sum(1 for p in D['professors'] if p.get('source') == 'descendants')
    for j, p in enumerate(pids): P[p]['x'], P[p]['y'] = round(float(cp[j, 0]), 1), round(float(cp[j, 1]), 1)
    for i, t in enumerate(D['theses']): t['x'], t['y'] = round(float(ct[i, 0]), 1), round(float(ct[i, 1]), 1)
    for vid, ss in studs.items():
        m = np.mean([(P[s]['x'], P[s]['y']) for s in ss], axis=0); P[vid]['x'], P[vid]['y'] = round(float(m[0]), 1), round(float(m[1]), 1)
    pidx = {p: j for j, p in enumerate(pids)}; adv = np.array([pidx[t['advisor']] for t in D['theses']])
    d2 = ((ct[:, None, :] - cp[None, :, :]) ** 2).sum(axis=2)
    near_adv = float((d2.argmin(axis=1) == adv).mean()); med_rank = float(np.median([(d2[i] < d2[i, adv[i]]).sum() + 1 for i in range(len(adv))]))
    pc = D['projection_check']; pc['nearest_is_advisor'] = round(near_adv, 4); pc['median_rank_advisor_2d'] = med_rank
    emb = D['method']['embedding']
    emb = emb.replace('좌표는 교수 묶음·논문 벡터에서 유형별 평균을 뺀 뒤', '좌표는 교수 묶음·본문 있는 논문·제목만 있는 논문 벡터에서 유형별 평균을 따로 뺀 뒤')
    emb = re.sub(r'지도교수인 비율 [\d.]+%', '지도교수인 비율 %.1f%%' % (near_adv * 100), emb); D['method']['embedding'] = emb

    # ---------- 영역 (점 = 논문 id 하나에 하나 + 표본 교수; 공동지도 논문은 줄이 둘이어도 한 번만)
    from scipy.cluster.hierarchy import linkage, fcluster
    first = {}
    for i, t in enumerate(D['theses']): first.setdefault(t['id'], i)
    keys = [('t', tid) for tid in first] + [('p', p) for p in pids]
    XY = np.array([ct[first[k]] if kind == 't' else cp[pidx[k]] for kind, k in keys])
    Lk = linkage(XY, 'ward')
    raw = {K: fcluster(Lk, K, 'maxclust') - 1 for K in LEVELS}
    order = {}; lab = {}
    for li, K in enumerate(LEVELS):
        cen = {c: XY[raw[K] == c].mean(0) for c in range(K)}
        par = {c: (lab[LEVELS[li - 1]][np.where(raw[K] == c)[0][0]] if li else 0) for c in range(K)}
        if li: assert all(len(set(lab[LEVELS[li - 1]][raw[K] == c])) == 1 for c in range(K)), '층이 이어지지 않는다'
        order[K] = sorted(range(K), key=lambda c: (par[c], round(cen[c][1] / 50), cen[c][0]))
        remap = {c: i for i, c in enumerate(order[K])}; lab[K] = np.array([remap[c] for c in raw[K]])
    # 임베딩(유형별 평균을 따로 뺀 것) — 대표 논문 순서에만 쓴다
    kind = np.array([0 if kd == 'p' else (1 if body[first[k]] else 2) for kd, k in keys])
    X = np.vstack([z['prof'][pidx[k]] if kd == 'p' else z['stu'][first[k]] for kd, k in keys]).astype(np.float64)
    for c in (0, 1, 2): X[kind == c] -= X[kind == c].mean(0)
    X /= np.linalg.norm(X, axis=1, keepdims=True)
    T1 = {t['id']: t for t in D['theses']}
    tix = [j for j, (kd, _) in enumerate(keys) if kd == 't']

    def has(tid, w):
        w2 = w.replace('년대', '')
        return w in T1[tid]['title'] or any(w2 == c or (len(w2) >= 2 and w2 in c) for c in TG.get(tid, {}).get('concepts', []))

    if a.show:
        for li, K in enumerate(LEVELS):
            print(f'== {K}')
            for i in range(K):
                m = np.where(lab[K] == i)[0]; nt = sum(kind[m] > 0)
                pr = f'  ← {lab[LEVELS[li - 1]][m[0]]}' if li else ''
                print(f'  {i}: 박사논문 {nt} 교수 {len(m) - nt}{pr}  예: {T1[keys[[j for j in m if kind[j] > 0][0]][1]]["title"][:40]}')
        return

    levels = {}
    for li, K in enumerate(LEVELS):
        names = NAMES[K]; assert names and len(names) == K, K
        words = [w for n, _ in names for w in n.split('·')]
        assert len(words) == len(set(words)), (K, '한 층 안에서 같은 낱말')
        for n, _ in names:
            ws = n.split('·'); assert len(ws) == 2 and all(len(w) >= 2 and w not in BANNED for w in ws), n
        rows = []
        for i, (name, nt_expect) in enumerate(names):
            m = np.where(lab[K] == i)[0]; tm = [j for j in m if kind[j] > 0]; ids = [keys[j][1] for j in tm]
            assert len(ids) == nt_expect, (K, i, name, len(ids), nt_expect)
            ev = []
            for w in name.split('·'):
                s_in = sum(has(t, w) for t in ids) / len(ids); s_all = sum(has(keys[j][1], w) for j in tix) / len(tix)
                ev.append([w, round(s_in, 3), round(s_in / s_all, 1) if s_all else None])
            anyw = sum(any(has(t, w) for w in name.split('·')) for t in ids) / len(ids)
            cen = X[tm].mean(0); typ = sorted(tm, key=lambda j: (-float(X[j] @ cen), keys[j][1]))
            rep = [keys[j][1] for j in typ if any(has(keys[j][1], w) for w in name.split('·'))][:8]
            # 이름표 후보 자리: 같은 영역 점이 반지름 35 안에 많은 점부터, 서로 30 넘게 떨어진 것만
            P_ = XY[m]; dens = ((P_[:, None, :] - P_[None, :, :]) ** 2).sum(2) < 35 ** 2
            cand = sorted(range(len(m)), key=lambda q: (-int(dens[q].sum()), keys[m[q]][1]))
            anchors = []
            for q in cand:
                if all((P_[q][0] - x) ** 2 + (P_[q][1] - y) ** 2 > 30 ** 2 for x, y in anchors): anchors.append((round(float(P_[q][0]), 1), round(float(P_[q][1]), 1)))
                if len(anchors) >= 12: break
            rows.append({'i': i, 'name': name, 'parent': int(lab[LEVELS[li - 1]][m[0]]) if li else None, 'n_theses': len(ids), 'n_professors': len(m) - len(ids),
                         'ev': ev, 'any': round(anyw, 3), 'rep': rep, 'anchors': [list(x) for x in anchors]})
        if li:   # 구성이 같은 영역은 위 층과 같은 이름
            for r in rows:
                up = levels[str(LEVELS[li - 1])][r['parent']]
                if up['n_theses'] == r['n_theses'] and up['n_professors'] == r['n_professors']: assert up['name'] == r['name'], (K, r['name'], up['name'])
        levels[str(K)] = rows
    for j, (kd, k) in enumerate(keys):
        v = [int(lab[K][j]) for K in LEVELS]
        if kd == 'p': P[k]['area'] = v
    pos = {k: j for j, k in enumerate(keys)}
    for t in D['theses']: t['area'] = [int(lab[K][pos[('t', t['id'])]]) for K in LEVELS]
    D['areas'] = {
        'method': ('지도 좌표(교수·박사논문)에 Ward 계층 군집을 해 6·10·16개에서 자른 것 — 16개를 합치면 10개, 10개를 합치면 6개가 된다. '
                   '공동지도 논문은 한 번만 센다. KCI 묶음이 없는 상위 지도교수(제자 평균 위치)는 넣지 않는다. '
                   '이름은 그 영역의 박사논문 제목과 본문 개념어 태그에서 다른 곳보다 두드러지는 낱말 둘을 골라 연구자가 확인한 것이다.'),
        'levels': levels,
    }
    s = json.dumps(D, ensure_ascii=False, separators=(',', ':'))
    for bad in ('onedrive', 'hgohg', 'Users\\\\', 'CRT0', 'KAC2'): assert bad not in s, bad
    out.write_text(s, encoding='utf-8')
    print(f'좌표: 지도교수 최근접 {near_adv:.4f}, 순위 중앙값 {med_rank}')
    for K in LEVELS: print(K, ' / '.join(f"{r['name']} {r['n_theses']}편 ({r['any']:.0%})" for r in levels[str(K)]))


if __name__ == '__main__':
    main()
