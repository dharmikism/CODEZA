import { type ProblemSpec, type Rng, reader } from "../types";

function grid(rng: Rng, r: number, c: number, p: number) {
  const rows: string[] = [];
  for (let i = 0; i < r; i++) {
    let s = "";
    for (let j = 0; j < c; j++) s += rng.next() < p ? "#" : ".";
    rows.push(s);
  }
  return `${r} ${c}\n${rows.join("\n")}\n`;
}

function spiral(n: number) {
  const g = Array.from({ length: n }, () => Array(n).fill("."));
  // Concentric square rings two cells apart: one long snake-free set of islands.
  for (let k = 0; k * 2 < n; k += 2) {
    for (let i = k; i < n - k; i++) {
      g[k][i] = g[n - 1 - k][i] = g[i][k] = g[i][n - 1 - k] = "#";
    }
  }
  return `${n} ${n}\n${g.map((row) => row.join("")).join("\n")}\n`;
}

const spec: ProblemSpec = {
  slug: "island-count",
  title: "Island Count",
  difficulty: 3,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [{ input: "4 5\n##..#\n#...#\n..#..\n.....\n", expected: "3\n" }],
  generate(rng) {
    return [
      { input: "1 1\n.\n" },
      { input: "1 1\n#\n" },
      { input: "3 3\n#.#\n.#.\n#.#\n" },
      { input: grid(rng, 10, 12, 0.4) },
      { input: grid(rng, 100, 100, 0.5) },
      { input: grid(rng, 500, 500, 0.45), large: true },
      { input: `500 500\n${Array(500).fill("#".repeat(500)).join("\n")}\n`, large: true },
      { input: spiral(499), large: true },
    ];
  },
  oracle(input) {
    const rd = reader(input);
    const r = rd.int();
    const c = rd.int();
    const rows = rd.rest().slice(0, r);
    const seen = new Uint8Array(r * c);
    let count = 0;
    const stack: number[] = [];
    for (let s = 0; s < r * c; s++) {
      if (seen[s] || rows[Math.floor(s / c)][s % c] !== "#") continue;
      count++;
      seen[s] = 1;
      stack.push(s);
      while (stack.length) {
        const v = stack.pop()!;
        const y = Math.floor(v / c);
        const x = v % c;
        const nb: [number, number][] = [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]];
        for (const [ny, nx] of nb) {
          if (ny < 0 || nx < 0 || ny >= r || nx >= c) continue;
          const u = ny * c + nx;
          if (!seen[u] && rows[ny][nx] === "#") {
            seen[u] = 1;
            stack.push(u);
          }
        }
      }
    }
    return `${count}\n`;
  },
};
export default spec;
