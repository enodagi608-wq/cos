export interface LebanonGovernorate {
  id: string;
  nameEn: string;
  nameAr: string;
}

export interface LebanonArea {
  id: string;
  governorateId: string;
  nameEn: string;
  nameAr: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export const LEBANON_COUNTRY_NAME = 'Lebanon';
export const LEBANON_COUNTRY_CODE = 'LB';
export const LEBANON_TIMEZONE = 'Asia/Beirut';
export const LEBANON_CURRENCIES = ['USD', 'LBP'] as const;

export const LEBANON_GOVERNORATES: LebanonGovernorate[] = [
  { id: 'beirut', nameEn: 'Beirut', nameAr: 'بيروت' },
  { id: 'mount-lebanon', nameEn: 'Mount Lebanon', nameAr: 'جبل لبنان' },
  { id: 'keserwan-jbeil', nameEn: 'Keserwan-Jbeil', nameAr: 'كسروان - جبيل' },
  { id: 'north-lebanon', nameEn: 'North Lebanon', nameAr: 'لبنان الشمالي' },
  { id: 'akkar', nameEn: 'Akkar', nameAr: 'عكار' },
  { id: 'south-lebanon', nameEn: 'South Lebanon', nameAr: 'لبنان الجنوبي' },
  { id: 'nabatieh', nameEn: 'Nabatieh', nameAr: 'النبطية' },
  { id: 'bekaa', nameEn: 'Bekaa', nameAr: 'البقاع' },
  { id: 'baalbek-hermel', nameEn: 'Baalbek-Hermel', nameAr: 'بعلبك - الهرمل' },
];

export const LEBANON_AREAS: LebanonArea[] = [
  // Beirut
  { id: 'hamra', governorateId: 'beirut', nameEn: 'Hamra', nameAr: 'الحمرا', lat: 33.8966, lng: 35.4823, aliases: ['Al Hamra', 'راس الحمرا'] },
  { id: 'achrafieh', governorateId: 'beirut', nameEn: 'Achrafieh', nameAr: 'الأشرفية', lat: 33.8886, lng: 35.5191, aliases: ['Ashrafieh', 'Sassine'] },
  { id: 'verdun', governorateId: 'beirut', nameEn: 'Verdun', nameAr: 'فردان', lat: 33.8872, lng: 35.4828 },
  { id: 'badaro', governorateId: 'beirut', nameEn: 'Badaro', nameAr: 'بدارو', lat: 33.8736, lng: 35.5162 },
  { id: 'ras-beirut', governorateId: 'beirut', nameEn: 'Ras Beirut', nameAr: 'رأس بيروت', lat: 33.9019, lng: 35.4754 },
  { id: 'ain-el-mreisseh', governorateId: 'beirut', nameEn: 'Ain El Mreisseh', nameAr: 'عين المريسة', lat: 33.9006, lng: 35.4892 },
  { id: 'mar-mikhael', governorateId: 'beirut', nameEn: 'Mar Mikhael', nameAr: 'مار مخايل', lat: 33.8977, lng: 35.5248, aliases: ['Gemmayzeh'] },
  { id: 'clemenceau', governorateId: 'beirut', nameEn: 'Clemenceau', nameAr: 'كليمنصو', lat: 33.8979, lng: 35.4926 },
  { id: 'tariq-el-jdideh', governorateId: 'beirut', nameEn: 'Tariq El Jdideh', nameAr: 'طريق الجديدة', lat: 33.8726, lng: 35.4959 },
  { id: 'mazraa', governorateId: 'beirut', nameEn: 'Mazraa', nameAr: 'المزرعة', lat: 33.8809, lng: 35.4981 },

  // Mount Lebanon
  { id: 'hazmieh', governorateId: 'mount-lebanon', nameEn: 'Hazmieh', nameAr: 'الحازمية', lat: 33.8548, lng: 35.5398 },
  { id: 'baabda', governorateId: 'mount-lebanon', nameEn: 'Baabda', nameAr: 'بعبدا', lat: 33.8339, lng: 35.5442 },
  { id: 'hadath', governorateId: 'mount-lebanon', nameEn: 'Hadath', nameAr: 'الحدث', lat: 33.8364, lng: 35.5284 },
  { id: 'sin-el-fil', governorateId: 'mount-lebanon', nameEn: 'Sin El Fil', nameAr: 'سن الفيل', lat: 33.8768, lng: 35.5378 },
  { id: 'dekwaneh', governorateId: 'mount-lebanon', nameEn: 'Dekwaneh', nameAr: 'الدكوانة', lat: 33.8819, lng: 35.5484 },
  { id: 'antelias', governorateId: 'mount-lebanon', nameEn: 'Antelias', nameAr: 'أنطلياس', lat: 33.9143, lng: 35.5882 },
  { id: 'dbayeh', governorateId: 'mount-lebanon', nameEn: 'Dbayeh', nameAr: 'ضبية', lat: 33.9372, lng: 35.5951 },
  { id: 'jal-el-dib', governorateId: 'mount-lebanon', nameEn: 'Jal El Dib', nameAr: 'جل الديب', lat: 33.9073, lng: 35.5762 },
  { id: 'mansourieh', governorateId: 'mount-lebanon', nameEn: 'Mansourieh', nameAr: 'المنصورية', lat: 33.8539, lng: 35.5653 },
  { id: 'brummana', governorateId: 'mount-lebanon', nameEn: 'Brummana', nameAr: 'برمانا', lat: 33.8861, lng: 35.6368, aliases: ['Broummana'] },
  { id: 'aley', governorateId: 'mount-lebanon', nameEn: 'Aley', nameAr: 'عاليه', lat: 33.8053, lng: 35.6003 },
  { id: 'bhamdoun', governorateId: 'mount-lebanon', nameEn: 'Bhamdoun', nameAr: 'بحمدون', lat: 33.7931, lng: 35.6498 },
  { id: 'chouf', governorateId: 'mount-lebanon', nameEn: 'Chouf / Beiteddine', nameAr: 'الشوف / بيت الدين', lat: 33.6947, lng: 35.5806, aliases: ['Deir el Qamar', 'Baakline'] },
  { id: 'dahieh', governorateId: 'mount-lebanon', nameEn: 'Chiyah / Ghobeiry', nameAr: 'الشياح / الغبيري', lat: 33.8543, lng: 35.5056 },

  // Keserwan-Jbeil
  { id: 'jounieh', governorateId: 'keserwan-jbeil', nameEn: 'Jounieh', nameAr: 'جونيه', lat: 33.9808, lng: 35.6178 },
  { id: 'kaslik', governorateId: 'keserwan-jbeil', nameEn: 'Kaslik', nameAr: 'الكسليك', lat: 33.9672, lng: 35.6147 },
  { id: 'zouk-mosbeh', governorateId: 'keserwan-jbeil', nameEn: 'Zouk Mosbeh', nameAr: 'ذوق مصبح', lat: 33.9597, lng: 35.6226 },
  { id: 'ajaltoun', governorateId: 'keserwan-jbeil', nameEn: 'Ajaltoun', nameAr: 'عجلتون', lat: 33.9675, lng: 35.6873 },
  { id: 'jbeil', governorateId: 'keserwan-jbeil', nameEn: 'Jbeil (Byblos)', nameAr: 'جبيل', lat: 34.123, lng: 35.6519, aliases: ['Byblos', 'Jbeil'] },

  // North Lebanon
  { id: 'tripoli', governorateId: 'north-lebanon', nameEn: 'Tripoli', nameAr: 'طرابلس', lat: 34.4367, lng: 35.8497, aliases: ['Trablous'] },
  { id: 'el-mina', governorateId: 'north-lebanon', nameEn: 'El Mina', nameAr: 'الميناء', lat: 34.4517, lng: 35.8165 },
  { id: 'zgharta', governorateId: 'north-lebanon', nameEn: 'Zgharta', nameAr: 'زغرتا', lat: 34.3986, lng: 35.8936, aliases: ['Ehden'] },
  { id: 'batroun', governorateId: 'north-lebanon', nameEn: 'Batroun', nameAr: 'البترون', lat: 34.2553, lng: 35.6581 },
  { id: 'koura', governorateId: 'north-lebanon', nameEn: 'Koura / Amioun', nameAr: 'الكورة / أميون', lat: 34.3006, lng: 35.8089, aliases: ['Amioun'] },

  // Akkar
  { id: 'halba', governorateId: 'akkar', nameEn: 'Halba', nameAr: 'حلبا', lat: 34.5428, lng: 36.0797 },
  { id: 'kobayat', governorateId: 'akkar', nameEn: 'Kobayat', nameAr: 'القبيات', lat: 34.5664, lng: 36.2775 },

  // South Lebanon
  { id: 'sidon', governorateId: 'south-lebanon', nameEn: 'Sidon (Saida)', nameAr: 'صيدا', lat: 33.5571, lng: 35.3729, aliases: ['Saida', 'Sidon'] },
  { id: 'tyre', governorateId: 'south-lebanon', nameEn: 'Tyre (Sour)', nameAr: 'صور', lat: 33.2705, lng: 35.2038, aliases: ['Sour', 'Tyre'] },
  { id: 'jezzine', governorateId: 'south-lebanon', nameEn: 'Jezzine', nameAr: 'جزين', lat: 33.5419, lng: 35.5844 },

  // Nabatieh
  { id: 'nabatieh', governorateId: 'nabatieh', nameEn: 'Nabatieh', nameAr: 'النبطية', lat: 33.3779, lng: 35.4839 },
  { id: 'bint-jbeil', governorateId: 'nabatieh', nameEn: 'Bint Jbeil', nameAr: 'بنت جبيل', lat: 33.1194, lng: 35.4331 },
  { id: 'marjayoun', governorateId: 'nabatieh', nameEn: 'Marjayoun', nameAr: 'مرجعيون', lat: 33.3606, lng: 35.5914 },

  // Bekaa
  { id: 'zahle', governorateId: 'bekaa', nameEn: 'Zahle', nameAr: 'زحلة', lat: 33.8463, lng: 35.902, aliases: ['Zahlé'] },
  { id: 'chtaura', governorateId: 'bekaa', nameEn: 'Chtaura', nameAr: 'شتورا', lat: 33.8167, lng: 35.85 },
  { id: 'anjar', governorateId: 'bekaa', nameEn: 'Anjar', nameAr: 'عنجر', lat: 33.7297, lng: 35.9317 },

  // Baalbek-Hermel
  { id: 'baalbek', governorateId: 'baalbek-hermel', nameEn: 'Baalbek', nameAr: 'بعلبك', lat: 34.0047, lng: 36.211 },
  { id: 'hermel', governorateId: 'baalbek-hermel', nameEn: 'Hermel', nameAr: 'الهرمل', lat: 34.3944, lng: 36.3847 },
];

export function isLebanonCountry(country: string | null | undefined): boolean {
  if (!country) return true;
  const normalized = country.trim().toLowerCase();
  if (!normalized) return true;
  return (
    normalized === 'lebanon' ||
    normalized === 'lb' ||
    normalized === 'lbn' ||
    normalized === 'لبنان' ||
    normalized === 'الجمهورية اللبنانية' ||
    normalized === 'lebanese republic'
  );
}

export function normalizeLebanonCountry(country: string | null | undefined): string {
  if (!isLebanonCountry(country)) {
    throw new Error('COS currently operates exclusively in Lebanon');
  }
  return LEBANON_COUNTRY_NAME;
}

export function findGovernorate(query: string | null | undefined): LebanonGovernorate | null {
  if (!query) return null;
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return (
    LEBANON_GOVERNORATES.find(
      (g) => g.id === q || g.nameEn.toLowerCase() === q || g.nameAr.toLowerCase() === q
    ) ?? null
  );
}

export function findLebanonArea(query: string | null | undefined): LebanonArea | null {
  if (!query) return null;
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const exact = LEBANON_AREAS.find(
    (a) =>
      a.id === q ||
      a.nameEn.toLowerCase() === q ||
      a.nameAr.toLowerCase() === q ||
      a.aliases?.some((alias) => alias.toLowerCase() === q)
  );
  if (exact) return exact;

  return (
    LEBANON_AREAS.find(
      (a) =>
        a.nameEn.toLowerCase().includes(q) ||
        a.nameAr.toLowerCase().includes(q) ||
        a.aliases?.some((alias) => alias.toLowerCase().includes(q))
    ) ?? null
  );
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 10) / 10;
}

export function isWithinLebanonBounds(lat: number, lng: number): boolean {
  return lat >= 33.04 && lat <= 34.72 && lng >= 35.05 && lng <= 36.68;
}

export function findNearestLebanonArea(lat: number, lng: number): {
  area: LebanonArea;
  distanceKm: number;
} {
  const first = LEBANON_AREAS[0];
  if (!first) {
    throw new Error('LEBANON_AREAS cannot be empty');
  }

  let nearest: LebanonArea = first;
  let bestDistance = calculateDistanceKm(lat, lng, nearest.lat, nearest.lng);

  for (let i = 1; i < LEBANON_AREAS.length; i += 1) {
    const candidate = LEBANON_AREAS[i];
    if (!candidate) continue;
    const dist = calculateDistanceKm(lat, lng, candidate.lat, candidate.lng);
    if (dist < bestDistance) {
      bestDistance = dist;
      nearest = candidate;
    }
  }

  return { area: nearest, distanceKm: bestDistance };
}
