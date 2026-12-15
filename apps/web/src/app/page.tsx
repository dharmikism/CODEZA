import Link from "next/link";
import { TIER_LETTERS, tierColor } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <main className="mx-auto max-w-7xl px-4">
      <section className="grid gap-10 py-20 md:grid-cols-[1.2fr_1fr] md:items-center">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-good" /> Python 1v1 ranked matches
          </p>
          <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
            Same problem.
            <br />
            <span className="text-accent">One winner.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            Get matched with a coder at your level, race to pass every hidden test, and climb from rank Z to rank A.
          </p>
          <div className="mt-8 flex gap-3">
            <Link
              href={user ? "/play" : "/signup"}
              className="rounded-lg bg-accent px-5 py-3 font-semibold text-accent-ink hover:brightness-110"
            >
              {user ? "Find a match" : "Create an account"}
            </Link>
            <Link href="/leaderboard" className="rounded-lg border border-line px-5 py-3 font-medium hover:bg-surface-2">
              Leaderboard
            </Link>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-6">
          <ol className="space-y-5">
            {[
              ["Queue", "You are paired with someone close to your rating. The search widens the longer you wait."],
              ["Race", "You both get the same problem and 15 minutes. Run the samples as often as you like."],
              ["Judge", "Submissions run in a sandbox against hidden tests. First to pass them all wins. If you finish within 2 seconds of each other, the faster runtime on the large tests decides."],
              ["Climb", "Ratings use Glicko-2. Your rank letter comes from how confident the system is in your rating."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 font-mono text-sm text-accent">{i + 1}</span>
                <div>
                  <p className="font-medium">{t}</p>
                  <p className="text-sm text-muted">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="pb-20">
        <p className="mb-3 text-xs uppercase tracking-widest text-faint">The ladder</p>
        <div className="flex flex-wrap gap-1.5">
          {TIER_LETTERS.map((l) => (
            <span
              key={l}
              className="grid h-9 w-9 place-items-center rounded-md font-mono text-sm font-bold"
              style={{ color: tierColor(l), background: `color-mix(in srgb, ${tierColor(l)} 12%, transparent)` }}
            >
              {l}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
