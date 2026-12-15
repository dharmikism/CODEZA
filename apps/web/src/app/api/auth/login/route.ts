import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@codeza/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { clientIp, rateLimit } from "@/lib/rateLimit";

const Body = z.object({
  login: z.string().trim().min(1, "Enter your username or email"),
  password: z.string().min(1, "Enter your password"),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { login, password } = parsed.data;
  // Per IP and per account, so one attacker can't lock out everyone and can't brute-force one account.
  for (const [key, limit] of [[`login:ip:${clientIp(req)}`, 30], [`login:acct:${login.toLowerCase()}`, 10]] as const) {
    const r = rateLimit(key, limit, 5 * 60_000);
    if (!r.ok) return NextResponse.json({ error: `Too many attempts. Try again in ${r.retryAfterSec} s.` }, { status: 429 });
  }
  const user = await prisma.user.findFirst({
    where: login.includes("@")
      ? { email: login.toLowerCase() }
      : { username: { equals: login, mode: "insensitive" } },
  });
  // Compare even when the user is missing, so timing does not reveal which usernames exist.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!user || !ok) return NextResponse.json({ error: "Wrong username/email or password" }, { status: 401 });
  const res = NextResponse.json({ ok: true, username: user.username });
  res.cookies.set(SESSION_COOKIE, await signSession({ userId: user.id, username: user.username }), sessionCookieOptions);
  return res;
}
