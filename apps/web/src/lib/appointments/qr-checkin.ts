export type ParsedQrCheckin =
  | { type: 'token'; value: string }
  | { type: 'appointment_number'; value: string }
  | { type: 'id'; value: string };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APT_NUMBER_REGEX = /^APT-[A-Z0-9-]+$/i;

/**
 * Extracts a verification token, appointment number, or appointment UUID from:
 * - Full booking confirmation URLs (`/booking/confirmed?token=...`)
 * - JSON QR payloads containing `token`, `appointment_number`, or `id`
 * - Appointment numbers (`APT-...`)
 * - Raw appointment UUIDs or raw confirmation tokens (>= 8 chars)
 */
export function parseQrCheckinPayload(rawInput: string | null | undefined): ParsedQrCheckin | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // 1. JSON payload support
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        token?: unknown;
        confirmation_token?: unknown;
        appointment_number?: unknown;
        id?: unknown;
      };
      if (typeof parsed.token === 'string' && parsed.token.trim().length >= 8) {
        return { type: 'token', value: parsed.token.trim() };
      }
      if (typeof parsed.confirmation_token === 'string' && parsed.confirmation_token.trim().length >= 8) {
        return { type: 'token', value: parsed.confirmation_token.trim() };
      }
      if (typeof parsed.appointment_number === 'string' && APT_NUMBER_REGEX.test(parsed.appointment_number.trim())) {
        return { type: 'appointment_number', value: parsed.appointment_number.trim().toUpperCase() };
      }
      if (typeof parsed.id === 'string' && UUID_REGEX.test(parsed.id.trim())) {
        return { type: 'id', value: parsed.id.trim().toLowerCase() };
      }
    } catch {
      // Fall through to URL/token parsing
    }
  }

  // 2. URL or query string with `?token=` or `?t=`
  if (trimmed.includes('token=') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    try {
      const url = trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? new URL(trimmed)
        : new URL(trimmed, 'https://cos.local');
      const tokenParam = url.searchParams.get('token') ?? url.searchParams.get('t');
      if (tokenParam && tokenParam.trim().length >= 8) {
        return { type: 'token', value: tokenParam.trim() };
      }
    } catch {
      // Fall through
    }
  }

  // 3. Appointment UUID
  if (UUID_REGEX.test(trimmed)) {
    return { type: 'id', value: trimmed.toLowerCase() };
  }

  // 4. Appointment number (`APT-2026-0001`)
  if (APT_NUMBER_REGEX.test(trimmed)) {
    return { type: 'appointment_number', value: trimmed.toUpperCase() };
  }

  // 5. Raw confirmation token
  if (!/\s/.test(trimmed) && trimmed.length >= 8 && trimmed.length <= 256) {
    return { type: 'token', value: trimmed };
  }

  return null;
}
