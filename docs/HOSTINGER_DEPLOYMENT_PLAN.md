# COS – HOSTINGER DEPLOYMENT PLAN

> **Active Production Deployment Target.** COS runs as Next.js 15 `standalone` Node.js applications managed by PM2 (`/ecosystem.config.js`), backed by Supabase Cloud (PostgreSQL + Auth + Storage + Realtime) and optional Cloudflare DNS/SSL.

**Target**: Hostinger Node.js / VPS Hosting (`ecosystem.config.js` + `npm run prepare:hostinger`)  
**Primary Domain**: cos.nilelink.app  
**Health Endpoints**: `/api/health` on ports `3000` (web), `3001` (admin), `3002` (marketing)

---

## 1. HOSTINGER ENVIRONMENT REQUIREMENTS

### Node.js Runtime
- **Required Version**: >= 20.0.0
- **Recommended**: Node 24.x (latest LTS-compatible)
- **Package Manager**: npm 10.0.0+ (or yarn if preferred)

### Application Structure
The application uses Next.js 15 with the `standalone` output mode, which creates a production server that requires only the built `.next` directory and `node_modules`.

### Deployment Strategy
**Recommended**: Multi-app approach with a reverse proxy (Cloudflare)

| App | Port | Domain | Purpose |
|-----|------|--------|---------|
| **web** | 3000 | cos.nilelink.app | Main clinic app (patients + staff) |
| **admin** | 3001 | admin.cos.nilelink.app | SaaS admin panel |
| **marketing** | 3002 | marketing.cos.nilelink.app | Public marketing site |

Alternatively, if a single port is required:
- Serve only `web` app on port 3000 (primary requirement)
- Access admin via subdomain or skip for initial launch

---

## 2. HOSTINGER SETUP CHECKLIST

### Environment Configuration
- [ ] Node.js 20+ installed and selected in Hostinger panel
- [ ] npm/yarn available in deployment environment
- [ ] SSH access enabled for deployment
- [ ] Deployment directory created (e.g., `/home/user/cos/`)
- [ ] Process manager configured (PM2 or similar)

### Port Configuration
- [ ] Port 3000 open/forwarded for web app
- [ ] Port 3001 open/forwarded for admin (if multi-app)
- [ ] Port 3002 open/forwarded for marketing (if multi-app)
- [ ] Firewall rules allow Node.js process
- [ ] Reverse proxy configured (Apache/Nginx/Cloudflare)

### Environment Variables
- [ ] `.env` file created in deployment directory with all required variables
- [ ] Never commit `.env` to git
- [ ] File permissions secure (644 or restricted)

---

## 3. BUILD & DEPLOYMENT COMMANDS

### Pre-Deployment (Local or CI/CD)

#### 1. Install Dependencies
```bash
npm install
# Or use npm ci for reproducible installs
npm ci --omit=dev
```

#### 2. Production Build
```bash
npm run build
```

Expected output:
```
> cos@0.1.0 build
> turbo build

✓ @cos/admin:build
✓ @cos/marketing:build
✓ @cos/web:build
```

#### 3. Verify Build Output
```bash
ls apps/web/.next/standalone/
ls apps/admin/.next/standalone/
ls apps/marketing/.next/standalone/
```

Expected files in each app's `.next/standalone/`:
- `server.js` (production server)
- `.next/` (compiled Next.js output)
- `package.json`

### Deployment to Hostinger

#### Option 1: Using Git (Recommended)
```bash
# On Hostinger server
cd /home/user/cos

# Clone or pull latest
git clone <repo-url> .
# or: git pull origin main

# Install dependencies (production only)
npm ci --omit=dev

# Build the application
npm run build

# Create environment file
cat > .env.production << 'EOF'
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=<key>
SUPABASE_SERVICE_ROLE_KEY=<key>
...
EOF

# Start the application (see "Running the Application" below)
```

#### Option 2: Using Manual Upload
1. Build locally: `npm run build`
2. Upload `/apps/web/.next/standalone/` to Hostinger
3. Upload `node_modules/` (or reinstall on server)
4. Upload `.env` file (never version-controlled)
5. Start the server using the start commands below

---

## 4. RUNNING THE APPLICATION

### Single App (Web Only)

#### Using Node directly:
```bash
cd /home/user/cos/apps/web/.next/standalone
PORT=3000 node server.js
```

#### Using PM2 (Recommended):
```bash
# Install PM2 globally (once)
npm install -g pm2

# Create ecosystem.config.js in project root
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
    },
  ],
};
EOF

# Start the application
pm2 start ecosystem.config.js

# Restart on server reboot
pm2 startup
pm2 save
```

### Multiple Apps (Web + Admin + Marketing)

#### ecosystem.config.js
```javascript
module.exports = {
  apps: [
    {
      name: 'cos-web',
      script: './apps/web/.next/standalone/server.js',
      cwd: '/home/user/cos',
      env: {
        PORT: 3000,
        NODE_ENV: 'production',
        NEXT_PUBLIC_APP_URL: 'https://cos.nilelink.app',
      },
      error_file: './logs/web-error.log',
      out_file: './logs/web-out.log',
    },
    {
      name: 'cos-admin',
      script: './apps/admin/.next/standalone/server.js',
      cwd: '/home/user/cos',
      env: {
        PORT: 3001,
        NODE_ENV: 'production',
        NEXT_PUBLIC_APP_URL: 'https://admin.cos.nilelink.app',
      },
      error_file: './logs/admin-error.log',
      out_file: './logs/admin-out.log',
    },
    {
      name: 'cos-marketing',
      script: './apps/marketing/.next/standalone/server.js',
      cwd: '/home/user/cos',
      env: {
        PORT: 3002,
        NODE_ENV: 'production',
        NEXT_PUBLIC_APP_URL: 'https://marketing.cos.nilelink.app',
      },
      error_file: './logs/marketing-error.log',
      out_file: './logs/marketing-out.log',
    },
  ],
};
```

Then:
```bash
pm2 start ecosystem.config.js

# Monitor
pm2 status
pm2 logs cos-web
pm2 logs cos-admin
pm2 logs cos-marketing

# Restart
pm2 restart all

# Stop
pm2 stop all
```

---

## 5. CLOUDFLARE CONFIGURATION

### DNS Records Required

#### For Single App (Web Only)
```
Type    Name    Content         Proxy   TTL
A       @       <Hostinger-IP>  🟠 DNS  Auto
```

#### For Multiple Apps
```
Type    Name        Content           Proxy   TTL
A       @           <Hostinger-IP>    🟠 DNS  Auto
CNAME   admin       cos.nilelink.app  🟠 DNS  Auto
CNAME   marketing   cos.nilelink.app  🟠 DNS  Auto
```

### Cloudflare Security Settings
- [x] SSL/TLS Mode: Full (Strict) – requires valid certificate
- [x] Always Use HTTPS: ON
- [x] Security Level: Medium (or High if needed)
- [x] DDoS Protection: Managed by Cloudflare
- [x] WAF: Enable if traffic filtering needed

### Reverse Proxy Rules (Cloudflare Workers or traditional proxy)

**Option 1: Cloudflare Workers (recommended)**
```javascript
// Handle routing for multiple apps
export default {
  fetch: async (request) => {
    const url = new URL(request.url);
    
    let targetPort = 3000; // default: web app
    
    if (url.hostname.startsWith('admin.')) {
      targetPort = 3001;
    } else if (url.hostname.startsWith('marketing.')) {
      targetPort = 3002;
    }
    
    const target = `http://localhost:${targetPort}${url.pathname}${url.search}`;
    return fetch(target, request);
  },
};
```

**Option 2: Reverse Proxy Configuration (if using Nginx/Apache)**

Nginx example:
```nginx
upstream web_backend {
    server 127.0.0.1:3000;
}

upstream admin_backend {
    server 127.0.0.1:3001;
}

upstream marketing_backend {
    server 127.0.0.1:3002;
}

server {
    listen 80;
    server_name cos.nilelink.app;
    
    location / {
        proxy_pass http://web_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name admin.cos.nilelink.app;
    
    location / {
        proxy_pass http://admin_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 6. ENVIRONMENT VARIABLES (.env)

### Create `.env.production` on Hostinger

```env
# REQUIRED — Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=<your-anon-public-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-secret-key>

# REQUIRED — Public URLs
NEXT_PUBLIC_APP_URL=https://cos.nilelink.app
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-public-key>
NEXT_PUBLIC_AUTH_REDIRECT_URL=https://cos.nilelink.app/auth/callback
NEXT_PUBLIC_SITE_NAME=COS

# Communication — Resend
RESEND_API_KEY=re_<your-resend-api-key>

# Communication — WhatsApp (Meta)
WHATSAPP_PROVIDER=meta
WHATSAPP_API_KEY=<meta-graph-api-token>
WHATSAPP_PHONE_NUMBER_ID=<your-phone-number-id>
WHATSAPP_BUSINESS_ACCOUNT_ID=<your-business-account-id>
META_WHATSAPP_WEBHOOK_VERIFY_TOKEN=<your-webhook-verify-token>
META_WHATSAPP_WEBHOOK_SECRET=<your-webhook-secret>

# Payments (if enabled)
STRIPE_SECRET_KEY=sk_live_<your-stripe-secret-key>
STRIPE_WEBHOOK_SECRET=whsec_<your-stripe-webhook-secret>
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_<your-stripe-publishable-key>

# Features
NEXT_PUBLIC_ENABLE_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_CHAT=true

# Optional — Cloudflare
CLOUDFLARE_API_TOKEN=<your-cloudflare-token>
CLOUDFLARE_ZONE_ID=<your-zone-id>
```

**IMPORTANT**: Never commit `.env` to git. Hostinger should provide a secure way to set environment variables (usually via hosting panel or SSH).

---

## 7. PRODUCTION BUILD VERIFICATION

### Before Deploying

Run locally to ensure production build works:

```bash
# Clean build
rm -rf apps/*/. next node_modules
npm ci --omit=dev
npm run build

# Test start (each app)
PORT=3000 node apps/web/.next/standalone/server.js
# In another terminal:
curl http://localhost:3000/  # Should return HTML

# If multi-app:
PORT=3001 node apps/admin/.next/standalone/server.js
curl http://localhost:3001/  # Should return HTML

PORT=3002 node apps/marketing/.next/standalone/server.js
curl http://localhost:3002/  # Should return HTML
```

### Expected Responses
- **Web App** (`:3000/`): Redirects to `/en` (i18n) or login page
- **Admin** (`:3001/`): Login page or redirects to `/login`
- **Marketing** (`:3002/`): Home page with marketing content
- **Public Routes** (`/api/public/*`): Valid JSON responses
- **Protected Routes** (`/api/appointments/*`): 401 Unauthorized (no auth)

---

## 8. MONITORING & LOGGING

### PM2 Monitoring
```bash
pm2 logs              # View all logs
pm2 logs cos-web      # View specific app logs
pm2 monit             # Real-time monitoring
pm2 status            # Status summary
```

### Application Logs
- **Web**: `/logs/web-out.log`, `/logs/web-error.log`
- **Admin**: `/logs/admin-out.log`, `/logs/admin-error.log`
- **Marketing**: `/logs/marketing-out.log`, `/logs/marketing-error.log`

### Healthcheck Endpoint (Optional)
Add to `apps/web/src/app/api/health/route.ts`:
```typescript
export async function GET() {
  return Response.json({ status: 'ok' });
}
```

Then monitor with:
```bash
watch 'curl -s https://cos.nilelink.app/api/health | jq'
```

---

## 9. DATABASE MIGRATIONS

### Apply Migrations to Production Supabase

```bash
# Ensure CLI is installed
npm install -g supabase

# Link to production project
supabase link --project-ref <your-project-id>

# Apply migrations
supabase db push

# Verify
supabase db pull  # Should show no pending changes
```

---

## 10. ROLLBACK PROCEDURE

### If Deployment Fails

1. **Stop Current Deployment**
   ```bash
   pm2 stop all
   ```

2. **Revert Code**
   ```bash
   git revert HEAD  # Or git checkout <previous-commit>
   npm ci --omit=dev
   npm run build
   ```

3. **Restart**
   ```bash
   pm2 restart all
   ```

4. **Database Rollback** (if migrations were applied)
   ```bash
   # Manual SQL rollback in Supabase
   # Or restore from backup
   ```

---

## 11. DEPLOYMENT CHECKLIST

### Pre-Deployment
- [ ] All environment variables in `.env.production`
- [ ] Database migrations applied to production Supabase
- [ ] Production Supabase URL and keys obtained
- [ ] Resend API key configured
- [ ] Meta WhatsApp credentials obtained
- [ ] Cloudflare domain configured
- [ ] Hostinger Node.js environment ready
- [ ] SSH access verified
- [ ] Build tested locally (succeeds)
- [ ] Production start test passed (manually)

### Deployment
- [ ] Code pushed to production branch
- [ ] Run `npm ci --omit=dev`
- [ ] Run `npm run build`
- [ ] Upload `.next/` directories or git pull
- [ ] Create `.env.production` file
- [ ] Start PM2: `pm2 start ecosystem.config.js`
- [ ] Verify logs: `pm2 logs`
- [ ] Test endpoints (curl or browser)

### Post-Deployment
- [ ] Public site accessible via domain
- [ ] Login works (test user)
- [ ] Patient booking works (public flow)
- [ ] Admin accessible
- [ ] No console errors (browser DevTools)
- [ ] HTTPS working (Cloudflare + Hostinger)
- [ ] DNS resolving correctly
- [ ] Email notifications sending (test)
- [ ] WhatsApp webhooks receiving (test send message)

---

## 12. COMMON ISSUES & TROUBLESHOOTING

| Issue | Cause | Solution |
|-------|-------|----------|
| Port already in use | Another process on port 3000 | `pm2 kill && pm2 start ecosystem.config.js` or change PORT |
| Module not found | Missing dependencies | `npm ci --omit=dev` before build |
| Cannot connect to Supabase | Wrong URL or key | Verify `SUPABASE_URL` and keys in `.env` |
| Webhook not firing | Domain not updated in Supabase | Update webhook URLs to production domain |
| Static assets 404 | `.next/` not deployed | Ensure `.next/` directory copied to server |
| CORS errors | Incorrect NEXT_PUBLIC_APP_URL | Set correct domain in `.env` |
| Session expires immediately | JWT verification issue | Verify Supabase service role key |

---

## 13. HOSTINGER-SPECIFIC NOTES

### File Structure on Hostinger
```
/home/user/cos/
├── apps/
│   ├── web/.next/standalone/
│   ├── admin/.next/standalone/
│   └── marketing/.next/standalone/
├── node_modules/
├── .env
├── ecosystem.config.js
├── logs/
└── package.json
```

### Recommended Hostinger Setup
1. **Hosting Type**: Node.js Application (if available) or VPS
2. **Node Version**: 20.x or 24.x
3. **Process Manager**: PM2 (preinstalled) or systemd
4. **SSL**: Cloudflare (automatic)
5. **Backups**: Hostinger's automated backups + database backups to Supabase

---

## 14. PRODUCTION DOMAIN CONFIGURATION

### Primary Domain
**cos.nilelink.app** → Web app (`:3000`)

### Subdomains (if multi-app)
- **admin.cos.nilelink.app** → Admin panel (`:3001`)
- **marketing.cos.nilelink.app** → Marketing site (`:3002`)

### DNS at Registrar (if not using Cloudflare nameservers)
Cloudflare will provide nameservers → Update registrar to use Cloudflare DNS

---

## DEPLOYMENT STATUS

- [ ] Hostinger account prepared
- [ ] Environment variables ready
- [ ] Build tested locally
- [ ] Supabase production project setup
- [ ] Cloudflare domains configured
- [ ] Ready for deployment

---

**Next Step**: Execute deployment steps in order, starting with section "Build & Deployment Commands".
