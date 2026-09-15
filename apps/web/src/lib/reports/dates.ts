/**
 * Clinic-timezone day boundary helpers (pure, testable).
 * Timestamps are stored in UTC; day boundaries must be computed
 * in the clinic's IANA timezone.
 */

function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return (asUtc - date.getTime()) / 60000;
}

export function localDateString(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function startOfLocalDay(now: Date, timeZone: string): Date {
  const [year, month, day] = localDateString(now, timeZone).split('-').map(Number);
  const offset = getTimeZoneOffsetMinutes(now, timeZone);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) - offset * 60000);
}

export function endOfLocalDay(now: Date, timeZone: string): Date {
  return new Date(startOfLocalDay(now, timeZone).getTime() + 86_400_000);
}

export function startOfLocalMonth(now: Date, timeZone: string): Date {
  const start = startOfLocalDay(now, timeZone);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1) - getTimeZoneOffsetMinutes(start, timeZone) * 60000);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}
