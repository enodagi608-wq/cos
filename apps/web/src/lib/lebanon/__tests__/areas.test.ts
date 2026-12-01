import { describe, expect, it } from 'vitest';
import {
  LEBANON_AREAS,
  LEBANON_COUNTRY_NAME,
  LEBANON_GOVERNORATES,
  calculateDistanceKm,
  findGovernorate,
  findLebanonArea,
  findNearestLebanonArea,
  isLebanonCountry,
  isWithinLebanonBounds,
  normalizeLebanonCountry,
} from '../areas';

describe('Lebanon areas & discovery domain helpers', () => {
  it('covers all 9 Lebanese governorates and major areas', () => {
    expect(LEBANON_GOVERNORATES.length).toBe(9);
    expect(LEBANON_AREAS.length).toBeGreaterThanOrEqual(40);
  });

  it('accepts Lebanon country aliases and rejects non-Lebanese countries', () => {
    expect(isLebanonCountry('Lebanon')).toBe(true);
    expect(isLebanonCountry('lb')).toBe(true);
    expect(isLebanonCountry('لبنان')).toBe(true);
    expect(isLebanonCountry('')).toBe(true);

    expect(isLebanonCountry('Saudi Arabia')).toBe(false);
    expect(isLebanonCountry('UAE')).toBe(false);
    expect(normalizeLebanonCountry('LB')).toBe(LEBANON_COUNTRY_NAME);
    expect(() => normalizeLebanonCountry('France')).toThrow();
  });

  it('finds areas by English name, Arabic name, and alias', () => {
    expect(findLebanonArea('Hamra')?.id).toBe('hamra');
    expect(findLebanonArea('الحمرا')?.id).toBe('hamra');
    expect(findLebanonArea('Byblos')?.id).toBe('jbeil');
    expect(findGovernorate('mount-lebanon')?.nameEn).toBe('Mount Lebanon');
  });

  it('validates Lebanon geographic bounds and finds nearest Lebanese area', () => {
    // Downtown Hamra coordinates
    expect(isWithinLebanonBounds(33.8966, 35.4823)).toBe(true);
    // Paris coordinates
    expect(isWithinLebanonBounds(48.8566, 2.3522)).toBe(false);

    const nearestToHamra = findNearestLebanonArea(33.8968, 35.4825);
    expect(nearestToHamra.area.id).toBe('hamra');
    expect(nearestToHamra.distanceKm).toBeLessThan(1);

    const beirutToTripoli = calculateDistanceKm(33.8966, 35.4823, 34.4367, 35.8497);
    expect(beirutToTripoli).toBeGreaterThan(60);
    expect(beirutToTripoli).toBeLessThan(85);
  });
});
