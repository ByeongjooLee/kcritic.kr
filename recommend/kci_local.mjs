// 로컬에서 worker/kci.mjs 를 돌릴 때 쓰는 대역 — Vectorize 대신 저장소 밖의 벡터 파일을 통째로 훑는다.
// 평가(eval_kci_search.mjs)와 미리보기 서버(dev_server.mjs)가 함께 쓴다. 벡터 파일은 비공개(저장소·사이트에 넣지 않는다).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// .npy (float16, C 순서) → Float32Array 행렬
export function loadNpyF16(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString("latin1", 1, 6) !== "NUMPY") throw Error("npy 아님: " + file);
  const major = buf[6], hlen = major === 1 ? buf.readUInt16LE(8) : buf.readUInt32LE(8), off = (major === 1 ? 10 : 12) + hlen;
  const header = buf.toString("latin1", major === 1 ? 10 : 12, off);
  if (!/'descr':\s*'<f2'/.test(header) || /'fortran_order':\s*True/.test(header)) throw Error("float16 C 순서만: " + header);
  const [rows, dim] = header.match(/'shape':\s*\((\d+),\s*(\d+)\)/).slice(1).map(Number);
  const u = new Uint16Array(buf.buffer, buf.byteOffset + off, rows * dim), out = new Float32Array(rows * dim);
  const tab = new Float32Array(65536);          // 반정밀도 → 단정밀도 표
  for (let h = 0; h < 65536; h++) {
    const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
    tab[h] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15);
  }
  for (let i = 0; i < u.length; i++) out[i] = tab[u[i]];
  return { M: out, rows, dim };
}
export function normalizeRows({ M, rows, dim }) {
  for (let r = 0; r < rows; r++) {
    let s = 0; const o = r * dim;
    for (let j = 0; j < dim; j++) s += M[o + j] * M[o + j];
    s = Math.sqrt(s) || 1;
    for (let j = 0; j < dim; j++) M[o + j] /= s;
  }
}

const cache = new Map();
export const readJson = async p => {
  if (!cache.has(p)) { try { cache.set(p, JSON.parse(fs.readFileSync(path.join(REPO, "site/data/kci", p), "utf8"))); } catch { cache.set(p, null); } }
  return cache.get(p);
};

// Vectorize 의 query(v, {topK, returnMetadata}) 와 같은 꼴로 답하는 대역. 메타데이터는 올리기 스크립트와 같은 칸(n t a j y h).
export function localIndex(privateDir) {
  const ids = JSON.parse(fs.readFileSync(path.join(privateDir, "kci_ids.json"), "utf8")).ids;
  const A = loadNpyF16(path.join(privateDir, "kci_abs.f16.npy"));
  if (A.rows !== ids.length) throw Error("벡터와 id 수가 다르다");
  normalizeRows(A);
  const meta = JSON.parse(fs.readFileSync(path.join(REPO, "site/data/kci/index.json"), "utf8"));
  const bib = new Map();
  for (let b = 0; b < meta.blocks; b++)
    JSON.parse(fs.readFileSync(path.join(REPO, "site/data/kci/bib", String(b).padStart(3, "0") + ".json"), "utf8"))
      .forEach((row, i) => bib.set(row[0], [b * meta.block + i, row]));
  const scores = new Float32Array(A.rows);
  return {
    ids, A, bib,
    async query(v, { topK = 50, exclude = -1 } = {}) {
      const { M, rows, dim } = A;
      for (let r = 0; r < rows; r++) { let s = 0; const o = r * dim; for (let j = 0; j < dim; j++) s += M[o + j] * v[j]; scores[r] = s; }
      if (exclude >= 0) scores[exclude] = -2;
      const order = Array.from({ length: rows }, (_, i) => i).sort((a, b) => scores[b] - scores[a]).slice(0, topK);
      return { matches: order.map(r => {
        const [n, row] = bib.get(ids[r]) || [-1, [ids[r], "", "", "", ""]];
        return { id: ids[r], score: scores[r], metadata: { n, t: row[1], a: row[2], j: row[3], y: row[4], ...(row[5] ? { h: row[5] } : {}) } };
      }) };
    },
  };
}
