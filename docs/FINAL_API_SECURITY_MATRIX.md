# COS — Final API Security Matrix

## 1. Overview
This security matrix audits API route protection, rate limiting, RLS enforcement, input validation (Zod), and tenant isolation.

## 2. API Security Matrix

| API Group | Route Pattern | Auth Verification | Tenant Isolation | Zod Validation | Rate Limit | Protection Mechanism |
| --------- | ------------- | ----------------- | ---------------- | -------------- | ---------- | -------------------- |
| **Public Search** | `/api/public/search` | None | Public filter | Yes (`z.object`) | 30 req/min | Cloudflare Edge / KV State |
| **Public Slots** | `/api/public/slots` | None | Enforced via slug | Yes | 60 req/min | Cloudflare Edge / KV State |
| **Public Booking** | `/api/public/bookings` | None | Enforced via service/doctor | Yes | 10 req/min | Rate Limit + DB Exclusion Constraint |
| **Booking Confirm** | `/api/public/booking/confirm` | Token Hashed | Enforced via token | Yes | 10 req/min | Token Expiry & Non-enumerable hash |
| **Public Waitlist** | `/api/public/waitlist` | None | Enforced via slug | Yes | 10 req/min | Cloudflare Edge / KV State |
| **Appointments API** | `/api/appointments/*` | `requireAuth` | `requireClinicAccess` | Yes | 120 req/min | Supabase RLS + Session Cookie |
| **Patients API** | `/api/patients/*` | `requireAuth` | `requireClinicAccess` | Yes | 120 req/min | Supabase RLS + PII Redaction |
| **Doctors API** | `/api/doctors/*` | `requireAuth` | `requireClinicAccess` | Yes | 60 req/min | Supabase RLS + Role Check (`owner`/`manager`) |
| **Services API** | `/api/services/*` | `requireAuth` | `requireClinicAccess` | Yes | 60 req/min | Supabase RLS + Role Check |
| **Reports API** | `/api/reports/*` | `requireAuth` | `requireClinicAccess` | Yes | 30 req/min | Supabase RLS + SQL Aggregate Scope |
| **Upload API** | `/api/upload` | `requireAuth` | `requireClinicAccess` | Yes | 20 req/min | Supabase Storage RLS + Path Validation |
| **WhatsApp Webhook** | `/api/communication/webhooks/whatsapp` | Webhook Secret | Payload Verified | Yes | 120 req/min | SHA-256 HMAC Signature Verification |
| **Payment Webhook** | `/api/webhooks/payments` | Webhook Secret | Payload Verified | Yes | 60 req/min | Provider HMAC Signature Verification |

## 3. Security Hardening Checklist

- [x] No wildcard CORS (`ALLOWED_ORIGIN` env variable used).
- [x] PII redacted from API loggers and error responses.
- [x] All PostgreSQL functions set explicit `search_path = public`.
- [x] All Supabase storage buckets protected via RLS policies.
- [x] Cloudflare Worker compatibility flags set (`nodejs_compat`).
- [x] Zero hardcoded secrets in repository.
