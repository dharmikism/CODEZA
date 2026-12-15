import { config } from "dotenv";
import { join } from "node:path";
import type { NextConfig } from "next";

// One .env at the repo root is shared by every app.
config({ path: join(__dirname, "../../.env"), quiet: true } as Parameters<typeof config>[0]);

const nextConfig: NextConfig = {
  transpilePackages: ["@codeza/shared", "@codeza/db"],
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  env: {
    NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4000",
  },
};

export default nextConfig;
