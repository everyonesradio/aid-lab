import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite ships WASM + a data bundle it loads from disk; pg uses Node built-ins.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
};

export default nextConfig;
