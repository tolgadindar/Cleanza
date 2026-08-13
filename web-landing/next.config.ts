import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  turbopack: {
    // The canonical legal-company config lives at the repository root.
    root: path.resolve(process.cwd(), ".."),
  },
};

export default nextConfig;
