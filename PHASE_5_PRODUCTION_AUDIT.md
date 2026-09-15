# Phase 5 — Patient Experience Platform: Production Audit

**Audit date:** 2026-08-01
**Scope:** `apps/web` public surfaces + `supabase/migrations/00018_public_booking.sql` + waitlist/reviews/search/analytics + anti-abuse layer.
**Result: READY FOR PHASE 6** (with the migration-application gate below).

---

## 1. Correctness

| Area | Status | Notes |
|---|---|---|
| Booking slot integrity | ✅ | Engine re-verification + DB exclusion constraint + `23505 → SLOT_UNAVAILABLE` mapping; race double-booking closed at DB level |
| Idempotency | ✅ | `booking_idempotency (clinic_id, idempotency_key)` unique; replay returns original appointment; waitlist join idempotent by natural key |
| Reschedule | ✅ | Target slot re-verified with the same engine before update |
| Cancel window | ✅ | `clinics.cancellation_window_minutes` enforced server-side (default 120) |
| Confirmation | ✅ | Token-only lookup, 16+ char length gate, `status` surfaced; QR encodes the same verify URL |
| Waitlist notify | ✅ | Fires on both staff and patient cancellation; channel selection respects clinic channels + patient prefs; non-fatal |
| Reviews | ✅ | Eligibility trigger on DB; public read = approved only |
| Timezones | ✅ | All storage UTC; display in clinic timezone (`Intl`/date-fns) |
| i18n | ✅ | Every `public.*` key present in `en.json` + `ar.json`; dynamic keys (`status.*`, `tab.*`, `pref.*`, `type.*`) all defined |

## 2. Security

| Check | Status | Notes |
|---|---|---|
| RLS on business tables | ✅ | Tenant-scoped policies; public reads restricted to published/approved scope |
| Patient data isolation | ✅ | Portal reads/writes go through user-scoped client (`auth.uid()` → `patients.auth_uid`); no cross-tenant leak path found |
| Rate limiting | ✅ | Per-IP + per-route windows on all mutating + hot GET endpoints (10–120/min) |
| CSRF / origin | ✅ | `assertSameOrigin` on all state-changing POST/PUT routes |
| Honeypots | ✅ | `website`/`company` fields on booking + waitlist; empty-or-reject |
| Input validation | ✅ | Strict Zod on every public body; unknown fields rejected |
| PII minimization | ✅ | `booking_events` stores SHA-256 IP hashes only; no raw identifiers in analytics |
| Secrets | ✅ | Service client env-gated; no keys in client bundles; WhatsApp token encrypted at rest (Phase 4) |
| Auth | ✅ | Signup/login validated (email, password ≥ 8); `auth/me` guards portal routes |
| Edge case: missing Origin | ⚠️ | `assertSameOrigin` allows missing Origin (non-browser clients). Acceptable now; revisit if API abuse is observed — document in Phase 6 hardening |

## 3. Performance

| Metric | Status | Notes |
|---|---|---|
| Public pages | ✅ | ISR `revalidate = 60`; SEO metadata server-side |
| Slot endpoint | ⚠️ | In-memory filtering per request is fine at clinic scale; heavy clinics should move to `pg_cron` materialization in Phase 6 |
| Search | ⚠️ | ILIKE + in-memory containment; fine < ~50k rows, must move to pg_trgm/tsvector at scale (noted in migration comments) |
| QR | ✅ | Lazy-loaded client-side (`qrcode` chunk not in critical path) |
| Load test | 📋 | Script shipped; baselines to be recorded against staging in Phase 6 |

## 4. Availability & Operations

| Item | Status | Notes |
|---|---|---|
| Error handling | ✅ | Typed error mapping in every public route (`notFound`, `badRequest`, `internalError`); no raw stack leakage |
| Non-fatal side-effects | ✅ | Waitlist notify + funnel events wrapped in try/catch; booking never fails due to analytics |
| Rate-limit store | ⚠️ | In-memory Map — single instance only; Cloudflare rate limiting required before multi-instance scale-out |
| Observability | ⚠️ | No structured logging on public routes yet — add request-id + latency logs in Phase 6 |

## 5. Compliance (patient-facing)

| Requirement | Status | Notes |
|---|---|---|
| Consent capture | ✅ | `consent_for_contact` on booking + editable in portal |
| Preference management | ✅ | Email/SMS/WhatsApp toggles persisted and respected by waitlist + reminder dispatch |
| Data deletion | ✅ | `data_deletion_requests` flow + portal UI (30-day SLA copy) |
| Communication disclosure | ✅ | Privacy note on signup; templates Arabic/English variable-driven |

## 6. Phase 6 Gate (must run with real Supabase)

- [ ] Apply `00018_public_booking.sql` in CI/staging and verify all RLS policies with `authenticated`/`anon` roles
- [ ] Verify `enforce_review_eligibility` trigger rejects ineligible reviews
- [ ] Verify `generate_appointment_number` RPC under concurrent inserts (uniqueness)
- [ ] Verify exclusion constraint blocks double-booking under parallel requests
- [ ] Run `scripts/load-test.mjs` and record p99/error-rate baselines
- [ ] Cloudflare: edge rate limiting + bot management on `/api/public/*`

## Sign-off

Local gates: **build 3/3 ✅ · typecheck 6/6 ✅ · lint 0 errors ✅ · tests 333/333 ✅**

Phase 5 is complete and ready for Phase 6 pending the migration-application + integration gate above.
