# COS Supabase Edge Functions

This directory contains Supabase Edge Functions for asynchronous and external operations in COS:

## Functions

1. **`send-notification/`**
   - **Purpose**: Dispatches notifications across Email (Resend), SMS (Twilio), and WhatsApp (Meta Graph API).
   - **Security**: Requires Bearer authorization (service role or authenticated user), CORS restricted by `ALLOWED_ORIGIN`.
   - **Features**: Idempotency check, status tracking in `notifications` table, delivery audit logging.

2. **`process-job/`**
   - **Purpose**: Processes asynchronous background queues from the `jobs` table.
   - **Supported jobs**:
     - `appointment_reminder`: Verifies appointment status, creates notification.
     - `waitlist_notification`: Notifies waiting patients when matching slots open.
     - `send_notification`: Triggers notification delivery.
   - **Resilience**: Atomic claiming (`status = 'processing'`), exponential backoff retries, dead-letter recording on reaching `max_retries`.

## Note on Architecture
- **Stripe & Payment Webhooks**: Handled directly in `apps/web/src/app/api/webhooks/payments/route.ts` with raw-body HMAC verification and immutable billing event audit logs.
- **Scheduling Engine**: Handled inside `apps/web/src/lib/scheduling/` and `apps/web/src/app/api/appointments/slots/route.ts` with DB exclusion constraints for double-booking prevention.
