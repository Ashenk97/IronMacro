import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";

import { securityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  ...(process.env.IRONMACRO_NEXT_DIST ? { distDir: process.env.IRONMACRO_NEXT_DIST } : {}),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders({
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          production: process.env.NODE_ENV === "production",
        }),
      },
    ];
  },
  cacheComponents: true,
  transpilePackages: ["@ironmacro/db", "@ironmacro/config"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSerwist(nextConfig);
