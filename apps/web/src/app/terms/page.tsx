import { Contact, LegalPage } from "@/components/LegalPage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Terms · Codeza" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="16 December 2026">
      <section>
        <h2>The short version</h2>
        <p>Codeza is a free game: you race other players to solve programming problems. Play fair, be decent, and don&apos;t attack the site.</p>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>One account per person. Keep your password to yourself; you are responsible for what happens on your account.</li>
          <li>Pick a username that is not offensive and does not pretend to be someone else.</li>
        </ul>
      </section>
      <section>
        <h2>Fair play</h2>
        <ul>
          <li>Solve problems yourself, during the match. No AI assistants, no copied solutions, no help from other people.</li>
          <li>No second accounts to boost a rating, and no arranging results with your opponent.</li>
          <li>The site records pastes, tab switches and time away from the match. Players whose matches look unfair may have results reversed, ratings reset or accounts closed.</li>
        </ul>
      </section>
      <section>
        <h2>The code you submit</h2>
        <ul>
          <li>Your code runs in an isolated sandbox only to judge it. Don&apos;t submit code meant to break out of the sandbox, overload the servers or reach other systems.</li>
          <li>You keep any rights you have in your code. You let us store it and show it in your match summaries.</li>
        </ul>
      </section>
      <section>
        <h2>No guarantees</h2>
        <p>Codeza is provided as it is, without warranties. It may change, go down, lose a match in progress or shut down. Ratings and ranks are part of the game and have no value outside it.</p>
      </section>
      <section>
        <h2>Closing accounts</h2>
        <p>You can ask for your account to be deleted at any time by writing to <Contact />. We may close accounts that break these terms.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>These terms may change. The date at the top shows when they last did; playing after a change means you accept it.</p>
      </section>
    </LegalPage>
  );
}
