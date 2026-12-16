import Link from "next/link";
import { TIER_LETTERS } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { TierBadge } from "@/components/TierBadge";

const STEPS: [string, string][] = [
  ["Queue", "Get paired with someone near your rating in seconds."],
  ["Race", "Same problem, 15 minutes. Run the examples as often as you like."],
  ["Judge", "Hidden tests run in a sandbox. First to pass them all wins."],
  ["Climb", "Every win moves your rating. Start at Y, fight your way to A."],
];

/** An animated, made-up match: what a game looks like from the inside. */
function MatchPreview() {
  return (
    <div aria-hidden className="relative">
      <div className="absolute -inset-6 rounded-[2rem] bg-accent/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-line bg-surface/90 shadow-2xl shadow-black/60 backdrop-blur">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            <span className="text-xs font-medium text-muted">Live · Signal Peaks</span>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums">11:42</span>
        </div>

        <div className="space-y-4 px-4 py-4">
          <Racer tier="K" name="you" bar="fill-a bg-accent" note="7 / 12 tests" />
          <Racer tier="J" name="rival_42" bar="fill-b bg-rival" note="typing…" />
        </div>

        <pre className="border-t border-line bg-bg/60 px-4 py-3 font-mono text-[12.5px] leading-6 text-muted">
          <span className="text-[#c792ea]">def</span> <span className="text-[#82aaff]">peaks</span>(a):{"\n"}
          {"    "}n = <span className="text-[#82aaff]">len</span>(a){"\n"}
          {"    "}<span className="text-[#c792ea]">return</span> <span className="text-[#82aaff]">sum</span>({"\n"}
          {"        "}<span className="text-[#f78c6c]">1</span> <span className="text-[#c792ea]">for</span> i <span className="text-[#c792ea]">in</span> <span className="text-[#82aaff]">range</span>(n){"\n"}
          {"        "}<span className="text-[#c792ea]">if</span> ok(a, i)<span className="caret ml-px inline-block h-4 w-[2px] translate-y-[3px] bg-accent" />
        </pre>

        <ul className="space-y-1.5 border-t border-line px-4 py-3 text-xs">
          <li className="rise flex justify-between" style={{ animationDelay: "0.3s" }}>
            <span className="text-muted">rival_42 · Wrong answer on test 4</span>
            <span className="font-mono text-bad">WA</span>
          </li>
          <li className="rise flex justify-between" style={{ animationDelay: "0.9s" }}>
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
          <span className="text-xs text-faint">{note}</span>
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

      <section className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pt-20 pb-16 md:grid-cols-[1.1fr_1fr] md:pt-28">
        <div className="text-center md:text-left">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-xs text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            1v1 Python matches · ranked
          </p>
          <h1 className="mt-6 text-5xl font-bold leading-[1.02] md:text-7xl">
            Same problem.
            <br />
            <span className="bg-gradient-to-r from-accent to-[#ffb547] bg-clip-text text-transparent">One winner.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-md text-lg text-muted md:mx-0">
            Get matched with a coder at your level. Race to pass every hidden test. Climb from Z to A.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3 md:justify-start">
            <Link
              href={user ? "/play" : "/signup"}
              className="rounded-xl bg-accent px-6 py-3 font-semibold text-accent-ink shadow-lg shadow-accent/20 transition hover:-translate-y-0.5 hover:bg-accent-hover"
            >
              {user ? "Find a match" : "Start playing, it's free"}
            </Link>
            <Link href="/leaderboard" className="rounded-xl border border-line bg-surface/60 px-6 py-3 font-medium text-muted transition hover:border-faint hover:text-ink">
              Leaderboard
            </Link>
          </div>
          <p className="mt-5 text-sm text-faint">No install. A browser and 15 minutes.</p>
        </div>
        <MatchPreview />
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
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
        <div className="rounded-3xl border border-line bg-surface/70 p-8 md:p-12">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold">26 ranks. One way up.</h2>
              <p className="mt-2 max-w-lg text-muted">Everyone starts at Y. Win to climb; ties within 2 seconds go to the faster code on the large tests.</p>
            </div>
            <Link href="/ranks" className="text-sm text-muted underline decoration-faint underline-offset-4 hover:text-ink">
              How ranks work
            </Link>
          </div>
          <ol className="mt-8 grid grid-cols-13 gap-1.5 lg:grid-cols-26">
            {ladder.map((t) => (
              <li key={t} className="relative">
                <TierBadge tier={t} size="fill" />
                {t === "Y" && (
                  <span className="absolute inset-x-0 -bottom-5 text-center text-[10px] font-medium text-accent">start</span>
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
          <Link href="/ranks" className="hover:text-ink">Ranks</Link>
          <Link href="/leaderboard" className="hover:text-ink">Leaderboard</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
        </div>
      </footer>
    </main>
  );
}
