# Phase 4 — Communication & Patient Engagement: Completion Report

## Summary

Phase 4 delivers the communication layer for COS: a provider-agnostic messaging package, template management, automated appointment reminders, transactional notifications, patient live chat, WhatsApp inbound webhook, and per-clinic communication settings. 15 modules cover the full patient engagement lifecycle.

---

## Module Inventory

### Module 1: Provider Abstraction (`packages/communication`)
- **Files**: `src/types.ts`, `src/engine.ts`, `src/providers/{email/resend,sms/twilio,whatsapp/meta,console}.ts`
- `Channel` type: `email | sms | whatsapp | push`; `DispatchResult` with `attempts[]`
- Three real providers, all fetch-based (no SDKs):
  - **Resend email** — `POST https://api.resend.com/emails` (apiKey, from, replyTo)
  - **Twilio SMS** — `POST .../2010-04-01/Accounts/{sid}/Messages.json` (Basic auth via Buffer)
  - **Meta WhatsApp** — `POST https://graph.facebook.com/v21.0/{phoneNumberId}/messages`, `sendTemplate` (`templateName|lang`), `sendText`, webhook verification (`object === 'whatsapp_business_account'`)
- `ConsoleProvider` always available as last-resort fallback
- `sendViaChannel(channel, options, configs, chain)` — tries providers in order, records each attempt, returns final `DispatchResult`
- `renderTemplate(body, vars)`, `renderTemplateStrict(body, vars)` → `{ rendered, missing }`, `extractVariables(body)`, `createProvider()`, `isProviderConfigured()`

### Module 2: Schema & RLS (Migration 00017)
- **File**: `supabase/migrations/00017_communication_engagement.sql`
- RLS enabled + tenant policies on `notification_templates` (global `clinic_id IS NULL` OR clinic-owned OR super admin), `whatsapp_config`, `jobs`
- `jobs.clinic_id` added (tenant scoping of reminder jobs)
- `messages`: `sender_id` nullable + new `patient_sender_id` for inbound patient WhatsApp
- New `clinic_communication_settings` table: reminder_enabled (default true), reminder_lead_times `{1440,120}`, reminder_channels `{email,whatsapp}`, auto-send confirmation/cancellation/reschedule flags
- Unique index `(clinic_id, code) NULLS NOT DISTINCT` on templates; indexes on notifications/messages/jobs
- 10 seeded global templates (appointment_confirmation, appointment_reminder, appointment_cancelled, appointment_rescheduled, waitlist_available) across email/sms/whatsapp with Arabic-friendly variable sets

### Module 3: Validators
- **Files**: `lib/validators/template.ts`, `lib/validators/communication.ts`
- `templateSchema` (code `^[a-z0-9_]+$`, channel enum, body ≤ 10000), `templateUpdateSchema`, `whatsappConfigSchema`
- `sendNotificationSchema`, `reminderSettingsSchema` (lead times 5–10080 min, max 5; channels max 3), `scheduleRemindersSchema`, `createConversationSchema`, `sendMessageSchema`, `markMessagesReadSchema`, `jobRetrySchema`

### Module 4: Reminder Engine (pure logic)
- **File**: `lib/communication/reminders.ts`
- `computeReminderSchedule` — lead times converted from appointment start
- `buildReminderJob`, `dedupeReminders` (no duplicate pending jobs), `normalizeLeadTimes` (clamp 5–10080, default `[1440]`), `isReminderDue`

### Module 5: Dispatch Engine
- **File**: `lib/communication/engine.ts`
- `providerConfigsFromEnv` — reads `RESEND_API_KEY`, `RESEND_FROM`, `RESEND_REPLY_TO`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `META_WHATSAPP_ACCESS_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID`
- `dispatchAndRecord` — sends via chain, updates `notifications` row with status/provider/attempts
- `buildTemplateVariables` — timezone-aware dates via `Intl.DateTimeFormat`
- **File**: `lib/supabase/service.ts` — `getServiceClient()` (service-role client for job processing)

### Module 6: Template API
- **`GET/POST /api/communication/templates`** — list (own + global), create with duplicate-code check + audit
- **`GET/PUT/DELETE /api/communication/templates/[templateId]`** — system templates (`clinic_id IS NULL`) cannot be edited/deleted

### Module 7: Notifications API
- **`GET /api/communication/notifications`** — joined template + patient, filters: channel, status, date range
- **`POST /api/communication/notifications/send`** — patient lookup, template lookup, strict variable render (400 on missing), dispatch + record; 201 sent / 422 failed

### Module 8: Settings API
- **`GET/PUT /api/communication/settings`** — defaults returned when row absent: reminder_enabled true, lead `[1440, 120]`, channels `[email, whatsapp]`, confirmation/cancellation/reschedule true
- **`GET/PUT /api/communication/whatsapp`** — business config (phone_number_id, business_account_id, api_key, webhook_secret, is_active)

### Module 9: Reminder Jobs API
- **`POST /api/communication/reminders/schedule`** — validates appointment is pending/confirmed, computes schedule from clinic settings, dedupes against existing pending jobs, inserts, audits
- **`POST /api/communication/reminders/process`** — batch ≤ 50, picks due pending jobs, verifies appointment still active, renders + dispatches, updates job + notification; returns `{ processed, skipped, failed, details }`
- **`GET /api/communication/jobs`** — list with status filter
- **`POST /api/communication/jobs/[jobId]/retry`** — failed jobs only, respects `max_retries`

### Module 10: Patient Chat API
- **`GET/POST /api/communication/conversations`** — list with patient + last message; create dedupes an active conversation per patient
- **`GET/POST /api/communication/conversations/[conversationId]/messages`** — newest-first listing, client role resolved from `clinic_users` membership
- **`PUT /api/communication/conversations/[conversationId]/read`** — mark read

### Module 11: WhatsApp Webhook
- **File**: `api/communication/webhooks/whatsapp/route.ts`
- **GET** — `hub.challenge` handshake against `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- **POST** — status callbacks (match `provider_message_id` → delivered/read/failed) + inbound messages: clinic resolved via `whatsapp_config.phone_number_id`, patient matched by last-9-digits phone, active conversation upserted, message stored with `patient_sender_id`

### Module 12: Communication Hub
- **Route**: `/communication`
- 4 stat cards (sent, failed, pending jobs, conversations) + 4 section cards (templates, notifications, chat, reminder jobs)

### Module 13: Template UI
- **Routes**: `/communication/templates`, `/communication/templates/new`, `/communication/templates/[templateId]/edit`
- Shared **`components/communication/TemplateForm.tsx`**: channel toggle, live variable detection via `extractVariables`, live preview with sample data, Arabic sample values
- List page: channel filters, search, system badge, variable chips

### Module 14: Notifications & Chat UI
- **Route**: `/communication/notifications` — channel/status filter tabs, paginated table
- **Route**: `/communication/chat` — conversation list + thread, Enter-to-send, auto-scroll, read receipts, mark-read on open

### Module 15: Settings UI, i18n, RBAC
- **Route**: `/settings/communication` — reminder toggle, lead-time chips (1h/2h/12h/24h/48h/1w), channel chips, auto-send toggles, WhatsApp config form, webhook URL display
- Sidebar: `/communication` nav item (`nav.communication`, MessageSquareText icon)
- `communication.*` + `common.{all,active,inactive,saved,page,total,unknown}` keys in `en.json`/`ar.json`
- RBAC: `{ action: 'manage', resource: 'communication' }` added to owner, manager, receptionist

---

## Test Results

```
✓ 265 tests passed across 15 test files
  - scheduling/engine.test.ts        (90 tests)  [Phase 3]
  - validators/appointment.test.ts   (28 tests)  [Phase 3]
  - communication/providers.test.ts  (21 tests)  [NEW — fetch-mocked Resend/Twilio/Meta dispatch]
  - validators/communication.test.ts (16 tests)  [NEW]
  - patient / doctor / clinic        (14/14/13)  [Phase 3]
  - communication/reminders.test.ts  (13 tests)  [NEW — schedule math, dedupe, due detection]
  - validators/template.test.ts      (10 tests)  [NEW]
  - service / roles / errors / clinics(9/9/9/8)   [Phase 3]
  - upload/index.test.ts             (7 tests)   [Phase 3]
  - communication/engine.test.ts     (4 tests)   [NEW — timezone-aware variable building]
```

---

## Build Results

```
npm run typecheck — 6/6 successful, 0 errors
npm run lint      — 0 errors, 9 warnings (pre-existing style warnings only)
npm run build     — 3/3 apps successful (web, admin, marketing)
npm run test      — 265/265 passed
```

---

## Files Created/Modified

### Provider Package (7 files)
| File | Purpose |
|------|---------|
| `packages/communication/src/types.ts` | Channel, DispatchResult, ProviderConfig, console provider |
| `packages/communication/src/engine.ts` | createProvider, render, sendViaChannel, fallback chains |
| `packages/communication/src/providers/email/resend.ts` | Resend API implementation |
| `packages/communication/src/providers/sms/twilio.ts` | Twilio API implementation |
| `packages/communication/src/providers/whatsapp/meta.ts` | Meta Graph API implementation |
| `packages/communication/src/providers/console.ts` | Fallback console provider |
| `packages/communication/src/index.ts` | Public exports |

### Database (1 file)
| File | Purpose |
|------|---------|
| `supabase/migrations/00017_communication_engagement.sql` | RLS, settings table, jobs/messages schema, seed templates |

### API Routes (14 files)
| File | Endpoints |
|------|-----------|
| `api/communication/templates/route.ts` | GET, POST |
| `api/communication/templates/[templateId]/route.ts` | GET, PUT, DELETE |
| `api/communication/notifications/route.ts` | GET |
| `api/communication/notifications/send/route.ts` | POST |
| `api/communication/settings/route.ts` | GET, PUT |
| `api/communication/whatsapp/route.ts` | GET, PUT |
| `api/communication/reminders/schedule/route.ts` | POST |
| `api/communication/reminders/process/route.ts` | POST |
| `api/communication/jobs/route.ts` | GET |
| `api/communication/jobs/[jobId]/retry/route.ts` | POST |
| `api/communication/conversations/route.ts` | GET, POST |
| `api/communication/conversations/[conversationId]/messages/route.ts` | GET, POST |
| `api/communication/conversations/[conversationId]/read/route.ts` | PUT |
| `api/communication/webhooks/whatsapp/route.ts` | GET, POST |

### UI Pages (8 files)
| File | Route |
|------|-------|
| `(dashboard)/communication/page.tsx` | `/communication` hub |
| `(dashboard)/communication/templates/page.tsx` | template list |
| `(dashboard)/communication/templates/new/page.tsx` | create |
| `(dashboard)/communication/templates/[templateId]/edit/page.tsx` | edit |
| `(dashboard)/communication/notifications/page.tsx` | notifications log |
| `(dashboard)/communication/chat/page.tsx` | patient chat |
| `(dashboard)/settings/communication/page.tsx` | clinic communication settings |
| `components/communication/TemplateForm.tsx` | shared template editor |

### Library Files (6 files)
| File | Purpose |
|------|---------|
| `lib/communication/reminders.ts` | Reminder schedule math (pure) |
| `lib/communication/engine.ts` | Env config, dispatch-and-record, template variables |
| `lib/supabase/service.ts` | Service-role client |
| `lib/validators/template.ts` | Template/WhatsApp Zod schemas |
| `lib/validators/communication.ts` | Notification/reminder/chat/job schemas |
| `lib/permissions/roles.ts` | `manage:communication` for owner/manager/receptionist |

### Tests (5 files, +64 tests)
| File | Tests |
|------|-------|
| `lib/communication/__tests__/providers.test.ts` | 21 |
| `lib/communication/__tests__/reminders.test.ts` | 13 |
| `lib/communication/__tests__/engine.test.ts` | 4 |
| `lib/validators/__tests__/template.test.ts` | 10 |
| `lib/validators/__tests__/communication.test.ts` | 16 |

### Modified
| File | Change |
|------|--------|
| `components/layout/Sidebar.tsx` | Communication nav item |
| `messages/en.json`, `messages/ar.json` | `communication.*` keys |
| `lib/scheduling/__tests__/engine.test.ts` | Removed 3 unused variables (typecheck) |

---

## Verification Checklist

| Check | Status |
|-------|--------|
| No placeholder data | ✅ All real DB queries |
| No mock APIs | ✅ All use Supabase |
| No TypeScript errors | ✅ 0 errors |
| No ESLint errors | ✅ 0 errors (9 pre-existing warnings) |
| Providers real (fetch-based) | ✅ Resend / Twilio / Meta Graph |
| Fallback chain | ✅ Console fallback, per-attempt DispatchResult |
| Template system templates immutable | ✅ Server-enforced |
| Strict render | ✅ Missing variables → 400 |
| Reminder dedupe | ✅ No duplicate pending jobs |
| Reminder process idempotent | ✅ Skips inactive appointments, batch ≤ 50 |
| WhatsApp handshake | ✅ hub.challenge verification |
| Inbound WhatsApp → patient chat | ✅ Phone match + conversation upsert |
| Audit logging | ✅ Every mutation logged |
| RLS enforced | ✅ `requireClinicAccess()` + tenant policies |
| Settings defaults | ✅ Sensible defaults when unset |
| Arabic RTL | ✅ All pages + Arabic sample template values |
| Permission checks | ✅ RBAC on all actions |
| Loading/Empty/Error states | ✅ All pages |

---

## Environment Variables Required (staging/production)

```
RESEND_API_KEY, RESEND_FROM, RESEND_REPLY_TO
TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER
META_WHATSAPP_ACCESS_TOKEN, META_WHATSAPP_PHONE_NUMBER_ID, META_WHATSAPP_WEBHOOK_VERIFY_TOKEN
SUPABASE_SERVICE_ROLE_KEY
```

**Status: READY FOR PHASE 5**
