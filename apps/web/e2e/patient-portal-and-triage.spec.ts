import { expect, test } from '@playwright/test';

test.describe('Patient Dashboard, Medical History, Nearby Clinics Map & AI Triage', () => {
  test('supports patient portal tabs including Nearby Clinics (Lebanon) and AI Triage recommendation flow', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 33.8938, longitude: 35.5018 });

    await page.route('**/api/public/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            patient: {
              id: 'patient-1',
              name: 'Layla Mansour',
              phone: '+9613555444',
              email: 'layla@example.lb',
            },
            location: {
              governorate: 'beirut',
              area: 'Hamra',
              city: 'Beirut',
              location_lat: 33.8975,
              location_lng: 35.4828,
            },
          },
        }),
      });
    });

    await page.route('**/api/public/patient/appointments**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [] }),
      });
    });

    await page.route('**/api/public/patient/medical-history', async (route) => {
      if (route.request().method() === 'PUT' || route.request().method() === 'PATCH') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              chronic_conditions: ['Asthma'],
              allergies: ['Penicillin'],
              updated_at: new Date().toISOString(),
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            summary: {
              blood_type: 'O+',
              allergies: ['Penicillin'],
              chronic_conditions: [],
              emergency_contact_name: null,
              emergency_contact_phone: null,
              insurance_provider: null,
              insurance_number: null,
              updated_at: '2026-12-01T10:00:00.000Z',
            },
            records: [],
            documents: [],
          },
        }),
      });
    });

    await page.route('**/api/public/search**', async (route) => {
      const url = route.request().url();
      if (url.includes('type=service')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            total: 1,
            data: [
              {
                type: 'service',
                id: 'svc-cardio-1',
                name: 'Cardiology Consultation',
                name_ar: 'استشارة قلبية',
                clinic_slug: 'beirut-care',
                clinic_name: 'Beirut Care Clinic',
                duration_minutes: 30,
              },
            ],
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 1,
          data: [
            {
              type: 'clinic',
              id: 'clinic-beirut-1',
              name: 'Beirut Care Clinic',
              clinic_slug: 'beirut-care',
              clinic_name: 'Beirut Care Clinic',
              governorate: 'beirut',
              area: 'Hamra',
              city: 'Beirut',
              map_lat: 33.8975,
              map_lng: 35.4828,
              distance_km: 1.8,
            },
          ],
        }),
      });
    });

    await page.route('**/api/public/patient/triage', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            urgency: 'priority',
            suggested_duration_minutes: 45,
            suggested_buffer_minutes: 10,
            red_flags: ['Shortness of breath on exertion'],
            rationale: 'Extended evaluation recommended due to exertional symptoms.',
            rationale_ar: 'يوصى بفحص مطول بسبب ضيق التنفس عند المجهود.',
            advisory_note: 'Advisory triage only; not a medical diagnosis.',
          },
        }),
      });
    });

    await page.goto('/patient/dashboard');
    await expect(page.locator('text=Layla Mansour')).toBeVisible();

    // Open Nearby Clinics map tab (Lebanon-locked)
    await page.locator('[role="tab"]', { hasText: /Nearby Clinics|العيادات القريبة/i }).click();
    await expect(page.locator('text=Beirut Care Clinic').first()).toBeVisible();

    // Open AI Triage tab & run assessment
    await page.locator('[role="tab"]', { hasText: /AI Triage|الفرز الذكي/i }).click();
    await page.locator('#patient-triage-symptoms').fill('Chest tightness and shortness of breath when walking uphill');
    await page.locator('button', { hasText: /Assess Urgency|تقييم الأولوية/i }).click();

    await expect(page.locator('text=45m')).toBeVisible();
    const proceedBookLink = page.locator('a[href*="/clinic/beirut-care/book"]');
    await expect(proceedBookLink).toBeVisible();
    await expect(proceedBookLink).toHaveAttribute('href', /suggested_duration=45/);
    await expect(proceedBookLink).toHaveAttribute('href', /urgency=priority/);
  });

  test('patient dashboard tabs and reschedule date picker satisfy >=44px touch targets on 375px mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    await page.route('**/api/public/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: { patient: { id: 'p-1', name: 'Rami Haddad', phone: '+9613111222', email: 'rami@example.lb' } },
        }),
      });
    });

    await page.route('**/api/public/patient/appointments**', async (route) => {
      const url = route.request().url();
      if (url.includes('scope=past')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id: 'appt-1',
              appointment_number: 'COS-2026-1010',
              status: 'confirmed',
              start_time: '2026-12-20T09:00:00.000Z',
              end_time: '2026-12-20T09:30:00.000Z',
              timezone: 'Asia/Beirut',
              doctors: { id: 'doc-1', name: 'Dr. Jad Nassar' },
              services: { id: 'svc-1', name: 'General Consultation', duration_minutes: 30, price: 40 },
              clinics: { id: 'cl-1', slug: 'beirut-care', name: 'Beirut Care Clinic', address: 'Hamra', city: 'Beirut', phone: null },
            },
          ],
        }),
      });
    });

    await page.route('**/api/public/patient/medical-history', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            summary: {
              blood_type: null,
              allergies: [],
              chronic_conditions: [],
              emergency_contact_name: null,
              emergency_contact_phone: null,
              insurance_provider: null,
              insurance_number: null,
              updated_at: null,
            },
            records: [],
            documents: [],
          },
        }),
      });
    });

    await page.route('**/api/public/search**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ total: 0, data: [] }) });
    });

    await page.goto('/patient/dashboard');
    await expect(page.locator('text=COS-2026-1010')).toBeVisible();

    const firstTabBox = await page.locator('[role="tab"]').first().boundingBox();
    expect(firstTabBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const reschedBtn = page.locator('button', { hasText: /Reschedule|إعادة جدولة/i }).first();
    const reschedBox = await reschedBtn.boundingBox();
    expect(reschedBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await reschedBtn.click();
    const dateRadioBox = await page.locator('[role="dialog"] [role="radio"]').first().boundingBox();
    expect(dateRadioBox?.height ?? 0).toBeGreaterThanOrEqual(68);
    expect(dateRadioBox?.width ?? 0).toBeGreaterThanOrEqual(64);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});

