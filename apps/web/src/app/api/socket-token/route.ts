import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { signSocketToken } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Exchanges the httpOnly session cookie for a 5-minute token the realtime server accepts. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ token: await signSocketToken(session), userId: session.userId, username: session.username });
}
