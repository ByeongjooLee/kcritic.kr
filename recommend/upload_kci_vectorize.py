# -*- coding: utf-8 -*-
"""KCI 제목+초록 벡터를 Cloudflare Vectorize 색인에 올린다 (2026-12-05).

  py -X utf8 recommend/upload_kci_vectorize.py --private <추천_시안/private> --out <저장소 밖 임시 폴더>
      → NDJSON 조각 파일만 만든다(올리지 않는다). 무엇이 올라갈지 눈으로 볼 수 있다.
  … --apply
      → 조각마다 `npx wrangler vectorize upsert kcritic-kci-abstracts-v1 --file …` 을 돌린다.
        색인이 먼저 있어야 한다(연구자 지시가 있을 때만 만든다):
          npx wrangler vectorize create kcritic-kci-abstracts-v1 --dimensions 1024 --metric cosine

올리는 것   id = KCI 논문 id, values = bge-m3 제목+초록 벡터(길이 1로 맞춤, 소수 5자리),
            metadata = {n: 논문 번호, t: 제목, a: 저자, j: 학술지, y: 연도, h: 한글로 옮긴 제목(한자 제목일 때)}
            — 메타데이터는 site/data/kci/bib/ 의 공개 서지 그대로다. 초록 글은 올리지 않는다.
올리지 않는 것  초록·본문. 벡터 파일과 NDJSON 조각은 저장소·사이트에 넣지 않는다(--out 이 저장소 안이면 멈춘다).

평균 빼기는 하지 않는다 — 한 갈래 안에서 질문 벡터와 견줄 때는 순위가 사실상 같았다(제목을 질문 삼은
자기 찾기 1위 91.4% → 92.6%, 2026-12-05). 유형별 평균 빼기는 여러 갈래를 한 목록에 섞을 때만 필요하다.
upsert 라서 다시 돌려도 같은 결과다. 올린 뒤 `npx wrangler vectorize info kcritic-kci-abstracts-v1` 의 벡터 수가
42,575 인지 확인한다(반영까지 몇 분 걸릴 수 있다).
"""
import argparse, json, subprocess, sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
INDEX = "kcritic-kci-abstracts-v1"
META_KEYS = ("n", "t", "a", "j", "y", "h")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--private", required=True, help="kci_abs.f16.npy · kci_ids.json 이 있는 폴더(저장소 밖)")
    ap.add_argument("--out", required=True, help="NDJSON 조각을 둘 폴더(저장소 밖)")
    ap.add_argument("--chunk", type=int, default=2500)
    ap.add_argument("--limit", type=int, default=0, help="시험용: 앞의 몇 편만")
    ap.add_argument("--apply", action="store_true", help="wrangler 로 실제로 올린다")
    a = ap.parse_args()
    out = Path(a.out).resolve()
    if ROOT in out.parents or out == ROOT:
        sys.exit("--out 은 저장소 밖이어야 합니다(벡터를 저장소에 두지 않는다)")
    priv = Path(a.private)
    ids = json.loads((priv / "kci_ids.json").read_text(encoding="utf-8"))["ids"]
    vec = np.load(priv / "kci_abs.f16.npy", mmap_mode="r")
    assert vec.shape == (len(ids), 1024), vec.shape
    meta = json.loads((ROOT / "site/data/kci/index.json").read_text(encoding="utf-8"))
    bib = {}
    for b in range(meta["blocks"]):
        for i, row in enumerate(json.loads((ROOT / f"site/data/kci/bib/{b:03d}.json").read_text(encoding="utf-8"))):
            bib[row[0]] = (b * meta["block"] + i, row)
    missing = [k for k in ids if k not in bib]
    assert not missing and len(bib) == len(ids), f"공개 서지와 벡터의 논문이 다르다: {len(missing)}편 없음 — build_kci_search.py 를 다시 돌릴 것"

    out.mkdir(parents=True, exist_ok=True)
    n = min(len(ids), a.limit) if a.limit else len(ids)
    files = []
    for start in range(0, n, a.chunk):
        path = out / f"kci_{start // a.chunk:03d}.ndjson"
        with path.open("w", encoding="utf-8", newline="\n") as f:
            for r in range(start, min(n, start + a.chunk)):
                v = np.asarray(vec[r], dtype=np.float32)
                v = v / (np.linalg.norm(v) or 1.0)
                num, row = bib[ids[r]]
                md = {"n": num, "t": row[1], "a": row[2], "j": row[3], "y": row[4]}
                if len(row) > 5:
                    md["h"] = row[5]
                assert set(md) <= set(META_KEYS)
                f.write(json.dumps({"id": ids[r], "values": [round(float(x), 5) for x in v], "metadata": md},
                                   ensure_ascii=False, separators=(",", ":")) + "\n")
        files.append(path)
        print(f"{path.name}  {path.stat().st_size / 1e6:.1f}MB", flush=True)
    print(f"조각 {len(files)}개 · 벡터 {n:,}개 → {out}")
    if not a.apply:
        print(f"올리지 않았습니다. 색인을 만든 뒤 --apply 를 붙여 다시 돌리면 `npx wrangler vectorize upsert {INDEX}` 로 올립니다.")
        return
    for path in files:
        r = subprocess.run(f'npx wrangler vectorize upsert {INDEX} --file "{path}" --batch-size 2500 --json',
                           cwd=ROOT, shell=True, capture_output=True, encoding="utf-8", errors="replace", timeout=900)
        if r.returncode != 0:
            sys.exit(f"{path.name} 올리기 실패:\n{r.stdout[-800:]}\n{r.stderr[-800:]}")
        print(f"{path.name} 올림", flush=True)
        path.unlink()
    print("모두 올렸습니다. `npx wrangler vectorize info " + INDEX + "` 로 벡터 수를 확인하세요.")


if __name__ == "__main__":
    main()
