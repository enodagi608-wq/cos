import { describe, it, expect } from 'vitest';
import {
  LEBANON_GEO_BOUNDS,
  LEBANON_BORDER_POLYGON,
  LEBANON_REFERENCE_CITIES,
  clampLebanonCoords,
  projectLebanonCoord,
  unprojectLebanonPoint,
  kmToLebanonSvgRadius,
} from '../map-projection';

describe('Lebanon map projection', () => {
  it('defines strictly Lebanon-only geographic bounds and reference cities', () => {
    expect(LEBANON_GEO_BOUNDS.latMin).toBe(33.04);
    expect(LEBANON_GEO_BOUNDS.latMax).toBe(34.72);
    expect(LEBANON_GEO_BOUNDS.lngMin).toBe(35.05);
    expect(LEBANON_GEO_BOUNDS.lngMax).toBe(36.68);
    expect(LEBANON_BORDER_POLYGON.length).toBeGreaterThanOrEqual(20);
    expect(LEBANON_REFERENCE_CITIES.some((c) => c.id === 'beirut')).toBe(true);
  });

  it('clamps out-of-Lebanon coordinates into Lebanon bounds', () => {
    const paris = clampLebanonCoords(48.8566, 2.3522);
    expect(paris.lat).toBe(LEBANON_GEO_BOUNDS.latMax);
    expect(paris.lng).toBe(LEBANON_GEO_BOUNDS.lngMin);

    const southEast = clampLebanonCoords(30.0, 40.0);
    expect(southEast.lat).toBe(LEBANON_GEO_BOUNDS.latMin);
    expect(southEast.lng).toBe(LEBANON_GEO_BOUNDS.lngMax);
  });

  it('projects and unprojects coordinates accurately within Lebanon', () => {
    // Beirut center
    const beirut = { lat: 33.8938, lng: 35.5018 };
    const projected = projectLebanonCoord(beirut.lat, beirut.lng, 640, 760, 28);
    expect(projected.x).toBeGreaterThan(28);
    expect(projected.x).toBeLessThan(612);
    expect(projected.y).toBeGreaterThan(28);
    expect(projected.y).toBeLessThan(732);

    const roundTrip = unprojectLebanonPoint(projected.x, projected.y, 640, 760, 28);
    expect(roundTrip).not.toBeNull();
    expect(roundTrip!.lat).toBeCloseTo(beirut.lat, 3);
    expect(roundTrip!.lng).toBeCloseTo(beirut.lng, 3);
  });

  it('maintains North-South and West-East orientation', () => {
    const tripoli = projectLebanonCoord(34.4367, 35.8497);
    const tyre = projectLebanonCoord(33.2705, 35.2038);
    const zahle = projectLebanonCoord(33.8463, 35.902);
    const beirut = projectLebanonCoord(33.8938, 35.5018);

    // Tripoli is north of Tyre => smaller SVG y
    expect(tripoli.y).toBeLessThan(tyre.y);
    // Zahle is east of Beirut => larger SVG x
    expect(zahle.x).toBeGreaterThan(beirut.x);
  });

  it('returns null when unprojecting a point outside Lebanon bounds', () => {
    expect(unprojectLebanonPoint(-500, -500, 640, 760, 28)).toBeNull();
    expect(unprojectLebanonPoint(5000, 5000, 640, 760, 28)).toBeNull();
  });

  it('computes positive monotonic SVG radius for kilometers', () => {
    const r10 = kmToLebanonSvgRadius(10);
    const r25 = kmToLebanonSvgRadius(25);
    expect(r10).toBeGreaterThan(0);
    expect(r25).toBeGreaterThan(r10);
    expect(r25 / r10).toBeCloseTo(2.5, 1);
  });
});
