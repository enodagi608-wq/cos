# Security Summary

COS underwent a full-stack security review and hardening pass covering the main clinic web app (`apps/web`), platform administration console (`apps/admin`), marketing application (`apps/marketing`), and PostgreSQL schema/migration layer. Key improvements implemented:

1. **Authentication & Brute-Force Protection**:
   - Added dedicated server-side sign-in endpoints (`POST /api/auth/login` in both `apps/web` and `apps/admin`) enforcing IP rate limits, same-origin checks, and progressive exponential lockouts after 5 failed attempts keyed by client IP, normalized email, and IP-email pairs, returning `Retry-After` headers.
   - Updated the admin sign-in endpoint to verify active platform staff membership before issuing session access and updated admin middleware to fail closed (returning HTTP 503 on API routes or redirecting pages to `/login`) when auth environment settings are absent.

2. **Authorization & Role Separation**:
   - Enforced Super Admin role separation (`requireSuperAdmin`) on platform-wide administration mutations in `apps/admin` (clinics, plans, feature flags, payments, subscriptions, announcements, system status) while preserving support-agent ticket and consent-gated support access workflows.
   - Added permission and tenant-isolation checks across `apps/web` API routes including communication settings, WhatsApp token redaction, notifications/reminders, clinic management, search, services, doctors, holidays/breaks, patients, onboarding, and AI intake triage (`owner`, `manager`, `receptionist`, `doctor`, `nurse`).
   - Corrected clinic conversation message attribution so internal staff replies record the acting staff member rather than patient identity and validate attachment paths cleanly.

3. **Request & Input Integrity**:
   - Hardened `assertSameOrigin` / `assertAdminOrigin` across web and admin apps to safely parse malformed `Origin` headers, reject cross-site browser requests, fall back to `Referer` validation, and require `application/json` payloads on mutating endpoints.
   - Sanitized user-controlled search terms before interpolating into filter queries (`sanitizePostgrestTerm`, `sanitizeAdminSearch`) and enforced strict UUID path/query parameter validation (`assertUuid`).
   - Replaced raw database error strings with generic client-safe error messages across web, admin, and marketing endpoints, and restricted clinic/user avatar URLs to trusted storage hosts or relative paths (`isSafeAvatarUrl`).

4. **Upload Hardening & Security Headers**:
   - Removed SVG support from clinic logo uploads and introduced binary magic-byte verification (`validateFileSignature`) so disguised scripts or mismatched file extensions/headers are rejected before reaching storage.
   - Added security headers (`Strict-Transport-Security`, `Permissions-Policy`, `Content-Security-Policy`, and `poweredByHeader: false`) to `apps/admin` and `apps/marketing`, and updated `apps/web` geolocation permission policy to `geolocation=(self)` for nearby Lebanon clinic discovery.

5. **Lebanon-Only Operating Constraints & Database Hardening**:
   - Added database constraints (`clinics_country_lebanon_chk`), Lebanese governorate and area columns/indexes, and updated clinic provisioning to enforce Lebanon (`Asia/Beirut` timezone and `USD`/`LBP` currencies) across APIs and admin/onboarding forms.

6. **Dependency Advisory Note**:
   - The `zod` package (`3.25.76` across workspace dependencies) has a known memory-exhaustion advisory when validating oversized constrained collections prior to `4.6.6`. As an immediate mitigation, all collection and string schemas apply strict upper `.max(...)` size bounds; upgrading `zod` across workspaces should be scheduled when compatible with existing schema consumers.

## PoC Verification

Every control introduced or tightened was verified with targeted automated tests across `@cos/web` and `@cos/admin`:

- **Brute-Force Lockout (`POST /api/auth/login` in `apps/web` and `apps/admin`)**: Verified that 5 consecutive failed sign-in attempts trigger HTTP `429` lockouts with positive `Retry-After` response headers and per-account/IP isolation.
- **Cross-Site & Origin Checks**: Verified that requests carrying cross-site browser headers, untrusted external origins, or malformed `Origin` headers are rejected with HTTP `403` before route handlers run.
- **Role-Based Access Control**: Verified that `support` platform staff cannot invoke Super Admin mutations (clinic provisioning, feature flags) and that clinic roles lacking communication management permission or non-staff patient roles are rejected with HTTP `403` on protected settings and AI triage endpoints.
- **Query Injection & Parameter Validation**: Verified that comma/parenthesis/wildcard filter operators are stripped from search queries and malformed UUID identifiers are rejected with HTTP `400`.
- **Upload & URL Validation**: Verified that `.svg` uploads, spoofed image MIME types failing PNG magic-byte verification, and unsafe avatar URL schemes (`javascript:`, `data:`, external hosts) are blocked.
- **Lebanon Domain & Automated Verification**: Verified Lebanon bounding checks, country validation rejection for non-Lebanese clinic creation, and full TypeScript, ESLint, translation parity (`888` EN/AR keys), `@cos/web` (`503` passing tests), and `@cos/admin` (`14` passing tests) suites.
