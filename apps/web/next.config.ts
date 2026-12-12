import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

const nextConfig: NextConfig = {
  output: process.env.NEXT_DISABLE_STANDALONE === "1" ? undefined : "standalone",
  outputFileTracingRoot: root,
  transpilePackages: [
    "@check-cx/admin",
    "@check-cx/auth",
    "@check-cx/checker",
    "@check-cx/board",
    "@check-cx/db",
    "@check-cx/domain",
    "@check-cx/status-api",
  ],
};

export default nextConfig;
