import type { NextConfig } from "next";

// The Owners' Lounge lives under /lounge on thewomanbehindthepractice.com.
// The landing page project rewrites /lounge/* to this deployment (see README).
/** Leah's own address (with and without www), plus APP_URL if it is somewhere else. */
function allowedOrigins(): string[] {
  const hosts = ["thewomanbehindthepractice.com", "www.thewomanbehindthepractice.com"];
  try {
    const app = process.env.APP_URL ? new URL(process.env.APP_URL).host : "";
    if (app && !hosts.includes(app)) hosts.push(app);
  } catch {
    // a malformed APP_URL changes nothing here
  }
  return hosts;
}

const nextConfig: NextConfig = {
  basePath: "/lounge",
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "postgres", "@electric-sql/pglite", "@electric-sql/pglite-socket"],
  // The preview's built-in database (see src/lib/preview-db.ts) reads these files at run time.
  outputFileTracingIncludes: {
    "/*": [
      "./db/migrations/*.sql",
      "./.preview/base.tar.gz",
      "./.preview/secret",
      "./node_modules/@electric-sql/pglite/dist/*.{wasm,data}",
      "./node_modules/@electric-sql/pglite/dist/pgcrypto.tar.gz",
    ],
  },
  experimental: {
    serverActions: {
      // Blueprint PDFs and phone photos of vision boards can be large.
      bodySizeLimit: "30mb",
      // Forms sent from Leah's own address, which the landing page passes through to this site.
      allowedOrigins: allowedOrigins(),
    },
  },
  async redirects() {
    return [
      // The Lounge's own address (twbtpcommandcenter.vercel.app) opens straight into the Lounge.
      // On thewomanbehindthepractice.com the landing page owns "/", so this never applies there.
      { source: "/", destination: "/lounge", basePath: false, permanent: false },
    ];
  },
  async headers() {
    return [
      {
        // Nothing in the Lounge is for search engines.
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
