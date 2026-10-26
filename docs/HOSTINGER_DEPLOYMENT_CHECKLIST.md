# COS – HOSTINGER DEPLOYMENT CHECKLIST

> **Historical checklist, superseded 2026-10-05.** Hostinger is not the authoritative deployment target, and this checklist does not approve release. Use [CLOUDFLARE_DEPLOYMENT_GUIDE.md](CLOUDFLARE_DEPLOYMENT_GUIDE.md); current status is **BLOCKED** in [engineering/production-remediation-status.md](engineering/production-remediation-status.md).

**Status**: ✅ READY FOR DEPLOYMENT  
**Target**: Hostinger + Supabase + Cloudflare  
**Estimated Time**: 2-3 hours  

---

## PHASE 1: PRE-DEPLOYMENT (Owner Responsibility)

### External Credentials
- [ ] **Supabase Production Project**
  - [ ] Project created at supabase.com
  - [ ] Database URL: `https://<project-id>.supabase.co`
  - [ ] Anon key: `eyJ...` (public key, safe to expose)
  - [ ] Service Role key: `eyJ...` (SECRET, never expose)
  - [ ] Backup configured (automatic)
  - [ ] Region selected (close to users)

- [ ] **Resend Email API**
  - [ ] Account created at resend.com
  - [ ] API key obtained: `re_...`
  - [ ] Sender domain verified
  - [ ] Email templates configured

- [ ] **Meta WhatsApp API** (if using WhatsApp)
  - [ ] Business Account created
  - [ ] Phone number registered
  - [ ] API token obtained
  - [ ] Webhook callback URL prepared: `https://cos.nilelink.app/api/communication/webhooks/whatsapp`
  - [ ] Verify token created: (any random string)
  - [ ] Webhook secret created: (random cryptographic string)

- [ ] **Stripe** (if enabling payments)
  - [ ] Account created at stripe.com
  - [ ] Live API keys obtained (not test keys)
  - [ ] Webhook endpoint configured
  - [ ] Webhook secret saved

- [ ] **Cloudflare**
  - [ ] Domain added to Cloudflare
  - [ ] Nameservers updated at registrar
  - [ ] DNS active (orange cloud icon)
  - [ ] SSL/TLS mode: Full (Strict)
  - [ ] HTTPS enforced (Always Use HTTPS: ON)

- [ ] **Hostinger Account**
  - [ ] Node.js 20+ environment available
  - [ ] SSH access enabled
  - [ ] Deployment directory ready: `/home/user/cos/`
  - [ ] Port 3000 forwarded/open
  - [ ] Process manager available (PM2, systemd, or built-in)

### Preparation
- [ ] Download this checklist
- [ ] Prepare all credentials in a secure location
- [ ] Create `.env.production` file locally (DO NOT COMMIT)
- [ ] Verify internet connection to Hostinger
- [ ] Ensure SSH key configured for Hostinger access

---

## PHASE 2: DATABASE SETUP

### Supabase Project Configuration
- [ ] Log into Supabase dashboard
- [ ] Ensure project is in "Production" mode (not Development)
- [ ] Verify database is accessible from your IP
- [ ] Create backup (optional, but recommended)

### Migrate Database Schema
- [ ] Clone COS repository locally or SSH into Hostinger
- [ ] Navigate to project root: `cd /path/to/cos`
- [ ] Install Supabase CLI: `npm install -g supabase`
- [ ] Link to production project:
  ```bash
  supabase link --project-ref <your-project-id>
  ```
- [ ] Apply all migrations:
  ```bash
  supabase db push
  ```
- [ ] Verify migrations applied:
  ```bash
  supabase db pull --dry-run  # Should show no changes
  ```
- [ ] Check database in Supabase dashboard
  - [ ] Tables created (clinics, doctors, appointments, etc.)
  - [ ] RLS policies active
  - [ ] Indexes created

---

## PHASE 3: ENVIRONMENT CONFIGURATION

### Create `.env` File on Hostinger

SSH into Hostinger and create `/home/user/cos/.env`:

```bash
ssh user@hostinger-host
cd /home/user/cos
cat > .env << 'EOF'
# ===== REQUIRED — Supabase =====
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ0...
SUPABASE_SERVICE_ROLE_KEY=eyJ0...

# ===== REQUIRED — Public URLs =====
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ0...
NEXT_PUBLIC_APP_URL=https://cos.nilelink.app
NEXT_PUBLIC_AUTH_REDIRECT_URL=https://cos.nilelink.app/auth/callback
NEXT_PUBLIC_SITE_NAME=COS

# ===== REQUIRED — Email (Resend) =====
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxx

# ===== REQUIRED — WhatsApp (Meta) =====
WHATSAPP_PROVIDER=meta
WHATSAPP_API_KEY=<meta-api-token>
WHATSAPP_PHONE_NUMBER_ID=<phone-number-id>
WHATSAPP_BUSINESS_ACCOUNT_ID=<business-account-id>
META_WHATSAPP_WEBHOOK_VERIFY_TOKEN=<your-verify-token>
META_WHATSAPP_WEBHOOK_SECRET=<your-webhook-secret>

# ===== OPTIONAL — Stripe =====
STRIPE_SECRET_KEY=sk_live_xxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxx

# ===== OPTIONAL — Cloudflare =====
CLOUDFLARE_API_TOKEN=<token>
CLOUDFLARE_ZONE_ID=<zone-id>

# ===== FEATURES =====
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_CHAT=true
EOF

chmod 644 .env  # Restrict permissions
```

**Verification:**
```bash
cat .env | grep -E "SUPABASE_URL|RESEND_API_KEY"  # Should show values (not keys)
```

---

## PHASE 4: BUILD & DEPLOY

### Clone/Pull Repository
```bash
cd /home/user/cos

# Option 1: First deployment (clone)
git clone <repository-url> .

# Option 2: Update existing (pull)
git pull origin main
```

### Install Dependencies
```bash
npm ci --omit=dev
# This takes 2-5 minutes
```

### Build for Production
```bash
npm run build
# This takes 5-10 minutes
# Expected output:
#   ✓ @cos/admin:build
#   ✓ @cos/marketing:build
#   ✓ @cos/web:build
```

### Verify Build Output
```bash
# Check that .next directories exist
ls apps/web/.next/standalone/server.js
ls apps/admin/.next/standalone/server.js
ls apps/marketing/.next/standalone/server.js

# All three should return: server.js found
```

### Create PM2 Configuration
```bash
cat > ecosystem.config.js << 'EOF'
module.exports = {
  apps: [
    {
      name: 'cos-web',
      script: './apps/web/.next/standalone/server.js',
      cwd: '/home/user/cos',
      env: {
        PORT: 3000,
        NODE_ENV: 'production',
      },
      error_file: './logs/web-error.log',
      out_file: './logs/web-out.log',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
    },
  ],
};
EOF
```

### Start Application with PM2
```bash
# Install PM2 (if not already installed)
npm install -g pm2

# Start the app
pm2 start ecosystem.config.js

# Verify it started
pm2 status  # Should show cos-web online

# View logs
pm2 logs cos-web  # Check for errors

# Set to auto-restart on reboot
pm2 startup
pm2 save
```

### Test Local Endpoint
```bash
# From another terminal on Hostinger
curl http://localhost:3000/  # Should return HTML (redirects or page content)
```

---

## PHASE 5: CLOUDFLARE DNS CONFIGURATION

### Update DNS Records at Cloudflare Dashboard

1. **Go to Cloudflare Dash** → Your Domain → DNS Records
2. **Add/Update A Record**:
   - Type: A
   - Name: @ (root domain)
   - IPv4 Address: (your Hostinger server IP)
   - Proxy: 🟠 Cloudflare (DNS only might work too)
   - TTL: Auto

3. **Verify DNS Resolution**
   ```bash
   nslookup cos.nilelink.app  # Should resolve to your Hostinger IP
   dig cos.nilelink.app  # More detailed view
   ```

4. **SSL/TLS Configuration**
   - Mode: Full (Strict)  [if certificate available]
   - Always Use HTTPS: ON
   - HSTS: ON (optional)

### Test HTTPS
```bash
# Wait 5 minutes for DNS to propagate, then:
curl -I https://cos.nilelink.app

# Should return HTTP/2 200 OK
# Check no "certificate error" warnings
```

---

## PHASE 6: APPLICATION TESTING

### Public Site Test
- [ ] Open browser: `https://cos.nilelink.app`
- [ ] Should show landing page or redirect to login
- [ ] HTTPS lock icon present
- [ ] No mixed content warnings (browser console)

### Search Clinics (Public API)
```bash
curl https://cos.nilelink.app/api/public/clinics
# Should return JSON with clinic list (may be empty initially)
```

### Authentication Flow
- [ ] Go to login page
- [ ] Create a test clinic account
- [ ] Receive email at registered email (verify Resend working)
- [ ] Login succeeds
- [ ] Redirected to dashboard

### Dashboard Smoke Test
- [ ] Can view appointments (empty list)
- [ ] Can access doctors section
- [ ] Can access patients section
- [ ] Can access services section
- [ ] No console errors (F12 → Console)

### Admin Panel Test
- [ ] Navigate to `admin.cos.nilelink.app` (if running on port 3001)
- [ ] Admin login available
- [ ] Can view system overview

### Webhook Test (Optional)
- [ ] Send test WhatsApp message to clinic number
- [ ] Message appears in inbox (verifies Meta webhook working)

---

## PHASE 7: MONITORING & HEALTH CHECKS

### PM2 Monitoring
```bash
# Real-time status
pm2 monit

# View logs
pm2 logs

# Restart if needed
pm2 restart cos-web
```

### Check Health Endpoint (if added)
```bash
curl https://cos.nilelink.app/api/health
# Should return: {"status":"ok"}
```

### Monitor Resource Usage
```bash
pm2 show cos-web  # Memory, CPU usage
top  # System-wide CPU/memory
df -h  # Disk space
```

### View Error Logs
```bash
tail -f logs/web-error.log
tail -f logs/web-out.log
```

---

## PHASE 8: PRODUCTION HARDENING

### Hostinger Security
- [ ] SSH key configured (no password login)
- [ ] Firewall configured (allow only necessary ports)
- [ ] Fail2ban enabled (if available)
- [ ] Regular backups configured

### Application Security
- [ ] HTTPS enforced (Cloudflare + application)
- [ ] Demo mode disabled: `NEXT_PUBLIC_ENABLE_DEMO_MODE=false`
- [ ] Sensitive logging disabled (check PM2 logs for secrets)
- [ ] .env file permissions: `chmod 644 .env` (read-only)

### Supabase Security
- [ ] RLS policies active on all tables
- [ ] No anonymous write access
- [ ] Backup retention configured
- [ ] API rate limiting enabled (if needed)

### Database Backups
- [ ] Supabase automated backups enabled
- [ ] Manual backup: `supabase db dump --file backup.sql`
- [ ] Test restore process (optional)

---

## PHASE 9: PRODUCTION GO-LIVE

### Pre-Launch Verification
- [ ] All tests passing
- [ ] No errors in logs
- [ ] Email sending working (test Resend)
- [ ] WhatsApp webhooks working (if configured)
- [ ] Database responding normally
- [ ] Cloudflare DNS active

### Launch Steps
- [ ] Announce to users
- [ ] Monitor logs during first day
- [ ] Have rollback plan ready (see Rollback section)
- [ ] Enable production feature flags (if any)

### Post-Launch Monitoring (First 24 Hours)
- [ ] Check PM2 logs every hour
- [ ] Verify no increase in error rate
- [ ] Test core flows (booking, admin access)
- [ ] Monitor server resource usage
- [ ] Check Cloudflare analytics

---

## ROLLBACK PROCEDURE

### If Deployment Fails

**Immediate Actions:**
```bash
# Stop the application
pm2 stop all

# Check logs for errors
pm2 logs cos-web

# Revert code to previous version
git revert HEAD
npm ci --omit=dev
npm run build

# Restart
pm2 restart all
```

**If Database Affected:**
```bash
# Restore from Supabase backup
# 1. Log into Supabase dashboard
# 2. Go to Backups
# 3. Restore from latest backup before deployment
```

**Notify Owner:**
- Document the error
- Provide error logs
- Request fix

---

## SUPPORT & TROUBLESHOOTING

| Issue | Cause | Solution |
|-------|-------|----------|
| Port 3000 in use | Another process running | `pm2 kill && pm2 start ecosystem.config.js` |
| Cannot connect to Supabase | Wrong credentials | Verify `SUPABASE_URL` and keys in `.env` |
| Emails not sending | Resend API key invalid | Check Resend dashboard + regenerate key |
| Webhook errors | Domain not updated | Verify webhook URLs in Meta/Stripe dashboards |
| HTTPS errors | Certificate issue | Check Cloudflare SSL/TLS settings |
| High memory usage | Memory leak | Restart app: `pm2 restart cos-web` |
| DNS not resolving | Propagation delay | Wait 10 minutes, try again |
| Static assets 404 | Build output missing | Verify `.next/standalone/` copied correctly |

---

## SIGN-OFF

### Deployment Completed By
- [ ] Owner Name: _________________
- [ ] Date: _________________
- [ ] Time: _________________

### Final Verification
- [ ] Site accessible over HTTPS: YES / NO
- [ ] Login working: YES / NO
- [ ] Database connected: YES / NO
- [ ] Emails sending: YES / NO
- [ ] No console errors: YES / NO
- [ ] Performance acceptable: YES / NO

### Status
- [ ] ✅ DEPLOYED AND VERIFIED
- [ ] ⚠️ DEPLOYED WITH ISSUES (describe):
- [ ] ❌ DEPLOYMENT FAILED (describe):

---

**For Support**: Refer to `HOSTINGER_DEPLOYMENT_PLAN.md` or contact your deployment team.

---

**Deployment Guide Complete ✅**

Your COS application is now running on Hostinger in production.

Monitor regularly and follow the "Post-Launch Monitoring" section for the first 24 hours.
