import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@shareplate/common', '@shareplate/validations'],
  // Self-contained server bundle for the production Docker image (only traced files are copied)
  output: 'standalone',
  // Trace from the monorepo root so workspace packages and hoisted dependencies are included
  outputFileTracingRoot: path.join(__dirname, '../../'),
};

export default nextConfig;
