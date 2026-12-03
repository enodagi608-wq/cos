import { expect, test } from '@playwright/test';

test.describe('Public Search, Lebanon Map, Booking Confirmation & QR PNG Download', () => {
  test('renders /search cleanly with zero hydration or [object Event] runtime errors and supports Lebanon map view', async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 33.5631, longitude: 35.3689 });

    await page.route('**/api/public/search**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 2,
          nearest_area: { nameEn: 'Saida', nameAr: 'صيدا', distanceKm: 1.2 },
          data: [
            {
              type: 'clinic',
              id: 'clinic-saida-1',
              name: 'Saida Medical Center',
              clinic_slug: 'saida-medical',
              clinic_name: 'Saida Medical Center',
              governorate: 'south',
              area: 'Saida',
              city: 'Saida',
              address: 'Riad El Solh St',
              map_lat: 33.5606,
              map_lng: 35.3758,
              distance_km: 0.7,
            },
            {
              type: 'clinic',
              id: 'clinic-beirut-2',
              name: 'Hamra Heart Clinic',
              clinic_slug: 'hamra-heart',
              clinic_name: 'Hamra Heart Clinic',
              governorate: 'beirut',
              area: 'Hamra',
              city: 'Beirut',
              address: 'Bliss St',
              map_lat: 33.8975,
              map_lng: 35.4828,
              distance_km: 38.4,
            },
          ],
        }),
      });
    });

    await page.goto('/search');
    await page.locator('button[type="submit"]').click();

    await expect(page.locator('text=Saida Medical Center').first()).toBeVisible();
    await expect(page.locator('text=Hamra Heart Clinic').first()).toBeVisible();
    await expect(page.locator('text=0.7 km')).toBeVisible();

    // Verify footer renders stably and no Google Maps scripts are loaded
    await expect(page.locator('footer')).toContainText('COS. All rights reserved.');
    const googleMapsScripts = await page.locator('script[src*="maps.googleapis.com"]').count();
    expect(googleMapsScripts).toBe(0);

    // Switch to Lebanon map view
    await page.locator('button', { hasText: /Map|خريطة/i }).first().click();
    await expect(page.locator('svg').first()).toBeVisible();

    // Simulate a failed WebSocket/transport Event rejection; pre-hydration guard must suppress [object Event]
    await page.evaluate(() => {
      Promise.reject(new Event('error'));
    });
    await page.waitForTimeout(100);

    const hydrationIssues = [...pageErrors, ...consoleErrors].filter((txt) =>
      /hydration|\[object Event\]/i.test(txt),
    );
    expect(hydrationIssues).toHaveLength(0);
    expect(pageErrors).toHaveLength(0);
  });

  test('renders booking confirmation QR code and triggers PNG and ICS downloads', async ({ page }) => {
    await page.route('**/api/public/booking/confirm**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            id: 'appt-e2e-1',
            appointment_number: 'COS-2026-8841',
            status: 'confirmed',
            start_time: '2026-12-10T09:30:00.000Z',
            end_time: '2026-12-10T10:00:00.000Z',
            timezone: 'Asia/Beirut',
            source: 'web',
            doctor: { id: 'doc-1', name: 'Dr. Karim Khoury' },
            service: {
              id: 'svc-1',
              name: 'Cardiology Consultation',
              name_ar: 'استشارة قلبية',
              duration_minutes: 30,
              price: 60,
            },
            clinic: {
              id: 'clinic-1',
              slug: 'saida-medical',
              name: 'Saida Medical Center',
              address: 'Riad El Solh St',
              city: 'Saida',
              phone: '+9617720111',
              logo_url: null,
              timezone: 'Asia/Beirut',
            },
            patient_name: 'Nadia Haddad',
            patient_phone: '+9613123456',
          },
        }),
      });
    });

    await page.route('**/api/public/events', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });

    await page.goto('/booking/confirmed?token=test-confirm-token');
    await expect(page.locator('text=COS-2026-8841')).toBeVisible();
    await expect(page.locator('canvas')).toBeVisible();

    const qrBtn = page.locator('button', { hasText: /Download QR|تنزيل رمز QR|تحميل رمز QR/i });
    await expect(qrBtn).toBeVisible();
    const [qrDownload] = await Promise.all([page.waitForEvent('download'), qrBtn.click()]);
    expect(qrDownload.suggestedFilename()).toMatch(/COS-2026-8841.*\.png$/i);

    const icsBtn = page.locator('button', { hasText: /Calendar|التقويم/i });
    const [icsDownload] = await Promise.all([page.waitForEvent('download'), icsBtn.click()]);
    expect(icsDownload.suggestedFilename()).toBe('appointment-COS-2026-8841.ics');
  });
});
