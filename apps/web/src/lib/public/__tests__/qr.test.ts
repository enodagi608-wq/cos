import { describe, expect, it } from 'vitest';
import { buildBookingVerificationUrl, buildQrPngFilename, dataUrlToPngBlob } from '../qr';

describe('booking confirmation QR helpers', () => {
  it('builds a clean verification URL without double slashes', () => {
    expect(buildBookingVerificationUrl('https://cos.nilelink.app/', 'tok+123/abc')).toBe(
      'https://cos.nilelink.app/booking/confirmed?token=tok%2B123%2Fabc',
    );
  });

  it('builds a sanitized .png filename from the appointment number', () => {
    expect(buildQrPngFilename('APT-2026-000042')).toBe('appointment-APT-2026-000042-qr.png');
    expect(buildQrPngFilename(' ../bad name/.. ')).toBe('appointment-bad-name-qr.png');
    expect(buildQrPngFilename('   ')).toBe('appointment-booking-qr.png');
  });

  it('converts a PNG data URL into a Blob with image/png mime type', async () => {
    const sampleBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const blob = dataUrlToPngBlob(`data:image/png;base64,${sampleBase64}`);

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBeGreaterThan(0);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // PNG magic header: 0x89 P N G
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('rejects non-PNG data URLs', () => {
    expect(() => dataUrlToPngBlob('data:image/svg+xml;base64,PHN2Zz4=')).toThrow('Invalid PNG data URL');
  });
});
