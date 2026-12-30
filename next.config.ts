import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  // Empty in the desktop application, the name of the repository on Pages.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  trailingSlash: true,
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: __dirname },
};

export default config;
