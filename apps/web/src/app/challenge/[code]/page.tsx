import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ChallengeClient } from "./ChallengeClient";

export const dynamic = "force-dynamic";

export default async function ChallengePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,16}$/.test(code)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/challenge/${code}`);
  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <ChallengeClient code={code} />
    </main>
  );
}
