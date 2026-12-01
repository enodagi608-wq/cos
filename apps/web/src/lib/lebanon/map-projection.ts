import { isWithinLebanonBounds } from './areas';

export const LEBANON_GEO_BOUNDS = {
  latMin: 33.04,
  latMax: 34.72,
  lngMin: 35.05,
  lngMax: 36.68,
  centerLat: 33.89,
  centerLng: 35.85,
} as const;

const COS_REF_LAT = Math.cos((33.88 * Math.PI) / 180);

/**
 * Simplified national boundary of Lebanon [lat, lng] tracing the Mediterranean
 * coastline from Ras el Naqoura north to Arida, then eastern border south to Mount Hermon.
 */
export const LEBANON_BORDER_POLYGON: ReadonlyArray<readonly [number, number]> = [
  // Mediterranean coast (South -> North)
  [33.094, 35.104], // Ras el Naqoura
  [33.271, 35.195], // Tyre
  [33.42, 35.275],  // Sarafand
  [33.56, 35.368],  // Sidon
  [33.72, 35.435],  // Damour
  [33.82, 35.47],   // Khaldeh
  [33.902, 35.474], // Ras Beirut
  [33.903, 35.515], // Beirut Port
  [33.982, 35.612], // Jounieh Bay
  [34.122, 35.644], // Jbeil / Byblos
  [34.255, 35.656], // Batroun
  [34.33, 35.695],  // Chekka
  [34.448, 35.812], // Tripoli / El Mina
  [34.638, 35.975], // Arida coast border
  // Northern & Eastern border (Akkar -> Hermel -> Bekaa -> Anti-Lebanon -> Mount Hermon -> South)
  [34.692, 36.22],
  [34.645, 36.38],
  [34.455, 36.52],  // Hermel northeast
  [34.18, 36.49],   // Qaa / Ras Baalbek
  [33.96, 36.29],   // East of Baalbek
  [33.76, 36.04],   // Aanjar / Masnaa
  [33.56, 35.98],   // Rashaya east
  [33.39, 35.84],   // Mount Hermon slope
  [33.28, 35.62],   // Shebaa / Hasbaya south
  [33.19, 35.55],   // Kfar Kila / Marjayoun
  [33.095, 35.43],  // Bint Jbeil south
  [33.08, 35.26],   // Rmeish / Alma el Chaab
];

export const LEBANON_REFERENCE_CITIES: ReadonlyArray<{
  id: string;
  nameEn: string;
  nameAr: string;
  lat: number;
  lng: number;
}> = [
  { id: 'tripoli', nameEn: 'Tripoli', nameAr: 'طرابلس', lat: 34.4367, lng: 35.8497 },
  { id: 'jbeil', nameEn: 'Byblos', nameAr: 'جبيل', lat: 34.123, lng: 35.6519 },
  { id: 'jounieh', nameEn: 'Jounieh', nameAr: 'جونيه', lat: 33.9808, lng: 35.6178 },
  { id: 'beirut', nameEn: 'Beirut', nameAr: 'بيروت', lat: 33.8938, lng: 35.5018 },
  { id: 'baalbek', nameEn: 'Baalbek', nameAr: 'بعلبك', lat: 34.0047, lng: 36.211 },
  { id: 'zahle', nameEn: 'Zahle', nameAr: 'زحلة', lat: 33.8463, lng: 35.902 },
  { id: 'sidon', nameEn: 'Sidon', nameAr: 'صيدا', lat: 33.5571, lng: 35.3729 },
  { id: 'nabatieh', nameEn: 'Nabatieh', nameAr: 'النبطية', lat: 33.3779, lng: 35.4839 },
  { id: 'tyre', nameEn: 'Tyre', nameAr: 'صور', lat: 33.2705, lng: 35.2038 },
];

export function clampLebanonCoords(lat: number, lng: number): { lat: number; lng: number } {
  return {
    lat: Math.min(LEBANON_GEO_BOUNDS.latMax, Math.max(LEBANON_GEO_BOUNDS.latMin, lat)),
    lng: Math.min(LEBANON_GEO_BOUNDS.lngMax, Math.max(LEBANON_GEO_BOUNDS.lngMin, lng)),
  };
}

/**
 * Aspect-corrected equirectangular projection locked to Lebanon bounds.
 */
export function projectLebanonCoord(
  lat: number,
  lng: number,
  width = 640,
  height = 760,
  padding = 28,
): { x: number; y: number } {
  const clamped = clampLebanonCoords(lat, lng);
  const lngSpanScaled = (LEBANON_GEO_BOUNDS.lngMax - LEBANON_GEO_BOUNDS.lngMin) * COS_REF_LAT;
  const latSpan = LEBANON_GEO_BOUNDS.latMax - LEBANON_GEO_BOUNDS.latMin;

  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const scale = Math.min(innerW / lngSpanScaled, innerH / latSpan);

  const mapW = lngSpanScaled * scale;
  const mapH = latSpan * scale;
  const offsetX = (width - mapW) / 2;
  const offsetY = (height - mapH) / 2;

  const x = offsetX + (clamped.lng - LEBANON_GEO_BOUNDS.lngMin) * COS_REF_LAT * scale;
  const y = offsetY + (LEBANON_GEO_BOUNDS.latMax - clamped.lat) * scale;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

/**
 * Converts SVG viewport coordinates back to [lat, lng], returning null if outside Lebanon.
 */
export function unprojectLebanonPoint(
  x: number,
  y: number,
  width = 640,
  height = 760,
  padding = 28,
): { lat: number; lng: number } | null {
  const lngSpanScaled = (LEBANON_GEO_BOUNDS.lngMax - LEBANON_GEO_BOUNDS.lngMin) * COS_REF_LAT;
  const latSpan = LEBANON_GEO_BOUNDS.latMax - LEBANON_GEO_BOUNDS.latMin;

  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const scale = Math.min(innerW / lngSpanScaled, innerH / latSpan);

  const mapW = lngSpanScaled * scale;
  const mapH = latSpan * scale;
  const offsetX = (width - mapW) / 2;
  const offsetY = (height - mapH) / 2;

  const lat = LEBANON_GEO_BOUNDS.latMax - (y - offsetY) / scale;
  const lng = LEBANON_GEO_BOUNDS.lngMin + (x - offsetX) / (COS_REF_LAT * scale);

  if (!isWithinLebanonBounds(lat, lng)) {
    return null;
  }

  return {
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
  };
}

/**
 * Converts kilometers to SVG pixels using Lebanon's mid-latitude metric scale.
 */
export function kmToLebanonSvgRadius(
  km: number,
  width = 640,
  height = 760,
  padding = 28,
): number {
  const lngSpanScaled = (LEBANON_GEO_BOUNDS.lngMax - LEBANON_GEO_BOUNDS.lngMin) * COS_REF_LAT;
  const latSpan = LEBANON_GEO_BOUNDS.latMax - LEBANON_GEO_BOUNDS.latMin;
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;
  const scale = Math.min(innerW / lngSpanScaled, innerH / latSpan);
  const degPerKm = 1 / 111.32;
  return Math.round(km * degPerKm * scale * 10) / 10;
}
