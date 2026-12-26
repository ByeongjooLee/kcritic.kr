# -*- coding: utf-8 -*-
"""박사논문 「주로 다룬 작가」 공개 태그 → site/data/thesis-writers-public.json  (2026-12-27)

  py -X utf8 export_thesis_writers.py --tagging <주제태깅_전체 폴더> [--repo .] [--as-of YYYY-MM-DD] [--review <csv>]

읽는 것(모두 저장소 밖, 비공개)
  <tagging>/private/tags_thesis.jsonl            논문별 이름 횟수(문장 없음)
  <tagging>/사전/호필명_판정.csv                  호·필명을 세어도 되는지
  <tagging>/사이트반영_20261227/센자리_논문별.json  센 자리의 꼴(상·기념관 이름, 엮은이·옮긴이·연구자 자리, 작가로 불린 자리) — site_writer_features.py
  <tagging>/scripts/analyze.py                   세는 규칙(resolve)
쓰는 것
  <repo>/site/data/thesis-writers-public.json    논문 id(RISS 제어번호 등, research-public.json 과 같은 id) → 작가 이름·횟수. 문장·낱말 조각·경로 없음.
  --review 를 주면 후보 태그마다 넣었는지·뺀 까닭을 적은 표(저장소 밖에 둘 것).

기존 인물 태그(thesis-topics-public.json 의 people)는 건드리지 않는다. 그쪽은 이론가·비평가까지 든 「주요 인물」이고 이름 추세·추천 벡터·학풍 영역 이름이
그 파일을 읽는다. 이 파일은 따로 보이는 「주로 다룬 작가」다.

기준(자동, 연구자 검수 전)
  바탕   작가(한국 작가·외국 문학 작가) 이름이 본문·초록에 5회 이상이고 그 논문 작가 언급의 10% 이상(각주 제외) — 주제 태깅의 권고 기준.
  공개용으로 더 좁힌 것 (판단이 갈려 보류해 둔 항목을 빼거나 보수적으로)
   1. 섞여 있어 보류한 호·필명(박태원의 구보, 양건식의 백화, 홍명희의 가인, 이태백의 이백, 김병연의 김삿갓)으로 센 자리는 횟수에서 뺀다.
   2. 성명·한자 표기로 센 횟수에서 상·기념관 이름에 붙은 자리(○○문학상·○○문학관)와 바로 뒤가 편·역·옮김·연구·논의 … 인 자리를 뺀 수가
      5회 이상이어야 한다(호·필명으로만 불린 경우는 빠진다). 다만 그 이름이 논문 제목에 있으면 넣는다.
   3. 사람이 섞이거나 작가가 아닌 이름은 넣지 않는다(HOLD_DROP).
   4. 같은 이름의 다른 사람이 있다고 표시된 이름, 한 논문의 작중 인물과 겹치는 이름, 자료 전체에서 주로 엮은이·옮긴이·연구자로 불리는 이름은
      제목·목차에 있거나 「○○의 시·소설·작품」처럼 작가로 불린 자리가 3번 이상일 때만 넣는다.
   5. 제목에 없고, 엮은이·옮긴이·연구자로 불린 자리가 3번 이상이면서 성명 횟수의 5분의 1을 넘고 작가로 불린 자리보다 많은 이름은 뺀다.
   6. 제목·목차에 없는 이름은 10회 이상일 때만 넣는다(작가 이름이 드물게 나오는 논문에서 몇 번 나온 이름이 10% 를 넘는 일을 막는다).
이름은 글자일 뿐 사이트 인물 id 에 잇지 않는다(같은 이름의 다른 사람을 한 사람으로 합치지 않기 위해).
"""
import argparse, collections, csv, datetime, json, os, re, sys

WRITER = ('작가', '외국작가')
ZT = ('main', 'abs')
HOLD_ALIAS = {'박태원': {'구보', '仇甫', '丘甫', '九甫'}, '양건식': {'백화', '白華'}, '홍명희': {'가인', '可人', '假人'},   # 섞여 있어 보류한 호·필명
              '이태백': {'이백', '李白'}, '김병연': {'김삿갓'}}
RW = re.compile(r'^(연구|논의|견해|지적|논문|주장|분석|해석|언급|설명|관점|평가|저서|앞의|위의|역$|역주|옮김|편$|편저|외$|공저|엮음|입장|시각|논고|정리|비판|진단|말처럼|말대로|표현대로|책$|책은|책에)')
WW = re.compile(r'^(시|소설|작품|문학|희곡|동화|동시|장편|단편|수필|시조|텍스트|초기|후기|작가|시인|소설가|극작|산문|연작|등단|데뷔|생애|삶|죽음|전집|시집)')
HOLD_DROP = {'김정숙': '세 사람이 한 이름', '김준수': '스캔 오독(김춘수)',
             '전봉준': '작가가 아닌 역사 인물', '김유신': '작가가 아닌 역사 인물', '김개남': '작가가 아닌 역사 인물'}
HOLD_FICTION = {'박성우', '김동호', '박영숙', '정대현', '최인희', '이경자', '윤재철', '박정숙'}   # 한 논문의 작중 인물과 이름이 같은 실제 작가
LEAK = re.compile(r'[A-Za-z]:[\\/]|/Users/|onedrive|\\\\', re.I)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tagging', required=True)
    ap.add_argument('--repo', default=os.path.dirname(os.path.abspath(__file__)))
    ap.add_argument('--as-of', default=None)
    ap.add_argument('--review', default=None)
    a = ap.parse_args()
    sys.path.insert(0, os.path.join(a.tagging, 'scripts'))
    import analyze as A                                                    # noqa: E402

    th = A.load(os.path.join(a.tagging, 'private', 'tags_thesis.jsonl'))
    alias_ok = set()
    with open(os.path.join(a.tagging, '사전', '호필명_판정.csv'), encoding='utf-8-sig', newline='') as f:
        for r in csv.DictReader(f):
            if r['판정'] == '씀':
                alias_ok.add(r['이름'] + '|' + r['호·필명 표기'])
    F = json.load(open(os.path.join(a.tagging, '사이트반영_20261227', '센자리_논문별.json'), encoding='utf-8'))
    R = json.load(open(os.path.join(a.repo, 'site', 'data', 'research-public.json'), encoding='utf-8'))
    known = {t['id'] for t in R['theses']}

    # 자료 전체에서 주로 엮은이·옮긴이·연구자로 불리는 작가 이름(정정 검토표 d 의 「엮은이·연구자로 불리는 작가 이름」과 같은 기준)
    agg = {}
    for v in json.load(open(os.path.join(a.tagging, '사전', '점검_센자리_전체.json'), encoding='utf-8')).values():
        if v['class'] != '작가' or v['tier'] not in ('S3', 'S2', 'C', 'D', 'X'):
            continue
        e = agg.setdefault(v['label'], [0, 0])
        e[0] += sum(n for _, n in v['cite'])
        for fld in ('next', 'tnext'):
            for w, n in v[fld]:
                if RW.match(w):
                    e[0] += n
                elif WW.match(w):
                    e[1] += n
    editorlike = {l for l, (r, w) in agg.items() if r >= 6 and r > 2 * w}

    out, review, why = [], [], collections.Counter()
    for d in sorted(th, key=lambda d: d['control_no']):
        P = A.resolve(d, ZT, alias_ok)
        strong_all = {k: sum(e['z'].values()) for k, e in d['persons'].items()}
        held = collections.Counter()                     # 보류한 호·필명으로 센 자리(본문·초록)
        in_title = {k for k, e in d['persons'].items() if e['z'].get('title', 0)}
        in_toc = {k for k, e in d['persons'].items() if e['z'].get('title', 0) + e['z'].get('toc', 0)}
        for k, e in d['weak'].items():
            if e['tier'] not in ('A', 'HA') or k not in alias_ok or not (e['tier'] == 'HA' or strong_all.get(e['label'], 0) >= 2):
                continue
            if e['form'] in HOLD_ALIAS.get(e['label'], ()):
                held[e['label']] += A.zsum(e, ZT)
            else:
                if e['z'].get('title', 0):
                    in_title.add(e['label'])
                if e['z'].get('title', 0) + e['z'].get('toc', 0):
                    in_toc.add(e['label'])
        tot0 = sum(r['n'] for r in P.values() if r['class'] in WRITER) or 1
        tot = sum(r['n'] - held[k] for k, r in P.items() if r['class'] in WRITER) or 1
        feat = F.get(d['id'], {})
        keep = []
        for k, r in sorted(P.items(), key=lambda x: (-x[1]['n'], x[0])):
            if r['class'] not in WRITER or r['n'] < 5 or r['n'] / tot0 < .10:
                continue
            f = feat.get(k, {})
            wr, ed, prize = f.get('wr', 0), f.get('ed', 0), f.get('prize', 0)
            n = r['n'] - held[k]                         # 보류한 호·필명을 뺀 횟수
            own = r['S'] + r['P']                        # 성명·한자 표기(조사 붙은 의심 이름 포함)
            c = max(0, own - prize - ed)
            title, toc = k in in_title, k in in_toc
            reason = ''
            if k in HOLD_DROP:
                reason = '보류 항목: ' + HOLD_DROP[k]
            elif not title and (c < 5 or n < 5 or n / tot < .10):
                reason = '보류한 호·필명, 상·기념관 이름, 엮은이·옮긴이·연구자 자리를 빼면 기준 미달: 성명 표기 %d번' % c
            elif (r['hom'] or k in HOLD_FICTION or k in editorlike) and not (title or toc or wr >= 3):
                reason = ('같은 이름의 다른 사람이 있을 수 있는 이름' if r['hom'] else '작중 인물과 겹치는 이름' if k in HOLD_FICTION
                          else '주로 엮은이·옮긴이·연구자로 불리는 이름') + ': 제목·목차에 없고 작가로 불린 자리가 3번 못 됨'
            elif not title and ed >= 3 and ed * 5 > own and ed > wr:
                reason = '이 논문에서 엮은이·옮긴이·연구자로 불린 자리가 많음: %d번' % ed
            elif not (title or toc) and n < 10:
                reason = '제목·목차에 없고 10번 못 됨'
            if reason:
                why[reason.split(':')[0]] += 1
            else:
                keep.append((k, n))
            review.append([d['control_no'], d['id'], d['year'], d['title'], d['gold'], k, r['class'], r['n'], r['S'], r['A'], r['P'], held[k],
                           prize, ed, wr, round(100 * r['n'] / tot0, 1), '제목' if title else '목차' if toc else '',
                           '넣음' if not reason else '뺌', reason])
        if keep and d['control_no'] in known:
            keep.sort(key=lambda x: (-x[1], x[0]))
            out.append({'id': d['control_no'], 'writers': [k for k, _ in keep], 'counts': [n for _, n in keep]})

    names = collections.Counter(w for t in out for w in t['writers'])
    as_of = a.as_of or datetime.date.today().isoformat()
    pub = {
        'version': 1,
        'as_of': as_of,
        'scope': '박사논문(본문 색인이 있는 논문)마다 본문·초록에서 작가 이름을 세어 「주로 다룬 작가」를 자동으로 붙인 탐색용 태그. '
                 '저자가 붙인 키워드가 아니며 연구자 검수 전이다. 이름은 글자일 뿐 사이트의 인물 항목과 잇지 않았다(같은 이름의 다른 사람이 있을 수 있다). '
                 '기존 인물·개념어 태그(thesis-topics-public.json)와는 따로 만든 것이다.',
        'rule': '작가(한국 작가·외국 문학 작가) 이름이 본문·초록에 5회 이상이고 그 논문 작가 언급의 10% 이상(각주 제외). '
                '여기에 더해 성명·한자 표기로 센 횟수에서 상·기념관 이름에 붙은 자리와 엮은이·옮긴이·연구자로 불린 자리를 뺀 수가 5회 이상이어야 하고(이름이 제목에 있으면 넣는다), '
                '다른 사람·작중 인물과 섞이는 호(구보·백화·가인·이백·김삿갓)로 센 자리는 뺀다. '
                '사람이 섞이는 이름, 작가가 아닌 역사 인물은 넣지 않고, 같은 이름의 다른 사람이 있거나 주로 엮은이·옮긴이·연구자로 불리는 이름은 제목·목차에 있거나 작가로 불린 자리가 3번 이상일 때만, '
                '제목·목차에 없는 이름은 10회 이상일 때만 넣는다. counts 는 그 논문에서 센 횟수(보류한 호를 뺀 수).',
        'review': '자동 태그 · 연구자 검수 전',
        'counts': {'theses_scanned': len(th), 'theses_tagged': len(out), 'tags': sum(len(t['writers']) for t in out), 'names': len(names),
                   'candidates': len(review), 'left_out': sum(why.values())},
        'theses': out,
    }
    s = json.dumps(pub, ensure_ascii=False, separators=(',', ':'))
    assert not LEAK.search(s), '경로처럼 보이는 글자가 공개 파일에 있다'
    for t in out:
        assert set(t) == {'id', 'writers', 'counts'} and len(t['writers']) == len(t['counts']) and all(len(w) <= 30 for w in t['writers'])
    dst = os.path.join(a.repo, 'site', 'data', 'thesis-writers-public.json')
    with open(dst, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s + '\n')
    print('공개 태그', pub['counts'])
    print('뺀 까닭', dict(why))
    if a.review:
        with open(a.review, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f)
            w.writerow(['논문 id', '문서', '연도', '제목', '대상작가(기존 분류)', '작가 이름', '갈래', '센 횟수', '성명·한자', '호·필명', '조사 붙은 의심 이름', '그 가운데 보류한 호·필명',
                        '상·기념관 이름', '엮은이·옮긴이·연구자 자리', '작가로 불린 자리', '작가 언급 중 비율(%)', '제목·목차', '공개', '뺀 까닭'])
            w.writerows(review)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
