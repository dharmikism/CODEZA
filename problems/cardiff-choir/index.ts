import { type ProblemSpec, reader } from "../types";

const spec: ProblemSpec = {
  slug: "cardiff-choir",
  title: "Cardiff Choir",
  difficulty: 1,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "4 5\nBA--C\nCB--A\nBC--C\nCA-BB\n", expected: "BA-BC\n" },
    { input: "3 2\n--\nC-\nA-\n", expected: "A-\n" },
  ],
  generate(rng) {
    const ballots = (n: number, w: number, options: string[]) => {
      const rows = Array.from({ length: n }, () => Array.from({ length: w }, () => rng.pick(options)).join(""));
      return `${n} ${w}\n${rows.join("\n")}\n`;
    };
    return [
      { input: "1 1\n-\n" },
      { input: "1 5\n-CB-A\n" },
      { input: "3 3\nCBA\nBAC\nACB\n" },
      { input: "6 1\n-\n-\n-\nC\nB\nC\n" },
      { input: ballots(12, 13, ["A", "B", "C", "-"]) },
      { input: ballots(10000, 20, ["A", "B", "C"]), large: true },
      { input: ballots(20, 10000, ["A", "B", "C", "-", "-", "-", "-", "-", "-"]), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int(), w = r.int();
    const votes = Array.from({ length: w }, () => ({ A: 0, B: 0, C: 0 }));
    for (let i = 0; i < n; i++) {
      const row = r.str();
      for (let j = 0; j < w; j++) {
        const song = row[j];
        if (song === "A" || song === "B" || song === "C") votes[j][song]++;
      }
    }
    const result = votes.map(({ A, B, C }) => {
      const high = Math.max(A, B, C);
      return high === 0 ? "-" : A === high ? "A" : B === high ? "B" : "C";
    });
    return result.join("") + "\n";
  },
};
export default spec;
