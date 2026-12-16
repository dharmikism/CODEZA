import { type ProblemSpec, type Rng, reader } from "../types";

function timetable(rng: Rng, n: number, m: number) {
  const trains: string[] = [];
  // Plant a route with exactly three minutes to change at each station.
  for (let i = 1; i < n; i++) trains.push(`${i} ${i + 1} ${5 * i} ${5 * i + 2}`);
  while (trains.length < m) {
    const u = rng.int(1, n);
    const v = rng.int(1, n - 1);
    const depart = rng.int(0, 5 * n);
    trains.push(`${u} ${v < u ? v : v + 1} ${depart} ${depart + rng.int(1, 50)}`);
  }
  for (let i = m - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [trains[i], trains[j]] = [trains[j], trains[i]];
  }
  return `${n} ${m} ${5 * n} 3\n${trains.join("\n")}\n`;
}

const spec: ProblemSpec = {
  slug: "last-train-to-edinburgh",
  title: "Last Train to Edinburgh",
  difficulty: 4,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "4 5 30 2\n1 2 8 14\n2 4 16 29\n1 3 11 20\n3 4 21 28\n1 4 15 31\n", expected: "8\n" },
    { input: "3 2 60 0\n2 3 30 60\n1 2 20 30\n", expected: "20\n" },
    { input: "3 2 60 5\n1 2 10 30\n2 3 34 50\n", expected: "-1\n" },
  ],
  generate(rng) {
    return [
      { input: "2 0 1 0\n" },
      { input: "2 1 1 1000000000\n1 2 0 1\n" },
      { input: "2 2 1000000000 1000000000\n1 2 999999999 1000000000\n1 2 20 25\n" },
      { input: "3 3 12 1\n1 2 6 7\n1 2 5 9\n2 3 8 12\n" },
      { input: "4 4 60 1\n1 2 30 45\n2 1 46 49\n4 2 53 54\n2 3 48 60\n" },
      { input: "4 5 60 3\n1 4 3 25\n1 2 5 7\n2 3 31 42\n3 4 45 60\n1 2 28 30\n" },
      { input: timetable(rng, 10, 27) },
      { input: timetable(rng, 500, 5000) },
      { input: timetable(rng, 20000, 200000), large: true },
      {
        input: `100000 99999 199997 1\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2} ${2 * i} ${2 * i + 1}`).join("\n")}\n`,
        large: true,
      },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int(), m = r.int(), deadline = r.int(), change = r.int();
    const trains = Array.from({ length: m }, () => ({ u: r.int(), v: r.int(), depart: r.int(), arrive: r.int() }));
    trains.sort((a, b) => b.depart - a.depart);
    // The first feasible departure encountered at each station is its latest one.
    const latest = new Int32Array(n + 1).fill(-1);
    latest[n] = deadline;
    for (const { u, v, depart, arrive } of trains) {
      if (latest[u] < 0 && arrive + (v === n ? 0 : change) <= latest[v]) latest[u] = depart;
    }
    return `${latest[1]}\n`;
  },
};
export default spec;
