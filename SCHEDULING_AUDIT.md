# COS Scheduling Audit

**Document:** Comprehensive Scheduling Engine Audit for the Clinic Operating System  
**Date:** September 9, 2026  
**Scope:** All scheduling-related code, database schema, and configuration  

---

## 1. Scheduling Engine Implementation Analysis

### 1.1 Core Files Overview

| File | Purpose | Lines |
|------|---------|-------|
| `apps/web/src/lib/scheduling/engine.ts` | Pure slot generation logic, no I/O | 123 |
| `apps/web/src/lib/scheduling/slots.ts` | Server-side slot generation with Supabase data fetching | 124 |
| `supabase/migrations/00008_scheduling_engine.sql` | Database schema for appointments, waitlist, history | 89 |
| `supabase/functions/scheduling-engine/index.ts` | Edge function (stub — not fully implemented) | 42 |

### 1.2 `engine.ts` Analysis

`engine.ts` is a **pure function module** that generates available time slots given a `SchedulingInput`. It contains:

- **`generateAvailableSlots(input: SchedulingInput): TimeSlot[]`** — The core algorithm. Iterates from `dayStart` to `dayEnd` in `slotInterval` increments, producing `TimeSlot` objects with `available` boolean flags.
- **`parseTime(timeStr: string): number`** — Converts `"HH:MM"` strings to minutes-since-midnight.
- **`getMinutesSinceMidnight(date: Date): number`** — Uses `getUTCHours()` and `getUTCMinutes()`.
- **`minutesToTimeStr(minutes: number): string`** — Converts minutes back to `"HH:MM"` with clamping to `[0, 1439]`.
- **`isSlotAvailable(...)`** — Standalone overlap check for break ranges and existing appointments.
- **`hasOverlap(...)`** — Generic interval overlap detection.

**Algorithm:** The slot generation loop runs `while (current + duration <= dayEnd)`, creating a slot at each interval. For each slot, it checks:
1. Whether the slot overlaps any break range (`isDuringBreak`)
2. Whether the slot overlaps any existing appointment's buffered range (`isOverlapping`)

**Buffer handling:** Each existing appointment is expanded into a buffered range:
- `buffer_start = appointment.start - beforeBuffer` (clamped to day boundaries)
- `buffer_end = appointment.end + afterBuffer` (clamped to day boundaries)

**Key observation:** `engine.ts` operates entirely on in-memory data. It receives pre-fetched working hours, breaks, holidays, and existing appointments as input parameters. It has **zero awareness of the database layer**.

### 1.3 `slots.ts` Analysis

`slots.ts` is the **server-side orchestrator** that:
1. Creates a Supabase client connection
2. Fetches doctor working hours, breaks, holidays, existing appointments, and doctor settings in a **single `Promise.all` call** (5 parallel queries)
3. Maps the fetched data into `SchedulingInput` format
4. Calls `generateAvailableSlots()` (the pure function from `engine.ts`)

**Data flow:**
```
slots.ts (fetch DB data) → SchedulingInput → engine.ts (generate slots) → TimeSlot[]
```

**Critical observation:** `slots.ts` and `engine.ts` have **substantial duplicate logic**:
- Both define `parseTime`, `getMinutesSinceMidnight`, `minutesToTimeStr`
- Both have identical buffer calculation and overlap detection logic
- Both define the same `TimeSlot` interface
- The slot generation `while` loop is nearly identical in both files

---

## 2. Buffer Time Verification

### 2.1 The 10:00, 60-Minute, 15-Minute Buffer Scenario

**Scenario:** Appointment at 10:00, 60-minute service, 15-minute buffer → Next available slot at 11:15?

**Verification with `engine.ts` logic:**

Given:
- Existing appointment: `10:00` to `11:00` (60 min)
- Before buffer: 15 minutes → `buffer_start = 09:45`
- After buffer: 15 minutes → `buffer_end = 11:15`
- Slot interval: 15 minutes

**Buffer range:** `09:45` to `11:15` (in minutes: `585` to `675`)

**Slot-by-slot analysis:**

| Slot Start | Slot End | Overlaps Buffer (09:45–11:15)? | Available |
|------------|----------|-------------------------------|-----------|
| 09:00 | 09:30 | No (09:30 ≤ 09:45) | ✅ Yes |
| 09:15 | 09:45 | No (09:45 = 09:45, but `09:45 < 09:45` is false) | ✅ Yes |
| 09:30 | 10:00 | No (09:30 < 09:45 AND 10:00 > 09:45) → **YES overlap** | ❌ No |
| 09:45 | 10:15 | Yes (09:45 < 11:15 AND 10:15 > 09:45) | ❌ No |
| 10:00 | 10:30 | Yes | ❌ No |
| 10:15 | 10:45 | Yes | ❌ No |
| 10:30 | 11:00 | Yes | ❌ No |
| 10:45 | 11:15 | Yes (11:15 = 11:15, but `11:15 < 11:15` is false, `11:15 > 09:45` is true) → **YES overlap** | ❌ No |
| 11:00 | 11:30 | Yes | ❌ No |
| **11:15** | **11:45** | **No (11:15 ≥ 11:15 AND 11:45 > 11:15)** → **`11:15 < 11:15` is FALSE → no overlap** | **✅ Yes** |

**Result:** The scenario works correctly. A 60-minute appointment at 10:00 with 15-minute buffers blocks slots until **11:15**, and the next available slot is at **11:15** (ending at 11:45).

**Important nuance:** The overlap condition `current < e.end && slotEnd > e.start` means:
- A slot at exactly the boundary (11:15) is **available** because `11:15 < 11:15` evaluates to `false`
- This is mathematically correct — adjacent slots with zero gap are allowed

### 2.2 Buffer Edge Cases Found

- **Test `3.2` (adjacent appointments):** Confirms that 10:00–10:30 appointment with 5-min buffers blocks 10:30–11:00 (the next slot) because the buffer extends to 10:35. The slot at 10:45 is available. **Correct behavior.**
- **Test `3.8` (first slot of day):** A 09:30 appointment with 5-min before buffer blocks the 09:00 slot because the buffer starts at 09:25, and 09:00–09:30 overlaps 09:25–09:35. **Correct behavior.**
- **Test `4.4` (service override):** When `serviceBeforeBuffer: 0` and `serviceAfterBuffer: 0` are provided, they override the doctor's default 5-min buffers. **Correct behavior.**

### 2.3 Buffer Logic Concerns

**Finding:** Buffer time logic **may not account for overlapping breaks correctly** in all scenarios. The algorithm checks break overlap and existing appointment overlap **independently** — it does not combine them into a unified blocked-time analysis. This means:

- If a break overlaps an existing appointment's buffer, the blocked time could be double-counted or under-counted
- The `isDuringBreak` and `isOverlapping` checks use the same `breakRanges.some()` and `existingRanges.some()` logic, but they do not merge overlapping blocked intervals

**Example:** If a break runs from 10:00–10:30 and an existing appointment with buffers also covers 10:00–10:30, both checks independently flag the slot as unavailable. This is functionally correct (the slot is still unavailable) but the logic does not represent a unified view of blocked time.

---

## 3. Feature Completeness Table

| Feature | Status | Implementation | Notes |
|---------|--------|---------------|-------|
| Slot generation | ✅ Implemented | `engine.ts` + `slots.ts` | Pure function + server-side fetch |
| Buffer time (before/after) | ✅ Implemented | Configurable per doctor and service | `before_buffer_minutes`, `after_buffer_minutes` |
| Slot interval | ✅ Implemented | Default 15 min, configurable per clinic | `clinics.slot_interval_minutes` |
| Working hours per doctor | ✅ Implemented | `doctor_working_hours` table | Per day-of-week |
| Working hours per clinic | ✅ Implemented | `working_hours` table | Clinic-level |
| Breaks per doctor | ✅ Implemented | `doctor_breaks` table | Per day-of-week |
| Holidays per clinic | ✅ Implemented | `holidays` table | Per clinic date |
| Holidays per doctor | ✅ Implemented | `doctor_holidays` table | Date range per doctor |
| Double-booking prevention | ✅ Implemented | PostgreSQL EXCLUDE constraint | `doctor_id` + `tstzrange` WITH `&&` |
| Appointment status workflow | ✅ Implemented | 10 statuses in enum | `draft` → `pending` → ... → `completed` |
| Status history | ✅ Implemented | `appointment_status_history` table | Full audit trail |
| Reschedule history | ✅ Implemented | `appointment_reschedule_history` table | Old/new times tracked |
| Waitlist | ✅ Implemented | `waitlist` table | Priority-based, but no auto-assignment |
| Public booking wizard | ✅ Implemented | `BookingWizard.tsx` | 6-step frontend |
| Idempotency keys | ⚠️ Partial | Generated in `BookingWizard.tsx` | **Key generated but NOT used in booking API call** |
| Calendar view | ❌ Not implemented | — | No doctor availability calendar |
| Drag-and-drop rescheduling | ❌ Not implemented | — | No UI component |
| Walk-in/emergency appointments | ❌ Not implemented | — | No appointment type concept |
| Waiting list auto-assignment | ❌ Not implemented | — | Waitlist exists but no auto-fulfillment logic |
| Appointment reminders | ❌ Not tested | — | No integration testing |
| Working hours validation | ❌ Not implemented | — | No `end_time > start_time` check |
| Max appointments per day | ❌ Not enforced | — | `doctors.max_daily_appointments` column exists but not enforced |
| Timezone handling | ⚠️ Partial | `Asia/Beirut` default | No timezone conversion logic |
| Slot generation edge function | ❌ Stub | `supabase/functions/scheduling-engine/index.ts` | Returns empty array, no implementation |

---

## 4. Double-Booking Prevention Analysis

### 4.1 Database-Level Protection

The `appointments` table in `00008_scheduling_engine.sql` has a **GiST exclusion constraint**:

```sql
CONSTRAINT no_double_booking EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
)
```

This is the **strongest form of double-booking prevention**. It uses PostgreSQL's GiST index to ensure that no two appointments for the same doctor can have overlapping `tstzrange(start_time, end_time)` intervals. This constraint is enforced at the **database level**, making it impossible to bypass even at the application level.

### 4.2 Application-Level Protection

`engine.ts` and `slots.ts` both check for overlaps **before** suggesting slots:

```typescript
const isOverlapping = existingRanges.some(e => current < e.end && slotEnd > e.start);
```

This means:
1. The UI only shows available slots (application-level check)
2. The database prevents any conflicting insert (database-level check)
3. **Double defense**: Even if the application logic has a bug, the database constraint catches it

### 4.3 Concurrency Considerations

**Gap identified:** There is **no optimistic concurrency control** at the application level. The slot generation is stateless — if two users simultaneously check availability and both see the same slot as available, both could attempt to book it. The database constraint would reject the second insert, but the application does not handle this gracefully at the slot-selection level.

**Test `8.2`** verifies that the same slot remains blocked when checked twice, but this only tests the pure function in isolation. It does not test concurrent database inserts.

### 4.4 Buffer-Extended Overlap

The buffered ranges in `engine.ts` use the same overlap logic for the EXCLUDE constraint's `tstzrange`. However, there is a **potential mismatch**: the database EXCLUDE constraint uses the actual `start_time` and `end_time` of the appointment (without buffers), while the application uses buffered ranges for slot generation. This means:

- **Two appointments can be booked back-to-back** (e.g., 10:00–11:00 and 11:00–12:00) without triggering the database constraint, because the actual appointment times don't overlap
- **The application will show both slots as unavailable** for the next booking because the buffered ranges overlap
- This creates a **desynchronization** between what the UI shows and what the database allows

---

## 5. Concurrency Testing Results

### 5.1 Current State: NO Concurrency Testing

**Finding:** There are **zero integration tests** against a real database. All tests are **unit tests** running `generateAvailableSlots()` in isolation with pre-built inputs.

### 5.2 Concurrency Simulation Tests (In-App Only)

The test file includes `Section 8: Concurrency Simulation` with 5 tests:

| Test | What It Tests | Limitation |
|------|--------------|------------|
| `8.1` | Deterministic output across 10 parallel calls | Pure function determinism only |
| `8.2` | Same slot blocked after double-booking | No real database conflict |
| `8.3` | Back-to-back booking race condition | Application-level only |
| `8.4` | Concurrent booking of different slots | No shared state test |
| `8.5` | GiST exclusion as last defense | Conceptual verification only |

**All tests 8.x are pure function tests** — they do not test actual concurrent database access. There is no test that:
- Opens two database connections simultaneously
- Attempts to insert overlapping appointments
- Verifies the EXCLUDE constraint catches the conflict
- Tests the application's error handling when the constraint fires

### 5.3 Missing Concurrency Scenarios

- **Race condition:** Two receptionists book the same slot at the same time
- **Phantom reads:** A slot appears available between the check and the insert
- **Deadlocks:** Multiple concurrent transactions competing for the same doctor's schedule
- **Constraint violation handling:** The application does not have a handler for when the PostgreSQL EXCLUDE constraint fires (the edge function returns `SLOT_UNAVAILABLE` but there's no specific error handling for constraint violations)

---

## 6. Appointment Engine Issues Table

| Issue | Severity | Location | Description |
|-------|----------|----------|-------------|
| Duplicate logic between `engine.ts` and `slots.ts` | High | Both files | `parseTime`, `getMinutesSinceMidnight`, `minutesToTimeStr`, and the slot generation loop are duplicated. Changes in one must be manually mirrored to the other. |
| `idempotencyKey` not used in booking API call | High | `BookingWizard.tsx:217` | The `idempotencyKey` is generated (`crypto.randomUUID()`) and passed in the request body, but the `createPublicBooking` function must actually use it against the `booking_idempotency` table. The edge function `scheduling-engine/index.ts` does not implement this. |
| Edge function is a stub | High | `supabase/functions/scheduling-engine/index.ts` | Returns an empty `availableSlots` array. All slot generation is handled by the Next.js API route (`/api/public/slots`) instead. The edge function is dead code. |
| No working hours validation | Medium | `engine.ts`, `slots.ts` | No check that `end_time > start_time` for working hours. A doctor could have `09:00–08:00` working hours, which would produce zero slots but no error. |
| No max appointments per day enforcement | Medium | `slots.ts` | `doctors.max_daily_appointments` column exists in `doctors` table (default 25) but is never checked during slot generation. A doctor could have 30 appointments in a day. |
| Buffer logic may not account for overlapping breaks | Medium | `engine.ts:70-71` | Breaks and existing appointment buffers are checked independently. There is no unified blocked-time analysis. |
| Timezone default is `Asia/Beirut` | Medium | `00008_scheduling_engine.sql:36`, `00005_clinic_structure.sql:15` | Hardcoded default timezone with no timezone conversion logic. All timestamps are stored as UTC (`TIMESTAMPTZ`) but displayed without conversion. |
| No calendar view for doctor availability | Low | — | No UI component exists for visualizing a doctor's daily/weekly schedule. |
| No drag-and-drop rescheduling | Low | — | No interactive rescheduling interface exists. |
| No walk-in or emergency appointment types | Low | — | The system has no concept of walk-in or emergency appointments that bypass the normal scheduling flow. |
| No waiting list auto-assignment | Low | — | The `waitlist` table exists but there is no logic to automatically assign a waitlisted patient when a slot opens up. |
| `engine.ts` and `slots.ts` have duplicate `TimeSlot` interface | Low | Both files | Same interface defined in two places. |
| `getMinutesSinceMidnight` uses UTC | Low | Both files | `new Date(aStart).getUTCHours()` — this assumes the time strings are UTC, but they represent local times in `Asia/Beirut`. This could cause off-by-hour errors during DST transitions or when the server is in a different timezone. |
| `00008_scheduling_engine.sql` defines `working_hours` but `00007_medical_domain.sql` defines `doctor_working_hours` | Medium | Both migrations | The migration `00008` creates a `working_hours` table that is **not referenced** by `slots.ts` (which queries `doctor_working_hours`). This appears to be a duplicate/unused table. |
| Cancellation reason is required | Low | `00008_scheduling_engine.sql:40` | `cancellation_reason` column is `TEXT` (nullable), but the application requires it. This is acceptable but inconsistent with the schema. |

---

## 7. Scheduling Test Coverage

### 7.1 Unit Test Summary

**Total tests:** 90+ across 11 sections

| Section | Tests | Topics |
|---------|-------|--------|
| 1. Basic Slot Generation | 20+ | Various service durations, slot intervals, working hours configurations |
| 2. Break Handling | 7+ | Single/multiple breaks, edge cases, entire-day breaks |
| 3. Appointment Conflict Detection | 9+ | Overlapping slots, back-to-back, boundary cases, full-day appointments |
| 4. Buffer Validation | 7+ | Default buffers, zero buffers, large buffers, service overrides |
| 5. Edge Cases | 16+ | Midnight, month boundaries, leap year, invalid dates, extreme durations |
| 6. Complex Real-World Scenarios | 8+ | Morning rush, afternoon surgery, walk-in, rescheduling, utilization |
| 7. Timing & Format Validation | 6+ | ISO format, date correctness, duration, chronological order |
| 8. Concurrency Simulation | 5+ | Determinism, double-booking prevention, race conditions |
| 9. Theoretical Boundaries | 5+ | Max slots, single staff clinic, minimum window, full utilization |
| 10. Regression Tests | 5+ | Consistency, round-trip, uniqueness, duration validation |
| 11. Scenario Count Tracker | 1 | Total scenario count verification |

### 7.2 Coverage Gaps

- **No integration tests against a real database** — All tests are pure function tests
- **No end-to-end tests** — The full booking flow from `BookingWizard` → `createPublicBooking` is not tested
- **No RLS policy tests** — Multi-tenant isolation is not tested
- **No EXCLUDE constraint tests** — The database-level double-booking prevention is not exercised
- **No timezone conversion tests** — All tests use UTC timestamps without testing timezone-aware behavior
- **No `slots.ts` tests** — The server-side function that fetches from Supabase is not unit-tested
- **No edge function tests** — `supabase/functions/scheduling-engine/index.ts` is a stub with no tests
- **No performance/load tests** — Slot generation under heavy load is not measured
- **No error handling tests** — What happens when Supabase queries fail during slot generation is not tested

### 7.3 Validator Tests

`apps/web/src/lib/validators/__tests__/appointment.test.ts` has 228 lines covering:
- `createAppointmentSchema` validation (5 tests)
- `updateAppointmentSchema` validation (3 tests)
- `isValidTransition` status transitions (10 tests)
- `appointmentQuerySchema` (3 tests)
- `slotQuerySchema` (3 tests)
- `waitlistSchema` (3 tests)

---

## 8. Calendar Implementation Analysis

### 8.1 Current State: NO Calendar View

There is **no calendar view implementation** for doctor availability. The system provides:
- A **list of available time slots** (via `generateAvailableSlots`)
- A **date picker** in the `BookingWizard` (14-day forward window)
- **No visual calendar** showing doctor availability at a glance

### 8.2 What Would Be Needed

A calendar implementation would require:
- A grid-based UI component (daily/weekly/monthly views)
- Color-coded availability indicators
- Integration with the slot generation API (`/api/public/slots`)
- Support for multiple doctors side-by-side comparison
- Click-to-book interaction

### 8.3 Database Readiness

The database schema is **calendar-ready**:
- `doctor_working_hours` has day-of-week support
- `doctor_breaks` has day-of-week support
- `doctor_holidays` has date ranges
- Indexes exist on `appointments(doctor_id, start_time)`

The gap is purely in the **frontend implementation**.

---

## 9. Waitlist Implementation Analysis

### 9.1 Current State

The `waitlist` table in `00008_scheduling_engine.sql`:

```sql
CREATE TABLE waitlist (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    doctor_id       UUID NOT NULL REFERENCES doctors(id),
    patient_id      UUID NOT NULL REFERENCES patients(id),
    service_id      UUID NOT NULL REFERENCES services(id),
    requested_date  DATE NOT NULL,
    priority        TEXT DEFAULT 'normal',
    status          TEXT DEFAULT 'waiting',
    expires_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 9.2 API Implementation

- **`POST /api/public/waitlist`** — `waitlist/route.ts` handles joining the waitlist
- **`joinPublicWaitlist`** function in `@/lib/public/waitlist` — Creates the waitlist entry
- **Validator:** `waitlistSchema` validates `doctor_id`, `patient_id`, `service_id`, `requested_date`, `priority` (low/normal/high)

### 9.3 Missing Features

| Missing Feature | Impact |
|----------------|--------|
| **Auto-assignment** | When a slot opens up (cancellation), no automatic notification/booking to the first waitlisted patient |
| **Priority ordering** | Priority field exists but no ordering logic in the waitlist query |
| **Expiration** | `expires_at` field exists but no TTL mechanism to auto-expire waitlist entries |
| **Notification** | No notification system to alert waitlisted patients when a slot opens |
| **Waitlist → Appointment** | No conversion flow from waitlist entry to confirmed appointment |
| **Waitlist capacity** | No limit on how many patients can be on the waitlist for a given slot |

### 9.4 Database Indexes

- `idx_waitlist_doctor_date ON waitlist (doctor_id, requested_date, status)` — Supports efficient lookups by doctor and date

---

## 10. Doctor Working Hours Analysis

### 10.1 Database Schema

Defined in `00007_medical_domain.sql`:

```sql
CREATE TABLE doctor_working_hours (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time    TIME NOT NULL,
    end_time      TIME NOT NULL,
    is_active     BOOLEAN DEFAULT TRUE,
    UNIQUE (doctor_id, day_of_week)
);
```

### 10.2 Clinic-Level Working Hours

Defined in `00008_scheduling_engine.sql`:

```sql
CREATE TABLE working_hours (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    day_of_week   INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    start_time    TIME NOT NULL,
    end_time      TIME NOT NULL,
    is_active     BOOLEAN DEFAULT TRUE,
    UNIQUE (clinic_id, day_of_week)
);
```

**Issue:** There are **two separate working hours tables** (`working_hours` and `doctor_working_hours`). The `slots.ts` query uses `doctor_working_hours`, but `00008_scheduling_engine.sql` creates `working_hours` which is **not referenced anywhere in the code**. This appears to be a dead/unused table from an earlier design.

### 10.3 Working Hours Validation Gap

**Critical finding:** There is **no validation** that `end_time > start_time` for working hours. A doctor could have:
- `start_time: '17:00'`, `end_time: '09:00'` (inverted hours)
- `start_time: '09:00'`, `end_time: '09:00'` (zero-length hours)

In both cases, `generateAvailableSlots` would produce incorrect results:
- Inverted hours would produce **zero slots** (since `dayStart > dayEnd`, the while loop never executes)
- Zero-length hours would also produce **zero slots**

The system silently accepts invalid working hours without error.

### 10.4 `max_daily_appointments` Column

The `doctors` table has a `max_daily_appointments INTEGER DEFAULT 25` column (defined in `00007_medical_domain.sql`). **This column is never read or enforced** during slot generation. The `slots.ts` query fetches `before_buffer_minutes` and `after_buffer_minutes` from the `doctors` table but **does not fetch or use `max_daily_appointments`**.

---

## 11. Holiday Management Analysis

### 11.1 Database Schema

**Clinic-level holidays** (`holidays` table):
```sql
CREATE TABLE holidays (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    date          DATE NOT NULL,
    is_recurring  BOOLEAN DEFAULT FALSE,
    UNIQUE (clinic_id, date)
);
```

**Doctor-level holidays** (`doctor_holidays` table):
```sql
CREATE TABLE doctor_holidays (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id     UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    start_date    DATE NOT NULL,
    end_date      DATE NOT NULL,
    reason        TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date)
);
```

### 12.1 Slot Generation Logic

In `slots.ts`, holidays are checked with:
```typescript
const holidays = await supabase
    .from('holidays')
    .select('id')
    .eq('clinic_id', input.clinicId)
    .eq('date', input.date)
    .maybeSingle();

if (holidays.data || !doctorHours.data?.is_active) {
    return [];
}
```

**Issue:** The `if` condition uses `holidays.data || !doctorHours.data?.is_active` — this means if **either** a clinic holiday exists **or** the doctor's working hours are inactive, **all slots are returned as empty**. This is correct for clinic holidays but **does not account for doctor-specific holidays** (`doctor_holidays`).

### 12.2 Doctor Holidays NOT Checked in Slot Generation

**Critical finding:** The `slots.ts` function fetches clinic holidays from the `holidays` table but **does not fetch or check `doctor_holidays`**. A doctor could have a personal holiday range, but the slot generator would still show available slots.

### 12.3 `is_recurring` Field Not Utilized

The `holidays.is_recurring` boolean exists but is **never checked** in the slot generation logic. There is no recurring holiday pattern logic.

---

## 12. Timezone Handling Analysis

### 12.1 Current Implementation

**Default timezone:** `Asia/Beirut` (UTC+2 / UTC+3 with DST)

Set in multiple places:
- `clinics.timezone` default: `'Asia/Beirut'` (`00005_clinic_structure.sql:15`)
- `appointments.timezone` default: `'Asia/Beirut'` (`00008_scheduling_engine.sql:36`)

### 12.2 Timezone Issues

**Problem 1: UTC assumptions in slot generation**

`engine.ts` uses `getMinutesSinceMidnight(date: Date)` which calls `date.getUTCHours()` and `date.getUTCMinutes()`. This assumes the date object represents UTC time. However:
- Time strings like `"09:00"` represent **local clinic time** (Asia/Beirut)
- When parsed into `Date` objects, they may be interpreted differently depending on the server's timezone
- During DST transitions, `getUTCHours()` could return different values than expected

**Problem 2: No timezone conversion**

All timestamps are stored as `TIMESTAMPTZ` (UTC) but:
- No conversion to/from clinic timezone in the application layer
- The `timezone` field on appointments is stored but never used
- The `BookingWizard` displays times without timezone information

**Problem 3: `slots.ts` uses `getUTCDay()`**

```typescript
const dateObj = new Date(`${input.date}T00:00:00Z`);
const dayOfWeek = dateObj.getUTCDay();
```

This forces the date to UTC midnight, which means:
- For a clinic in Asia/Beirut (UTC+2/+3), a date like "2026-07-30" is interpreted as "2026-07-30 00:00:00 UTC"
- This is actually "2026-07-30 02:00:00 Asia/Beirut"
- The day-of-week calculation could be off by one day for dates near midnight UTC

### 12.3 Recommendations

1. Store all times in the clinic's local timezone as `TIME` or `TIMESTAMP` (not `TIMESTAMPTZ`)
2. Use a timezone conversion library (e.g., `date-fns-tz`) for display and storage
3. Validate timezone-aware dates in slot generation
4. Fetch the clinic's timezone from the database and use it for all calculations

---

## 13. Slot Generation Analysis

### 13.1 Algorithm Overview

The slot generation algorithm in `engine.ts`:

```
Input: SchedulingInput { date, workingHours, breaks, isHoliday, existingAppointments, doctorSettings, slotInterval, serviceDuration }

1. If holiday or inactive working hours → return []
2. Parse working hours start/end times to minutes
3. Parse breaks and existing appointments to minute ranges (with buffers)
4. For each time slot from dayStart to dayEnd-step:
   a. Check if slot overlaps any break range
   b. Check if slot overlaps any existing appointment buffer range
   c. Mark slot as available or unavailable
5. Return all slots
```

### 13.2 Slot Generation in `slots.ts`

The server-side variant adds:
1. Parallel database queries (5 `Promise.all` calls)
2. Buffer configuration resolution (service > doctor > default 5 min)
3. Fixed `slotInterval = 15` (hardcoded, not configurable from `clinics.slot_interval_minutes`)

**Issue:** `slots.ts` has `const slotInterval = 15` hardcoded, but `clinics.slot_interval_minutes` exists in the database with a default of 15. The slot interval from the clinic configuration is **never read or used**.

### 13.3 Slot Format

All slots use ISO 8601 format: `${date}T${HH:MM}:00Z`

Example: `2026-07-30T09:00:00Z`

**Note:** The `Z` suffix indicates UTC, but the time represents the clinic's local time. This is a **misleading convention** that could cause confusion.

### 13.4 Edge Cases Handled

| Edge Case | Behavior | Tested |
|-----------|----------|--------|
| Service duration > working hours | Returns empty array | ✅ `5.7` |
| Service duration = working hours | Single slot | ✅ `1.19`, `9.4` |
| Zero-minute interval | Treated as 1-minute | ✅ `5.12` |
| Slot interval > service duration | Slots generated at interval rate | ✅ `1.11–1.14` |
| Break exactly at day boundaries | Slot marked unavailable | ✅ `2.4`, `2.5` |
| Buffer extends beyond clinic hours | Slots clamped, may be blocked | ✅ `4.6` |
| Overlapping breaks | Combined blocked range | ✅ `5.11` |
| 24-hour clinic | All slots generated | ✅ `1.17` |

---

## 14. Appointment Status Workflow Analysis

### 14.1 Status Enum

Defined in `packages/shared/src/types/appointment.ts`:
```typescript
type AppointmentStatus =
  | 'draft' | 'pending' | 'confirmed' | 'checked_in'
  | 'waiting' | 'in_progress' | 'completed' | 'cancelled'
  | 'no_show' | 'rescheduled';
```

### 14.2 Valid Transitions

Defined in `apps/web/src/lib/validators/appointment.ts`:

```typescript
const VALID_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  draft:        ['pending', 'cancelled'],
  pending:      ['confirmed', 'cancelled', 'no_show'],
  confirmed:    ['checked_in', 'cancelled', 'rescheduled', 'no_show'],
  checked_in:   ['waiting', 'cancelled', 'no_show'],
  waiting:      ['in_progress', 'cancelled', 'no_show'],
  in_progress:  ['completed', 'cancelled'],
  completed:    [],
  cancelled:    [],
  no_show:      [],
  rescheduled:  ['pending', 'confirmed', 'cancelled'],
};
```

### 14.3 Status History Tracking

The `appointment_status_history` table tracks all status changes:
```sql
CREATE TABLE appointment_status_history (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    from_status     appointment_status,
    to_status       appointment_status NOT NULL,
    changed_by      UUID REFERENCES users(id),
    reason          TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 14.4 Analysis

**Strengths:**
- Clear, finite state machine with explicit valid transitions
- Full audit trail via `appointment_status_history`
- `rescheduled` status allows re-entry into the booking flow
- `cancelled` and `no_show` are terminal states (no outgoing transitions)

**Weaknesses:**
- No `draft → rescheduled` transition — a draft appointment cannot be rescheduled
- `rescheduled → rescheduled` is not allowed — an appointment can only be rescheduled once before going back to pending/confirmed
- The `rescheduled` status is treated as a terminal state in some contexts, but it transitions back to `pending`/`confirmed` — this creates ambiguity about whether an appointment with `rescheduled` status still exists or is being re-booked
- No `confirmed → waiting` direct transition (only through `checked_in` or `cancelled` then re-book)

### 14.5 RLS Policies for Status Changes

The `appointments_patient_update` policy (`00018_public_booking.sql`) allows patients to update their own future appointments in `pending` or `confirmed` status. This means:
- Patients can reschedule/cancel `pending` and `confirmed` appointments
- Patients **cannot** update `checked_in`, `in_progress`, `completed`, `cancelled`, or `no_show` appointments
- Staff can update all statuses (via `appointments_insert_policy` and other role-based policies)

---

## 15. Rescheduling and Cancellation Analysis

### 15.1 Reschedule History Tracking

The `appointment_reschedule_history` table:
```sql
CREATE TABLE appointment_reschedule_history (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id  UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    old_start_time  TIMESTAMPTZ NOT NULL,
    new_start_time  TIMESTAMPTZ NOT NULL,
    reason          TEXT,
    changed_by      UUID REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 15.2 API Endpoints

- **Reschedule:** `PATCH /api/public/patient/appointments/[appointmentId]/reschedule`
- **Cancel:** `DELETE /api/public/patient/appointments/[appointmentId]/cancel`

### 15.3 Cancellation Analysis

**Cancellation reason:** The `cancellation_reason` column in the `appointments` table is `TEXT` (nullable), but the application treats it as **required** in practice. The `updateAppointmentSchema` validates it as `z.string().max(500).optional().nullable()`.

**Cancellation flow:**
1. Patient requests cancellation
2. `cancel` API validates the appointment is in `pending` or `confirmed` status
3. Status is set to `cancelled`, `cancellation_reason` is recorded
4. `appointment_status_history` entry is created
5. `appointment_reschedule_history` is **not** created (only for reschedules, not cancellations)

### 15.4 Reschedule Flow Analysis

The reschedule flow (based on test `6.6`):
1. Original appointment exists (e.g., 11:00–11:30)
2. User selects a new slot (e.g., 14:00)
3. New appointment is created at the new time
4. Old appointment status changes to `rescheduled`
5. `appointment_reschedule_history` records old/new times

**Gap:** The reschedule flow does **not** automatically free up the old slot. The old appointment remains in `rescheduled` status with its original time range, which means:
- The old time slot still shows as unavailable (because the `rescheduled` appointment is still in the `existingAppointments` query)
- A new appointment cannot be booked in the old slot until the `rescheduled` status is changed to `cancelled` or another status that removes it from the availability check

### 15.5 Cancellation vs. Reschedule Data Integrity

| Aspect | Cancellation | Reschedule |
|--------|-------------|------------|
| `cancellation_reason` required | Yes (application-level) | No |
| `cancelled_at` timestamp | Recorded | Not recorded |
| `cancelled_by` tracked | Yes | No |
| History table | `appointment_status_history` | `appointment_reschedule_history` |
| Old slot freed | Yes (status = `cancelled`, excluded from availability) | **No** (status = `rescheduled`, still counted as existing appointment) |
| New slot booked | N/A | Yes (new appointment created) |

**Critical finding:** After rescheduling, the old appointment remains in the database with `status = 'rescheduled'` and its original time range. The `slots.ts` query includes appointments with status `rescheduled` in its availability check (line 53: `.in('status', ['pending', 'confirmed', 'checked_in', 'waiting', 'in_progress'])`), but **does NOT include `rescheduled`**. This means:

- If an appointment is rescheduled, the **old slot becomes available again** in the slot generation logic
- But the old appointment record still exists in the database
- This could cause **data inconsistency** if not properly managed

---

## Appendix: Database Schema Summary

### Scheduling-Related Tables

| Table | Migration | Purpose |
|-------|-----------|---------|
| `clinics` | `00005` | Clinic settings, timezone, slot interval |
| `working_hours` | `00008` | Clinic-level working hours (possibly unused) |
| `holidays` | `00008` | Clinic-level holiday dates |
| `appointments` | `00008` | Core appointment table with EXCLUDE constraint |
| `appointment_status_history` | `00008` | Audit trail for status changes |
| `appointment_reschedule_history` | `00008` | Reschedule history |
| `waitlist` | `00008` | Patient waitlist |
| `doctors` | `00007` | Doctor profiles with buffer settings |
| `doctor_working_hours` | `00007` | Per-doctor working hours per day |
| `doctor_breaks` | `00007` | Per-doctor break schedules |
| `doctor_holidays` | `00007` | Per-doctor holiday date ranges |
| `services` | `00007` | Service definitions with durations and buffers |
| `doctor_services` | `00007` | Doctor-service mappings with buffer overrides |
| `booking_idempotency` | `00018` | Idempotency keys for public bookings |
| `booking_events` | `00018` | Booking funnel analytics |

### Key Indexes

| Index | Table | Purpose |
|-------|-------|---------|
| `idx_appointments_calendar_lookup` | `appointments` | Calendar queries by clinic/doctor/date range |
| `idx_appointments_doctor_date` | `appointments` | Doctor-specific date queries |
| `idx_waitlist_doctor_date` | `waitlist` | Waitlist lookups by doctor/date |

### Key Constraints

| Constraint | Table | Purpose |
|------------|-------|---------|
| `no_double_booking` EXCLUDE | `appointments` | Prevents overlapping appointments per doctor |
| `CHECK (end_time > start_time)` | `appointments` | Prevents inverted appointment times |
| `UNIQUE (clinic_id, date)` | `holidays` | Prevents duplicate holidays per clinic |
| `UNIQUE (clinic_id, idempotency_key)` | `booking_idempotency` | Prevents duplicate bookings |

---

## Summary of Critical Findings

1. **Duplicate code between `engine.ts` and `slots.ts`** — High maintenance risk, should be consolidated
2. **Edge function is a stub** — `scheduling-engine/index.ts` returns empty results; all logic is in Next.js API routes
3. **No integration testing** — 90 unit tests, zero database-backed tests
4. **No concurrency testing** — All "concurrency" tests are pure function determinism checks
5. **Doctor holidays not checked** — `doctor_holidays` table exists but is not queried during slot generation
6. **`clinics.slot_interval_minutes` not used** — Slot interval is hardcoded to 15 in `slots.ts`
7. **Reschedule does not free old slot** — Old appointment with `rescheduled` status may or may not be counted in availability queries
8. **Timezone handling is fragile** — UTC assumptions with `Asia/Beirut` default, no timezone conversion
9. **`idempotencyKey` generated but not properly used** — Generated in frontend, but the booking flow may not enforce idempotency at the database level
10. **No working hours validation** — Invalid `start_time > end_time` produces silent failures
11. **`max_daily_appointments` not enforced** — Column exists in `doctors` table but never checked
12. **No calendar UI** — No visual representation of doctor availability
13. **No waitlist auto-assignment** — Waitlist exists but no automated fulfillment logic
14. **Two `working_hours` tables** — `working_hours` (from `00008`) and `doctor_working_hours` (from `00007`) — one appears unused
