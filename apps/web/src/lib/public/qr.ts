export function buildBookingVerificationUrl(origin: string, token: string): string {
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return `${normalizedOrigin}/booking/confirmed?token=${encodeURIComponent(token)}`;
}

export function buildQrPngFilename(appointmentNumber: string): string {
  const sanitized = appointmentNumber.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return `appointment-${sanitized || 'booking'}-qr.png`;
}

export function dataUrlToPngBlob(dataUrl: string): Blob {
  const match = /^data:(image\/png);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match || !match[2]) {
    throw new Error('Invalid PNG data URL');
  }

  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}
