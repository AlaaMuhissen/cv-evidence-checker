import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // pdf.js and mammoth run on the server only and should not be bundled.
  serverExternalPackages: ["pdfjs-dist", "mammoth"],
  // pdf.js loads its worker file at runtime, so file tracing misses it.
  // Without this, serverless deployments (Vercel) fail with "Setting up fake worker failed".
  outputFileTracingIncludes: {
    "/api/analyze": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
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
