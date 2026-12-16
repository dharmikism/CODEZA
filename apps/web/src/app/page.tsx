import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

const STEPS: [string, string][] = [
  ["Queue", "Get paired with someone near your rating."],
  ["Race", "Same problem, 15 minutes. Run the examples as often as you like."],
  ["Judge", "Hidden tests in a sandbox. First to pass them all wins."],
  ["Climb", "Win to move up the ranks, from Z to A."],
];

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <main className="mx-auto max-w-3xl px-4 py-24">
      <section className="text-center">
        <p className="text-sm text-muted">1v1 Python matches</p>
        <h1 className="mt-3 text-5xl font-semibold tracking-tight md:text-6xl">
          Same problem.
          <br />
          One winner.
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-lg text-muted">
          Race a coder at your level to pass every hidden test.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href={user ? "/play" : "/signup"} className="rounded-lg bg-accent px-5 py-2.5 font-medium text-accent-ink hover:bg-white">
            {user ? "Find a match" : "Create an account"}
          </Link>
          <Link href="/leaderboard" className="rounded-lg px-5 py-2.5 font-medium text-muted hover:text-ink">
            Leaderboard
          </Link>
        </div>
      </section>

      <ol className="mt-24 grid gap-8 border-t border-line pt-10 sm:grid-cols-2 md:grid-cols-4">
        {STEPS.map(([title, text], i) => (
          <li key={title}>
            <p className="font-mono text-xs text-faint">0{i + 1}</p>
            <p className="mt-2 font-medium">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>
      <p className="mt-10 text-sm text-faint">
        Ties within 2 seconds go to the faster runtime on the large tests.{" "}
        <Link href="/ranks" className="underline decoration-faint underline-offset-4 hover:text-ink">
          How ranks work
        </Link>
      </p>
      <footer className="mt-16 flex gap-4 border-t border-line pt-6 text-sm text-faint">
        <span>Codeza</span>
        <Link href="/terms" className="hover:text-ink">Terms</Link>
        <Link href="/privacy" className="hover:text-ink">Privacy</Link>
      </footer>
    </main>
  );
}
