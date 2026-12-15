/**
 * Where to send the user after login/signup: only same-origin paths from `?next=`.
 * Anything that resolves to another origin (`//evil.com`, `/\evil.com`, `https://…`,
 * `javascript:…`) falls back to /play.
 */
export function safeNext(next: string | null, origin: string): string {
  if (!next) return "/play";
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin) return "/play";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/play";
  }
}
