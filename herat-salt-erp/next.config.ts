import type { NextConfig } from "next";

// The ERP is served over plain HTTP on the mine LAN, so HSTS is deliberately
// omitted: sending it from an http:// origin would lock operators out of the
// app on browsers that honour it. Everything else is safe to send always.

// The weighbridge screen reads live weights straight from the local Kanta
// bridge (scripts/kanta-serial-bridge.mjs), which is a different origin from
// the app. Without these entries the browser blocks the fetch and the scale
// silently reads as offline.
const kantaBridgeOrigins = (process.env.KANTA_BRIDGE_ORIGINS || "http://127.0.0.1:4100,http://localhost:4100")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Next.js injects inline bootstrap scripts and Tailwind emits inline styles.
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' ${kantaBridgeOrigins.join(" ")}`.trim(),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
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
