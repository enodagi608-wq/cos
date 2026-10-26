# COS — Final RBAC Matrix

> **Historical RBAC summary, superseded 2026-10-05.** Its 20-migration/complete-coverage assertions are not DB-backed proof for the current migration source. Current authorization evidence and blockers are in [engineering/production-remediation-status.md](engineering/production-remediation-status.md).

## 1. Role Definitions

The system enforces strict Role-Based Access Control (RBAC) at UI navigation, API middleware (`requireClinicAccess`), database RLS policies, and storage security.

### Roles Defined in System:
- `super_admin`: Global platform administrator (admin dashboard access only).
- `owner`: Clinic Owner (full access to clinic settings, staff, services, billing, reports, calendar).
- `manager`: Clinic Manager (full operational access to staff, services, calendar, reports, settings).
- `receptionist`: Receptionist (access to booking, check-in, patient search, patient creation, calendar).
- `doctor`: Medical Doctor (access to doctor calendar, assigned patients, medical records, appointment status updates).
- `nurse`: Clinical Staff (access to patient list, calendar view, check-in status).
- `patient`: End Patient (access to patient portal, own booking history, personal settings).

## 2. RBAC Permission Matrix

| Resource / Action | super_admin | owner | manager | receptionist | doctor | nurse | patient |
| ----------------- | ----------- | ----- | ------- | ------------ | ------ | ----- | ------- |
| **Manage Clinic Settings** | ❌ (Platform only) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Manage Doctors & Schedules** | ❌ | ✅ | ✅ | ❌ | ❌ (Own availability only) | ❌ | ❌ |
| **Manage Service Catalog** | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **View Financial Reports** | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **View Operational Reports** | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Manage Clinic Staff** | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Create & Edit Appointments** | ❌ | ✅ | ✅ | ✅ | ✅ (Assigned) | ❌ | ✅ (Own booking) |
| **Check-in / Status Updates** | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **View Patient Records** | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (Own record only) |
| **Edit Medical Records** | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Access Platform Admin** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Manage Subscription** | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

## 3. Database RLS Enforcement

All 20 database migrations enforce RLS using:
- `auth.uid()` lookup against `clinic_users` table.
- Function `get_user_clinic_id(auth.uid())` returning current tenant UUID.
- Role verification using `get_user_role(auth.uid(), clinic_id)`.
