# -*- coding: utf-8 -*-
"""추천 시안 공통 — 세 갈래 문서의 벡터·서지·낱말 신호·인용 그래프를 한 모양으로 읽는다.

갈래 부호: e = 현장비평 글, t = 박사논문, k = KCI 논문.
비공개 입력(초록·박사논문 본문 평균 벡터)은 점수를 낼 때만 쓰고 어떤 출력에도 싣지 않는다.
"""
import collections, csv, json, os, re, sys, unicodedata
import numpy as np
import scipy.sparse as sp

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from embed_docs import kci_texts, thesis_texts, essay_texts, clean  # noqa: E402  (글 만드는 규칙을 임베딩과 같게)


def unit(X):
    X = np.asarray(X, np.float32)
    return X / (np.linalg.norm(X, axis=1, keepdims=True) + 1e-12)


def center(X, mean=None):
    """유형 평균을 빼고 다시 길이 1로 — 글 꼴(메타데이터·초록·본문 평균)이 달라 생기는 공통 성분을 지운다."""
    X = np.asarray(X, np.float32)
    return unit(X - (X.mean(axis=0, keepdims=True) if mean is None else mean))


def year(v):
    m = re.match(r"(1[89]|20)\d\d", str(v or ""))
    return int(m.group(0)) if m else 0


class Data:
    pass


def load(priv, kci_base=None, thesis_docvec=None):
    D = Data(); D.priv = priv
    f16 = lambda n: np.load(os.path.join(priv, n)).astype(np.float32)
    # --- KCI
    D.k_ids = json.load(open(os.path.join(priv, "kci_ids.json"), encoding="utf-8"))["ids"]
    D.K = {"abs": f16("kci_abs.f16.npy"), "title": f16("kci_title.f16.npy")}
    pub = json.load(open(os.path.join(REPO, "site/data/kci-citations-public.json"), encoding="utf-8"))
    D.k_meta = pub["articles"]; D.k_cites = pub["citing_by_article"]
    D.k_year = np.array([year(D.k_meta[i]["year"]) for i in D.k_ids])
    D.k_pos = {i: n for n, i in enumerate(D.k_ids)}
    # --- 박사논문
    th = json.load(open(os.path.join(REPO, "site/data/research-public.json"), encoding="utf-8"))["theses"]
    D.t_meta = {t["id"]: t for t in th}
    D.t_ids = json.load(open(os.path.join(priv, "thesis_ids.json"), encoding="utf-8"))["ids"]
    D.t_year = np.array([year(D.t_meta[i].get("year")) for i in D.t_ids])
    D.t_pos = {i: n for n, i in enumerate(D.t_ids)}
    D.T = {"tags": f16("thesis_tags.f16.npy"), "title": f16("thesis_title.f16.npy")}
    D.t_corpus = np.array([D.t_meta[i].get("in_search_corpus") is not False for i in D.t_ids])
    tp = os.path.join(priv, "truth.json")
    D.truth = json.load(open(tp if os.path.exists(tp) else os.path.join(priv, "truth_partial.json"), encoding="utf-8"))
    if thesis_docvec:   # 비공개 색인의 문서 수준 벡터(본문·초록 조각 평균)
        dv = json.load(open(thesis_docvec, encoding="utf-8"))
        for kind, name in (("body", "body"), ("abstract", "abst")):
            M = np.zeros((len(D.t_ids), 1024), np.float32); has = np.zeros(len(D.t_ids), bool)
            for key, v in dv.items():
                tid = D.truth["thesis_key_to_id"].get(key)
                if tid in D.t_pos and kind in v:
                    M[D.t_pos[tid]] = v[kind]; has[D.t_pos[tid]] = True
            D.T[name] = unit(M); setattr(D, "t_has_" + name, has)
    # --- 현장비평
    D.e_meta = json.load(open(os.path.join(REPO, "site/data/v2/essays.json"), encoding="utf-8"))
    D.e_ids = [e["id"] for e in D.e_meta]; D.e_pos = {i: n for n, i in enumerate(D.e_ids)}
    D.e_year = np.array([year(e["year"]) for e in D.e_meta])
    meta = json.load(open(os.path.join(REPO, "site/data/find/meta.json"), encoding="utf-8"))
    assert meta["ids"] == D.e_ids, "find 색인과 essays.json 순서가 다르다"
    rows = meta["rows"]; raw = np.fromfile(os.path.join(REPO, "site/data/find/vec.bin"), dtype=np.int8, count=rows * 1024).reshape(rows, 1024)
    scale = np.fromfile(os.path.join(REPO, "site/data/find/vec.bin"), dtype="<f4", offset=rows * 1024)
    n = len(D.e_ids)
    D.E = {"find": unit(raw[:n].astype(np.float32) * scale[:n, None]), "plain": f16("essay_plain.f16.npy")}
    assert json.load(open(os.path.join(priv, "essay_ids.json"), encoding="utf-8"))["ids"] == D.e_ids
    # --- 글(낱말 신호용). KCI 초록은 여기서만 읽는다
    D.text = {}
    if kci_base:
        ids, var, _ = kci_texts(kci_base); assert ids == D.k_ids
        D.text["k"] = var["abs"]; D.title_k = var["title"]
    ids, var = thesis_texts(); assert ids == D.t_ids
    D.text["t"] = var["tags"]; D.title_t = var["title"]
    ids, var = essay_texts(); assert ids == D.e_ids
    D.text["e"] = var["plain"]; D.title_e = [clean(e["title"]) for e in D.e_meta]
    return D


# ---------------------------------------------------------------- 공유 인물·개념어
RIGHT = set(" 의과와론시,·.:;)」』>’'\"-—~")


def vocabulary(D):
    """인물 이름과 개념어 — 현장비평 글의 색인(개념어·다룬 작가·인용 이론가)과 박사논문 공개 태그에서 모은다."""
    people = {p["id"]: p["name"] for p in json.load(open(os.path.join(REPO, "site/data/v2/people.json"), encoding="utf-8"))}
    tags = {t["id"]: t for t in json.load(open(os.path.join(REPO, "site/data/thesis-topics-public.json"), encoding="utf-8"))["topics"]}
    P, C = collections.Counter(), collections.Counter()
    e_terms, t_terms = [], []
    for e in D.e_meta:
        ps = {clean(people.get(i, "")) for i in e["subjects"] + e["theorists"]} - {""}
        cs = {clean(c) for c in e["concepts"]} - {""}
        e_terms.append((ps, cs)); P.update(ps); C.update(cs)
    for i in D.t_ids:
        g = tags.get(i) or {}
        ps, cs = set(map(clean, g.get("people", []))), set(map(clean, g.get("concepts", [])))
        t_terms.append((ps, cs)); P.update(ps); C.update(cs)
    people_v = sorted(p for p in P if len(p) >= 2)
    concept_v = sorted(c for c, n in C.items() if n >= 2 and len(c) >= 2 and c not in P)
    return people_v, concept_v, e_terms, t_terms


def scan(text, title, people_by_len, concept_by_len):
    """글에서 어휘를 찾는다. 두 글자 인물 이름(이상·고은 등)은 제목에서 낱말 경계가 맞을 때만."""
    found = set()
    for L, S in concept_by_len.items():
        for i in range(len(text) - L + 1):
            w = text[i:i + L]
            if w in S: found.add("c:" + w)
    for L, S in people_by_len.items():
        src = title if L == 2 else text
        for i in range(len(src) - L + 1):
            w = src[i:i + L]
            if w in S:
                if L == 2:
                    left = src[i - 1] if i else " "; right = src[i + 2] if i + 2 < len(src) else " "
                    if ("가" <= left <= "힣") or right not in RIGHT: continue
                found.add("p:" + w)
    return found


def term_matrix(D, cache=True):
    """문서 × 어휘 행렬(값 = idf, 행 길이 1). 순서: 현장비평, 박사논문, KCI."""
    path = os.path.join(D.priv, "terms.npz")
    if cache and os.path.exists(path):
        M = sp.load_npz(path)
    else:
        people_v, concept_v, e_terms, t_terms = vocabulary(D)
        col = {("p:" + p): n for n, p in enumerate(people_v)}
        col.update({("c:" + c): len(people_v) + n for n, c in enumerate(concept_v)})
        by = lambda words: {L: {w for w in words if len(w) == L} for L in sorted({len(w) for w in words if len(w) <= 12})}
        pl, cl = by(people_v), by(concept_v)
        rows, cols = [], []
        def add(r, terms):
            for t in terms:
                if t in col: rows.append(r); cols.append(col[t])
        ne, nt = len(D.e_ids), len(D.t_ids)
        for r, (ps, cs) in enumerate(e_terms):
            add(r, {"p:" + p for p in ps} | {"c:" + c for c in cs} | scan(D.title_e[r], D.title_e[r], pl, cl))
        for r, (ps, cs) in enumerate(t_terms):
            add(ne + r, {"p:" + p for p in ps} | {"c:" + c for c in cs} | scan(D.title_t[r], D.title_t[r], pl, cl))
        for r, text in enumerate(D.text["k"]):
            add(ne + nt + r, scan(text, D.title_k[r], pl, cl))
        n = ne + nt + len(D.k_ids)
        B = sp.csr_matrix((np.ones(len(rows), np.float32), (rows, cols)), shape=(n, len(col))); B.data[:] = 1
        df = np.asarray((B > 0).sum(axis=0)).ravel()
        idf = np.log((n + 1) / (df + 1)).astype(np.float32)
        idf[: len(people_v)] *= 1.5          # 인물이 겹치는 쪽을 개념어보다 무겁게
        M = B.multiply(idf[None, :]).tocsr()
        norm = np.sqrt(np.asarray(M.multiply(M).sum(axis=1)).ravel()); norm[norm == 0] = 1
        M = sp.diags(1 / norm) @ M
        M = M.tocsr().astype(np.float32)
        if cache: sp.save_npz(path, M)
    ne, nt = len(D.e_ids), len(D.t_ids)
    return {"e": M[:ne], "t": M[ne:ne + nt], "k": M[ne + nt:]}


def lexical(D, full=True):
    """글자 2-gram TF-IDF. full=False 면 제목만(「제목 낱말 일치」 기준선)."""
    from sklearn.feature_extraction.text import TfidfVectorizer
    if full: docs = {"e": D.text["e"], "t": D.text["t"], "k": D.text["k"]}
    else: docs = {"e": D.title_e, "t": D.title_t, "k": D.title_k}
    vec = TfidfVectorizer(analyzer="char", ngram_range=(2, 2), sublinear_tf=True, min_df=2, max_df=0.5, dtype=np.float32)
    vec.fit(docs["e"] + docs["t"] + docs["k"])
    return {k: vec.transform(v).tocsr() for k, v in docs.items()}


# ---------------------------------------------------------------- 인용 그래프
def kci_graph(D, drop=None):
    """A[i, j] = 1 : KCI 논문 i 가 j 를 인용. drop = 빼 둘 간선 {(i, j)}."""
    r, c = [], []
    for s, ts in D.k_cites.items():
        if s not in D.k_pos: continue
        for t in ts:
            if t in D.k_pos and (drop is None or (D.k_pos[s], D.k_pos[t]) not in drop):
                r.append(D.k_pos[s]); c.append(D.k_pos[t])
    n = len(D.k_ids)
    return sp.csr_matrix((np.ones(len(r), np.float32), (r, c)), shape=(n, n))


def bipartite(D, links, src_pos, dst_pos, drop=None):
    r, c = [], []
    for s, ts in links.items():
        if s not in src_pos: continue
        for t in ts:
            if t in dst_pos and (drop is None or (src_pos[s], dst_pos[t]) not in drop):
                r.append(src_pos[s]); c.append(dst_pos[t])
    return sp.csr_matrix((np.ones(len(r), np.float32), (r, c)), shape=(len(src_pos), len(dst_pos)))


def rownorm(M):
    M = M.tocsr().astype(np.float32)
    n = np.sqrt(np.asarray(M.multiply(M).sum(axis=1)).ravel()); n[n == 0] = 1
    return sp.diags(1 / n) @ M


class GraphKK:
    """KCI 논문 → KCI 논문 인용 근접 점수.
    서지 결합(같은 문헌을 인용) + 동시 인용(함께 인용됨) + 내 참고문헌이 인용한 글 + 나를 인용한 글. 각 0~1."""
    def __init__(self, A):
        self.A = A.tocsr(); self.At = A.T.tocsr()
        self.An, self.Atn = rownorm(self.A), rownorm(self.At)
        self.AnT, self.AtnT = self.An.T.tocsr(), self.Atn.T.tocsr()
        deg = np.asarray(A.sum(axis=1)).ravel(); deg[deg == 0] = 1
        self.inv = sp.diags(1 / deg).tocsr()
    def bc(self, q): return np.asarray((self.An[q] @ self.AnT).todense(), dtype=np.float32)
    def cc(self, q): return np.asarray((self.Atn[q] @ self.AtnT).todense(), dtype=np.float32)
    def hop(self, q): return np.minimum(np.asarray(((self.inv[q] @ self.A) @ self.A).todense(), dtype=np.float32), 1)
    def rev(self, q): return np.asarray(self.At[q].todense(), dtype=np.float32)
    def all(self, q): return self.bc(q) + self.cc(q) + self.hop(q) + self.rev(q)


class GraphTK:
    """박사논문 → KCI 논문 인용 근접 점수.
    내 참고문헌이 인용한 글 + 내 참고문헌과 같은 문헌을 인용한 글 + 참고문헌이 겹치는 다른 박사논문의 참고문헌. 각 0~1."""
    def __init__(self, Tk, A):
        self.Tk = Tk.tocsr(); self.A = A.tocsr(); self.Tn = rownorm(Tk); self.TnT = self.Tn.T.tocsr()
        self.AnT = rownorm(A).T.tocsr()
        deg = np.asarray(Tk.sum(axis=1)).ravel(); deg[deg == 0] = 1
        self.inv = sp.diags(1 / deg).tocsr()
    def all(self, q):
        hop = np.minimum(np.asarray(((self.inv[q] @ self.Tk) @ self.A).todense(), dtype=np.float32), 1)
        bc = np.asarray((self.Tn[q] @ self.AnT).todense(), dtype=np.float32)
        sim = (self.Tn[q] @ self.TnT).tolil()
        for r, i in enumerate(q): sim[r, i] = 0          # 자기 자신 제외
        cf = np.minimum(np.asarray((sim.tocsr() @ self.Tn).todense(), dtype=np.float32), 1)
        return hop + bc + cf
