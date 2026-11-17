import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@shareplate/common', '@shareplate/validations'],
};

export default nextConfig;
