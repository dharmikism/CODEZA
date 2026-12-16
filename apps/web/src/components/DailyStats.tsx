import Link from "next/link";
import { solvedDays } from "@codeza/db";
import { dailyStats, londonDay, shiftDay } from "@codeza/shared";

export async function DailyStats({ userId, now }: { userId: string; now: number }) {
  const today = londonDay(now);
  const days = await solvedDays(userId);
  const { current, best, total, todaySolved } = dailyStats(days, today);
  const solved = new Set(days);
  const weekday = (new Date(today).getUTCDay() + 6) % 7;
  const first = shiftDay(today, -weekday - 15 * 7);
  const weeks = Array.from({ length: 16 }, (_, i) => shiftDay(first, i * 7));
  const month = (day: string) => new Date(day).toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
  return (
    <section aria-labelledby="daily-stats" className="flex min-w-0 flex-col justify-between gap-5 bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="daily-stats" className="font-display text-xl font-bold">Daily streak</h2>
        <Link href="/daily" className={`text-sm font-medium hover:underline ${todaySolved ? "text-good" : "text-accent-hover"}`}>
          {todaySolved ? "Solved today ✓" : "Play daily ↗"}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-2">
          <svg aria-hidden="true" className={`h-11 w-9 ${!current ? "opacity-60 grayscale" : ""}`} viewBox="0 0 18 22" shapeRendering="crispEdges">
            <path fill="#ff562c" d="M7 0h2v2h2v2h2v3h2v5h1V9h1v3h1v5h-2v2h-2v2h-3v1H6v-1H4v-2H2v-2H0v-6h2V8h1V6h1v4h2V8h1V5h1V2H7z"/>
            <path fill="#ff9e25" d="M8 6h2v3h2v3h1v4h2v-2h1v3h-2v2h-2v2H6v-1H4v-2H3v-5h2v2h1v-3h2z"/>
            <path fill="#ffe496" d="M9 12h1v3h2v5h-2v1H7v-1H6v-4h2v-2h1z"/>
          </svg>
          <p className="font-display text-3xl font-bold tabular-nums"><span data-stat="daily-streak">{current}</span> {current === 1 ? "day" : "days"}</p>
        </div>
        <div className="text-xs leading-5 text-muted">
          <p>Best <b className="text-ink">{best}</b> {best === 1 ? "day" : "days"}</p>
          <p><b className="text-ink">{total}</b> {total === 1 ? "daily solved" : "dailies solved"}</p>
        </div>
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 font-mono text-[10px] text-muted">
        <div className="col-start-2 mb-1.5 grid grid-cols-16">
          {weeks.map((day, i) => (
            <span key={day}>{i < 15 && (!i || month(weeks[i - 1]) !== month(day)) && !(i === 0 && month(day) !== month(weeks[1])) ? month(day) : ""}</span>
          ))}
        </div>
        <div className="grid grid-rows-7 items-center leading-none" aria-hidden="true">
          <span>Mon</span><span className="row-start-3">Wed</span><span className="row-start-5">Fri</span><span className="row-start-7">Sun</span>
        </div>
        <ol aria-label="Daily practice over 16 weeks, Monday to Sunday" className="grid h-28 grid-flow-col grid-cols-16 grid-rows-7 gap-[3px]">
          {Array.from({ length: 16 * 7 }, (_, index) => {
            const day = shiftDay(first, index);
            if (day > today) return <li key={day} aria-hidden="true" />;
            const done = solved.has(day);
            const label = day + (done ? " solved" : " unsolved");
            return (
              <li key={day} title={label} aria-current={day === today ? "date" : undefined}
                className={`rounded-[2px] ${done ? "bg-accent" : "bg-[#303136]"} ${day === today ? "outline outline-ink" : ""}`}>
                <span className="sr-only">{label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
