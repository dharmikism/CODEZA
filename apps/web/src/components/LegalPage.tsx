import Link from "next/link";

/** Who to write to about accounts and data: CONTACT_EMAIL, read at request time. */
export function contactEmail(): string | null {
  const v = process.env.CONTACT_EMAIL?.trim();
  return v ? v : null;
}

export function Contact() {
  const email = contactEmail();
  return email ? (
    <a href={`mailto:${email}`} className="underline decoration-faint underline-offset-4 hover:decoration-ink">
      {email}
    </a>
  ) : (
    <>the person who runs this site</>
  );
}

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-faint">Last updated {updated}</p>
      <div className="mt-10 space-y-8 text-[15px] leading-7 text-muted [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-medium [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
      <p className="mt-12 text-sm text-faint">
        <Link href="/terms" className="hover:text-ink">Terms</Link>
        {" · "}
        <Link href="/privacy" className="hover:text-ink">Privacy</Link>
        {" · "}
        <Link href="/" className="hover:text-ink">Home</Link>
      </p>
    </main>
  );
}
