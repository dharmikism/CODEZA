import Link from "next/link";
import { TIER_LETTERS } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { DailyCard } from "@/components/DailyCard";
import { TierBadge } from "@/components/TierBadge";

const STEPS: [string, string][] = [
  ["Queue", "Find someone near your rating or send a friend a match link."],
  ["Race", "Same problem, 15 minutes. Run the examples as often as you like."],
  ["Submit", "Check your code against the hidden tests. First to pass them all wins."],
  ["Climb", "See how your rating moved. Challenge your rival to a rematch."],
];

/** An animated, made-up match: what a game looks like from the inside. */
function MatchPreview() {
  return (
    <div aria-hidden className="relative min-w-0 max-md:hidden">
      <div className="absolute -inset-5 rounded-[2rem] bg-accent/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-surface/95 shadow-2xl shadow-black/60 backdrop-blur">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            <span className="text-xs font-medium text-muted">Match preview · Fastest Lap</span>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-accent-hover">11:42</span>
        </div>

        <div className="space-y-4 px-4 py-4">
          <Racer tier="K" name="you" bar="fill-a bg-accent" note="7 / 12 tests" />
          <Racer tier="J" name="rival_42" bar="fill-b bg-rival" note="4 / 12 tests" />
        </div>

        <div className="border-y border-line bg-bg/70 px-5 py-4 font-mono text-[clamp(.72rem,1.07vw,.9rem)] leading-6 text-zinc-300">
          <div className="flex gap-5">
            <pre className="select-none text-right text-zinc-600">1{"\n"}2{"\n"}3{"\n"}4{"\n"}5{"\n"}6</pre>
            <pre>
              <span className="text-[#c792ea]">def</span> <span className="text-[#82aaff]">fastest_lap</span>(times):{"\n"}
              {"    "}best = times[<span className="text-[#f78c6c]">0</span>]{"\n"}
              {"    "}<span className="text-[#c792ea]">for</span> lap <span className="text-[#c792ea]">in</span> times:{"\n"}
              {"        "}<span className="text-[#c792ea]">if</span> lap &lt; best:{"\n"}
              {"            "}best = lap{"\n"}
              {"    "}<span className="text-[#c792ea]">return</span> best<span className="caret ml-px inline-block h-4 w-[2px] translate-y-[3px] bg-accent" />
            </pre>
          </div>
        </div>

        <ul className="space-y-1.5 px-5 py-4 text-[13px]">
          <li className="flex justify-between">
            <span className="text-muted">rival_42 · Wrong answer on test 5</span>
            <span className="font-mono text-bad">WA</span>
          </li>
          <li className="flex justify-between">
            <span className="text-muted">you · Examples passed</span>
            <span className="font-mono text-good">2/2</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

function Racer({ tier, name, bar, note }: { tier: string; name: string; bar: string; note: string }) {
  return (
    <div className="flex items-center gap-3">
      <TierBadge tier={tier} />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between text-sm">
          <span className="font-medium">{name}</span>
          <span className="text-xs text-muted">{note}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className={`h-full rounded-full ${bar}`} />
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  const user = await getCurrentUser();
  const ladder = [...TIER_LETTERS].reverse(); // A first
  return (
    <main className="relative">
      <div className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-[640px]" />

      <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-12 md:grid-cols-[1.1fr_1fr] md:py-16 lg:gap-14 lg:py-20">
        <div className="text-center md:text-left">
          <p className="inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[.14em] text-accent-hover uppercase">
            <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="currentColor"><path d="M14 1 3 14h8l-1 9 11-14h-8z"/></svg>
            Ranked 1v1 · Python
          </p>
          <h1 className="mt-5 text-[clamp(2.35rem,10.3vw,4rem)] font-bold leading-[1.04] tracking-[-.05em] md:text-[clamp(2.5rem,5.65vw,4.7rem)]">
            Same problem.
            <br />
            <span className="bg-gradient-to-r from-accent to-[#ffb547] bg-clip-text text-transparent">One winner.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-md text-lg text-muted md:mx-0">
            Face a coder at your level in a 15-minute Python duel. Be first to pass every hidden test.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
            <Link
              href={user ? "/play" : "/signup"}
              className="rounded-xl bg-accent px-5 py-3 font-semibold text-accent-ink shadow-lg shadow-accent/20 transition hover:-translate-y-0.5 hover:bg-accent-hover"
            >
              {user ? "Find a match" : "Play for free"} <span aria-hidden="true" className="ml-2">→</span>
            </Link>
            <Link href="/leaderboard" className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-surface/60 px-4 py-3 font-medium text-zinc-200 transition hover:border-faint hover:text-ink">
              <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 3h12v6a6 6 0 1 1-12 0zM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 3v6m-5 0h10"/></svg>
              Leaderboard
            </Link>
          </div>
        </div>
        <MatchPreview />
      </section>

      <section aria-label="Today’s challenge" className="mx-auto max-w-6xl px-5">
        <DailyCard userId={user?.id} />
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-14">
        <h2 className="mb-5 font-display text-2xl font-bold">How to play</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border border-line bg-surface/70 p-6 transition hover:border-accent/40">
              <span className="font-display text-sm font-semibold text-accent">0{i + 1}</span>
              <p className="mt-3 font-display text-xl font-semibold">{title}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="rounded-3xl border border-line bg-surface/70 px-3 py-7 sm:p-8 md:p-12">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold">Find your rank</h2>
              <p className="mt-2 max-w-lg text-muted">Start at Y and climb towards A. Pick a letter to preview its profile banner.</p>
            </div>
            <Link href="/ranks" className="text-sm text-muted underline decoration-faint underline-offset-4 hover:text-ink">
              How ranks work
            </Link>
          </div>
          <ol className="mt-8 grid grid-cols-13 gap-1 sm:gap-1.5 lg:grid-cols-26">
            {ladder.map((t) => (
              <li key={t} className="relative">
                <Link href={`/ranks?tier=${t}#banners`} prefetch={false} aria-label={`Preview tier ${t} banner`} className="block transition hover:-translate-y-1">
                  <TierBadge tier={t} size="fill" />
                </Link>
                {t === "Y" && (
                  <span className="pointer-events-none absolute inset-x-0 -bottom-5 text-center text-[10px] font-medium text-accent">start</span>
                )}
              </li>
            ))}
          </ol>
          <div className="h-4" />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-10 pb-24 text-center">
        <h2 className="font-display text-4xl font-bold md:text-5xl">Think you&apos;re faster?</h2>
        <p className="mt-3 text-muted">Prove it in one match.</p>
        <Link
          href={user ? "/play" : "/signup"}
          className="mt-8 inline-block rounded-xl bg-accent px-7 py-3.5 font-semibold text-accent-ink shadow-lg shadow-accent/20 transition hover:-translate-y-0.5 hover:bg-accent-hover"
        >
          {user ? "Find a match" : "Create a free account"}
        </Link>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-8 text-sm text-faint">
          <span className="font-display font-semibold text-muted">codeza</span>
          <Link href="/daily" className="hover:text-ink">Daily problem</Link>
          <Link href="/ranks" className="hover:text-ink">Ranks</Link>
          <Link href="/leaderboard" className="hover:text-ink">Leaderboard</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
        </div>
      </footer>
    </main>
  );
}
