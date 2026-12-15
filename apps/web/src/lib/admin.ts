/**
 * Moderators are listed by username in ADMIN_USERNAMES (comma-separated, case-insensitive).
 * Kept in the environment rather than the database: the MVP needs no admin UI to grant it.
 */
export function isAdmin(username: string | null | undefined, list = process.env.ADMIN_USERNAMES): boolean {
  if (!username || !list) return false;
  const name = username.toLowerCase();
  return list
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .some((s) => s !== "" && s === name);
}
