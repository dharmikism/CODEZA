import { TIER_LETTERS, tierOf } from "@codeza/shared";
import type { RankedPlayer } from "./ranking";

type Param = string | string[] | undefined;
export type LeaderboardParams = { q?: Param; page?: Param; tier?: Param };
const PAGE_SIZE = 100;

function first(param: Param) {
  return (Array.isArray(param) ? param[0] : param)?.trim() ?? "";
}

export function leaderboardResults(players: RankedPlayer[], params: LeaderboardParams) {
  const query = first(params.q).replace(/^@\s*/, "").slice(0, 64);
  const needle = query.toLowerCase();
  const letter = first(params.tier).toUpperCase();
  const tier = TIER_LETTERS.includes(letter) ? letter : "";
  const matches: number[] = [];
  let exact = false;

  // Keep global positions even when filtering by tier or pinning an exact name.
  // For the default view only allocate rows for the requested page.
  const filtered = Boolean(needle || tier);
  if (filtered) {
    for (const [index, player] of players.entries()) {
      if (tier && tierOf(player.rating, player.rd) !== tier) continue;
      const name = needle && player.username.toLowerCase();
      if (needle && name === needle) {
        matches.unshift(index);
        exact = true;
      } else if (!needle || name.includes(needle)) {
        matches.push(index);
      }
    }
  }

  const total = filtered ? matches.length : players.length;
  const requested = Number(first(params.page));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
  const start = (current - 1) * PAGE_SIZE;
  const rows = Array.from({ length: Math.min(PAGE_SIZE, total - start) }, (_, i) => {
    const index = filtered ? matches[start + i] : start + i;
    return { player: players[index], position: index + 1 };
  });
  return { query, tier, exact, total, current, pages, rows };
}
