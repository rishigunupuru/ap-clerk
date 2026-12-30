import type { NextConfig } from "next";

// Every page shows live run data, so the default caching modes are left off.
const nextConfig: NextConfig = {
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
