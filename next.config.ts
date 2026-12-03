import type { NextConfig } from "next";

// The Owners' Lounge lives under /lounge on thewomanbehindthepractice.com.
// The landing page project rewrites /lounge/* to this deployment (see README).
const nextConfig: NextConfig = {
  basePath: "/lounge",
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "postgres"],
  experimental: {
    serverActions: {
      // Blueprint PDFs and phone photos of vision boards can be large.
      bodySizeLimit: "30mb",
    },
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
