'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/lib/i18n/config';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LebanonClinicsMap, type LebanonMapClinicPin } from '@/components/maps/LebanonClinicsMap';
import {
  LEBANON_AREAS,
  calculateDistanceKm,
  findLebanonArea,
  findNearestLebanonArea,
  isWithinLebanonBounds,
} from '@/lib/lebanon/areas';
import { readSavedUserLocation, resolveLebanonLocation, writeSavedUserLocation } from '@/lib/lebanon/user-location';
import { Building2, ExternalLink, Loader2, LocateFixed, MapPin, Navigation } from 'lucide-react';

interface NearbyClinicsMapPanelProps {
  clinicId?: string | null;
  mode?: 'reception' | 'patient';
}

interface SearchClinicRow {
  id: string;
  name: string;
  clinic_slug?: string | null;
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  address?: string | null;
  map_lat?: number | null;
  map_lng?: number | null;
  distance_km?: number | null;
}

const DEFAULT_LEBANON_COORDS = { lat: 33.8938, lng: 35.5018 }; // Beirut center

export function NearbyClinicsMapPanel({ clinicId = null, mode = 'reception' }: NearbyClinicsMapPanelProps) {
  const t = useTranslations();
  const locale = useLocale();
  const isAr = locale === 'ar';

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(DEFAULT_LEBANON_COORDS);
  const [locationLabel, setLocationLabel] = useState<string>('Beirut');
  const [selectedArea, setSelectedArea] = useState<string>('');
  const [radiusKm, setRadiusKm] = useState<string>('25');
  const [clinics, setClinics] = useState<LebanonMapClinicPin[]>([]);
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [geoWarning, setGeoWarning] = useState('');

  const loadNearbyClinics = useCallback(
    async (coords: { lat: number; lng: number }, radiusValue: string) => {
      if (!isWithinLebanonBounds(coords.lat, coords.lng)) {
        setGeoWarning(t('public.search.lebanonOnlyGeoNotice'));
        return;
      }

      setLoading(true);
      try {
        const params = new URLSearchParams({
          type: 'clinic',
          lat: String(coords.lat),
          lng: String(coords.lng),
          page_size: '50',
        });
        if (radiusValue !== 'all') {
          params.set('radius_km', radiusValue);
        }

        const [searchRes, ownClinicRes] = await Promise.all([
          fetch(`/api/public/search?${params.toString()}`, { cache: 'no-store' }),
          clinicId
            ? fetch(`/api/clinics/${clinicId}`, { cache: 'no-store' }).catch(() => null)
            : Promise.resolve(null),
        ]);

        const searchJson = (await searchRes.json().catch(() => ({}))) as { data?: SearchClinicRow[] };
        const rows = Array.isArray(searchJson.data) ? searchJson.data : [];

        const pinMap = new Map<string, LebanonMapClinicPin>();

        for (const row of rows) {
          if (
            typeof row.map_lat === 'number' &&
            typeof row.map_lng === 'number' &&
            isWithinLebanonBounds(row.map_lat, row.map_lng)
          ) {
            pinMap.set(row.id, {
              id: row.id,
              name: row.name,
              slug: row.clinic_slug ?? null,
              governorate: row.governorate ?? null,
              area: row.area ?? null,
              city: row.city ?? null,
              address: row.address ?? null,
              lat: row.map_lat,
              lng: row.map_lng,
              distanceKm:
                row.distance_km ?? calculateDistanceKm(coords.lat, coords.lng, row.map_lat, row.map_lng),
              isCurrentClinic: row.id === clinicId,
            });
          }
        }

        if (ownClinicRes && ownClinicRes.ok) {
          const own = (await ownClinicRes.json().catch(() => null)) as {
            id?: string;
            name?: string;
            slug?: string;
            governorate?: string | null;
            area?: string | null;
            city?: string | null;
            address?: string | null;
            map_lat?: number | null;
            map_lng?: number | null;
          } | null;

          if (own?.id && own.name) {
            const areaMatch = findLebanonArea(own.area ?? own.city);
            const ownLat = typeof own.map_lat === 'number' ? own.map_lat : areaMatch?.lat ?? null;
            const ownLng = typeof own.map_lng === 'number' ? own.map_lng : areaMatch?.lng ?? null;
            if (ownLat !== null && ownLng !== null && isWithinLebanonBounds(ownLat, ownLng)) {
              pinMap.set(own.id, {
                id: own.id,
                name: own.name,
                slug: own.slug ?? null,
                governorate: own.governorate ?? null,
                area: own.area ?? null,
                city: own.city ?? null,
                address: own.address ?? null,
                lat: ownLat,
                lng: ownLng,
                distanceKm: calculateDistanceKm(coords.lat, coords.lng, ownLat, ownLng),
                isCurrentClinic: true,
              });
            }
          }
        }

        const sortedPins = Array.from(pinMap.values()).sort((a, b) => {
          if (a.isCurrentClinic && !b.isCurrentClinic) return -1;
          if (!a.isCurrentClinic && b.isCurrentClinic) return 1;
          return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
        });
        setClinics(sortedPins);
      } finally {
        setLoading(false);
      }
    },
    [clinicId, t],
  );

  // Resolve initial user coordinates strictly within Lebanon
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      let initialCoords = DEFAULT_LEBANON_COORDS;
      let initialLabel = isAr ? 'بيروت' : 'Beirut';

      try {
        const locationEndpoint = mode === 'patient' ? '/api/public/auth/me' : '/api/profile';
        const profileRes = await fetch(locationEndpoint, { cache: 'no-store' });
        if (profileRes.ok) {
          const profileJson = (await profileRes.json()) as {
            data?: {
              governorate?: string | null;
              area?: string | null;
              city?: string | null;
              location_lat?: number | null;
              location_lng?: number | null;
              location?: {
                governorate?: string | null;
                area?: string | null;
                city?: string | null;
                location_lat?: number | null;
                location_lng?: number | null;
              };
            };
          };
          const d = mode === 'patient' ? profileJson.data?.location : profileJson.data;
          if (d) {
            const resolved = resolveLebanonLocation({
              governorate: d.governorate,
              area: d.area,
              city: d.city,
              lat: d.location_lat,
              lng: d.location_lng,
            });
            if (resolved.lat !== null && resolved.lng !== null && isWithinLebanonBounds(resolved.lat, resolved.lng)) {
              initialCoords = { lat: resolved.lat, lng: resolved.lng };
              const areaMatch = findLebanonArea(resolved.area);
              initialLabel = areaMatch
                ? isAr
                  ? areaMatch.nameAr
                  : areaMatch.nameEn
                : resolved.city ?? resolved.area ?? initialLabel;
              if (areaMatch) setSelectedArea(areaMatch.nameEn);
            }
          }
        }
      } catch {
        // Fallback to local saved location or clinic coordinates
      }

      if (initialCoords === DEFAULT_LEBANON_COORDS) {
        const localSaved = readSavedUserLocation();
        if (
          localSaved &&
          localSaved.lat !== null &&
          localSaved.lng !== null &&
          isWithinLebanonBounds(localSaved.lat, localSaved.lng)
        ) {
          initialCoords = { lat: localSaved.lat, lng: localSaved.lng };
          const areaMatch = findLebanonArea(localSaved.area);
          initialLabel = areaMatch
            ? isAr
              ? areaMatch.nameAr
              : areaMatch.nameEn
            : localSaved.city ?? localSaved.area ?? initialLabel;
          if (areaMatch) setSelectedArea(areaMatch.nameEn);
        }
      }

      if (!active) return;
      setUserCoords(initialCoords);
      setLocationLabel(initialLabel);
      void loadNearbyClinics(initialCoords, radiusKm);

      const hasExplicitLocation =
        initialCoords.lat !== DEFAULT_LEBANON_COORDS.lat ||
        initialCoords.lng !== DEFAULT_LEBANON_COORDS.lng;

      if (
        mode === 'patient' &&
        !hasExplicitLocation &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!active) return;
            const { latitude, longitude } = pos.coords;
            if (!isWithinLebanonBounds(latitude, longitude)) {
              setGeoWarning(t('public.search.lebanonOnlyGeoNotice'));
              return;
            }
            const next = { lat: latitude, lng: longitude };
            const nearest = findNearestLebanonArea(latitude, longitude).area;
            setUserCoords(next);
            setSelectedArea(nearest.nameEn);
            setLocationLabel(isAr ? nearest.nameAr : nearest.nameEn);
            writeSavedUserLocation({
              governorate: nearest.governorateId,
              area: nearest.nameEn,
              city: nearest.nameEn,
              lat: latitude,
              lng: longitude,
              source: 'gps',
            });
            void loadNearbyClinics(next, radiusKm);
          },
          () => {
            // Keep Beirut / area fallback silently if user declines automatic GPS prompt
          },
          { enableHighAccuracy: false, timeout: 6000 },
        );
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicId]);

  const handleUseDeviceGps = () => {
    setGeoWarning('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoWarning(t('public.search.geoUnsupported'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocating(false);
        if (!isWithinLebanonBounds(latitude, longitude)) {
          setGeoWarning(t('public.search.lebanonOnlyGeoNotice'));
          return;
        }
        const next = { lat: latitude, lng: longitude };
        const nearest = findNearestLebanonArea(latitude, longitude).area;
        setUserCoords(next);
        setSelectedArea(nearest.nameEn);
        setLocationLabel(isAr ? nearest.nameAr : nearest.nameEn);
        writeSavedUserLocation({
          governorate: nearest.governorateId,
          area: nearest.nameEn,
          city: nearest.nameEn,
          lat: latitude,
          lng: longitude,
          source: 'gps',
        });
        void loadNearbyClinics(next, radiusKm);
      },
      () => {
        setLocating(false);
        setGeoWarning(t('public.search.geoPermissionDenied'));
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const handleAreaChange = (areaName: string) => {
    setSelectedArea(areaName);
    setGeoWarning('');
    const matched = findLebanonArea(areaName);
    if (!matched) return;
    const next = { lat: matched.lat, lng: matched.lng };
    setUserCoords(next);
    setLocationLabel(isAr ? matched.nameAr : matched.nameEn);
    void loadNearbyClinics(next, radiusKm);
  };

  const handleRadiusChange = (nextRadius: string) => {
    setRadiusKm(nextRadius);
    void loadNearbyClinics(userCoords, nextRadius);
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('reception.nearbyMapTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t('reception.nearbyMapDesc', { area: locationLabel })} ·{' '}
                <span className="tabular-nums" dir="ltr">
                  {userCoords.lat.toFixed(4)}° N, {userCoords.lng.toFixed(4)}° E
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t('profile.area')}
              value={selectedArea}
              onChange={(e) => handleAreaChange(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">{t('profile.selectArea')}</option>
              {LEBANON_AREAS.map((area) => (
                <option key={area.id} value={area.nameEn}>
                  {isAr ? area.nameAr : area.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label={t('reception.nearbyMapRadius')}
              value={radiusKm}
              onChange={(e) => handleRadiusChange(e.target.value)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0E7A8B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="10">10 km</option>
              <option value="25">25 km</option>
              <option value="50">50 km</option>
              <option value="all">{t('public.search.allAreas')}</option>
            </select>

            <Button type="button" size="sm" onClick={handleUseDeviceGps} loading={locating}>
              <LocateFixed className="me-1.5 h-3.5 w-3.5" />
              {t('profile.useCurrentLocation')}
            </Button>
          </div>
        </div>

        {geoWarning && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
            {geoWarning}
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LebanonClinicsMap
            clinics={clinics}
            userCoords={userCoords}
            selectedClinicId={selectedClinicId}
            onSelectClinic={setSelectedClinicId}
            heightClassName="h-[420px] sm:h-[520px]"
          />
        </div>

        <Card className="flex h-[420px] flex-col p-4 sm:h-[520px]">
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t('reception.nearbyClinicsList')}
            </h3>
            <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {clinics.length}
            </span>
          </div>

          {loading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#0E7A8B] dark:text-[#3FA7B6]" />
            </div>
          ) : clinics.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="mb-2 h-6 w-6 text-slate-400" />
              <p>{t('reception.nearbyMapEmpty')}</p>
            </div>
          ) : (
            <ul className="flex-1 space-y-2 overflow-y-auto pe-1">
              {clinics.map((clinic, idx) => {
                const selected = clinic.id === selectedClinicId;
                return (
                  <li key={clinic.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedClinicId(clinic.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedClinicId(clinic.id);
                        }
                      }}
                      className={`w-full cursor-pointer rounded-xl border p-3 text-start transition-colors ${
                        selected
                          ? 'border-[#0E7A8B] bg-[#0E7A8B]/5 dark:border-[#3FA7B6] dark:bg-[#0E7A8B]/15'
                          : 'border-slate-200 bg-white hover:border-[#0E7A8B]/40 dark:border-slate-800 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <Building2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              clinic.isCurrentClinic
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-[#0E7A8B] dark:text-[#3FA7B6]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                              {idx === 0 && mode === 'patient' && clinic.distanceKm != null ? `#1 · ` : ''}
                              {clinic.name}
                              {clinic.isCurrentClinic ? ` (${isAr ? 'عيادتك' : 'Current'})` : ''}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {[clinic.area || clinic.city, clinic.address, 'Lebanon'].filter(Boolean).join(' · ')}
                            </p>
                            <p className="mt-0.5 text-[10px] tabular-nums text-slate-400" dir="ltr">
                              {clinic.lat.toFixed(4)}° N, {clinic.lng.toFixed(4)}° E
                            </p>
                          </div>
                        </div>
                        {clinic.distanceKm != null && (
                          <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {clinic.distanceKm} km
                          </span>
                        )}
                      </div>
                      {clinic.slug && (
                        <div className="mt-2.5 flex items-center justify-end gap-3 border-t border-slate-100 pt-2 dark:border-slate-800/80">
                          <Link
                            href={`/clinic/${clinic.slug}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0E7A8B] dark:text-slate-300 dark:hover:text-[#3FA7B6]"
                          >
                            <span>{t('public.doctor.viewProfile')}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          <Link
                            href={`/clinic/${clinic.slug}/book`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0E7A8B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B5E6B]"
                          >
                            <span>{t('public.clinic.bookNow')}</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
