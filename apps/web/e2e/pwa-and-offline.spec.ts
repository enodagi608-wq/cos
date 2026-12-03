import { expect, test } from '@playwright/test';

test.describe('PWA Manifest, Icons, Service Worker & Offline Fallback', () => {
  test('exposes valid installable manifest.webmanifest with PNG + maskable icons, theme colors, and shortcuts', async ({
    request,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:3100';
    const res = await request.get(`${origin}/manifest.webmanifest`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('manifest+json');

    const manifest = (await res.json()) as {
      name: string;
      short_name: string;
      start_url: string;
      display: string;
      display_override?: string[];
      theme_color: string;
      background_color: string;
      prefer_related_applications?: boolean;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      shortcuts: Array<{ name: string; url: string; icons?: Array<{ src: string }> }>;
    };

    expect(manifest.name).toContain('COS');
    expect(manifest.short_name.length).toBeGreaterThan(0);
    expect(manifest.display).toBe('standalone');
    expect(manifest.display_override).toContain('standalone');
    expect(manifest.prefer_related_applications).toBe(false);
    expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(manifest.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(manifest.icons.some((i) => i.sizes === '192x192' && i.type === 'image/png')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
    expect(manifest.shortcuts.length).toBeGreaterThan(0);

    for (const icon of manifest.icons) {
      const iconRes = await request.get(`${origin}${icon.src}`);
      expect(iconRes.status()).toBe(200);
    }

    const swRes = await request.get(`${origin}/sw.js`);
    expect(swRes.status()).toBe(200);
    const swBody = await swRes.text();
    expect(swBody).toContain('/offline');
    expect(swBody).toContain('STATIC_CACHE');
  });

  test('renders dedicated bilingual /offline fallback route', async ({ page }) => {
    await page.goto('/offline');
    await expect(page.locator('button')).toBeVisible();
    await expect(page.locator('a[href="/search"]')).toBeVisible();
  });
});
