import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  // Keep a concurrently running dev server's artifacts away from production builds.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
};
export default config;
