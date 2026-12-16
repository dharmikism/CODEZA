/** Prisma uses PostgreSQL ILIKE for insensitive equality. A username must match literally. */
export function usernameFilter(username: string) {
  return { equals: username.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}
