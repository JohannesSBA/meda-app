import type { NextConfig } from "next";
import { ADMIN_ROUTES, SIGNED_IN_ROUTES } from "./lib/routes";
import { ACCOUNT_SCREEN_HEADERS, siteHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  // Only the Dockerfile sets this: `next start` (npm start, local e2e) needs the normal output.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  async headers() {
    return [
      { source: "/:path*", headers: siteHeaders({ isDevServer: process.env.NODE_ENV === "development" }) },
      // Later entries win where both set a header.
      { source: "/auth/:path*", headers: ACCOUNT_SCREEN_HEADERS },
      // Every signed-in screen shows the person's name and picture in its header.
      ...[...Object.values(SIGNED_IN_ROUTES), ...Object.values(ADMIN_ROUTES)].flatMap((path) => [
        { source: path, headers: ACCOUNT_SCREEN_HEADERS },
        { source: `${path}/:path*`, headers: ACCOUNT_SCREEN_HEADERS },
      ]),
    ];
  },
  async redirects() {
    // The old account screen became the profile page (issue #16); keep old links working.
    return [{ source: "/account", destination: SIGNED_IN_ROUTES.profile, permanent: true }];
  },
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Event and group pictures upload through a server action, up to 1.5 MB (lib/pictures/rules.ts).
    serverActions: { bodySizeLimit: "2mb" },
  },
  cacheComponents: true,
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

export default nextConfig;
