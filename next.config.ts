import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Індекс читається з диска в /api/gift — без цього Vercel не покладе його у функцію.
  outputFileTracingIncludes: { '/api/gift': ['./data/index.json'], '/api/health': ['./data/index.json'] },
};

export default nextConfig;
