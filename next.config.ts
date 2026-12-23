import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
  // The native driver is not imported by any page yet; keep it in the standalone bundle.
  outputFileTracingIncludes: {
    "/*": ["./node_modules/better-sqlite3/**/*", "./node_modules/bindings/**/*", "./node_modules/file-uri-to-path/**/*"],
  },
};

export default nextConfig;
