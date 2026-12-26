import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Only the Docker image needs the self-contained server; `next start` does not work with it.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
};

export default nextConfig;
