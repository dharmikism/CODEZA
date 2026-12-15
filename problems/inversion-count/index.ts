import { type ProblemSpec, reader, ints } from "../types";

function countInversions(a: number[]): number {
  const tmp = new Array<number>(a.length);
  const sort = (lo: number, hi: number): number => {
    if (hi - lo < 2) return 0;
    const mid = (lo + hi) >> 1;
    let inv = sort(lo, mid) + sort(mid, hi);
    let i = lo, j = mid, k = lo;
    while (i < mid && j < hi) {
      if (a[i] <= a[j]) tmp[k++] = a[i++];
      else {
        inv += mid - i;
        tmp[k++] = a[j++];
      }
    }
    while (i < mid) tmp[k++] = a[i++];
    while (j < hi) tmp[k++] = a[j++];
    for (let t = lo; t < hi; t++) a[t] = tmp[t];
    return inv;
  };
  return sort(0, a.length);
}

const spec: ProblemSpec = {
  slug: "inversion-count",
  title: "Playlist Disorder",
  difficulty: 4,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "5\n2 4 1 3 5\n", expected: "3\n" },
    { input: "3\n7 7 7\n", expected: "0\n" },
  ],
  generate(rng) {
    const mk = (a: number[]) => `${a.length}\n${a.join(" ")}\n`;
    const desc = Array.from({ length: 200000 }, (_, i) => 200000 - i);
    return [
      { input: "1\n5\n" },
      { input: "2\n2 1\n" },
      { input: mk(ints(rng, 10, -3, 3)) },
      { input: mk(ints(rng, 1000, -1e9, 1e9)) },
      { input: mk(ints(rng, 5000, 1, 10)) },
      { input: mk(ints(rng, 200000, -1e9, 1e9)), large: true },
      { input: mk(desc), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const a = Array.from({ length: n }, () => r.int());
    return `${countInversions(a)}\n`;
  },
};
export default spec;
