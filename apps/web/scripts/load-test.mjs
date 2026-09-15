#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Phase 5 — public endpoints load test.
 *
 * Usage:
 *   node scripts/load-test.mjs [baseUrl] [--concurrency=20] [--duration=30] [--warnMs=500] [--failMs=1000]
 *
 * Exercises the most traffic-sensitive public routes:
 *   GET  /api/public/slots           (slot availability — the hot path)
 *   GET  /api/public/search          (search across clinics)
 *   GET  /api/public/clinics/:slug   (public clinic profile)
 *   POST /api/public/events          (funnel events, fire-and-forget)
 *   POST /api/public/bookings        (idempotent booking creation)
 *
 * Reports throughput, latency percentiles (p50/p90/p95/p99), and error rates.
 * Exits non-zero if p99 exceeds --failMs or the error rate exceeds 2%.
 *
 * Prereq: a running app (npm run dev or production build) with a published
 * clinic and valid doctor/service UUIDs. Pass them via env:
 *   COS_LOAD_CLINIC_SLUG=hope-clinic
 *   COS_LOAD_DOCTOR_ID=<uuid>
 *   COS_LOAD_SERVICE_ID=<uuid>
 *   COS_LOAD_DATE=2026-08-10   (a future working day)
 */

const BASE = process.argv[2] ?? process.env.COS_LOAD_BASE_URL ?? 'http://localhost:3000';
const parse = key => {
  const arg = process.argv.find(a => a.startsWith(`--${key}=`));
  return arg ? Number(arg.split('=')[1]) : undefined;
};

const CONCURRENCY = parse('concurrency') ?? 20;
const DURATION_MS = (parse('duration') ?? 30) * 1000;
const WARN_MS = parse('warnMs') ?? 500;
const FAIL_MS = parse('failMs') ?? 1000;

const CLINIC_SLUG = process.env.COS_LOAD_CLINIC_SLUG ?? 'hope-clinic';
const DOCTOR_ID = process.env.COS_LOAD_DOCTOR_ID;
const SERVICE_ID = process.env.COS_LOAD_SERVICE_ID;
const DATE = process.env.COS_LOAD_DATE ?? new Date(Date.now() + 86400000).toISOString().slice(0, 10);

const ROUTES = [
  { name: 'GET  /api/public/slots', url: () => `/api/public/slots?clinic_slug=${CLINIC_SLUG}&doctor_id=${DOCTOR_ID}&service_id=${SERVICE_ID}&date=${DATE}`, method: 'GET' },
  { name: 'GET  /api/public/search', url: () => '/api/public/search?q=clinic&type=all', method: 'GET' },
  { name: 'GET  /api/public/clinics/:slug', url: () => `/api/public/clinics/${CLINIC_SLUG}`, method: 'GET' },
  { name: 'POST /api/public/events', url: () => '/api/public/events', method: 'POST', body: () => ({ clinic_slug: CLINIC_SLUG, event_type: 'wizard_started' }) },
  {
    name: 'POST /api/public/bookings',
    url: () => '/api/public/bookings',
    method: 'POST',
    body: () => ({
      clinic_slug: CLINIC_SLUG,
      doctor_id: DOCTOR_ID,
      service_id: SERVICE_ID,
      date: DATE,
      start_time: `${DATE}T09:00:00.000Z`,
      patient: { first_name: 'Load', last_name: 'Test', phone: '+966500000000', email: '' },
      idempotency_key: crypto.randomUUID(),
      source: 'online_booking',
    }),
  },
];

const latencies = [];
let errors = 0;
let statuses = {};
let sent = 0;

async function hit(route) {
  const start = performance.now();
  try {
    const res = await fetch(BASE + route.url(), {
      method: route.method,
      headers: route.body ? { 'Content-Type': 'application/json' } : undefined,
      body: route.body ? JSON.stringify(route.body()) : undefined,
    });
    statuses[res.status] = (statuses[res.status] ?? 0) + 1;
    if (res.status >= 500) errors += 1;
  } catch {
    errors += 1;
    statuses.network = (statuses.network ?? 0) + 1;
  }
  latencies.push(performance.now() - start);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx]);
}

async function worker(route) {
  while (performance.now() < DURATION_MS) {
    sent += 1;
    await hit(route);
  }
}

console.log(`\nCOS Phase 5 load test`);
console.log(`  base:       ${BASE}`);
console.log(`  concurrency:${CONCURRENCY}  duration: ${DURATION_MS / 1000}s`);
console.log(`  clinic:     ${CLINIC_SLUG}  doctor: ${DOCTOR_ID}  service: ${SERVICE_ID}  date: ${DATE}`);
if (!DOCTOR_ID || !SERVICE_ID) {
  console.error('\nWARN: COS_LOAD_DOCTOR_ID / COS_LOAD_SERVICE_ID not set — booking route will 400; set them for a full test.\n');
}
console.log('');

const started = performance.now();
const allWorkers = [];
for (const route of ROUTES) {
  for (let i = 0; i < CONCURRENCY / ROUTES.length; i += 1) {
    allWorkers.push(worker(route));
  }
}
await Promise.all(allWorkers);
const elapsedMs = performance.now() - started;

const sorted = [...latencies].sort((a, b) => a - b);
const total = Math.round((sent * 1000) / elapsedMs);
const errorRate = ((errors / Math.max(1, sent)) * 100).toFixed(2);

console.log(`elapsed:     ${(elapsedMs / 1000).toFixed(1)}s   requests: ${sent}   errors: ${errors} (${errorRate}%)`);
console.log(`throughput:  ${total} req/s`);
console.log(`latency p50: ${percentile(sorted, 50)}ms   p90: ${percentile(sorted, 90)}ms   p95: ${percentile(sorted, 95)}ms   p99: ${percentile(sorted, 99)}ms`);
console.log(`statuses:    ${JSON.stringify(statuses)}`);

const p99 = percentile(sorted, 99);
const failed = p99 > FAIL_MS || errorRate > 2;
console.log(failed
  ? `\nFAIL: p99 ${p99}ms > ${FAIL_MS}ms or error rate ${errorRate}% > 2%`
  : `\nPASS: p99 ${p99}ms (warn threshold ${WARN_MS}ms), error rate ${errorRate}%`);
process.exit(failed ? 1 : 0);
