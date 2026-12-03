import { describe, expect, it } from 'vitest';
import { QR_SCAN_DEBOUNCE_MS, shouldAcceptQrScan } from '@/lib/appointments/qr-debounce';

describe('QR scanner 2-second debounce guard', () => {
  it('defaults to a 2000ms cooldown window', () => {
    expect(QR_SCAN_DEBOUNCE_MS).toBe(2000);
  });

  it('rejects empty payloads or scans while a request is already in flight', () => {
    expect(
      shouldAcceptQrScan({
        nowMs: 5000,
        decoded: '   ',
        lastDecodedValue: '',
        lastDecodedAtMs: 0,
        lastValidScanAtMs: 0,
        inFlight: false,
      }),
    ).toBe(false);

    expect(
      shouldAcceptQrScan({
        nowMs: 5000,
        decoded: 'cos:qr:appt-1',
        lastDecodedValue: '',
        lastDecodedAtMs: 0,
        lastValidScanAtMs: 0,
        inFlight: true,
      }),
    ).toBe(false);
  });

  it('blocks any valid scan within 2 seconds of the previous valid scan, then allows once 2 seconds elapse', () => {
    const firstValidAt = 10_000;

    expect(
      shouldAcceptQrScan({
        nowMs: firstValidAt + 500,
        decoded: 'cos:qr:appt-2',
        lastDecodedValue: 'cos:qr:appt-1',
        lastDecodedAtMs: firstValidAt,
        lastValidScanAtMs: firstValidAt,
        inFlight: false,
      }),
    ).toBe(false);

    expect(
      shouldAcceptQrScan({
        nowMs: firstValidAt + 1999,
        decoded: 'cos:qr:appt-2',
        lastDecodedValue: 'cos:qr:appt-1',
        lastDecodedAtMs: firstValidAt,
        lastValidScanAtMs: firstValidAt,
        inFlight: false,
      }),
    ).toBe(false);

    expect(
      shouldAcceptQrScan({
        nowMs: firstValidAt + 2000,
        decoded: 'cos:qr:appt-2',
        lastDecodedValue: 'cos:qr:appt-1',
        lastDecodedAtMs: firstValidAt,
        lastValidScanAtMs: firstValidAt,
        inFlight: false,
      }),
    ).toBe(true);
  });

  it('debounces identical invalid payloads for 2 seconds while allowing a different code immediately when no valid scan cooldown is active', () => {
    const invalidAt = 20_000;

    expect(
      shouldAcceptQrScan({
        nowMs: invalidAt + 1200,
        decoded: 'bad-payload',
        lastDecodedValue: 'bad-payload',
        lastDecodedAtMs: invalidAt,
        lastValidScanAtMs: 0,
        inFlight: false,
      }),
    ).toBe(false);

    expect(
      shouldAcceptQrScan({
        nowMs: invalidAt + 200,
        decoded: 'cos:qr:valid-next',
        lastDecodedValue: 'bad-payload',
        lastDecodedAtMs: invalidAt,
        lastValidScanAtMs: 0,
        inFlight: false,
      }),
    ).toBe(true);
  });
});
