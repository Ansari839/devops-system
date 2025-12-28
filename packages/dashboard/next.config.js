/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@devops/core'],
  experimental: {
    serverComponentsExternalPackages: ['pino', 'pino-pretty'],
  },
};

export default nextConfig;
