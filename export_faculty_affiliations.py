# -*- coding: utf-8 -*-
"""학교·소속 탭의 「교수 소속과 재직 이력」 자료를 연구자가 정리한 학맥 전체 교수 소속표에서 만든다 (2026-12-26).

연구자 지시(2026-12-26 「학교소속 정보 내가 업데이트한 게 있는데 그거 사이트에 반영」 → 「학교·소속 탭에 반영」).
입력  CSV(UTF-8, 열: 이름, 소속학교·기관(학맥 기록), 재직·신분 표기, 근거 URL, 학맥 ID) — 소속이 여럿이면 「 | 」로 잇고, 재직·신분 표기도 같은 순서.
      site/data/genealogy-library.json (학맥 공개 자료 — 학맥에 오른 인물이면 학맥 화면으로 잇는다)
      site/data/academic-network-public.json (예전 웹 확인 교수 58명의 학과·작고 연도·저서를 이름 + 대학으로 붙인다)
출력  site/data/faculty-affiliations-public.json = {as_of, source, categories, people: [{id, name, aff: [[대학, 원표기, 범주]], src: [https 주소], lineage, dept, death_year, books}]}

재직·신분 표기는 범주로만 싣는다(현직·명예·퇴임·작고·과거 재직·국중 전거 기재·제공 정보). 겸임·객원·조교수 같은 직급 문구는 싣지 않는다
— 2026-11-04 연구자 결정 「비전임을 표기하진 말자」. 근거 주소는 https 만. 두 번 돌려도 같다.
사용: py -X utf8 export_faculty_affiliations.py <CSV> [--as-of YYYY-MM-DD]
"""
import argparse, csv, json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from hanja_norm import uni_norm   # noqa: E402

CATS = [('current', '현직'), ('emeritus', '명예교수'), ('retired', '퇴임·전직'), ('deceased', '작고'),
        ('historical', '과거 재직·지도 당시 소속'), ('authority', '국중 전거 기재 소속(시점 미확인)'), ('reported', '제공 정보')]


from faculty_roles import skip_affiliation, excluded_role


def category(s):
    if excluded_role(s): return None
    s = s.strip()
    if '고인' in s or '작고' in s: return 'deceased'
    if s.startswith('명예교수'): return 'emeritus'
    if s.startswith('국중 인물 전거 소속'): return 'retired' if '전직' in s else 'authority'
    if any(k in s for k in ('퇴임', '퇴직')) or s.startswith('전직'): return 'retired'
    if any(k in s for k in ('과거 재직', '교수 이력', '지도교수', '지도 당시', '기존 교수 이력')): return 'historical'
    if s.startswith('연구자 확인 소속'): return 'reported'
    if any(k in s for k in ('현직', '교수 소개', '교수')): return 'current'
    return 'reported'


def inst(a):
    a = a.strip(); former = a.startswith(('前 ', '전 '))
    if former: a = a[2:].strip()
    try: n = uni_norm(a)
    except Exception: n = a
    return n, former


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('csv'); ap.add_argument('--repo', default='.'); ap.add_argument('--as-of', default='2026-12-26')
    a = ap.parse_args(); repo = Path(a.repo)
    rows = list(csv.DictReader(open(a.csv, encoding='utf-8-sig', newline='')))
    need = ['이름', '소속학교·기관(학맥 기록)', '재직·신분 표기', '근거 URL', '학맥 ID']
    assert rows and all(k in rows[0] for k in need), list(rows[0])
    G = json.loads((repo / 'site/data/genealogy-library.json').read_text(encoding='utf-8'))
    gids = {n['id'] for n in G['nodes']}
    AN = json.loads((repo / 'site/data/academic-network-public.json').read_text(encoding='utf-8'))
    orgs = {o['id']: o['name'] for o in AN['institutions']}
    prof = {f['person_id']: f for f in AN['faculty_profiles']}
    old = {}   # (이름, 대학) → 예전 웹 확인 기록
    for p in AN['people']:
        for x in p['affiliations']:
            if skip_affiliation(p['id'], orgs.get(x['institution_id'], ''), str(x.get('role') or '')): continue
            old.setdefault((p['name'], orgs.get(x['institution_id'], '')), (p, x))
    people, used = [], set()
    for r in rows:
        affs = [s for s in r['소속학교·기관(학맥 기록)'].split('|') if s.strip()]
        sts = [s for s in r['재직·신분 표기'].split('|')]
        sts += [sts[-1] if sts else ''] * (len(affs) - len(sts))
        rec = {'id': r['학맥 ID'].strip(), 'name': r['이름'].strip(), 'aff': [], 'src': [], 'lineage': r['학맥 ID'].strip() in gids}
        for raw, st in zip(affs, sts):
            n, former = inst(raw)
            if skip_affiliation(rec["id"], n, st): continue
            c = category(st)
            if former and c in ('current', 'authority', 'reported'): c = 'retired'
            rec['aff'].append([n, raw.strip(), c])
            hit = old.get((rec['name'], n))
            if hit:
                p, x = hit; used.add(p['id'])
                if x.get('department') and 'dept' not in rec: rec['dept'] = x['department']
                if p.get('death_year'): rec['death_year'] = p['death_year']
                if p.get('books'): rec['books'] = p['books']
                f = prof.get(p['id'])
                if f and f['status'] == 'deceased' or p.get('death_year'): rec['aff'][-1][2] = 'deceased'
        if not rec['aff']: continue
        for u in r['근거 URL'].split('|'):
            u = u.strip()
            if u.startswith('https://') and u not in rec['src']: rec['src'].append(u)
        assert rec['id'] and rec['name'] and rec['aff'], r
        people.append(rec)
    # 예전 웹 확인 교수 가운데 이 표에 없는 사람도 남긴다
    for p in AN['people']:
        if p['id'] in used or not p['affiliations']: continue
        f = prof.get(p['id']); rec = {'id': p['id'], 'name': p['name'], 'aff': [], 'src': [], 'lineage': p['id'] in gids}
        for x in p['affiliations']:
            if skip_affiliation(p['id'], orgs.get(x['institution_id'], ''), str(x.get('role') or '')): continue
            c = 'deceased' if (f and f['status'] == 'deceased') or p.get('death_year') else {'current': 'current', 'emeritus': 'emeritus', 'emeritus_documented': 'emeritus', 'retired': 'retired', 'historical': 'historical'}.get(f['status'] if f else '', 'reported')
            rec['aff'].append([orgs.get(x['institution_id'], ''), orgs.get(x['institution_id'], ''), c])
            rec['src'] += [u for u in x.get('sources', []) if u.startswith('https://') and u not in rec['src']]
            if x.get('department'): rec['dept'] = x['department']
        if not rec['aff']: continue
        if p.get('death_year'): rec['death_year'] = p['death_year']
        if p.get('books'): rec['books'] = p['books']
        people.append(rec)
    people.sort(key=lambda x: (x['name'], x['id']))
    out = {'as_of': a.as_of, 'source': '연구자가 정리한 학맥 전체 교수 소속표(소속 학교·기관, 재직·신분, 근거 주소)와 예전 웹 확인 교수 기록',
           'categories': [list(c) for c in CATS], 'people': people}
    s = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    for bad in ('onedrive', 'hgohg', 'Users\\\\', ':\\\\', 'file://', '겸임', '객원', '초빙', '외래'): assert bad not in s, bad
    (repo / 'site/data/faculty-affiliations-public.json').write_text(s, encoding='utf-8')
    from collections import Counter
    print(len(people), 'people;', Counter(c for p in people for *_, c in p['aff']).most_common(), '; in lineage', sum(p['lineage'] for p in people))


if __name__ == '__main__':
    main()
