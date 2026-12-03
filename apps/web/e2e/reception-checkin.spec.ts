import { expect, test } from '@playwright/test';

test.describe('Reception Check-In Guardrails & Public Compliance Routes', () => {
  test('protects reception route and qr-checkin endpoint against unauthorized access', async ({
    page,
    request,
    baseURL,
  }) => {
    const origin = baseURL || 'http://127.0.0.1:3100';

    await page.goto('/reception');
    await expect(page).toHaveURL(/\/login/);

    const badOriginRes = await request.post(`${origin}/api/appointments/qr-checkin`, {
      headers: {
        origin: 'https://evil.example',
        'content-type': 'application/json',
      },
      data: { qr_payload: 'COS-2026-0001' },
    });
    expect([401, 403]).toContain(badOriginRes.status());

    const unauthRes = await request.post(`${origin}/api/appointments/qr-checkin`, {
      headers: {
        origin,
        'content-type': 'application/json',
      },
      data: { qr_payload: 'COS-2026-0001' },
    });
    expect(unauthRes.status()).toBe(401);
  });

  test('renders /privacy, /terms, and /patient/login cleanly without hydration or runtime errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    for (const route of ['/privacy', '/terms', '/patient/login']) {
      await page.goto(route);
      await expect(page.locator('main')).toBeVisible();
    }

    expect(pageErrors).toHaveLength(0);
  });

  test('authenticated reception QR check-in flow works when staff test credentials are supplied', async ({
    page,
  }) => {
    const email = process.env.E2E_STAFF_EMAIL;
    const password = process.env.E2E_STAFF_PASSWORD;
    const qrPayload = process.env.E2E_QR_PAYLOAD;
    test.skip(!email || !password || !qrPayload, 'Live staff E2E credentials not configured');

    await page.goto('/login');
    await page.locator('input[type="email"]').fill(email!);
    await page.locator('input[type="password"]').fill(password!);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/(dashboard|reception)/);

    await page.goto('/reception');
    await page.locator('button', { hasText: /Scan QR|مسح رمز QR/i }).click();
    await page.locator('#qr-manual-input').fill(qrPayload!);
    await page.locator('button[type="submit"]').last().click();
    await expect(page.locator('text=/Checked In|تم تسجيل الحضور/i')).toBeVisible();
  });
});
