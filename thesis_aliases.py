# 2026-12-27 공개 학맥 161건 교차검토. 키는 학맥 ID, 값은 기존 서지 또는 신규 대표 ID.
MATCH = {
    "00dc7a61ec211993": "464fd27294b37787",
    "0f0c4cc6bb54631a": "nlk:KDM000009833",
    "1c64c3eeaf24a082": "nlk:KDM199334411",
    "1cd864ad205d54baffe0bdc3ef48d419": "1cd864ad205d54baffe0bdc3ef48d419 (지도교수 빈칸)",
    "1fa63230f2fcc382": "1fa63230f2fcc382 (지도교수 빈칸)",
    "2287844e17a597a0ffe0bdc3ef48d419": "2287844e17a597a0ffe0bdc3ef48d419 (지도교수 빈칸)",
    "2b28114f8f888e1dffe0bdc3ef48d419": "2b28114f8f888e1dffe0bdc3ef48d419 (지도교수 빈칸)",
    "2d5c2ee080e59224": "nlk:KDM199327812",
    "3c2f861ba442e65fffe0bdc3ef48d419": "3c2f861ba442e65fffe0bdc3ef48d419 (지도교수 빈칸)",
    "3eda1661d2e3b8b7": "nlk:KDM199213538",
    "52b31fdcc06fe68c": "nlk:KDM199303650",
    "551d78229c2ce092": "nlk:KDM199710412",
    "5928d9414c297194": "0c9eaa2e567311f9",
    "5cf8938917d42deb": "5cf8938917d42deb (지도교수 빈칸)",
    "5de6a8ae70cca5eaffe0bdc3ef48d419": "fdf53dd85ddb87e3ffe0bdc3ef48d419",
    "621470ff8c4a9fd1": "4d91d203cfddad6f",
    "7a2b3407124bb4aa": "cb60086250d6d899",
    "80ac3645820a52a6": "e0f16fa6e45337f6",
    "81b9b33d04c3e33b": "nlk:KDM198612541",
    "83ef36e5f201c4da": "nlk:KDM198905574",
    "88c53176a2027b51": "nlk:KDM198812221",
    "9084558c7c3da4a8": "nlk:KDM198811593",
    "97e9cedb2fcecdd1ffe0bdc3ef48d419": "97e9cedb2fcecdd1ffe0bdc3ef48d419 (지도교수 빈칸)",
    "9dbb297ff69997b2ffe0bdc3ef48d419": "fbcbd48cc988eae0ffe0bdc3ef48d419",
    "9e65a1f59d2e80cd": "nlk:KDM199507605",
    "DDMKL_UNMATCHED_488": "DDMKL_UNMATCHED_488 (지도교수 빈칸)",
    "DDMKL_UNMATCHED_892": "DDMKL_UNMATCHED_892 (지도교수 빈칸)",
    "a9345c0689206b5b": "nlk:KDM200221337",
    "b35b04d695b4062f": "nlk:KDM200007485",
    "bd2e795e23d3cc7e": "nlk:KDM199617067",
    "bef84ca8251cfbc9": "nlk:KDM199208530",
    "d9f2cac8e871d7dc": "nlk:KDM199004468",
    "dafe363e4e15d31affe0bdc3ef48d419": "dafe363e4e15d31affe0bdc3ef48d419 (지도교수 빈칸)",
    "e419e7e27ec0be37": "nlk:KDM199215357",
    "e58e596258c87518": "nlk:KDM199203810",
    "ff1788acb29bd6c6ffe0bdc3ef48d419": "7ce7acc9ca034b3dffe0bdc3ef48d419"
}
from hanja_norm import uni_norm
import re

def integrate(records, network):
    # Preserve every paragraph-index key. Rebuild derived fields on each export.
    docs = {t['id']: t for t in records}
    assert len(docs) == len(records)
    for t in records:
        for field in ('aliases', 'variants', 'supplemental', 'catalog_note'):
            t.pop(field, None)
        if t.get('year') == 'None':
            t['year'] = None

    def link(t, other):
        if other['id'] != t['id']:
            t.setdefault('aliases', []).append(other['id'])
        for field in ('author', 'title', 'university', 'year'):
            val = other.get(field)
            if val and str(val) != str(t.get(field)):
                t.setdefault('variants', {})[field] = val
        if other.get('riss_url') and not t.get('riss_url'):
            t['riss_url'] = other['riss_url']

    # Same author, title and institution. Keep indexed IDs, preserve old detail URLs.
    for old, primary in [('nlk:KDM198510570','098d79ae071a7f54'),
                         ('snu:21574531580002591','c651707bc1f94369ffe0bdc3ef48d419')]:
        if old in docs and primary in docs and docs[old].get('in_search_corpus') is False:
            src = docs.pop(old)
            t = docs[primary]
            assert src['author'] == t['author'] and src['university'] == t['university']
            link(t, src)
            if not t.get('advisor'):
                t['advisor'] = src['advisor']

    sources = network['theses'] + network.get('reference_theses', [])
    for x in sorted(sources, key=lambda x: x['id'] in MATCH):
        key = x['id']
        target = MATCH.get(key, key)
        y = str(x['year_raw'])[:4]
        t = dict(id=key, title=x['title'], author=x['author'], year=int(y) if y.isdigit() else None,
                 university=uni_norm(x['university_raw']), advisor=(x.get('advisor') or '').strip(', '),
                 degree='학위논문(박사)', in_search_corpus=False)
        if x.get('riss_url'):
            t['riss_url'] = x['riss_url']
        if target in docs:
            doc = docs[target]
            link(doc,t)
            if key != target and target.startswith(key+' (지도교수 '):
                docs.pop(target)
                doc['aliases'].remove(key)
                doc['aliases'].append(target)
                doc['id'] = key
                docs[key] = doc
            continue
        assert target == key, target
        if x in network.get('reference_theses', []):
            t['supplemental'] = True
        if key == '8a298ea4df77b6b6':
            t.update(university='영남대',year=1986,catalog_note='국립중앙도서관 KDM198708305 학위 서지 기준')
            t.pop('riss_url',None)
        if key == '18fbb0f1751deffb':
            t['catalog_note']='1983년 단국대 「소월과 만해 시의 대비연구」와 동일 논문인지 미확인'
        docs[key] = t
    all_ids = [i for t in docs.values() for i in [t['id'], *t.get('aliases', [])]]
    assert len(all_ids) == len(set(all_ids))
    assert {x['id'] for x in sources} <= set(all_ids)
    return list(docs.values())
