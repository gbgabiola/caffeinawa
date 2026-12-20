import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Keep `next dev` from generating agent instruction files in the app.
  agentRules: false,
};

if (process.env.STATIC_EXPORT === 'true') {
  nextConfig.output = 'export';
  nextConfig.trailingSlash = true;
}

export default nextConfig;
