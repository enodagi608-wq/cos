import type { MetadataRoute } from 'next';
import { getPlatformSettings } from '@/lib/platform-settings';

export const dynamic = 'force-dynamic';

function iconTypeForSrc(src: string): string {
  const lower = src.toLowerCase();
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getPlatformSettings();
  const safeShortName = (settings.short_name || settings.platform_name || 'COS').trim().slice(0, 12);
  const safeName = `${settings.platform_name || 'COS'} — ${settings.tagline_en || 'Clinic Operating System'}`;

  return {
    id: '/',
    name: safeName,
    short_name: safeShortName || 'COS',
    description:
      'Smart clinic management, patient portal, and appointment scheduling across Lebanon',
    lang: 'en',
    dir: 'auto',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
    orientation: 'any',
    prefer_related_applications: false,
    theme_color: settings.theme_color || '#0E7A8B',
    background_color: settings.background_color || '#0F172A',
    categories: ['medical', 'healthcare', 'business'],
    icons: [
      {
        src: '/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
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
    shortcuts: settings.pwa_shortcuts.slice(0, 6).map((sc) => {
      const iconSrc = sc.icon || '/pwa-192x192.png';
      return {
        name: sc.name,
        short_name: (sc.short_name || sc.name).slice(0, 12),
        description: sc.description || sc.name,
        url: sc.url,
        icons: [
          {
            src: iconSrc,
            sizes: iconSrc.endsWith('.svg') ? 'any' : '192x192',
            type: iconTypeForSrc(iconSrc),
          },
        ],
      };
    }),
  };
}
