import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@codeza/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { clientIp, ipLimit, isLimited, rateLimit, recordHit } from "@/lib/rateLimit";
import { usernameFilter } from "@/lib/username";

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
  const ip = clientIp(req);
  const WINDOW = 5 * 60_000;
  // All attempts count per IP. Per account only *failures from this IP* count, so a stranger
  // guessing passwords can't lock the real owner out from somewhere else.
  const failKey = `login:fail:${login.toLowerCase()}:${ip}`;
  const perIp = rateLimit(`login:ip:${ip}`, ipLimit(30, ip), WINDOW);
  const perAcct = isLimited(failKey, 10, WINDOW);
  if (!perIp.ok || perAcct.limited) {
    const wait = Math.max(perIp.retryAfterSec, perAcct.retryAfterSec);
    return NextResponse.json({ error: `Too many attempts. Try again in ${wait} s.` }, { status: 429 });
  }
  const user = await prisma.user.findFirst({
    where: login.includes("@")
      ? { email: login.toLowerCase() }
      : { username: usernameFilter(login) },
  });
  // Compare even when the user is missing, so timing does not reveal which usernames exist.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!user || !ok) recordHit(failKey);
  if (!user || !ok) return NextResponse.json({ error: "Wrong username/email or password" }, { status: 401 });
  const res = NextResponse.json({ ok: true, username: user.username });
  res.cookies.set(SESSION_COOKIE, await signSession({ userId: user.id, username: user.username }), sessionCookieOptions);
  return res;
}
