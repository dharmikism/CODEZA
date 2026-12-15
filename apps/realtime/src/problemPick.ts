/**
 * Picks a problem neither player has seen recently: unseen ones first, otherwise the ones
 * seen longest ago, so the last problem never repeats while there is an alternative.
 * `recentlySeen` is most recent first. Random among equally fresh candidates.
 */
export function pickFreshest<T extends { id: string }>(pool: T[], recentlySeen: string[], random = Math.random): T {
  const lastSeen = new Map<string, number>();
  recentlySeen.forEach((id, i) => {
    if (!lastSeen.has(id)) lastSeen.set(id, i);
  });
  const freshness = (p: T) => lastSeen.get(p.id) ?? Infinity;
  const best = Math.max(...pool.map(freshness));
  const candidates = pool.filter((p) => freshness(p) === best);
  return candidates[Math.floor(random() * candidates.length)];
}
