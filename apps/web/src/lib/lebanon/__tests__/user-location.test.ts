import { describe, expect, it } from 'vitest';
import { resolveLebanonLocation } from '../user-location';

describe('resolveLebanonLocation', () => {
  it('resolves valid Lebanon area and preserves in-bounds GPS coordinates', () => {
    const resolved = resolveLebanonLocation({
      governorate: 'beirut',
      area: 'Hamra',
      city: 'Hamra, Beirut',
      lat: 33.8966,
      lng: 35.4823,
    });

    expect(resolved).toEqual({
      governorate: 'beirut',
      area: 'Hamra',
      city: 'Hamra, Beirut',
      lat: 33.8966,
      lng: 35.4823,
    });
  });

  it('falls back to canonical Lebanese area coordinates when GPS coords are outside Lebanon', () => {
    const resolved = resolveLebanonLocation({
      area: 'Jounieh',
      lat: 48.8566,
      lng: 2.3522,
    });

    expect(resolved.governorate).toBe('keserwan-jbeil');
    expect(resolved.area).toBe('Jounieh');
    expect(resolved.lat).toBeGreaterThan(33.9);
    expect(resolved.lng).toBeGreaterThan(35.5);
  });

  it('returns null coordinates for unrecognized locations with out-of-bounds coordinates', () => {
    const resolved = resolveLebanonLocation({
      city: 'London',
      lat: 51.5072,
      lng: -0.1276,
    });

    expect(resolved.lat).toBeNull();
    expect(resolved.lng).toBeNull();
    expect(resolved.city).toBe('London');
  });
});
