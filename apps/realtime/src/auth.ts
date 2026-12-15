import { jwtVerify } from "jose";
import { env } from "./env";

const key = new TextEncoder().encode(env.jwtSecret);

export interface SocketUser {
  id: string;
  username: string;
}

/** Verifies the short-lived socket token issued by apps/web at /api/socket-token. */
export async function verifySocketToken(token: unknown): Promise<SocketUser | null> {
  if (typeof token !== "string" || !token) return null;
  try {
    const { payload } = await jwtVerify(token, key, { audience: "codeza-realtime", issuer: "codeza-web" });
    if (typeof payload.sub !== "string" || typeof payload.username !== "string") return null;
    return { id: payload.sub, username: payload.username };
  } catch {
    return null;
  }
}
