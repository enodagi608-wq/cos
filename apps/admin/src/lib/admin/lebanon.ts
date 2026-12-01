export const LEBANON_COUNTRY_NAME = 'Lebanon';
export const LEBANON_TIMEZONE = 'Asia/Beirut';

export interface AdminLebanonGovernorate {
  id: string;
  nameEn: string;
  nameAr: string;
}

export interface AdminLebanonArea {
  id: string;
  governorateId: string;
  nameEn: string;
  nameAr: string;
}

export const LEBANON_GOVERNORATES: AdminLebanonGovernorate[] = [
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

export const LEBANON_AREAS: AdminLebanonArea[] = [
  { id: 'hamra', governorateId: 'beirut', nameEn: 'Hamra', nameAr: 'الحمرا' },
  { id: 'achrafieh', governorateId: 'beirut', nameEn: 'Achrafieh', nameAr: 'الأشرفية' },
  { id: 'verdun', governorateId: 'beirut', nameEn: 'Verdun', nameAr: 'فردان' },
  { id: 'badaro', governorateId: 'beirut', nameEn: 'Badaro', nameAr: 'بدارو' },
  { id: 'ras-beirut', governorateId: 'beirut', nameEn: 'Ras Beirut', nameAr: 'رأس بيروت' },
  { id: 'hazmieh', governorateId: 'mount-lebanon', nameEn: 'Hazmieh', nameAr: 'الحازمية' },
  { id: 'baabda', governorateId: 'mount-lebanon', nameEn: 'Baabda', nameAr: 'بعبدا' },
  { id: 'sin-el-fil', governorateId: 'mount-lebanon', nameEn: 'Sin El Fil', nameAr: 'سن الفيل' },
  { id: 'antelias', governorateId: 'mount-lebanon', nameEn: 'Antelias', nameAr: 'أنطلياس' },
  { id: 'dbayeh', governorateId: 'mount-lebanon', nameEn: 'Dbayeh', nameAr: 'ضبية' },
  { id: 'aley', governorateId: 'mount-lebanon', nameEn: 'Aley', nameAr: 'عاليه' },
  { id: 'jounieh', governorateId: 'keserwan-jbeil', nameEn: 'Jounieh', nameAr: 'جونيه' },
  { id: 'kaslik', governorateId: 'keserwan-jbeil', nameEn: 'Kaslik', nameAr: 'الكسليك' },
  { id: 'jbeil', governorateId: 'keserwan-jbeil', nameEn: 'Jbeil (Byblos)', nameAr: 'جبيل' },
  { id: 'tripoli', governorateId: 'north-lebanon', nameEn: 'Tripoli', nameAr: 'طرابلس' },
  { id: 'zgharta', governorateId: 'north-lebanon', nameEn: 'Zgharta', nameAr: 'زغرتا' },
  { id: 'batroun', governorateId: 'north-lebanon', nameEn: 'Batroun', nameAr: 'البترون' },
  { id: 'halba', governorateId: 'akkar', nameEn: 'Halba', nameAr: 'حلبا' },
  { id: 'sidon', governorateId: 'south-lebanon', nameEn: 'Sidon (Saida)', nameAr: 'صيدا' },
  { id: 'tyre', governorateId: 'south-lebanon', nameEn: 'Tyre (Sour)', nameAr: 'صور' },
  { id: 'nabatieh', governorateId: 'nabatieh', nameEn: 'Nabatieh', nameAr: 'النبطية' },
  { id: 'zahle', governorateId: 'bekaa', nameEn: 'Zahle', nameAr: 'زحلة' },
  { id: 'chtaura', governorateId: 'bekaa', nameEn: 'Chtaura', nameAr: 'شتورا' },
  { id: 'baalbek', governorateId: 'baalbek-hermel', nameEn: 'Baalbek', nameAr: 'بعلبك' },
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
