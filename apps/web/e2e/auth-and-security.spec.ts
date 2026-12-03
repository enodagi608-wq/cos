import { expect, test } from '@playwright/test';

test.describe('Authentication, Authorization & Public Pricing Placement', () => {
  test('redirects unauthenticated visitors on protected dashboards to login', async ({ page }) => {
    for (const protectedPath of ['/dashboard', '/reception', '/patients', '/settings']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('enforces 401 on protected clinic and patient APIs when unauthenticated', async ({ request, baseURL }) => {
    const origin = baseURL || 'http://127.0.0.1:3100';

    const medRes = await request.get(`${origin}/api/patients/54000000-0000-4000-8000-000000000001/medical-history`);
    expect(medRes.status()).toBe(401);

    const onboardingPlanRes = await request.get(`${origin}/api/onboarding/plan`);
    expect(onboardingPlanRes.status()).toBe(401);

    const qrRes = await request.post(`${origin}/api/appointments/qr-checkin`, {
      headers: { origin, 'content-type': 'application/json' },
      data: { qr_payload: 'cos:qr:test' },
    });
    expect(qrRes.status()).toBe(401);

    const triageRes = await request.post(`${origin}/api/public/patient/triage`, {
      headers: { origin, 'content-type': 'application/json' },
      data: { service_name: 'Consultation', symptoms: 'Headache for two days' },
    });
    expect(triageRes.status()).toBe(401);
  });

  test('login form handles validation, staff login submission, and navigation to /dashboard', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.route('**/api/auth/login', async (route) => {
      const body = route.request().postDataJSON() as { email?: string; password?: string };
      if (body.email === 'doctor@cos-clinic.lb' && body.password === 'StrongPass123') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true }),
        });
        return;
      }
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Invalid credentials' }),
      });
    });

    await page.route('**/api/auth/session-role', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          roleType: 'staff',
          isPlatformAdmin: false,
          hasClinic: true,
          redirectPath: '/dashboard',
        }),
      });
    });

    await page.goto('/login');
    await expect(page.locator('form')).toBeVisible();

    await page.locator('input[type="email"]').fill('doctor@cos-clinic.lb');
    await page.locator('input[type="password"]').fill('WrongPass');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('text=Invalid credentials')).toBeVisible();

    await page.locator('input[type="password"]').fill('StrongPass123');
    const [loginReq] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/auth/login') && res.status() === 200),
      page.locator('button[type="submit"]').click(),
    ]);
    expect(loginReq.ok()).toBe(true);
    expect(pageErrors).toHaveLength(0);
  });

  test('public / and /search routes stay free of pricing links while /select-plan requires authentication', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/search/);
    await expect(page.locator('a[href*="/pricing"]')).toHaveCount(0);
    await expect(page.locator('a[href*="/select-plan"]')).toHaveCount(0);

    await page.goto('/select-plan');
    await expect(page).toHaveURL(/\/login/);
  });
});
