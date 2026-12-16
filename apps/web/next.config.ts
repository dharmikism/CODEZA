import { config } from "dotenv";
import { join } from "node:path";
import type { NextConfig } from "next";

// One .env at the repo root is shared by every app.
config({ path: join(__dirname, "../../.env"), quiet: true } as Parameters<typeof config>[0]);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
      ],
    }];
  },
  transpilePackages: ["@codeza/shared", "@codeza/db"],
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  env: {
    NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4000",
  },
};

export default nextConfig;
