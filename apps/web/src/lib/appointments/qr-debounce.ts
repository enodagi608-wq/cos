export const QR_SCAN_DEBOUNCE_MS = 2000;

export interface QrScanGateInput {
  nowMs: number;
  decoded: string;
  lastDecodedValue: string;
  lastDecodedAtMs: number;
  lastValidScanAtMs: number;
  inFlight: boolean;
  debounceMs?: number;
}

/**
 * Enforces a cooldown window (default 2000ms) after valid QR scans and identical raw frames
 * so continuous camera decoding cannot double-check-in patients or spam the check-in API.
 */
export function shouldAcceptQrScan(input: QrScanGateInput): boolean {
  const trimmed = input.decoded.trim();
  if (!trimmed || input.inFlight) {
    return false;
  }

  const windowMs = input.debounceMs ?? QR_SCAN_DEBOUNCE_MS;

  if (input.lastValidScanAtMs > 0 && input.nowMs - input.lastValidScanAtMs < windowMs) {
    return false;
  }

  if (
    input.lastDecodedValue &&
    input.lastDecodedValue === trimmed &&
    input.lastDecodedAtMs > 0 &&
    input.nowMs - input.lastDecodedAtMs < windowMs
  ) {
    return false;
  }

  return true;
}
