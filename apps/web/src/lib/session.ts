/** JWT helpers usable from both the Node runtime and middleware (edge). */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "codeza_session";
const SESSION_DAYS = 30;

const DEV_SECRET = "dev-only-change-me-to-a-long-random-string";

function key() {
  const secret = process.env.JWT_SECRET;
  // Never sign sessions with the public development secret in production.
  if (process.env.NODE_ENV === "production" && (!secret || (secret === DEV_SECRET && process.env.ALLOW_DEV_SECRET !== "true"))) throw new Error("JWT_SECRET must be set to a long random value in production");
  return new TextEncoder().encode(secret ?? DEV_SECRET);
}

export interface Session {
  userId: string;
  username: string;
}

export async function signSession(s: Session): Promise<string> {
  return new SignJWT({ username: s.username })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(s.userId)
    .setIssuer("codeza-web")
    .setAudience("codeza-session")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: "codeza-web", audience: "codeza-session" });
    if (typeof payload.sub !== "string" || typeof payload.username !== "string") return null;
    return { userId: payload.sub, username: payload.username };
  } catch {
    return null;
  }
}

/** Short-lived token the browser hands to the realtime server. */
export async function signSocketToken(s: Session): Promise<string> {
  return new SignJWT({ username: s.username })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(s.userId)
    .setIssuer("codeza-web")
    .setAudience("codeza-realtime")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key());
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  // Set COOKIE_SECURE=true when serving over HTTPS.
  secure: process.env.COOKIE_SECURE === "true",
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};
