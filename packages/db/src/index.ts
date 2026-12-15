import { PrismaClient } from "@prisma/client";

export * from "@prisma/client";

const globalForPrisma = globalThis as unknown as { __codezaPrisma?: PrismaClient };

/** Single PrismaClient per process (survives Next.js hot reloads in dev). */
export const prisma: PrismaClient =
  globalForPrisma.__codezaPrisma ?? new PrismaClient({ log: ["warn", "error"] });

if (process.env.NODE_ENV !== "production") globalForPrisma.__codezaPrisma = prisma;
