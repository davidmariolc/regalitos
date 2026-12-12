import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const config: NextConfig = { devIndicators: false };
const withNextIntl = createNextIntlPlugin();
export default withNextIntl(config);
