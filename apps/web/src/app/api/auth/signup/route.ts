import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@codeza/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { clientIp, ipLimit, rateLimit } from "@/lib/rateLimit";
import { usernameFilter } from "@/lib/username";
import { Prisma } from "@codeza/db";

const Body = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(20, "Username must be at most 20 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Use letters, digits and underscores only"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function POST(req: Request) {
  const ip = clientIp(req);
  const limited = rateLimit(`signup:ip:${ip}`, ipLimit(20, ip), 60 * 60_000);
  if (!limited.ok) return NextResponse.json({ error: `Too many attempts. Try again in ${limited.retryAfterSec} s.` }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { username, email, password } = parsed.data;
  const clash = await prisma.user.findFirst({
    where: { OR: [{ username: usernameFilter(username) }, { email }] },
    select: { username: true },
  });
  if (clash) {
    const which = clash.username.toLowerCase() === username.toLowerCase() ? "That username is taken" : "That email is already registered";
    return NextResponse.json({ error: which }, { status: 409 });
  }
  let user;
  try {
    user = await prisma.user.create({
      data: { username, email, passwordHash: await bcrypt.hash(password, 10) },
    });
  } catch (err) {
    // Two signups raced past the check above: the unique index decides.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: "That username or email was just taken" }, { status: 409 });
    }
    throw err;
  }
  const res = NextResponse.json({ ok: true, username: user.username });
  res.cookies.set(SESSION_COOKIE, await signSession({ userId: user.id, username: user.username }), sessionCookieOptions);
  return res;
}
