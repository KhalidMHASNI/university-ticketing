import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The content security policy is in proxy.ts: it differs for every page
const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  headers: async () => [
    { source: "/:path*", headers: Object.entries(headers).map(([key, value]) => ({ key, value })) },
    // Not pages: nothing in them is ever to be run or framed
    { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }] },
  ],
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    // Without it Next picks the topmost folder with a lockfile, which differs from machine to machine
    root: import.meta.dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default createNextIntlPlugin()(nextConfig);
