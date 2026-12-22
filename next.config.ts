import type { NextConfig } from "next";
import { ADMIN_ROUTES, SIGNED_IN_ROUTES } from "./lib/routes";

/**
 * Screens that show or take account details: never framed by another site (clickjacking),
 * never leak the path to other sites, never cached by the browser or a shared proxy.
 */
const ACCOUNT_SCREEN_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Cache-Control", value: "private, no-store" },
];

const nextConfig: NextConfig = {
  // Only the Dockerfile sets this: `next start` (npm start, local e2e) needs the normal output.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  async headers() {
    return [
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
