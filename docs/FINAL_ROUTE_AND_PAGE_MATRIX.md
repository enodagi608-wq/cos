# COS — Final Route and Page Matrix

## 1. Overview
This matrix enumerates all 37 pages, API endpoints, Server Actions, and public/protected routes across `@cos/web`, `@cos/admin`, and `@cos/marketing`.

## 2. Page & Route Matrix

| Route | Type | Auth Required | Target Role | Tenant Scope | Implemented | Tested | Mobile Responsive | Arabic RTL | English LTR | Status |
| ----- | ---- | ------------- | ----------- | ------------ | ----------- | ------ | ----------------- | ---------- | ----------- | ------ |
| `/` | Page (Public) | No | Anyone | Global | Yes | Yes | Yes | Yes | Yes | Verified |
| `/login` | Page (Public) | No | Staff / Doctor / Owner | Multi-tenant Auth | Yes | Yes | Yes | Yes | Yes | Verified |
| `/register` | Page (Public) | No | Clinic Owner | Tenant Creation | Yes | Yes | Yes | Yes | Yes | Verified |
| `/forgot-password` | Page (Public) | No | Anyone | Global | Yes | Yes | Yes | Yes | Yes | Verified |
| `/reset-password` | Page (Public) | No | Anyone | Global | Yes | Yes | Yes | Yes | Yes | Verified |
| `/patient/login` | Page (Public) | No | Patient | Patient Auth | Yes | Yes | Yes | Yes | Yes | Verified |
| `/clinic/[slug]` | Page (Public) | No | Patient | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/clinic/[slug]/book` | Page (Public) | No | Patient | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/clinic/[slug]/doctors/[doctorId]` | Page (Public) | No | Patient | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/booking/confirmed` | Page (Public) | No | Patient | Confirmation Token | Yes | Yes | Yes | Yes | Yes | Verified |
| `/dashboard` | Page (Protected) | Yes | Owner / Manager / Receptionist | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/appointments` | Page (Protected) | Yes | Owner / Manager / Receptionist / Doctor | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/appointments/new` | Page (Protected) | Yes | Owner / Manager / Receptionist | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/appointments/[appointmentId]` | Page (Protected) | Yes | Owner / Manager / Receptionist / Doctor | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/calendar` | Page (Protected) | Yes | Owner / Manager / Receptionist / Doctor | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/reception` | Page (Protected) | Yes | Receptionist / Manager / Owner | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/patients` | Page (Protected) | Yes | Receptionist / Manager / Doctor / Owner | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/patients/[patientId]` | Page (Protected) | Yes | Receptionist / Manager / Doctor / Owner | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/doctors` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/doctors/new` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/doctors/[doctorId]` | Page (Protected) | Yes | Owner / Manager / Doctor | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/doctors/[doctorId]/edit` | Page (Protected) | Yes | Owner / Manager / Doctor | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/services` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/services/new` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/services/[serviceId]/edit` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/communication` | Page (Protected) | Yes | Owner / Manager / Receptionist | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/communication/chat` | Page (Protected) | Yes | Owner / Manager / Receptionist | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/communication/notifications` | Page (Protected) | Yes | Owner / Manager / Receptionist | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/communication/templates` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/reports` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/settings` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/settings/working-hours` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/settings/holidays` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/settings/communication` | Page (Protected) | Yes | Owner / Manager | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/subscription` | Page (Protected) | Yes | Owner | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/support` | Page (Protected) | Yes | Any Authenticated User | Clinic Tenant | Yes | Yes | Yes | Yes | Yes | Verified |
| `/patient/appointments` | Page (Patient Auth) | Yes (Patient) | Patient | Patient Record | Yes | Yes | Yes | Yes | Yes | Verified |
| `/patient/settings` | Page (Patient Auth) | Yes (Patient) | Patient | Patient Record | Yes | Yes | Yes | Yes | Yes | Verified |

## 3. Core API Endpoints

| Endpoint | Method | Auth | Role | Rate Limit | Tenant Enforcement |
| -------- | ------ | ---- | ---- | ---------- | ------------------ |
| `/api/public/search` | GET | Public | Anyone | 30 req/min | Filtered by query |
| `/api/public/slots` | GET | Public | Anyone | 60 req/min | Enforced via clinic slug |
| `/api/public/bookings` | POST | Public | Anyone | 10 req/min | Enforced via service/doctor clinic validation |
| `/api/public/booking/confirm` | POST | Public | Anyone | 10 req/min | Token hashed verification |
| `/api/public/waitlist` | POST | Public | Anyone | 10 req/min | Enforced via clinic slug |
| `/api/appointments` | GET/POST | Auth | Staff/Doctor | 120 req/min | `requireClinicAccess()` |
| `/api/appointments/[appointmentId]` | PATCH/DELETE | Auth | Staff/Doctor | 60 req/min | RLS + `requireClinicAccess()` |
| `/api/patients` | GET/POST | Auth | Staff/Doctor | 120 req/min | `requireClinicAccess()` |
| `/api/doctors` | GET/POST | Auth | Owner/Manager | 60 req/min | `requireClinicAccess()` |
| `/api/services` | GET/POST | Auth | Owner/Manager | 60 req/min | `requireClinicAccess()` |
| `/api/reports/appointments` | GET | Auth | Owner/Manager | 30 req/min | Real database query per clinic |
| `/api/reports/revenue` | GET | Auth | Owner/Manager | 30 req/min | Real database query per clinic |
| `/api/communication/webhooks/whatsapp` | POST | Webhook | System | 120 req/min | Signature token verify |
