import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.platform === "win32"
    ? {
        experimental: {
          turbopackPluginRuntimeStrategy: "forceWorkerThreads",
        },
      }
    : {}),
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
