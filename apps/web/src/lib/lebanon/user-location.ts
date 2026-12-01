import {
  findGovernorate,
  findLebanonArea,
  isWithinLebanonBounds,
} from './areas';

export const USER_LOCATION_STORAGE_KEY = 'cos_user_location';

export interface SavedUserLocation {
  governorate: string | null;
  area: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  source: 'gps' | 'profile' | 'area';
  updatedAt: string;
}

export function resolveLebanonLocation(input: {
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
}): {
  governorate: string | null;
  area: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
} {
  const matchedArea =
    findLebanonArea(input.area) ??
    findLebanonArea(input.city);
  const matchedGov =
    findGovernorate(input.governorate) ??
    (matchedArea ? findGovernorate(matchedArea.governorateId) : null);

  const areaName = matchedArea?.nameEn ?? (input.area?.trim() || null);
  const cityName = input.city?.trim() || areaName || null;
  const governorateId = matchedGov?.id ?? null;

  if (
    typeof input.lat === 'number' &&
    typeof input.lng === 'number' &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng) &&
    isWithinLebanonBounds(input.lat, input.lng)
  ) {
    return {
      governorate: governorateId,
      area: areaName,
      city: cityName,
      lat: input.lat,
      lng: input.lng,
    };
  }

  if (matchedArea) {
    return {
      governorate: governorateId,
      area: matchedArea.nameEn,
      city: cityName || matchedArea.nameEn,
      lat: matchedArea.lat,
      lng: matchedArea.lng,
    };
  }

  return {
    governorate: governorateId,
    area: areaName,
    city: cityName,
    lat: null,
    lng: null,
  };
}

export function readSavedUserLocation(): SavedUserLocation | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedUserLocation>;
    const resolved = resolveLebanonLocation({
      governorate: parsed.governorate ?? null,
      area: parsed.area ?? null,
      city: parsed.city ?? null,
      lat: typeof parsed.lat === 'number' ? parsed.lat : null,
      lng: typeof parsed.lng === 'number' ? parsed.lng : null,
    });
    if (!resolved.area && !resolved.city && resolved.lat === null) return null;
    return {
      ...resolved,
      source: parsed.source === 'gps' || parsed.source === 'profile' ? parsed.source : 'area',
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeSavedUserLocation(input: {
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  source: 'gps' | 'profile' | 'area';
}): SavedUserLocation | null {
  if (typeof window === 'undefined') return null;
  const resolved = resolveLebanonLocation(input);
  if (!resolved.area && !resolved.city && resolved.lat === null) {
    window.localStorage.removeItem(USER_LOCATION_STORAGE_KEY);
    return null;
  }
  const value: SavedUserLocation = {
    ...resolved,
    source: input.source,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(USER_LOCATION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage quota / restricted mode failures
  }
  return value;
}

export function clearSavedUserLocation(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(USER_LOCATION_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}
