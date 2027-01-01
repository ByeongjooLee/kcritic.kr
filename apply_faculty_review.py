"""Replay reviewed faculty matches after the public lineage and affiliation exports."""
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent
DATA = BASE / "site/data"
DATE = "2027-01-01"
LABELS = {"current": "대학 교수진 등재", "historical": "과거 재직 확인", "profile": "저자 약력 등재·현직 여부 미확인"}


def main():
    rows = json.loads((BASE / "faculty_review_20270101.json").read_bytes())
    paths = [DATA / (key + ".json") for key in
             ("genealogy-library", "academic-network-public", "faculty-affiliations-public")]
    g, a, f = [json.loads(p.read_bytes()) for p in paths]
    nodes = {x["id"]: x for x in g["nodes"]}
    if not any(key == "profile" for key, _ in f["categories"]):
        f["categories"].append(["profile", LABELS["profile"]])
    for name, uid, org, dept, urls, evidence, status in rows:
        node = nodes[uid]
        edge, = [e for e in g["edges"] if e["target"] == uid]
        tid = edge["thesis_id"]
        assert node["name"] == name and node["thesis_ids"] == [tid] and uid == "student:" + tid
        assert all(u.startswith("https://") for u in urls)
        label = LABELS[status]
        note = f"{org} {dept} · {label}. 대조 근거 — {evidence}."
        proof = dict(status="확정", note=note, urls=urls, status_raw="학위 및 교수 이력 대조", checked_at=DATE)
        if node["kind"] == "student":
            assert not node["affiliations"] and edge["student_identity"]["status"] == "미확인"
            assert not node.get("own_thesis_identity")
            node.update(kind="professor", affiliations=[org], faculty_statuses=[label],
                        identity_status="확정", identity_status_raw=proof["status_raw"], identity_note=note,
                        own_thesis_identity=proof, urls=list(dict.fromkeys(urls + node["urls"])))
            edge["student_identity"] = proof
            g["summary"]["faculty_nodes"] += 1
            levels = g["summary"]["identity_levels"]
            for key in ("nodes", "edges"):
                levels[key]["미확인"] -= 1
                levels[key]["확정"] += 1
            levels["professors_own_thesis"]["확정"] += 1
        assert org in node["affiliations"] and node["identity_status"] == "확정"
        if not any(p["id"] == uid for p in f["people"]):
            assert not any(p["name"] == name for p in f["people"])
            f["people"].append(dict(id=uid, name=name, aff=[[org, org, status]], src=urls,
                                    lineage=True, dept=dept, checked_at=DATE))
        # Keep the older academic network's thesis population and ID scheme intact.
        matches = [p for p in a["people"] if tid in p["thesis_ids"]]
        if not matches:
            continue
        person, = matches
        assert person["name"] == name or (name, person["name"]) == ("방용남", "方龍南")
        if any(p["person_id"] == person["id"] for p in a["faculty_profiles"]):
            continue
        assert not person["affiliations"]
        inst = next((o for o in a["institutions"] if o["name"] == org), None)
        if not inst:
            inst = dict(id="org:affiliation:" + org, name=org, thesis_count=0)
            a["institutions"].append(inst)
        person["affiliations"].append(dict(institution_id=inst["id"], department=dept, role="교수",
             temporal_status={"current":"current_reported","profile":"reported"}.get(status,status),
             verification="web_reviewed", display_status=label, end_date=None, sources=urls))
        a["faculty_profiles"].append(dict(person_id=person["id"], name=name, institution=org,
             department=dept, status=status, status_label=label, death_year=None, books=[]))
    a["summary"]["web_reviewed_faculty_profiles"] = len(a["faculty_profiles"])
    f["people"].sort(key=lambda x: (x["name"], x["id"]))
    assert g["summary"]["faculty_nodes"] == sum(n["kind"] == "professor" for n in g["nodes"])
    assert g["summary"]["advisor_thesis_edges"] == len(g["edges"])
    for path, data in zip(paths, (g, a, f)):
        content = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        if content != path.read_bytes():
            path.write_bytes(content)


if __name__ == "__main__":
    main()
