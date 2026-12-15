import { type ProblemSpec, type Rng, reader } from "../types";

function healthy(rng: Rng, pairs: number): string {
  // Random healthy string via a random walk on a stack.
  const open = "([{";
  const close: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const stack: string[] = [];
  let s = "";
  let opened = 0;
  while (opened < pairs || stack.length) {
    if (opened < pairs && (stack.length === 0 || rng.next() < 0.5)) {
      const c = rng.pick(open.split(""));
      stack.push(c);
      s += c;
      opened++;
    } else {
      s += close[stack.pop()!];
    }
  }
  return s;
}

function corrupt(rng: Rng, s: string): string {
  const i = rng.int(0, s.length - 1);
  const chars = "()[]{}";
  let c = rng.pick(chars.split(""));
  while (c === s[i]) c = rng.pick(chars.split(""));
  return s.slice(0, i) + c + s.slice(i + 1);
}

const spec: ProblemSpec = {
  slug: "bracket-health",
  title: "Bracket Health",
  difficulty: 2,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [{ input: "4\n([]){}\n([)]\n((\n}\n", expected: "YES\nNO\nNO\nNO\n" }],
  generate(rng) {
    const batch = (t: number, maxPairs: number) => {
      const lines: string[] = [];
      for (let i = 0; i < t; i++) {
        const h = healthy(rng, rng.int(1, maxPairs));
        const roll = rng.next();
        lines.push(roll < 0.5 ? h : roll < 0.8 ? corrupt(rng, h) : h.slice(0, -1) || "(");
      }
      return `${t}\n${lines.join("\n")}\n`;
    };
    return [
      { input: "3\n(\n)\n()\n" },
      { input: "2\n{[()]}\n{[(])}\n" },
      { input: "1\n)(\n" },
      { input: batch(50, 10) },
      { input: batch(1000, 50) },
      { input: batch(10000, 45), large: true },
      { input: `1\n${"(".repeat(500000)}${")".repeat(500000)}\n`, large: true },
      { input: `2\n${healthy(rng, 250000)}\n${corrupt(rng, healthy(rng, 240000))}\n`, large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const t = r.int();
    const pair: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
    const out: string[] = [];
    for (let k = 0; k < t; k++) {
      const s = r.str();
      const st: string[] = [];
      let ok = true;
      for (const ch of s) {
        if ("([{".includes(ch)) st.push(ch);
        else if (st.pop() !== pair[ch]) {
          ok = false;
          break;
        }
      }
      out.push(ok && st.length === 0 ? "YES" : "NO");
    }
    return out.join("\n") + "\n";
  },
};
export default spec;
