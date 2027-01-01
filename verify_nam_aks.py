"""Reapply the AKS faculty verification after exporting the three public datasets."""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent / "site/data"
URL = "https://grad.aks.ac.kr/cms/usr/wap/selectAplctnDataList.do?menuNo=1010140000&siteAplctnId=professorUks"
THESIS = "1a4b892a16161f03ffe0bdc3ef48d419"
NODE = "student:" + THESIS  # preserve existing links
AUTHOR = "author:" + THESIS
ORG = "한국학중앙연구원"
NAME = "남은혜"
NOTE = "한국학중앙연구원 한국학대학원 국문학 전공 교수진 소개에서 서울대 박사학위 연도(2020)와 논문 제목을 대조하였다. 2024년 9월부터 한국학중앙연구원에 재직 중이다."
CHECKED = "2027-01-01"


def one(rows):
    item, = rows
    return item


def main():
    paths = [DATA / (key + ".json") for key in
             ("genealogy-library", "academic-network-public", "faculty-affiliations-public")]
    g, a, f = [json.loads(p.read_bytes()) for p in paths]
    n = one(x for x in g["nodes"] if x["name"] == NAME)
    e = one(x for x in g["edges"] if x["thesis_id"] == THESIS)
    person = one(x for x in a["people"] if x["name"] == NAME)
    assert n["id"] == NODE == e["target"] and person["id"] == AUTHOR
    assert e["year"] == "2020" and e["advisor_raw"] == "방민호"
    assert "황순원, 한무숙" in e["title"] and e["university"] == "서울대"
    proof = dict(status="확정", note=NOTE, urls=[URL], status_raw="대학 교수 소개 및 학위논문 대조")
    if n["kind"] == "student":
        assert not n["affiliations"] and e["student_identity"]["status"] == "미확인"
        n.update(kind="professor", affiliations=[ORG], faculty_statuses=["대학 교수 소개 등재"],
                 identity_status="확정", identity_status_raw=proof["status_raw"], identity_note=NOTE,
                 own_thesis_identity=dict(proof, checked_at=CHECKED))
        n["urls"].insert(0, URL)
        e["student_identity"] = proof
        summary = g["summary"]
        summary["faculty_nodes"] += 1
        levels = summary["identity_levels"]
        for key in ("nodes", "edges"):
            levels[key]["미확인"] -= 1
            levels[key]["확정"] += 1
        levels["professors_own_thesis"]["확정"] += 1
    if not any(x["person_id"] == AUTHOR for x in a["faculty_profiles"]):
        org_id = one(o["id"] for o in a["institutions"] if o["name"] == ORG)
        assert not person["affiliations"]
        person["affiliations"].append(dict(institution_id=org_id, department="한국학대학원 국문학 전공",
            role="교수", temporal_status="current_reported", verification="web_reviewed",
            display_status="2024년 9월부터 재직", start_month="2024-09", end_date=None, sources=[URL]))
        a["faculty_profiles"].append(dict(person_id=AUTHOR, name=NAME, institution=ORG,
            department="한국학대학원 국문학 전공", status="current", status_label="현직 소개 확인",
            death_year=None, books=[]))
        a["summary"]["web_reviewed_faculty_profiles"] = len(a["faculty_profiles"])
    if not any(x["name"] == NAME for x in f["people"]):
        f["people"].append(dict(id=NODE, name=NAME, aff=[[ORG, ORG, "current"]], src=[URL],
            lineage=True, dept="한국학대학원 국문학 전공 · 2024년 9월부터 재직", checked_at=CHECKED))
        f["people"].sort(key=lambda x: (x["name"], x["id"]))
    assert one(x for x in f["people"] if x["name"] == NAME)["id"] == NODE
    assert g["summary"]["faculty_nodes"] == sum(x["kind"] == "professor" for x in g["nodes"])
    for path, data in zip(paths, (g, a, f)):
        content = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        if content != path.read_bytes():
            path.write_bytes(content)


if __name__ == "__main__":
    main()
