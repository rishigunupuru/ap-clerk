import type { NextConfig } from "next";

/** No other website may show ours in a frame, where it could trick a visitor into clicking. PDFs from this site still can be shown. */
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'self'; base-uri 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

// Every page shows live run data, so the default caching modes are left off.
const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: SECURITY_HEADERS }],
  poweredByHeader: false,
  // PDFs are opened in a thread that starts from a file of its own, so the build is told to ship that file and its library.
  outputFileTracingIncludes: { "/api/**": ["lib/reading/pdf-worker.mjs", "node_modules/unpdf/**"] },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
