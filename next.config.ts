import os from "os";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

function getAllowedDevOrigins(): string[] {
  const origins = new Set<string>(["localhost", "127.0.0.1"]);
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] ?? []) {
        if (net.family === "IPv4" && !net.internal) {
          origins.add(net.address);
        }
      }
    }
  } catch {
    // Ignore network interface lookup errors
  }
  return Array.from(origins);
}

export default function config(phase: string): NextConfig {
  return {
    devIndicators: false,
    allowedDevOrigins: getAllowedDevOrigins(),
    ...(process.platform === "win32" && phase === PHASE_PRODUCTION_BUILD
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
}
