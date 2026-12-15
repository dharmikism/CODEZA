import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { MatchRoom } from "./MatchRoom";

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=/match/${id}`);
  return <MatchRoom matchId={id} userId={session.userId} />;
}
