import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  async rewrites() {
    return process.env.NODE_ENV === "development"
      ? [{ source: "/api-be/:path*", destination: "http://127.0.0.1:3001/api-be/:path*" }]
      : [];
  },
};
export default nextConfig;
