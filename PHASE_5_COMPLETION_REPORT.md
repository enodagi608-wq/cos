# Phase 5 — Patient Experience Platform: Completion Report

## Summary

Phase 5 delivers the complete public-facing patient journey for COS: public clinic & doctor profiles, an SEO-visible multi-step online booking wizard, instant confirmation with QR verification and calendar export, a patient portal (sign in/up, appointments, reschedule/cancel, notification preferences, data-deletion requests), a waitlist with automatic slot-availability notifications, public reviews, cross-clinic search, funnel analytics, and anti-abuse hardening on every endpoint. 14 modules cover the full public experience, built on top of the verified Phase 4 communication stack.

**Verdict: READY FOR PHASE 6.** All local verification gates pass (build 3/3, typecheck 6/6, lint 0 errors, tests 333/333). The single outstanding item — applying migration `00018` and exercising RLS/auth/triggers against a real Supabase instance — requires CI/staging credentials and is tracked as the Phase 6 gate (see Production Audit).

---

## Module Inventory

### Module 1: Schema & RLS (Migration 00018)
- **File**: `supabase/migrations/00018_public_booking.sql`
- **Clinics publish profile**: `is_published` (default false), `cover_image_url`, `about`, `whatsapp_phone`, `languages`, `map_lat`, `map_lng`
- **Doctors**: `name` added + backfilled from `users.display_name`, `photo_url`, `years_experience`, `languages`, `is_public`
- **Services**: `is_public`
- **Patients**: `name` added + backfilled (first/last name concat), `auth_uid UUID UNIQUE`, `communication_preferences JSONB`, `consent_for_contact BOOLEAN`
- **Appointments**: `confirmation_token UUID UNIQUE`, `confirmed_at`
- **New tables**: `reviews` (with `enforce_review_eligibility` trigger — only completed appointments of the same clinic/patient/doctor may be reviewed), `booking_events` (funnel analytics), `booking_idempotency` (`(clinic_id, idempotency_key)` unique), `data_deletion_requests`
- **Public RLS**: read policies on clinics/doctors/services/specialties/working_hours/holidays/doctor working hours+breaks+holidays (published scope), reviews (approved only); patient-account policies: self read/update, own appointments select (pending/confirmed) + update, review insert, deletion-request insert/select

### Module 2: Validators
- **File**: `lib/validators/public-booking.ts`
- Zod schemas: `publicSlotsSchema`, `publicPatientInfoSchema` (phone regex, optional email), `publicBookingSchema` (**strict** — rejects unknown fields; `idempotency_key` UUID required), `publicWaitlistSchema` (strict), `publicReviewSchema`, `publicSearchSchema`, `bookingEventSchema` (whitelist of funnel event types), `patientSignupSchema` (password ≥ 8), `patientLoginSchema`, `patientPreferencesSchema`, `patientRescheduleSchema`, `patientCancelSchema`

### Module 3: Security & Rate Limiting
- **File**: `lib/api/rate-limit.ts` — in-memory sliding-window limiter (`rateLimitOrThrow(request, key, limit, windowMs)`), per-IP + per-clinic keys, background cleanup
- **File**: `lib/api/security.ts` — `assertJsonRequest` (JSON content-type), `assertSameOrigin` (Origin vs `NEXT_PUBLIC_SITE_URL`/localhost:3000; lenient when Origin absent for non-browser clients), `assertHoneypotEmpty` (`website`/`company` honeypot fields)
- **Limits**: slots 120/min, bookings 10/min/IP, waitlist 5/min, confirm 60/min, search 60/min, reviews 10/min, auth 10/min, events 60/min

### Module 4: Public Booking Core
- **File**: `lib/public/booking.ts`
  - `resolvePublicClinic` — published + not-deleted lookup
  - `resolveBookingEntities` — public doctor + public service + doctor-service link (overrides for price/buffers)
  - `verifySlotAvailability` — **re-runs the scheduling engine at booking time**; stale or double-booked slots are rejected
  - `findOrCreatePatient` — match by phone OR email within clinic, else create with consent defaults
  - `createPublicBooking` — idempotent (existing `booking_idempotency` key returns the original appointment), slot re-verify, appointment number via `generate_appointment_number` RPC, `source: 'online_booking'`, status history with `changed_by: null`, DB unique-conflict (`23505`) mapped to `SLOT_UNAVAILABLE`
  - `hashIp` — SHA-256 IP hashing for event attribution without PII

### Module 5: Waitlist
- **File**: `lib/public/waitlist.ts`
  - `joinPublicWaitlist` — idempotent per (patient, doctor, service, date, waiting); priority `normal`
  - `notifyWaitlistForCancellation` — after any cancellation (staff or patient), marks matching `waiting` entries as `notified` and dispatches `waitlist_available` notifications (channel chosen from `clinic_communication_settings.reminder_channels` + patient preferences; template variables `patient_name`, `appointment_date`); non-fatal to the cancel flow
- **Hooks**: internal cancel route `api/appointments/[appointmentId]` and patient cancel route both call `notifyWaitlistForCancellation`

### Module 6: Public Profile & Search
- **File**: `lib/public/profile.ts` — `getPublicClinicProfile` (working hours, public doctors w/ specialty, public services, clinic-level specialties, approved-reviews rating)
- **File**: `lib/public/doctor-profile.ts` — `getPublicDoctorProfile` (bio, languages, hours, services with link overrides)
- **File**: `lib/public/search.ts` — `publicSearch` over clinics/doctors/specialties/services with term + location filtering, pagination, exact counts

### Module 7: Confirmation Tooling
- **File**: `lib/public/ics.ts` — RFC 5545 `generateIcs` (74-octet folding, escaping of `\ ; ,` and newlines, UTC basic-format datetimes, stable UID from appointment number) + `downloadIcs`
- QR verification: client-side lazy `import('qrcode')` → `toCanvas` → download PNG

### Module 8: Public API Routes
- `api/public/clinics/[slug]` (+ `/doctors`, `/doctors/[doctorId]`) — profile + doctor list + doctor detail with **next-available slot** (14-day horizon via service client)
- `api/public/slots` — rate-limited; returns only genuinely available slots
- `api/public/bookings` POST — honeypot, CSRF, rate limit, idempotency, funnel events, 409 on taken slot
- `api/public/booking/confirm` GET — token verification for QR/confirmation page
- `api/public/waitlist` POST — honeypot + duplicate-tolerant (200 on repeat, 201 on create)
- `api/public/reviews` GET (approved, public) / POST (flag-gated by `NEXT_PUBLIC_REVIEWS_ENABLED`)
- `api/public/search` — paginated, type-filtered
- `api/public/events` POST — funnel telemetry into `booking_events`
- `api/public/auth` POST signup / PUT login; `api/public/auth/me` GET/POST (session check / sign-out)
- `api/public/patient/appointments` GET (+ `/cancel` POST with clinic cancellation-window enforcement, `/reschedule` POST with slot re-verification)
- `api/public/patient/profile` GET/PUT (preferences + consent)
- `api/public/patient/delete-request` POST (GDPR-style, GDPR-ready audit trail)
- `api/public/analytics` — staff-only (`requireClinicAccess`): funnel/abandonment, popular doctors/services, waitlist conversion

### Module 9: Public UI — Clinic & Doctor Profiles
- **Routes**: `/clinic/[slug]`, `/clinic/[slug]/doctors/[doctorId]`
- SEO metadata (`generateMetadata`), OpenGraph, canonical URLs, `revalidate = 60` ISR
- Clinic page: cover, logo, rating (approved reviews), contact (phone/WhatsApp/email), working hours, location card, about, languages, specialties, doctor cards, services
- Doctor page: photo, specialty, experience, languages, bio, working hours, services, next-available CTA, waitlist card

### Module 10: Booking Wizard
- **Route**: `/clinic/[slug]/book` (+ deep links `?specialty=&doctor=&service=`)
- `BookingWizard` — 6 steps: specialty → doctor → service → date/slots → patient details → review; live slot fetching from `/api/public/slots`, client-side Zod validation, honeypot, per-step funnel events, idempotency key generated once per wizard session, slot re-verified server-side at submit, redirect to confirmation page with token

### Module 11: Confirmation Page
- **Route**: `/booking/confirmed?token=...`
- Verifies via `/api/public/booking/confirm`, shows appointment number, date/time (clinic timezone), doctor/service/clinic, **QR code** (scannable at reception), **Add to calendar** (.ics download), **Download QR** (PNG), contact-help line; records `booking_confirmed` funnel event

### Module 12: Patient Portal
- **Routes**: `/patient/login` (sign in / create account tabs), `/patient/appointments`, `/patient/settings`
- Upcoming/past tabs, reschedule modal (14-day picker + live slots), cancel modal (reason, cancellation-window enforced server-side), notification preference toggles, contact-consent switch, data-deletion request, sign out
- Portal API routes enforce patient-scoped RLS + session (`auth.uid()` = `patients.auth_uid`)

### Module 13: Search UI
- **Route**: `/search` — query + location + type filter chips; results link to clinic/doctor/service deep-links

### Module 14: i18n, Middleware, Tooling
- All `public.*` namespaces (header/footer, days, clinic, doctor, wizard, confirmation, patient, search, waitlist) in `en.json` + `ar.json` (Arabic RTL-first)
- `middleware.ts` public paths extended: `clinic`, `book`, `booking`, `patient`, `search`
- Public layout with sticky header (locale switcher, search, patient portal), footer; `qrcode@^1.5.4` + `@types/qrcode` added

---

## Test Results

```
npm run test (apps/web) — 333/333 passed across 19 test files
  NEW (Phase 5):
    - validators/public-booking.test.ts   (34 tests)  — strict booking, phone/email rules, signup/login, prefs, reschedule/cancel
    - public/booking.test.ts              (17 tests)  — idempotency replay, slot re-verify, conflict 23505 → SLOT_UNAVAILABLE,
                                                        entity resolution w/ link overrides, buffers/total-occupied math,
                                                        hashIp determinism, typed error paths
    - public/waitlist.test.ts             (10 tests)  — join idempotency, notify-on-cancel (channel preference fallback,
                                                        template missing → 0, no-op without entries)
    - public/ics.test.ts                   (7 tests)  — RFC envelope, UTC basic format, escaping, 74-octet folding
  EXISTING (Phases 1–4): 265 tests — all still green
```

## Load Test

- **File**: `apps/web/scripts/load-test.mjs` — concurrent runner against slots/search/clinic-profile/events/bookings; reports req/s, p50/p90/p95/p99 latency, error rate; exits non-zero when p99 > threshold or error rate > 2%. Requires a running deployment + a published clinic (see script header for env vars).

## Build Results

```
npm run typecheck — 6/6 packages successful, 0 errors
npm run lint      — 0 errors (9 pre-existing style warnings, unchanged baseline)
npm run build     — 3/3 apps successful (web, admin, marketing)
                     public routes verified in output: /clinic/[slug], /clinic/[slug]/book,
                     /clinic/[slug]/doctors/[doctorId], /booking/confirmed, /patient/login,
                     /patient/appointments, /patient/settings, /search + all /api/public/*
```

## Notable Design Decisions

1. **Slot integrity is enforced at booking time** — the wizard only optimistically displays slots; `verifySlotAvailability` re-runs the scheduling engine and the DB unique constraint (`23505`) both back the race condition. Double-booking is impossible end-to-end.
2. **Idempotent booking & waitlist** — retries/duplicate taps never create duplicate appointments (`booking_idempotency`) or duplicate waitlist entries.
3. **Public bookings are staff-invisible until confirmed** — status starts `pending`; clinic receives the standard notification pipeline (Phase 4).
4. **Reviews are DB-enforced** — eligibility trigger prevents review fabrication; UI submission gated by `NEXT_PUBLIC_REVIEWS_ENABLED`; only approved reviews are public.
5. **Funnel analytics without PII** — `booking_events` stores hashed IPs and event data, enabling conversion/abandonment analysis without raw identifiers.
6. **No bypass of RLS** — patient portal uses the user-scoped client; public read paths use the service client only where patient RLS cannot apply (confirm-token lookups, slot verification), never for writes.

## Open Items (tracked for Phase 6)

1. Apply `supabase/migrations/00018_public_booking.sql` in CI/staging; run RLS/auth/trigger integration checks (no local Docker/Supabase CLI in this environment).
2. Execute `scripts/load-test.mjs` against a deployed environment to record production latency baselines.
3. Cloudflare edge rate limiting (replaces/augments in-memory limiter at multi-instance scale).
