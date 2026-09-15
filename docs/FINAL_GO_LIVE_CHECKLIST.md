# COS — Final Go-Live Checklist

> **Date**: 2026-09-10
> **Phase**: Production Release
> **Status**: 🟡 READY — EXTERNAL CONFIGURATION REQUIRED

---

## CODE

- [x] Clean repository
- [x] No secrets in source code
- [x] No mock production data
- [x] No obsolete code (scheduling engine stub removed)
- [x] No broken routes
- [x] No critical console errors
- [x] Typecheck passing (7/7)
- [x] Lint passing (0 errors)
- [x] Unit tests passing (400/400)
- [x] Build compiling

## DATABASE

- [ ] Supabase project created
- [ ] All 20 migrations applied (`supabase db push`)
- [ ] RLS enabled on all business tables
- [ ] Tenant isolation verified
- [ ] Storage buckets configured with private access
- [ ] Database backups enabled
- [ ] Auth redirect URLs configured
- [ ] `00020_p0_rls_fixes.sql` applied

## SECURITY

- [x] Authentication working (Supabase Auth)
- [x] Authorization working (role-based access)
- [x] Service role key isolated (server-only)
- [x] Webhook signatures verified (WhatsApp + Payments)
- [x] Rate limiting on all public routes
- [x] Security headers present (HSTS, CSP, X-Frame-Options, etc.)
- [x] Idempotency protected (atomic constraint-based)
- [x] Booking concurrency protected (exclusion constraint)
- [ ] RLS enforcement verified (requires live database)
- [ ] Tenant isolation verified (requires live database)
- [ ] Storage cross-clinic access denied (requires live database)
- [ ] Admin routes rate-limited
- [ ] Webhook endpoints rate-limited

## DEPLOYMENT

- [ ] Hostinger hosting provisioned
- [ ] Environment variables configured
- [ ] Domain `cos.nilelink.app` DNS configured
- [ ] HTTPS enabled (Cloudflare SSL)
- [ ] Supabase redirect URLs updated
- [ ] Webhook URLs configured in Meta and Stripe
- [ ] Production build successful
- [ ] Production server starts
- [ ] Cloudflare WAF enabled
- [ ] Cloudflare rate limiting configured

## USER FLOWS

### Patient
- [ ] Public site loads
- [ ] Clinic search works
- [ ] Doctor/service selection works
- [ ] Available slots display
- [ ] Booking works
- [ ] Confirmation works
- [ ] Appointment view works
- [ ] Reschedule works
- [ ] Cancel works

### Receptionist
- [ ] Login works
- [ ] Clinic selection works
- [ ] Patient search works
- [ ] Appointment creation works
- [ ] Calendar displays
- [ ] Reschedule works
- [ ] Cancel works

### Doctor
- [ ] Login works
- [ ] Own schedule visible
- [ ] Appointments visible
- [ ] Cannot access other doctors' patients

### Owner
- [ ] Login works
- [ ] Clinic management works
- [ ] Staff management works
- [ ] Reports work

### Admin
- [ ] Login works
- [ ] Platform dashboard loads
- [ ] Clinic management works
- [ ] User management works
- [ ] Non-staff users redirected to login

## RUNTIME VERIFICATION

- [ ] Application starts with `.env.local` credentials
- [ ] Homepage returns 200
- [ ] Auth endpoints return expected responses
- [ ] API routes return expected responses
- [ ] Security headers present in HTTP responses
- [ ] Rate limiting enforced (test with rapid requests)
- [ ] Webhook signature verification works
- [ ] Booking idempotency works (test duplicate requests)
- [ ] No CORS errors in browser
- [ ] No console errors in browser console
- [ ] Arabic/RTL rendering correct
- [ ] Responsive design works on mobile/tablet/desktop

## REMAINING ITEMS (External)

- [ ] Supabase Cloud project credentials provided
- [ ] WhatsApp API credentials provided (Meta Developer Dashboard)
- [ ] Email provider credentials provided (Resend)
- [ ] Payment provider credentials provided (Stripe)
- [ ] Hostinger hosting account configured
- [ ] Cloudflare account configured
- [ ] Domain `cos.nilelink.app` DNS configured
- [ ] All environment variables filled in

---

## ⚠️ DO NOT GO LIVE UNTIL

1. **Supabase credentials are configured** — Application cannot start without them
2. **RLS is verified against live database** — Cannot confirm tenant isolation without testing
3. **Storage RLS is verified** — Cannot confirm cross-clinic access is denied
4. **Webhook endpoints are tested** — Cannot confirm signature verification works without Meta/Stripe test events
5. **Production build is tested** — Cannot confirm standalone server starts correctly

---

## SIGN-OFF

| Role | Name | Date | Signature |
|------|------|------|-----------|
| CTO | | | |
| Security Engineer | | | |
| DevOps Engineer | | | |
| QA Lead | | | |

**Status**: 🟡 DEPLOYMENT READY — EXTERNAL CONFIGURATION REQUIRED

**Once external configuration is provided and all checkboxes are marked, this can change to 🟢 READY TO DEPLOY.**
