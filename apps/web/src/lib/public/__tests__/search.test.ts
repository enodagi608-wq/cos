import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicSearch } from '../search';

function createMockSupabase(rows: Record<string, unknown>[]) {
  const chain: Record<string, unknown> = {};
  const methods = ['select', 'eq', 'is', 'or', 'ilike', 'order'];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.range = vi.fn(async () => ({ data: rows, count: rows.length, error: null }));

  return {
    from: vi.fn(() => chain),
  } as unknown as SupabaseClient;
}

describe('publicSearch clinic location and coordinates', () => {
  it('returns address, exact Lebanon GPS coords, and distance sorted nearest first', async () => {
    const mockDb = createMockSupabase([
      {
        id: 'clinic-tyre',
        name: 'Tyre Medical Center',
        governorate: 'South Lebanon',
        area: 'Tyre (Sour)',
        city: 'Tyre',
        address: 'Coastal Blvd, Floor 2',
        country: 'Lebanon',
        slug: 'tyre-medical',
        map_lat: 33.2705,
        map_lng: 35.2038,
      },
      {
        id: 'clinic-hamra',
        name: 'Hamra Care Clinic',
        governorate: 'Beirut',
        area: 'Hamra',
        city: 'Hamra',
        address: 'Bliss Street, Bldg 14',
        country: 'Lebanon',
        slug: 'hamra-care',
        map_lat: 33.8966,
        map_lng: 35.4823,
      },
    ]);

    const res = await publicSearch(mockDb, {
      q: '',
      lat: 33.8938,
      lng: 35.5018,
      type: 'clinic',
      page: 1,
      pageSize: 20,
    });

    expect(res.total).toBe(2);
    expect(res.results).toHaveLength(2);
    const [first, second] = res.results;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    // Sorted nearest to Beirut center first
    expect(first!.id).toBe('clinic-hamra');
    expect(first!.address).toBe('Bliss Street, Bldg 14');
    expect(first!.map_lat).toBe(33.8966);
    expect(first!.map_lng).toBe(35.4823);
    expect(first!.distance_km).toBeLessThan(3);

    expect(second!.id).toBe('clinic-tyre');
    expect(second!.distance_km).toBeGreaterThan(50);
  });

  it('falls back to Lebanese area centroid if stored map_lat/map_lng are outside Lebanon', async () => {
    const mockDb = createMockSupabase([
      {
        id: 'clinic-jounieh',
        name: 'Jounieh Dental',
        governorate: 'Keserwan-Jbeil',
        area: 'Jounieh',
        city: 'Jounieh',
        address: 'Sarba Highway',
        country: 'Lebanon',
        slug: 'jounieh-dental',
        map_lat: 48.8566, // invalid out-of-Lebanon coordinate
        map_lng: 2.3522,
      },
    ]);

    const res = await publicSearch(mockDb, {
      q: '',
      type: 'clinic',
      page: 1,
      pageSize: 20,
    });

    expect(res.results).toHaveLength(1);
    const [only] = res.results;
    expect(only).toBeDefined();
    expect(only!.map_lat).toBeCloseTo(33.9808, 2);
    expect(only!.map_lng).toBeCloseTo(35.6178, 2);
    expect(only!.address).toBe('Sarba Highway');
  });
});
