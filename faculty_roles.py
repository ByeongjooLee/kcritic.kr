"""교수 집계는 직위별로 판정한다. 다른 대학의 이력과 학위·지도 기록은 유지한다."""
import re


def excluded_role(status):
    return bool(re.search(r"겸임|연구교수", re.sub(r"\s+", "", status)))


def skip_affiliation(uid, institution, status):
    return (excluded_role(status) or
            (uid == "person:career:유인혁" and institution == "서울시립대"))


def align_lineage(data):
    for person in data["nodes"]:
        if person["id"] == "person:career:유인혁" and person["affiliations"] == ["전주대", "서울시립대"]:
            person.update(affiliations=["전주대"], faculty_statuses=["현직 소개 등재"])
        if person["id"] == "student:08bce4841b29fe6a" and person["affiliations"] == ["제주대"]:
            note = "국립중앙도서관 전거 KAC201326415의 중앙대 교양학부대학 조교수 이력과 한국 근대 초기 소설론 연구 박사논문을 대조하였다. 현재 재직 여부는 미확인이다."
            person.update(affiliations=["중앙대"], faculty_statuses=["국중 인물 전거 소속"], identity_note=note)
            for edge in data["edges"]:
                if edge["target"] == person["id"]:
                    edge["student_identity"]["note"] = note
