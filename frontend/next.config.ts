import type { NextConfig } from "next";

const apiOrigin = process.env.CRM_API_ORIGIN;

const config: NextConfig = { poweredByHeader: false };

if (apiOrigin) {
  const url = new URL(apiOrigin);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error("CRM_API_ORIGIN must be an HTTP origin");
  }
  config.env = { NEXT_PUBLIC_API_URL: "/crm-api" };
  config.rewrites = async () => [
    { source: "/crm-api/:path*", destination: `${url.origin}/:path*` },
  ];
}

export default config;
