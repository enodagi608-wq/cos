import type { MetadataRoute } from 'next';
import { routing } from '@/lib/i18n/config';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://cos.nilelink.app';

const routes = ['', '/features', '/pricing', '/contact', '/login', '/register'];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return routes.flatMap((route) =>
    routing.locales.map((locale) => ({
      url: `${SITE_URL}/${locale}${route}`,
      lastModified,
      changeFrequency: route === '' ? ('weekly' as const) : ('monthly' as const),
      priority: route === '' ? 1 : route === '/pricing' ? 0.8 : 0.6,
    })),
  );
}