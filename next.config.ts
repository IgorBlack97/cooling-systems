import type { NextConfig } from "next";

// Nothing is loaded from outside, so the policy names no host. Next.js inlines its bootstrap scripts and Tailwind
// styles, hence 'unsafe-inline'; `unsafe-eval` is added only for the dev server (React refresh).
const dev = process.env.NODE_ENV === "development";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  serverExternalPackages: ["better-sqlite3"],
  // The native driver is not imported by any page yet; keep it in the standalone bundle.
  outputFileTracingIncludes: {
    "/*": ["./node_modules/better-sqlite3/**/*", "./node_modules/bindings/**/*", "./node_modules/file-uri-to-path/**/*"],
  },
};

export default nextConfig;
