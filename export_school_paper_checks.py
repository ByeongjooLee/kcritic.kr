# -*- coding: utf-8 -*-
"""학풍 논문 심사 수정 때 한 보충 분석(학교 분석·임베딩 분석·김병준·천정환 서지 대조)을 공개 자료로 내보낸다.

사용: py -X utf8 export_school_paper_checks.py <표 폴더> [--as-of YYYY-MM-DD]
  <표 폴더> = 저장소 밖(OneDrive) 「심사수정_20261223/표」. school_analysis.py · embed_analysis.py · ddmkl_checks.py 가 만든 CSV 가 있다.
출력: site/data/school-paper-checks-public.json (두 번 돌려도 같다)

싣는 것은 집계값뿐이다(관계·권역·대학·계산 방법별 평균과 비율). 논문·교수 한 건씩의 값, 벡터, 초록, 본문, 저자 식별자는 싣지 않는다.
교수 이름은 이미 학맥 화면에 공개된 계보 뿌리 교수와 지도교수 이름만 편수와 함께 싣는다(대학 안 계보 구성, 제목의 문인별 집중).
지도교수별 값(E6_지도교수별_요약_익명.csv)은 줄 단위로 싣지 않고 분위수만 싣는다.
화면: school.js renderChecks() 가 groups[].blocks[] 를 표로 그린다 — 칸 꼴(kind)은 text·int·sim·pct·share·x·num·corr.
"""
import csv
import json
import math
import os
import re
import sys

args = [a for a in sys.argv[1:] if not a.startswith("--")]
if not args:
    raise SystemExit(__doc__)
SRC = args[0]
AS_OF = sys.argv[sys.argv.index("--as-of") + 1] if "--as-of" in sys.argv else "2026-12-23"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site", "data", "school-paper-checks-public.json")

REL = {"advisor": "지도교수", "sibling": "동문 교수", "uncle": "3촌 교수", "grand": "조부모 교수",
       "lineage_other": "같은 계보의 그 밖 교수", "same_uni_outside_lineage": "계보 밖 같은 대학 교수"}
REP = {"bge": "bge-m3", "e5_large": "e5-large", "ko_sroberta": "ko-sroberta", "mpnet_multilingual": "MPNet",
       "tfidf": "TF-IDF", "lsa300": "잠재의미분석", "lda50": "토픽 50개"}
REGION = {"서울대": "서울대", "고려대": "고려대", "그 밖 수도권": "그 밖 수도권", "비수도권": "수도권 밖"}


def rows(name):
    with open(os.path.join(SRC, name), encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def num(v):
    if v is None or v == "":
        return None
    x = float(v)
    return None if math.isnan(x) else x


def r4(v):
    x = num(v)
    return None if x is None else round(x, 4)


def r3(v):
    x = num(v)
    return None if x is None else round(x, 3)


def i(v):
    x = num(v)
    return None if x is None else int(round(x))


def ptxt(p):
    return "<0.001" if p < 0.001 else f"{p:.3f}"


def cell(v, ns=False, tip=None):
    """값 하나. 유의하지 않거나 덧붙일 말이 있으면 {v, ns, tip}."""
    if v is None:
        return None
    if not ns and not tip:
        return v
    c = {"v": v}
    if ns:
        c["ns"] = True
    if tip:
        c["tip"] = tip
    return c


def col(key, label, kind="text", title=None):
    c = {"key": key, "label": label, "kind": kind}
    if title:
        c["title"] = title
    return c


# ───────────────────────── 학교(대학)를 따로 본 분석 ─────────────────────────
def block_regions():
    s2 = [r for r in rows("S2_권역별_회귀.csv") if r["representation"] == "bge"]
    groups = ["전체"] + list(REGION)
    rels = ["advisor", "sibling", "uncle", "same_uni_outside_lineage"]
    out = []
    for rel in rels:
        row = {"rel": REL[rel]}
        for g in groups:
            r = next(x for x in s2 if x["group"] == g and x["relation"] == rel)
            p = num(r["p_holm"])
            row[g] = cell(r4(r["beta"]), ns=p >= 0.05, tip=f"t {num(r['t']):.1f} · Holm p {ptxt(p)} · 쌍 {i(r['n_pairs']):,}")
        out.append(row)
    n = {"rel": "박사논문 수"}
    for g in groups:
        n[g] = i(next(x for x in s2 if x["group"] == g and x["relation"] == "advisor")["n_theses"])
    out.append(n)
    return {
        "id": "regions", "title": "학위 대학의 권역별로 나누어 본 닮음",
        "lead": "지도교수와의 닮음은 네 권역에서 거의 같고 수도권 밖에서 가장 큽니다. 계보가 다른 같은 대학 교수와의 닮음은 어느 권역에서도 0과 구별되지 않습니다.",
        "columns": [col("rel", "논문과 교수의 관계")] + [col(g, REGION.get(g, g), "sim") for g in groups],
        "rows": out, "last_row_kind": "int",
        "foot": "값은 계보도 대학도 다른 교수와의 닮음을 0으로 놓았을 때의 차이입니다. 고려대에서 3촌 교수와의 닮음이 나타나지 않는 것은 이 대학의 3촌이 대부분 같은 학과 안에 있기 때문입니다(아래 표). 수도권 밖의 동문 교수 쌍은 32개뿐입니다.",
    }


def block_inside_outside():
    s6 = rows("S6_계보관계_대학안팎.csv")
    out = []
    for rel in ["sibling", "uncle", "grand", "lineage_other"]:
        row = {"rel": REL[rel]}
        for flag, key in (("1", "same"), ("0", "other")):
            r = next(x for x in s6 if x["relation"] == rel and x["same_university"] == flag)
            t = num(r["t"])
            row[key] = cell(r4(r["mean"]), ns=abs(t) < 1.96, tip=f"t {t:.1f} · 교수 {i(r['n_prof'])}명")
            row[key + "_n"] = i(r["n_pairs"])
        out.append(row)
    return {
        "id": "inside-outside", "title": "계보 안의 교수가 제자의 학위 대학에 있을 때와 다른 대학에 있을 때",
        "lead": "3촌 교수와의 닮음은 그 교수가 다른 대학에 있을 때에만 나타납니다. 동문 교수와의 닮음에는 이런 차이가 없습니다.",
        "columns": [col("rel", "논문과 교수의 관계"), col("same", "같은 대학에 있을 때", "sim"), col("same_n", "쌍", "int"),
                    col("other", "다른 대학에 있을 때", "sim"), col("other_n", "쌍", "int")],
        "rows": out,
        "foot": "같은 스승에게 배운 두 사람이 한 학과에 함께 있을 때에는 전공이 서로 다른 경우가 많기 때문으로 보입니다. 같은 학과 안의 3촌 쌍은 대부분 서울대와 고려대 두 학과의 것이어서, 이 풀이는 두 학과의 사정에서 나온 것입니다.",
    }


def block_universities():
    s3 = rows("S3_대학별_추정_20편이상.csv")
    out = []
    for r in s3:
        pa, po = num(r["advisor_p_holm"]), num(r["outside_p_holm"])
        out.append({
            "uni": r["university"], "region": REGION.get(r["region4"], r["region4"]), "n": i(r["n_theses"]), "adv_n": i(r["n_advisors"]),
            "advisor": cell(r4(r["advisor_mean"]), ns=pa >= 0.05, tip=f"t {num(r['advisor_t']):.1f} · Holm p {ptxt(pa)}"),
            "outside": cell(r4(r["same_uni_outside_lineage_mean"]), ns=po >= 0.05,
                            tip=f"t {num(r['same_uni_outside_lineage_t']):.1f} · Holm p {ptxt(po)} · 쌍 {i(r['same_uni_outside_lineage_n']):,}"),
            "top1": r4(r["ident_top1"]), "chance": r4(r["ident_chance"]),
        })
    pos = sum(1 for r in s3 if num(r["advisor_mean"]) > 0)
    big = sum(1 for r in s3 if num(r["outside_p_holm"]) < 0.05 and num(r["same_uni_outside_lineage_mean"]) > 0)
    assert pos == len(s3) and big == 0, (pos, big)   # 아래 요약 문장의 근거
    return {
        "id": "universities", "title": "대학을 하나씩 떼어 본 닮음 (박사논문 20편 이상 20개 대학)",
        "lead": f"{len(s3)}개 대학 모두에서 지도교수와의 닮음은 양수이고, 계보가 다른 같은 대학 교수와의 닮음이 보정 뒤에도 0보다 큰 대학은 없습니다.",
        "columns": [col("uni", "학위 대학"), col("region", "권역"), col("n", "박사논문", "int"), col("adv_n", "지도교수", "int"),
                    col("advisor", "지도교수와의 닮음", "sim"), col("outside", "계보 밖 같은 대학 교수와의 닮음", "sim"),
                    col("top1", "지도교수를 맞힌 비율", "share", "그 대학 교수들 가운데 연구가 가장 닮은 사람이 지도교수인 논문의 비율"),
                    col("chance", "우연 수준", "pct")],
        "rows": out,
        "foot": "닮음은 연구 주제의 닮음일 뿐 연구의 수준에 대한 평가가 아닙니다. 대학마다 논문과 지도교수의 수가 적어 값이 크게 출렁이므로 대학 사이의 순위로 읽어서는 안 됩니다. n.s. = 여러 대학을 함께 검정한 데 따른 보정(Holm) 뒤 유의하지 않음.",
    }


def block_roots():
    s7 = rows("S7_대학안_계보구성.csv")
    out = [{"uni": r["university"], "n": i(r["n_theses"]), "roots": i(r["n_roots"]), "top": r["top_root"], "top_share": r4(r["top_root_share"]),
            "top3": r["top3_roots"], "top3_share": r4(r["top3_share"])} for r in s7]
    return {
        "id": "roots", "title": "한 대학의 박사논문은 몇 개의 계보에서 나오는가",
        "lead": "한 대학의 박사논문은 대부분 두세 계보에서 나옵니다. 「○○대 학풍」이라 불러 온 것은 그 대학에 자리 잡은 몇몇 계보의 합으로 읽을 수 있습니다.",
        "columns": [col("uni", "학위 대학"), col("n", "박사논문", "int"), col("roots", "계보", "int"), col("top", "1위 계보(뿌리 교수)"),
                    col("top_share", "1위 계보의 비중", "share"), col("top3", "상위 세 계보(편수)"), col("top3_share", "상위 세 계보의 비중", "share")],
        "rows": out,
        "foot": "계보의 뿌리는 수집한 자료 안에서 지도 관계를 거슬러 올라갈 수 있는 끝의 교수입니다. 실제 지도 학생의 수나 영향력의 순위가 아닙니다.",
    }


def block_guess_university():
    s4 = rows("S4_대학_식별.csv")
    out = []
    for rep in REP:
        a = next(x for x in s4 if x["representation"] == rep and x["variant"] == "지도교수 제외")
        b = next(x for x in s4 if x["representation"] == rep and x["variant"] == "계보 교수 모두 제외")
        out.append({"rep": REP[rep], "a": cell(r4(a["top1_same_univ"]), ns=num(a["p_upper"]) >= 0.05, tip=f"맞힌 논문 {i(a['hits'])}편 / {i(a['n_theses']):,}편"),
                    "a_ch": r4(a["chance"]),
                    "b": cell(r4(b["top1_same_univ"]), ns=num(b["p_upper"]) >= 0.05, tip=f"맞힌 논문 {i(b['hits'])}편 / {i(b['n_theses']):,}편"),
                    "b_ch": r4(b["chance"])})
    return {
        "id": "guess-university", "title": "논문의 주제로 학위 대학을 알아맞힐 수 있는가",
        "lead": "지도교수를 빼고 연구가 가장 닮은 교수의 대학을 그 논문의 학위 대학으로 지목하면, 임베딩 모형에서는 맞는 비율이 우연과 같습니다. 낱말 빈도를 쓰는 두 방법에서는 우연보다 조금 높지만, 계보 안의 교수를 모두 빼면 그 차이도 우연 범위로 줄어듭니다.",
        "columns": [col("rep", "계산 방법"), col("a", "지도교수를 빼고 맞힌 비율", "pct"), col("a_ch", "우연 수준", "pct"),
                    col("b", "계보 교수를 모두 빼고 맞힌 비율", "pct"), col("b_ch", "우연 수준", "pct")],
        "rows": out, "foot": "n.s. = 우연보다 높다고 볼 수 없음(한쪽 검정 5%).",
    }


# ───────────────────────── 임베딩 측정을 따로 본 분석 ─────────────────────────
def block_variance():
    e1 = {r["representation"]: r for r in rows("E1_원유사도_분산분해.csv")}
    out = [{"rep": REP[k], "mean": r3(e1[k]["raw_mean"]), "thesis": r4(e1[k]["share_thesis"]), "prof": r4(e1[k]["share_prof"]),
            "resid": r4(e1[k]["share_resid"]), "n": i(e1[k]["n_theses"])} for k in REP]
    b = e1["bge"]
    both = round((num(b["share_thesis"]) + num(b["share_prof"])) * 100)
    return {
        "id": "variance", "title": "유사도의 차이는 어디서 오는가",
        "lead": f"bge-m3 로 잰 유사도의 차이 가운데 {both}%는 논문과 교수 각각의 평균에서 옵니다(흔한 주제의 논문, 폭넓게 쓴 교수). 그래서 유사도에서 두 평균을 뺀 나머지를 「닮음」으로 분석합니다.",
        "columns": [col("rep", "계산 방법"), col("mean", "유사도 평균", "num"), col("thesis", "논문 평균의 몫", "share"), col("prof", "교수 평균의 몫", "share"),
                    col("resid", "나머지(닮음)의 몫", "share"), col("n", "박사논문", "int")],
        "rows": out, "foot": "낱말·토픽 표현 셋은 본문을 확보한 박사논문에서만 계산해 편수가 적습니다.",
    }


def block_identify():
    e3, e2 = rows("E3_같은대학_지도교수_식별.csv"), rows("E2_지도교수_순위.csv")
    out = []
    for k in REP:
        a = next(x for x in e3 if x["representation"] == k and x["kind"] == "resid")
        b = next(x for x in e3 if x["representation"] == k and x["kind"] == "raw")
        c = next(x for x in e2 if x["representation"] == k and x["kind"] == "resid")
        out.append({"rep": REP[k], "top1": r4(a["top1"]), "chance": r4(a["chance_top1"]), "raw": r4(b["top1"]),
                    "rank": num(c["median_rank"]), "pos": r4(c["top_half"]), "n": i(a["n_theses"])})
    b = next(x for x in e3 if x["representation"] == "bge" and x["kind"] == "resid")
    assert all(r["top1"] > r["chance"] for r in out) and num(b["top1"]) > 2 * num(b["chance_top1"])   # 요약 문장의 근거
    return {
        "id": "identify", "title": "주제의 닮음으로 지도교수를 알아맞히기",
        "lead": f"그 대학 교수들 가운데 연구가 가장 닮은 사람을 지도교수로 지목하면 {num(b['top1']) * 100:.1f}%가 맞습니다. 무작위로 지목했을 때 기대되는 {num(b['chance_top1']) * 100:.1f}%의 두 배가 넘고, 일곱 가지 계산 방법 모두에서 우연 수준보다 높게 나옵니다.",
        "columns": [col("rep", "계산 방법"), col("top1", "같은 대학 교수 가운데 지도교수를 맞힌 비율", "share"), col("chance", "우연 수준", "pct"),
                    col("raw", "평균을 빼기 전 유사도로 맞힌 비율", "pct"), col("rank", "교수 298명 가운데 지도교수 순위(중앙값)", "num1"),
                    col("pos", "지도교수가 위쪽 절반에 드는 비율", "pct"), col("n", "박사논문", "int")],
        "rows": out,
        "foot": "같은 대학에 논문 묶음이 있는 교수가 둘 이상인 박사논문에서 계산했습니다. 평균적으로 닮는다는 뜻이며, 한 논문과 가장 닮은 교수가 곧 지도교수라는 뜻은 아닙니다.",
    }


def block_agreement():
    e4 = rows("E4_표현간_잔차상관.csv")
    first = list(e4[0].keys())[0]
    out = []
    for r in e4:
        row = {"rep": REP[r[first]]}
        for k in REP:
            row[k] = r3(r[k])
        out.append(row)
    return {
        "id": "agreement", "title": "계산 방법 사이의 일치",
        "lead": "같은 논문·교수 쌍의 닮음을 일곱 가지 방법으로 재면 서로 양의 상관을 보입니다. 임베딩 모형끼리(bge-m3·e5-large·ko-sroberta), 낱말 빈도 방법끼리 더 가깝습니다.",
        "columns": [col("rep", "계산 방법")] + [col(k, v, "corr") for k, v in REP.items()],
        "rows": out, "foot": "값은 닮음(평균을 뺀 유사도)의 상관계수입니다. 본문을 확보한 박사논문의 쌍에서 계산했습니다.",
    }


def block_distribution():
    e5 = [r for r in rows("E5_관계별_분포.csv") if r["representation"] == "bge"]
    out = []
    for rel in REL:
        r = next(x for x in e5 if x["relation"] == rel)
        out.append({"rel": REL[rel], "n": i(r["n"]), "mean": r4(r["mean"]), "median": r4(r["median"]), "pos": r4(r["share_pos"]),
                    "auc": r4(r["auc_vs_base"]), "p90": r4(r["share_above_base_p90"])})
    a = out[0]
    return {
        "id": "distribution", "title": "관계별 닮음의 분포 (bge-m3)",
        "lead": f"닮음은 평균의 차이이지 모든 쌍의 차이가 아닙니다. 지도교수와의 닮음이 양수인 논문은 {a['pos'] * 100:.0f}%이고, 지도교수 쌍이 무관한 쌍보다 더 닮았을 확률은 {a['auc'] * 100:.0f}%입니다.",
        "columns": [col("rel", "논문과 교수의 관계"), col("n", "쌍", "int"), col("mean", "평균", "sim"), col("median", "중앙값", "sim"),
                    col("pos", "닮음이 양수인 비율", "share"), col("auc", "무관한 쌍보다 더 닮았을 확률", "pct"),
                    col("p90", "무관한 쌍의 위 10%보다 큰 비율", "pct")],
        "rows": out, "foot": "무관한 쌍 = 계보도 대학도 다른 교수와의 쌍. 이 쌍에서는 정의상 양수 비율이 절반에 가깝고, 위 10%보다 큰 비율은 10%입니다.",
    }


def block_advisors():
    e6 = [r for r in rows("E6_지도교수별_요약_익명.csv") if i(r["n"]) >= 5]
    means = sorted(num(r["mean"]) for r in e6)

    def q(p):   # 선형 보간 분위수
        x = (len(means) - 1) * p
        lo, hi = int(math.floor(x)), int(math.ceil(x))
        return round(means[lo] + (means[hi] - means[lo]) * (x - lo), 4)

    pos = sum(1 for m in means if m > 0)
    assert q(.9) > 10 * q(.1) > 0   # 「열 배 넘게」의 근거
    out = [{"what": "아래 10%", "v": q(.1)}, {"what": "아래 25%", "v": q(.25)}, {"what": "중앙값", "v": q(.5)},
           {"what": "위 25%", "v": q(.75)}, {"what": "위 10%", "v": q(.9)}]
    return {
        "id": "advisors", "title": "지도교수에 따라 닮는 정도가 다르다",
        "lead": f"박사논문을 5편 이상 지도한 {len(means)}명 가운데 {pos}명에게서 제자의 논문이 평균적으로 지도교수를 닮았습니다. 그러나 닮음의 크기는 아래 10%와 위 10% 사이에 열 배 넘게 차이가 납니다.",
        "columns": [col("what", "지도교수별 평균 닮음의 분포"), col("v", "닮음", "sim")],
        "rows": out, "foot": "지도교수 한 사람씩의 값은 싣지 않습니다. 제자의 주제 선택을 폭넓게 허용하는 지도 방식도 있고, 2000년 이전에 주로 활동한 교수는 KCI 논문이 적어 연구 경향이 자료에 충분히 반영되지 않습니다.",
    }


def block_years():
    yr = rows("E6_학위연도별_지도교수효과.csv")
    bd = rows("E6_묶음크기별_지도교수효과.csv")
    out = [{"what": "학위 연도 " + ("1999년까지" if r["period"] == "~1999" else r["period"].replace("~", "–")), "n": i(r["n_theses"]), "v": cell(r4(r["mean"]), tip=f"표준오차 {num(r['se']):.4f}")} for r in yr]
    out += [{"what": "지도교수의 KCI 논문 " + r["bundle"].replace("~", "–"), "n": i(r["n_theses"]), "v": cell(r4(r["mean"]), tip=f"표준오차 {num(r['se']):.4f} · 지도교수 {i(r['n_advisors'])}명")} for r in bd]
    return {
        "id": "years", "title": "학위 연도와 교수의 논문 수에 따라 달라지는가",
        "lead": "지도교수와의 닮음은 학위 연도에 따라서도, 지도교수의 KCI 논문 수에 따라서도 크게 달라지지 않습니다.",
        "columns": [col("what", "나눈 기준"), col("n", "박사논문", "int"), col("v", "지도교수와의 닮음", "sim")],
        "rows": out, "foot": "1999년까지의 학위논문은 28편뿐입니다. 값에 마우스를 올리면 표준오차가 보입니다.",
    }


# ───────────────────────── 김병준·천정환(2020)의 서지와 견주기 ─────────────────────────
def block_ddmkl_universities():
    d1 = rows("D1_대학분포_DDMKL대조.csv")
    label = {"김병준·천정환(2020) 서지 2000~2019": "김병준·천정환(2020)의 서지, 2000–2019년",
             "이 글 분석 대상 1986~2026": "학풍 분석 대상, 1986–2026년", "이 글 분석 대상 가운데 2000~2019": "학풍 분석 대상 가운데 2000–2019년"}
    out = [{"src": label[r["자료"]], "n": i(r["논문"]), "unis": i(r["대학 수"]), "two": r4(r["고려대+서울대 비중"]),
            "cap": r4(r["수도권 비중"]), "non": r4(r["수도권 밖 비중"])} for r in d1]
    assert out[0]["n"] == 1528
    return {
        "id": "ddmkl-universities", "title": "박사논문의 대학 분포",
        "lead": "학풍 분석 대상의 대학 분포는 김병준·천정환이 모은 2000–2019년 현대문학 박사학위논문 1,528편과 크게 다르지 않습니다.",
        "columns": [col("src", "자료"), col("n", "박사논문", "int"), col("unis", "대학", "int"), col("two", "서울대·고려대", "share"),
                    col("cap", "수도권", "share"), col("non", "수도권 밖", "share")],
        "rows": out, "foot": "학풍 분석 대상은 학위 대학이 확인되는 1,427편 기준입니다.",
    }


def block_ddmkl_classes():
    d3 = [r for r in rows("D3_사람이_붙인_분류로_본_쌍.csv") if r["범위"] == "전체"]
    kinds = ["장르", "주제 분류(33개)", "대상 작가"]
    out = []
    for rel in ["같은 지도교수", "같은 계보·다른 지도교수", "같은 대학·다른 계보", "대학도 계보도 다름"]:
        row = {"rel": rel}
        for k in kinds:
            r = next(x for x in d3 if x["분류"] == k and x["쌍의 관계"] == rel)
            lo, hi = num(r["차의 95% 구간 하한"]), num(r["상한"])
            base = rel == "대학도 계보도 다름"
            row[k] = cell(r4(r["분류가 같은 비율"]), ns=(not base) and lo <= 0 <= hi,
                          tip=("기준" if base else f"기준의 {num(r['기준 대비 배수']):.2f}배") + f" · 논문 쌍 {i(r['쌍의 수']):,}")
        out.append(row)
    g = lambda rel: next(x for x in out if x["rel"] == rel)["장르"]["v"]
    assert (round(g("같은 지도교수") * 100), round(g("같은 대학·다른 계보") * 100), round(g("대학도 계보도 다름") * 100)) == (63, 28, 34)
    return {
        "id": "ddmkl-classes", "title": "사람이 읽고 붙인 분류로 보아도 같은가",
        "lead": "김병준·천정환이 논문에 붙인 분류를 빌려 두 논문씩 짝지으면, 지도교수가 같은 두 논문은 63%가 같은 장르입니다. 대학은 같고 계보가 다른 두 논문은 28%로, 대학도 계보도 다른 두 논문(34%)보다 오히려 낮습니다.",
        "columns": [col("rel", "두 논문의 관계")] + [col(k, k + "가 같은 비율" if k != "주제 분류(33개)" else "주제 분류(33개)가 같은 비율", "pct") for k in kinds],
        "rows": out, "foot": "2000–2019년 논문 가운데 학풍 분석 대상에 든 913편을 둘씩 짝지은 값입니다. n.s. = 「대학도 계보도 다름」과의 차이의 95% 구간이 0을 포함함.",
    }


def block_ddmkl_writers():
    d4 = rows("D4_제목의_문인별_집중.csv")
    out = [{"writer": r["제목의 문인"], "n": i(r["논문"]), "advisors": i(r["지도교수 수"]), "top": f"{r['1위 지도교수']} {i(r['편수'])}편",
            "roots": i(r["계보 수"]), "root": f"{r['1위 계보']} {i(r['1위 계보 편수'])}편", "share": r4(r["1위 계보 비중"])} for r in d4]
    w = {r["writer"]: r for r in out}
    assert (w["백석"]["n"], w["백석"]["top"], w["김수영"]["n"], w["김수영"]["advisors"]) == (36, "최동호 10편", 41, 28)
    return {
        "id": "ddmkl-writers", "title": "자주 연구된 문인의 박사논문은 몇 사람의 지도에서 나왔는가",
        "lead": "제목에 백석이 든 박사논문 36편 가운데 10편이 한 사람의 지도로 나왔습니다. 김수영이 든 41편은 지도교수 28명에게 흩어져 있습니다. 한 문인에 대한 연구의 집중에는 계보를 따르는 것과 계보를 가리지 않는 것이 있습니다.",
        "columns": [col("writer", "제목의 문인"), col("n", "박사논문", "int"), col("advisors", "지도교수", "int"), col("top", "가장 많이 지도한 교수"),
                    col("roots", "계보", "int"), col("root", "가장 많은 계보(뿌리 교수)"), col("share", "그 계보의 비중", "share")],
        "rows": out, "foot": "문인은 김병준·천정환이 박사학위논문 제목에 자주 오른다고 든 이름이며, 학풍 분석 대상 1,434편의 제목에서 세었습니다.",
    }


data = {
    "as_of": AS_OF,
    "sample": {"genealogy_as_of": "2026-11-22", "theses": 1434, "professors": 298, "pairs": 427332, "embedding": "bge-m3"},
    "note": "학술지에 낸 학풍 논문의 표본(2026-11-22 학맥 자료 기준, 박사논문 1,434편 × 교수 298명)에서 심사 수정 때 따로 확인한 분석입니다. "
            "위쪽 표와 지도는 그 뒤 학맥 자료에 맞춰 다시 계산한 표본이라 편수와 값이 조금 다릅니다.",
    "terms": "닮음 = 논문과 교수 연구의 유사도에서 그 논문의 평균과 그 교수의 평균을 뺀 값. 동문 = 같은 지도교수에게 배운 교수, 3촌 = 지도교수의 동문, 조부모 = 지도교수의 지도교수.",
    "groups": [
        {"id": "school", "title": "대학을 따로 떼어 본 분석",
         "blocks": [block_regions(), block_inside_outside(), block_universities(), block_roots(), block_guess_university()]},
        {"id": "embedding", "title": "유사도 측정을 따로 살핀 분석",
         "blocks": [block_variance(), block_identify(), block_agreement(), block_distribution(), block_advisors(), block_years()]},
        {"id": "ddmkl", "title": "김병준·천정환(2020)의 박사논문 서지와 견준 분석",
         "source": "김병준·천정환, 「박사학위 논문(2000∼2019) 데이터 분석을 통해 본 한국 현대문학 연구의 변화와 전망」, 『상허학보』 60, 상허학회, 2020, 443–517면",
         "blocks": [block_ddmkl_universities(), block_ddmkl_classes(), block_ddmkl_writers()]},
    ],
}

text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
# 공개 파일에 들어가면 안 되는 것
assert not re.search(r"[A-Za-z]:[\\/]|OneDrive|onedrive|hgohg|Codex|CRT0|KAC2|abstract|\\Users", text), "로컬 경로·식별자"
assert "NaN" not in text
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(text + "\n")
print("블록", sum(len(g["blocks"]) for g in data["groups"]), "| 줄", sum(len(b["rows"]) for g in data["groups"] for b in g["blocks"]), "|", len(text.encode("utf-8")), "바이트 →", os.path.relpath(OUT))
