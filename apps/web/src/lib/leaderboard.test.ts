import assert from "node:assert/strict";
import { test } from "node:test";
import { leaderboardResults } from "./leaderboard";
import { compareStandings } from "./ranking";

const players = Array.from({ length: 205 }, (_, i) => ({
  id: String(i + 1),
  username: i === 204 ? "Player" : `player_${i + 1}`,
  rating: 2000 - i,
  rd: 100,
  score: 1800 - i,
  wins: 1,
  losses: 0,
  draws: 0,
}));

test("leaderboard searches beyond the top 100 and preserves global positions", () => {
  const { rows, total } = leaderboardResults(players, { q: "  @YeR_20  " });
  assert.equal(total, 6);
  assert.deepEqual(rows.map((r) => r.position), [20, 200, 201, 202, 203, 204]);
  assert.equal(rows[0].player.username, "player_20");
});

test("an exact name takes priority across pages without renumbering other results", () => {
  const first = leaderboardResults(players, { q: "PLAYER" });
  const next = leaderboardResults(players, { q: "PLAYER", page: "2" });
  assert.ok(first.exact);
  assert.equal(first.rows.length, 100);
  assert.equal(first.rows[0].position, 205);
  assert.equal(first.rows[1].position, 1);
  assert.equal(next.rows[0].position, 100);
  assert.equal(next.pages, 3);
});

test("leaderboard handles empty results, literal searches and malformed parameters", () => {
  const empty = leaderboardResults(players, { q: ".*", page: "2" });
  assert.equal(empty.total, 0);
  assert.equal(empty.current, 1);
  assert.equal(empty.exact, false);
  const first = leaderboardResults(players, { q: ["  ", "other"], page: "-1" });
  assert.equal(first.rows[0].position, 1);
  assert.equal(first.total, players.length);
  const last = leaderboardResults(players, { page: ["200", "1"] });
  assert.equal(last.current, 3);
  assert.equal(last.rows.length, 5);
});

test("tier filter combines with handles and keeps worldwide positions", () => {
  // M covers scores from 1700 up to (but excluding) 1775.
  const band = leaderboardResults(players, { tier: [" m ", "A"] });
  assert.equal(band.tier, "M");
  assert.equal(band.total, 75);
  assert.equal(band.rows[0].position, 27);
  assert.equal(band.rows.at(-1)?.position, 101);
  const filtered = leaderboardResults(players, { tier: "M", q: " @ PLAYER_9 " });
  assert.deepEqual(filtered.rows.map((r) => r.position), [90, 91, 92, 93, 94, 95, 96, 97, 98, 99]);
  assert.equal(filtered.exact, false);
  assert.equal(leaderboardResults(players, { tier: "O", q: "player" }).rows[0].position, 205);
  assert.equal(leaderboardResults(players, { tier: "Invalid" }).total, players.length);
});

test("searching by tier pages through all matching players, not just the global top 100", () => {
  const crowded = players.map((p, i) => i < 3 ? p : { ...p, rating: 950, score: 750 });
  const last = leaderboardResults(crowded, { tier: "Z", q: "play", page: "3" });
  assert.equal(last.pages, 3);
  assert.equal(last.total, 202);
  assert.deepEqual(last.rows.map((r) => r.position), [204, 205]);
});

test("global standings compare unrounded scores, then raw rating, then username", () => {
  const standings = [
    { username: "Amy", score: 1200.3, rating: 1450 },
    { username: "Zane", score: 1200.4, rating: 1400 },
    { username: "Ben", score: 1200.3, rating: 1500 },
    { username: "Ada", score: 1200.3, rating: 1500 },
  ];
  assert.deepEqual(standings.sort(compareStandings).map((p) => p.username), ["Zane", "Ada", "Ben", "Amy"]);
});
