export interface ProblemSpec {
  slug: string;
  title: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  timeLimitMs: number;
  memoryLimitMb: number;
  /** Shown in the statement; `expected` is checked against the oracle at seed time. */
  samples: { input: string; expected: string }[];
  /** Hidden tests. `large: true` marks tests whose runtime breaks ties. */
  generate(rng: Rng): { input: string; large?: boolean }[];
  /** Independent reference implementation used to compute expected outputs. */
  oracle(input: string): string;
}

export type Rng = {
  next(): number; // [0, 1)
  int(lo: number, hi: number): number; // inclusive
  pick<T>(xs: readonly T[]): T;
};

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (xs) => xs[Math.floor(next() * xs.length)],
  };
}

/** Whitespace tokenizer for oracles. */
export function reader(input: string) {
  const t = input.split(/\s+/).filter(Boolean);
  let i = 0;
  return {
    int: () => Number(t[i++]),
    str: () => t[i++],
    rest: () => t.slice(i),
  };
}

export const ints = (rng: Rng, n: number, lo: number, hi: number) => Array.from({ length: n }, () => rng.int(lo, hi));
