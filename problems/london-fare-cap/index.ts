import { type ProblemSpec, reader } from "../types";

const spec: ProblemSpec = {
  slug: "london-fare-cap",
  title: "London Fare Cap",
  difficulty: 1,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "5 800\n1 350\n2 250\n1 300\n1 250\n3 400\n", expected: "1450\n" },
    { input: "3 500\n6 500\n6 90\n6 10\n", expected: "500\n" },
  ],
  generate(rng) {
    const trips = (n: number, cap: number, days: number) => {
      const records = Array.from({ length: n }, () => `${rng.int(1, days)} ${rng.int(1, 1000)}`);
      return `${n} ${cap}\n${records.join("\n")}\n`;
    };
    return [
      { input: "1 1\n1000000 100000\n" },
      { input: "3 900\n13 10\n7 20\n13 30\n" },
      { input: "4 60\n2 50\n3 60\n2 11\n3 50\n" },
      { input: trips(24, 1200, 8) },
      { input: trips(3000, 760, 500) },
      { input: trips(200000, 1450, 70000), large: true },
      { input: `200000 100000\n${Array.from({ length: 200000 }, (_, i) => `${i + 1} 100000`).join("\n")}\n`, large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int(), cap = r.int();
    const totals = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const day = r.int();
      totals.set(day, (totals.get(day) ?? 0) + r.int());
    }
    let bill = 0;
    for (const cost of totals.values()) bill += Math.min(cost, cap);
    return `${bill}\n`;
  },
};
export default spec;
