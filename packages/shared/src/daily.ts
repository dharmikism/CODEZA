const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit",
});
const DAY = 86_400_000;

/** Calendar days are ISO strings. Use UTC only for arithmetic on those labels. */
export function londonDay(instant = Date.now()): string {
  // Locale date separators and field order vary across ICU versions.
  const fields = Object.fromEntries(calendar.formatToParts(instant).map(({ type, value }) => [type, value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function shiftDay(day: string, count: number): string {
  return new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
}

export function nextReset(day: string): number {
  // London midnight is either 00:00 UTC (GMT) or 23:00 UTC the previous day (BST).
  // Check the offset at tomorrow's boundary, including on clock-change Sundays.
  const midnight = Date.parse(day) + DAY;
  return londonDay(midnight - 3_600_000) === day ? midnight : midnight - 3_600_000;
}

export function dailyStats(days: string[], today: string) {
  // Queries can finish just after midnight. Keep the snapshot tied to its day.
  const solved = new Set(days.filter((day) => day <= today));
  let current = 0;
  let best = 0;
  let run = 0;
  let previous: string | undefined;
  for (const day of [...solved].sort()) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  // A live streak may still be extended until today's deadline.
  if (previous === today || previous === shiftDay(today, -1)) current = run;
  return { current, best, total: solved.size, todaySolved: solved.has(today) };
}
