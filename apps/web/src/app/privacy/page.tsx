import { Contact, LegalPage } from "@/components/LegalPage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy · Codeza" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="16 December 2026">
      <section>
        <h2>What we keep</h2>
        <ul>
          <li><strong className="text-ink">Account:</strong> your username, email address and a hash of your password (never the password itself).</li>
          <li><strong className="text-ink">Games:</strong> your matches, the code you run and submit, results, rating and rank.</li>
          <li>For daily practice, we record the date and time of your first accepted submission each day. Your streak and recent solve dates appear on your public profile. Daily code runs in the judge and drafts stay on your device.</li>
          <li><strong className="text-ink">Fair-play log:</strong> during a match, pastes (their size, not their content), tab switches and time away from the match window.</li>
        </ul>
      </section>
      <section>
        <h2>What others can see</h2>
        <p>Your username, rank, rating and match history are public on your profile and the leaderboard. Every finished match has a public summary page that shows each player&apos;s submissions, their final code and their fair-play log. During a match, your opponent sees whether you are typing and how your submissions did, not your code. Your email address is never shown.</p>
      </section>
      <section>
        <h2>What we don&apos;t do</h2>
        <ul>
          <li>No ads, no tracking scripts, no analytics, no selling or sharing your data.</li>
          <li>One cookie keeps you logged in. Your browser also stores your code drafts and your sound setting on your own device.</li>
        </ul>
      </section>
      <section>
        <h2>Other services</h2>
        <p>Codeza serves the editor and fonts directly. We use IP addresses in memory to limit login and sign-up attempts.</p>
      </section>
      <section>
        <h2>How long, and deleting it</h2>
        <p>We keep your data while your account exists. Daily backups are kept for 14 days. To get a copy of your data or have your account deleted, write to <Contact />.</p>
      </section>
    </LegalPage>
  );
}
