import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // Hostinger Node.js hosting runs the standalone server output.
  output: 'standalone',
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', '@tanstack/react-query'],
  },
};

export default config;
