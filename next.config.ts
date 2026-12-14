import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const config: NextConfig = {
  devIndicators: false,
  agentRules: false,
  logging: {
    incomingRequests: { ignore: [/^\/(?:es\/|en\/)?reservation(?:\/|$)/u] },
  },
  experimental: {
    agentUpgrade: false,
    serverActions: { bodySizeLimit: "6mb" },
  },
};
const withNextIntl = createNextIntlPlugin();
export default withNextIntl(config);
