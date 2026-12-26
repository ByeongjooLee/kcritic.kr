# -*- coding: utf-8 -*-
"""학풍 공개 파일을 「지금 학맥」 기준 표본으로 다시 만든다 (2026-12-12, 연구자 「학풍 표본을 지금 학맥에 맞춰 다시 계산」).

예전 순서(export_school_style.py → export_school_style_k20.py)는 2026-11-01 의 공개 파생표(교수 324명·논문 1,334편, 학맥 2026-10-29)에
묶여 있다. 이 스크립트는 파생표를 거치지 않고, 지금 학맥으로 다시 돌린 분석 폴더에서 같은 꼴의 site/data/school-style-public.json 을 만든다.
뒤에 export_school_style_profsim.py 를 돌려 교수 사이 유사도·군집·계보 사이 닮음을 덧붙인다.

먼저 할 일(저장소 밖, 결과는 새 폴더에):
  1. 저자 ID 표 되살리기      author_blocks(원자료) → author_ids.csv   (OneDrive 의 author_ids.csv·match_cret_ids.py 는 2026-11-01 에 옛 판으로 덮였다)
  2. 교수 KCI 저자 ID 식별    match_cret_ids.py(같은 소속 분할 규칙이 든 판) --repo <이 체크아웃>
  3. 묶음·논문 벡터           prelim_similarity.py --cret-ids … --abstract --prof-source kci   → <prelim>/vectors.npz · vectors_meta.json · edges_similarity.csv
  4. 관계 효과 검정           stat_review.py --prelim <prelim> --out <prelim>/검증 , … --edge-status 확정 --out <prelim>/검증_확정
  5. (이 스크립트 --topic-rep) 토픽 20개 표현의 벡터 폴더를 만든 뒤 stat_review.py 를 한 번 더 → <prelim>/토픽20/검증

입력  --prelim   3·4 의 폴더            --identify  2 의 폴더(cret_best.csv)      --author-ids  1 의 표
      --formal   정식 토픽 모형 폴더(대표 실행의 논문별 토픽 비중 cache/…prototype_theta.npz · topic_review_data_formal_k20.json)
      --index    박사논문 본문 색인의 text 폴더(RISS 제어번호 ↔ 문서 이름)   --base  KCI_현대문학_2000-2026 (서지·박사 연도 표)
공개 원칙(예전과 같음): 벡터·초록·본문·저자 ID·전거 번호·로컬 경로는 싣지 않는다. 교수·논문마다 상위 5개 토픽과 그 비중만 싣는다.
토픽 모형은 --formal 폴더의 대표 실행을 쓴다 — 논문별 비중을 표본에 평균해 옮긴다. 다시 맞춘 모형(topic_refit.py, formal_metrics.json 에 aligned_to 가 있음)이면
  토픽 번호가 예전 모형에 맞춰져 있고, 「검토 중」 표시는 예전 토픽과 낱말 분포가 충분히 닮은(겹침 0.7 이상) 토픽에만 이어 붙인다.
--extra-effects 이름=폴더 … : 다른 표현(임베딩 모형·TF-IDF·LSA·토픽 50개)을 이 표본에서 다시 계산한 폴더(<폴더>/검증/stat_review.json)의 관계 효과를 effects 에 더한다.
예전 표본에서 계산한 여러 표현의 관계 효과는 effects_paper 에 그대로 둔다(논문 시점 값).
두 번 돌려도 같다(--generated 를 주면 바이트까지).
"""
import argparse, collections, csv, glob, html, io, json, re, sys, time, unicodedata
from pathlib import Path
import numpy as np

HEX = re.compile(r'^[0-9a-f]{16,32}$')
K = 20; TOP = 5; MIN_TOPIC_DOCS = 3; MIN_LIN_THESES = 10
REL = ['advisor', 'grand', 'sibling', 'uncle', 'lineage_other', 'same_uni_outside_lineage', 'same_uni_x_lineage']
LAB = {'advisor': '지도교수', 'sibling': '동문 교수', 'uncle': '3촌 교수', 'grand': '조부모 교수', 'lineage_other': '같은 계보 기타',
       'same_uni_outside_lineage': '계보 밖 같은 대학', 'same_uni_x_lineage': '같은 대학×계보'}
REVIEW = {0: ('타자', '다른 방식의 토픽 모형(임베딩 토픽 모형)에서는 나오지 않는 토픽이라, 하나의 주제로 볼 수 있는지 검토 중이다')}


def riss_url(tid): return f'https://www.riss.kr/search/detail/DetailView.do?p_mat_type=be54d9b8bc7cdb09&control_no={tid}' if HEX.match(tid or '') else ''
def nm(s):
    s = unicodedata.normalize('NFKC', html.unescape(s or '')); s = re.sub(r'[\(（\[][^)）\]]*[\)）\]]', '', s)
    return re.sub(r'[\s,.·]+', '', s)
def resid2(S): return S - S.mean(axis=1, keepdims=True) - S.mean(axis=0, keepdims=True) + S.mean()
def sq(M): S_ = np.sqrt(np.clip(M, 0, None)); return S_ / np.maximum(np.linalg.norm(S_, axis=1, keepdims=True), 1e-12)


def map_coords(PROF, STU, body, seed):
    """교수 묶음·박사논문 벡터 → 지도 좌표(0~1000). 행 순서 = 교수 다음 논문(edges 순서).

    유형마다 평균을 따로 뺀다: 교수 · 본문이 있는 논문(제목 + 본문에서 뽑은 인물·개념어 태그) · 본문이 없는 논문(제목만).
    2026-12-26 전에는 논문 평균을 한 번만 빼서, 태그가 없는 논문 251편이 그것만으로 한데 뭉쳤다(지도에서 이웃 10개 가운데
    같은 부류 67%, 따로 빼면 26%; 전체 비율 13%). body = 논문별로 본문 토픽 표본에 든 것(th_theta 에 있는 것).
    """
    from sklearn.manifold import TSNE
    from sklearn.decomposition import PCA
    Pm = PROF.astype(np.float32); Sm = STU.astype(np.float32).copy(); body = np.asarray(body, bool)
    Pm = Pm - Pm.mean(axis=0, keepdims=True)
    for m in (body, ~body):
        if m.any(): Sm[m] = Sm[m] - Sm[m].mean(axis=0, keepdims=True)
    X = np.vstack([Pm, Sm]); X = X / (np.linalg.norm(X, axis=1, keepdims=True) + 1e-9)
    Y = TSNE(n_components=2, perplexity=30, init='pca', random_state=seed, metric='cosine').fit_transform(PCA(n_components=50, random_state=seed).fit_transform(X))
    return (Y - Y.min(axis=0)) / (Y.max(axis=0) - Y.min(axis=0)) * 1000.0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--prelim', required=True); ap.add_argument('--identify', required=True); ap.add_argument('--author-ids', required=True)
    ap.add_argument('--base', required=True); ap.add_argument('--formal', required=True); ap.add_argument('--index', required=True)
    ap.add_argument('--repo', default='.'); ap.add_argument('--as-of', default=time.strftime('%Y-%m-%d')); ap.add_argument('--generated')
    ap.add_argument('--seed', type=int, default=42); ap.add_argument('--topics-as-of', default='2026-11-21')
    ap.add_argument('--extra-effects', nargs='*', default=[], help='이름=폴더 (폴더/검증/stat_review.json)')
    ap.add_argument('--topic-rep', action='store_true', help='토픽 20개 표현의 검정용 벡터 폴더(<prelim>/토픽20)만 만들고 끝낸다')
    a = ap.parse_args(); P0, base, repo, F = Path(a.prelim), Path(a.base), Path(a.repo), Path(a.formal)
    rd = lambda p: list(csv.DictReader(open(p, encoding='utf-8-sig', newline='')))

    z = np.load(P0 / 'vectors.npz', allow_pickle=False); meta = json.load(open(P0 / 'vectors_meta.json', encoding='utf-8'))
    STU, PROF = z['stu'].astype(np.float64), z['prof'].astype(np.float64); pids = [str(x) for x in z['pids']]; eids = [str(x) for x in z['edge_ids']]
    edges = meta['edges']; pinfo = meta['professors']; assert [e['edge_id'] for e in edges] == eids
    n_e, n_p = len(edges), len(pids); pidx = {p: i for i, p in enumerate(pids)}; pset = set(pids)
    sim = {r['edge_id']: r for r in rd(P0 / 'edges_similarity.csv')}
    gl = json.load(open(repo / 'site/data/genealogy-library.json', encoding='utf-8')); nodes = {n['id']: n for n in gl['nodes']}
    profs_all = {x['id']: x for x in gl['nodes'] if x.get('kind') == 'professor'}

    # ---------- 계보: 교수→교수 지도 간선(전체 판정) — stat_review.py 와 같은 규칙
    advisor_of = {}; pp = []
    for e in gl['edges']:
        if e.get('target') in profs_all and e.get('source') in profs_all and e['target'] != e['source']:
            pp.append(e); advisor_of.setdefault(e['target'], e['source'])
    students_of = collections.defaultdict(set)
    for s, t in advisor_of.items(): students_of[t].add(s)
    def root(p):
        seen = set(); cur = p
        while cur in advisor_of and cur not in seen: seen.add(cur); cur = advisor_of[cur]
        return cur
    roots = {p: root(p) for p in set(pids) | set(advisor_of) | set(advisor_of.values())}; root_size = collections.Counter(roots[p] for p in pids)
    prof_unis = [set(pinfo[p]['universities']) for p in pids]
    R = np.zeros((n_e, n_p), dtype=np.int8)
    for i, e in enumerate(edges):
        a_ = e['professor_id']; u = e['university']; g = advisor_of.get(a_); sibs = students_of.get(a_, set()); uncles = (students_of.get(g, set()) - {a_}) if g else set(); r = roots.get(a_)
        for j, pj in enumerate(pids):
            same = bool(u) and (u in prof_unis[j])
            if pj == a_: k = 1
            elif g and pj == g: k = 2
            elif pj in sibs: k = 3
            elif pj in uncles: k = 4
            elif root_size.get(r, 0) >= 2 and roots.get(pj) == r: k = 5
            elif same: k = 6
            else: k = 0
            if k in (2, 3, 4, 5) and same: k = 7 + k
            R[i, j] = k

    # ---------- 토픽: 대표 실행의 논문별 비중을 새 표본에 옮긴다
    th = np.load(F / 'cache/segment_k20_prototype_theta.npz', allow_pickle=False)
    kci_row = {str(x): i for i, x in enumerate(th['kci_ids'])}; TK = th['theta_kci'].astype(np.float64)
    doc_row = {str(x): i for i, x in enumerate(th['thesis_ids'])}; TT = th['theta_thesis'].astype(np.float64); assert TK.shape[1] == TT.shape[1] == K
    review = json.load(open(F / 'topic_review_data_formal_k20.json', encoding='utf-8')); assert review['K'] == K
    rtop = {int(t['topic']): t for t in review['topics']}
    fm = json.load(open(F / 'formal_metrics.json', encoding='utf-8')); refit = fm.get('aligned_to'); review_marks = {}
    for k, (word, why) in REVIEW.items():
        if refit is None: assert word in rtop[k]['top_words'][:5], (k, rtop[k]['top_words'][:5]); review_marks[k] = why
        elif refit['bc'][k] >= 0.7: review_marks[k] = why      # 낱말 분포가 예전 토픽과 닮았으면 같은 토픽으로 보고 표시를 잇는다(상위 낱말의 순서는 달라질 수 있다)
        else: print('  [알림] 검토 중 표시를 잇지 못함: 토픽', k, '예전 모형과의 겹침', refit['bc'][k], rtop[k]['top_words'][:6])
    riss2doc = {}
    for f in sorted(glob.glob(str(Path(a.index) / '*.json'))):
        m = re.search(r'control_no=([0-9a-f]+)', open(f, encoding='utf-8').read(4000))
        if m: riss2doc[m.group(1)] = Path(f).stem
    # 교수 묶음의 KCI 논문 번호: prelim_similarity.py 와 같은 규칙(A 등급 저자 ID 집합 → 논문, 제목이 같은 것은 한 번)
    kci = {r['kci_id']: r for r in rd(base / '서지정보/전체수집목록.csv')}
    cret_A = {r['person_id']: [x for x in (r.get('cret_ids_A') or r['cret_id']).split('; ') if x] for r in rd(Path(a.identify) / 'cret_best.csv') if r['kind'] == '교수' and r['grade'] == 'A'}
    arts = collections.defaultdict(set)
    for r in rd(a.author_ids):
        if r['cret_id']: arts[r['cret_id']].add(r['kci_id'])
    bundle = {}
    for p in pids:
        seen = set(); ids = []
        for cid in cret_A.get(p, []):
            for aid in sorted(arts.get(cid, ())):
                r = kci.get(aid)
                if not r: continue
                key = nm(r['title'])
                if key in seen: continue
                seen.add(key); ids.append((aid, r.get('year', '')))
        bundle[p] = ids
    assert [len(bundle[p]) for p in pids] == [int(x) for x in z['prof_ndocs']], '묶음 논문 수가 벡터를 만들 때와 다르다'
    pr_theta = {}; pr_docs = {}
    for p in pids:
        rows = [(kci_row[aid], yr) for aid, yr in bundle[p] if aid in kci_row]
        if len(rows) >= MIN_TOPIC_DOCS: pr_theta[p] = TK[[r_ for r_, _ in rows]].mean(axis=0); pr_docs[p] = rows
    th_theta = {}
    for e in edges:
        d = riss2doc.get(e['thesis_id'])
        if d in doc_row and e['professor_id'] in pr_theta: th_theta[e['edge_id']] = TT[doc_row[d]]
    print('topics: professors', len(pr_theta), '/', n_p, '· theses', len(th_theta), '/', n_e, flush=True)

    if a.topic_rep:   # 검정용: stat_review.py 가 읽는 꼴(vectors.npz · vectors_meta.json), 저장값은 sqrt θ
        d = P0 / '토픽20'; d.mkdir(exist_ok=True)
        tp = [p for p in pids if p in pr_theta]; te = [e for e in edges if e['edge_id'] in th_theta]
        dv = []; dp = []; dy = []
        for j, p in enumerate(tp):
            for r_, yr in pr_docs[p]: dv.append(TK[r_]); dp.append(j); dy.append(int(str(yr)[:4]) if str(yr)[:4].isdigit() else -1)
        np.savez_compressed(d / 'vectors.npz', stu=sq(np.vstack([th_theta[e['edge_id']] for e in te])).astype(np.float32), prof=sq(np.vstack([pr_theta[p] for p in tp])).astype(np.float32),
                            pids=np.array(tp), edge_ids=np.array([e['edge_id'] for e in te]), prof_ndocs=np.array([len(pr_docs[p]) for p in tp]),
                            docs_vec=sq(np.vstack(dv)).astype(np.float16), docs_pid=np.array(dp, dtype=np.int32), docs_year=np.array(dy, dtype=np.int32))
        json.dump({'edges': te, 'professors': {p: {**pinfo[p], 'n_docs': len(pr_docs[p])} for p in tp}, 'source': 'export_school_style_current.py --topic-rep'},
                  open(d / 'vectors_meta.json', 'w', encoding='utf-8'), ensure_ascii=False)
        print('wrote', d, 'professors', len(tp), 'theses', len(te)); return

    # ---------- 잔차 유사도와 교수별 지표
    S = resid2(STU @ PROF.T)
    def rel_mean(j, ks):
        m = np.isin(R[:, j], ks); return round(float(S[m, j].mean()), 4) if m.any() else None

    # ---------- 2차원 좌표 (유형별 평균을 뺀 뒤 PCA 50 → t-SNE; 유형 = 교수 · 본문 있는 논문 · 제목만 있는 논문)
    Y = map_coords(PROF, STU, np.array([e['edge_id'] in th_theta for e in edges]), a.seed)
    cp, ct = Y[:n_p], Y[n_p:]
    adv_idx = np.array([pidx[e['professor_id']] for e in edges])
    d2 = ((ct[:, None, :] - cp[None, :, :]) ** 2).sum(axis=2)
    near_adv = float((d2.argmin(axis=1) == adv_idx).mean()); med_rank = float(np.median([(d2[i] < d2[i, adv_idx[i]]).sum() + 1 for i in range(n_e)]))
    raw = STU @ PROF.T; top1_raw = float((raw.argmax(axis=1) == adv_idx).mean())
    print(f'tsne: nearest professor is advisor {near_adv:.3f} (chance {1 / n_p:.3f}), median 2-D rank {med_rank:.0f}/{n_p}; advisor is top-1 in the full space {top1_raw:.3f}', flush=True)

    def top_topics(v): idx = np.argsort(-v, kind='stable')[:TOP]; return [[int(k), round(float(v[k]), 4)] for k in idx]
    dom = collections.Counter(int(np.argmax(pr_theta[p])) for p in pids if p in pr_theta)
    groups = [k for k, _ in sorted(dom.items(), key=lambda x: (-x[1], x[0]))[:7]]
    # 낱말이 아닌 글자(OCR 이 책 이름 낫표를 잘못 읽은 기호 등)는 보이는 낱말 목록에서 뺀다
    words = {k: [w for w in rtop[k]['top_words'] if re.fullmatch(r'[0-9A-Za-z가-힣]+', w)] for k in range(K)}
    def group_of(v): k = int(np.argmax(v)); return groups.index(k) if k in groups else 7

    # ---------- 논문
    theses_out = []; by_adv = collections.defaultdict(list)
    for i, e in enumerate(edges):
        s = sim.get(e['edge_id'], {}); v = th_theta.get(e['edge_id'])
        rec = {'id': e['thesis_id'], 'edge': e['edge_id'], 'title': s.get('title', ''), 'year': str(e.get('year') or ''), 'uni': e.get('university', ''), 'advisor': e['professor_id'], 'root': roots.get(e['professor_id']),
               'identity': e.get('identity', ''), 'riss': riss_url(e['thesis_id']), 'x': round(float(ct[i, 0]), 1), 'y': round(float(ct[i, 1]), 1),
               'sim_advisor': float(s['emb_sim']) if s.get('emb_sim') else None, 'rank_all': int(s['emb_rank_all']) if s.get('emb_rank_all') else None,
               'rank_uni': int(s['emb_rank_same_uni']) if s.get('emb_rank_same_uni') else None, 'n_uni': int(s['n_prof_same_uni']) if s.get('n_prof_same_uni') else None,
               'topics': top_topics(v) if v is not None else None, 'group': group_of(v) if v is not None else None}
        assert rec['title'], e['edge_id']
        theses_out.append(rec); by_adv[e['professor_id']].append(rec)

    # ---------- 교수
    phd = {r['professor_id']: r['phd_year'] for r in rd(base / '참고문헌_구축/저자전거/prof_phd_years.csv') if r.get('phd_year')}
    in_year = {}
    for e in pp: in_year.setdefault(e['target'], str(e.get('year') or ''))
    profs_out = []; pos = {}
    for j, p in enumerate(pids):
        n = nodes[p]; adv = by_adv.get(p, []); ranked = [t for t in adv if t['rank_uni'] and t['n_uni'] and t['n_uni'] >= 2]; v = pr_theta.get(p)
        pos[p] = (float(cp[j, 0]), float(cp[j, 1]))
        profs_out.append({'id': p, 'name': n['name'], 'unis': list(pinfo[p]['universities']), 'root': roots.get(p), 'advisor': advisor_of.get(p), 'identity': n.get('identity_status', ''),
                          'phd_year': (in_year.get(p) or phd.get(p) or None), 'n_articles': int(z['prof_ndocs'][j]), 'source': 'kci', 'x': round(pos[p][0], 1), 'y': round(pos[p][1], 1),
                          'topics': top_topics(v) if v is not None else None, 'group': group_of(v) if v is not None else None,
                          'n_advisees': len(adv), 'top1_uni': (round(sum(1 for t in ranked if t['rank_uni'] == 1) / len(ranked), 3) if ranked else None), 'n_ranked': len(ranked),
                          'resid': {'advisees': rel_mean(j, [1]), 'sibling': rel_mean(j, [3, 10]), 'uncle': rel_mean(j, [4, 11]), 'same_uni': rel_mean(j, [6])}})
    # 계보(뿌리별): 박사논문 수와 평균 토픽 비중
    by_root = collections.defaultdict(list); n_root = collections.Counter()
    for t in theses_out:
        n_root[t['root']] += 1
        if t['edge'] in th_theta: by_root[t['root']].append(th_theta[t['edge']])
    lineages = []; lin_theta = {}
    for r_, cnt in n_root.items():
        if cnt < MIN_LIN_THESES or r_ not in nodes: continue
        vs = by_root.get(r_, []); v = np.mean(vs, axis=0) if vs else None
        if v is not None: lin_theta[r_] = v
        lineages.append({'root': r_, 'name': nodes[r_]['name'], 'n_theses': cnt, 'n_professors': sum(1 for p in pids if roots.get(p) == r_), 'n_topic': len(vs),
                         'topics': top_topics(v) if v is not None else None, 'theta': [round(float(x), 4) for x in v] if v is not None else None})
    lineages.sort(key=lambda x: (-x['n_theses'], x['name']))
    # 가상 노드: 묶음이 없는 상위 지도교수는 표본 안 제자 교수들의 평균 위치에
    studs = collections.defaultdict(list)
    for e in pp:
        if e['target'] in pset and e['source'] not in pset and e['target'] not in studs[e['source']]: studs[e['source']].append(e['target'])
    for vid in sorted(studs):
        n = nodes[vid]; xs = np.array([pos[s] for s in studs[vid]]); x, y = xs.mean(axis=0); v = lin_theta.get(vid)
        profs_out.append({'id': vid, 'name': n['name'], 'unis': list(n.get('affiliations') or []), 'root': roots.get(vid, vid) if n_root.get(roots.get(vid, vid)) else None, 'advisor': advisor_of.get(vid),
                          'identity': n.get('identity_status', ''), 'phd_year': None, 'n_articles': 0, 'source': 'descendants', 'x': round(float(x), 1), 'y': round(float(y), 1),
                          'topics': top_topics(v) if v is not None else None, 'group': group_of(v) if v is not None else 7, 'n_advisees': 0, 'top1_uni': None, 'n_ranked': 0, 'resid': None,
                          'n_student_profs': len(studs[vid])})
    pall = {p['id'] for p in profs_out}
    edges_out = []; seen_pp = set()
    for e in pp:
        key = (e['source'], e['target'])
        if e['source'] in pall and e['target'] in pall and key not in seen_pp:
            seen_pp.add(key); edges_out.append({'s': e['source'], 't': e['target'], 'status': (e.get('student_identity') or {}).get('status', ''), 'year': str(e.get('year') or '')})

    # ---------- 토픽 목록
    M = np.vstack(list(th_theta.values())); n_th = len(M)
    share = M.mean(axis=0); n_top = np.bincount(M.argmax(axis=1), minlength=K); n_ge10 = (M >= 0.10).sum(axis=0)
    topics = []
    for k in range(K):
        r = rtop[k]
        rec = {'id': k, 'name': None, 'words': words[k][:10], 'share_thesis': round(float(share[k]), 4), 'share_kci': round(float(r['share_kci']), 4), 'n_top': int(n_top[k]), 'n_ge10': int(n_ge10[k]),
               'stable': bool(r['stable']), 'runs_matched': int(r['n_runs_matched']), 'runs_other': int(r['n_runs_other']), 'group': groups.index(k) if k in groups else None}
        if k in review_marks: rec['review'] = review_marks[k]
        if refit: rec['prev_bc'] = round(float(refit['bc'][k]), 2)
        topics.append(rec)
    n_stable = sum(1 for t in topics if t['stable'])

    # ---------- 관계 효과: 새 표본(bge 전체·확정만, 토픽 20개)
    effects = []
    for rep, tier, folder in (('bge', 'all', '검증'), ('bge', 'confirmed', '검증_확정'), ('lda20', 'all', '토픽20/검증')):
        f = P0 / folder / 'stat_review.json'
        if not f.exists(): print('  (없음)', f); continue
        s = json.load(open(f, encoding='utf-8'))
        for rel in REL:
            m = s['main'].get(rel)
            if m: effects.append({'rep': rep, 'tier': tier, 'relation': rel, 'label': LAB[rel], 'std': round(float(m['std_effect']), 3), 't': round(float(m['t_twoway']), 1),
                                  'p_holm': round(float(m['p_holm']), 6), 'n_pairs': int(m['n_pairs']), 'n_theses': int(s['n_theses'])})
    for item in a.extra_effects:
        rep_, folder = item.split('=', 1); f = Path(folder) / '검증' / 'stat_review.json'; s = json.load(open(f, encoding='utf-8'))
        for rel in REL:
            m = s['main'].get(rel)
            if m: effects.append({'rep': rep_, 'tier': 'all', 'relation': rel, 'label': LAB[rel], 'std': round(float(m['std_effect']), 3), 't': round(float(m['t_twoway']), 1),
                                  'p_holm': round(float(m['p_holm']), 6), 'n_pairs': int(m['n_pairs']), 'n_theses': int(s['n_theses'])})
    out = repo / 'site/data/school-style-public.json'
    old = json.load(open(out, encoding='utf-8')) if out.exists() else {}
    # 조부모 효과가 표현마다 어떻게 갈리는지는 자료에서 센다
    g_all = [e for e in effects if e['relation'] == 'grand' and e['tier'] == 'all']
    g_sig = [e for e in g_all if e['p_holm'] is not None and e['p_holm'] < 0.05]
    g_pairs = max((e['n_pairs'] for e in g_all), default=0)
    grand_note = ('조부모(3세대) 효과는 계산 방법 %d가지 가운데 %d가지에서 유의하다(Holm 보정). 쌍이 %s개뿐이라 보통 수준의 증거다'
                  % (len(g_all), len(g_sig), f'{g_pairs:,}'))

    paper = old.get('effects_paper') or {'sample': {'as_of': old.get('as_of'), 'professors': (old.get('summary') or {}).get('professors'), 'theses': (old.get('summary') or {}).get('theses'),
                                                    'genealogy_as_of': (old.get('summary') or {}).get('genealogy_as_of')}, 'rows': old.get('effects') or []}

    n_kci = int(sum(int(x) for x in z['prof_ndocs']))
    data = {
        'as_of': a.as_of, 'generated': a.generated or time.strftime('%Y-%m-%d %H:%M'), 'tables': None,
        'summary': {'professors': n_p, 'virtual_professors': len(studs), 'theses': n_e, 'theses_with_topics': n_th, 'kci_articles': n_kci, 'edges': len(edges_out), 'lineages': len(lineages),
                    'genealogy_as_of': gl.get('as_of'), 'professors_with_topics': len(pr_theta), 'topics': K, 'topics_stable': n_stable},
        'projection_check': {'nearest_is_advisor': round(near_adv, 4), 'chance': round(1 / n_p, 4), 'median_rank_advisor_2d': med_rank, 'top1_full_space': round(top1_raw, 4)},
        'method': {
            'sample': '지금 학맥 자료(%s)의 교수 가운데 KCI 저자 ID 가 확정(A 등급)되고 KCI 논문이 5편 이상인 %s명, 그리고 그 가운데 지도 간선이 있는 교수가 지도한 박사논문 %s편(공동지도는 지도교수마다 한 줄)' % (gl.get('as_of'), f'{n_p:,}', f'{n_e:,}'),
            'embedding': 'bge-m3(제자 = 박사논문 제목+인물·개념어 태그, 교수 = KCI 논문 제목+키워드+국문 초록 600자 평균). 좌표는 교수 묶음·본문 있는 논문·제목만 있는 논문 벡터에서 유형별 평균을 따로 뺀 뒤 PCA 50 → t-SNE 2차원(코사인, perplexity 30, seed %d)으로 내린 값이며 벡터 자체는 공개하지 않는다. 2차원에서 논문과 가장 가까운 교수가 지도교수인 비율 %.1f%%(우연 %.1f%%)' % (a.seed, near_adv * 100, 100 / n_p),
            'topics': ('LDA 토픽 %d개(정식 모형, %s). 박사논문 본문을 낱말 1,000개쯤의 조각으로 나눠 KCI 논문(제목+국문 초록)과 함께 맞췄고, 난수를 바꿔 %d번 맞춘 가운데 다른 실행과 가장 닮은 실행을 대표로 삼았다. '
                       + (('박사논문 본문 %s편으로 다시 맞춘 모형이며, 토픽 번호는 예전 모형(%s)의 토픽과 낱말 분포가 가장 닮은 것끼리 맞췄다(겹침 0.7 이상 %d개, 가장 낮은 겹침 %.2f). '
                           % (f"{fm['n_thesis']:,}", '2026-11-21', refit['bc_ge_0.7'], refit['bc_min'])) if refit else '모형은 다시 맞추지 않고 그 실행의 논문별 비중을 지금 표본에 옮겼다. ')
                       + '논문 토픽 = 조각별 비중의 낱말 수 가중 평균, 교수 토픽 = 그 교수 KCI 논문 비중의 평균. '
                       '토픽은 분야 거름을 통과한 논문이 %d편 이상인 교수 %d명과, 그 교수들이 지도했고 모형을 맞출 때 본문이 있던 박사논문 %s편에만 붙는다. '
                       '「되풀이되는 토픽」 = 다른 %d번의 실행 가운데 80%% 이상에서 낱말 분포가 닮은 토픽이 다시 나온 것(%d개). 색 묶음 = 교수 주된 토픽 상위 7개 + 기타. 교수·논문에는 상위 %d개 토픽의 비중만 싣는다'
                       ) % (K, a.topics_as_of, review['runs'], MIN_TOPIC_DOCS, len(pr_theta), f'{n_th:,}', review['runs'] - 1, n_stable, TOP),
            'resid': '잔차 유사도 = 논문×교수 코사인에서 논문 평균·교수 평균을 뺀 값(이원 고정효과). 양수 = 그 관계가 다른 쌍보다 더 닮음',
            'rank': '순위 = 그 논문에 대해 같은 대학 교수 묶음(또는 교수 전체) 가운데 지도교수 묶음의 코사인 순위',
            'virtual': 'source=descendants 교수는 KCI 묶음이 없어(2000년 이전 세대 등) 표본 안 제자 교수들의 평균 위치에 두고 토픽은 그 계보 논문 평균으로 대신한다',
            'effects': 'effects = 지금 표본에서 다시 계산한 관계 효과(%s). 낱말·토픽 표현은 박사논문 본문이 있는 논문에서만 계산해 표본이 조금 작다(n_theses). effects_paper = 2026-11-01 표본(교수 %s명·논문 %s편)에서 계산했던 값'
                       % (' · '.join(sorted({e['rep'] + ('' if e['tier'] == 'all' else ' 확정 간선만') for e in effects})), paper['sample'].get('professors'), paper['sample'].get('theses'))},
        'caveats': ['수집 범위(RISS 통합목록 박사논문·교수 명단·도서관 조회·KCI 2000–2026) 안의 연결만 센 값이며 전체 학계가 아니다',
                    f'교수 묶음은 KCI 저자 ID 가 확정(A 등급)된 {n_p:,}명뿐이고, 박사논문은 그 교수들이 지도한 {n_e:,}편이다',
                    '교수→교수 간선의 동일인 판정 상태(확정·추론·미확인)는 edges.status 에 있다', grand_note,
                    '토픽은 상위 낱말로만 나타내며 연구자가 붙인 이름이나 분류가 아니다', '되풀이되지 않는 토픽은 모형을 다시 맞추면 모습이 달라질 수 있다',
                    f'토픽은 교수 {len(pr_theta)}명과 박사논문 {n_th:,}편에만 붙어 있다(분야 거름 기준을 통과하고 모형을 맞출 때 본문이 있던 표본)'],
        'groups': [{'i': i, 'topic': k, 'label': '·'.join(words[k][:3]), 'words': words[k][:6]} for i, k in enumerate(groups)] + [{'i': 7, 'topic': None, 'label': '기타', 'words': []}],
        'topics': topics, 'professors': profs_out, 'theses': theses_out, 'edges': edges_out, 'lineages': lineages, 'effects': effects, 'effects_paper': paper, 'topics_as_of': a.topics_as_of}
    txt = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    bad = re.compile(r'(?i)(?<![A-Za-z])[A-Z]:[\\/]|onedrive|hgohg|Codex|AppData|CRT0|KAC2|abstract|초록:')
    assert not bad.search(txt), bad.search(txt).group(0)
    io.open(out, 'w', encoding='utf-8', newline='\n').write(txt)
    print('wrote', out, f'{len(txt) / 1e6:.2f} MB', data['summary'], 'groups', [g['label'] for g in data['groups']])


if __name__ == '__main__':
    sys.exit(main())
