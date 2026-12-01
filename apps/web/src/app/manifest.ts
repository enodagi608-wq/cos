import type { MetadataRoute } from 'next';
import { getPlatformSettings } from '@/lib/platform-settings';

export const dynamic = 'force-dynamic';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getPlatformSettings();

  return {
    id: '/',
    name: `${settings.platform_name} — ${settings.tagline_en}`,
    short_name: settings.short_name || settings.platform_name.slice(0, 12) || 'COS',
    description: 'Smart clinic management, patient portal, and appointment scheduling across Lebanon',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: settings.theme_color || '#0E7A8B',
    background_color: settings.background_color || '#0F172A',
    categories: ['medical', 'healthcare', 'business'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
    shortcuts: settings.pwa_shortcuts.slice(0, 6).map((sc) => ({
      name: sc.name,
      short_name: sc.short_name || sc.name.slice(0, 12),
      description: sc.description || sc.name,
      url: sc.url,
      icons: [
        {
          src: sc.icon || '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
      ],
    })),
  };
}
