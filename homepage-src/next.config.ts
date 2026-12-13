import type { NextConfig } from "next";

// Static export: the homepage is pre-rendered to plain HTML so search engines and AI tools read the
// full text without running JavaScript, and it can be served by any static host (Vercel today).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: false
};

export default nextConfig;
