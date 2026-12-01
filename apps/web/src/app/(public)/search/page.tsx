'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import {
  MapPin,
  Search,
  Stethoscope,
  Briefcase,
  Building2,
  Loader2,
  LocateFixed,
  Navigation,
  Map as MapIcon,
  List,
} from 'lucide-react';
import { Link } from '@/lib/i18n/config';
import { LebanonClinicsMap, type LebanonMapClinicPin } from '@/components/maps/LebanonClinicsMap';
import {
  LEBANON_AREAS,
  findGovernorate,
  findLebanonArea,
  isWithinLebanonBounds,
} from '@/lib/lebanon/areas';
import {
  readSavedUserLocation,
  resolveLebanonLocation,
  writeSavedUserLocation,
} from '@/lib/lebanon/user-location';

interface SearchResultItem {
  type: 'clinic' | 'doctor' | 'specialty' | 'service';
  id: string;
  name: string;
  name_ar?: string | null;
  clinic_slug?: string | null;
  clinic_name?: string | null;
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  address?: string | null;
  specialty?: string | null;
  duration_minutes?: number | null;
  price?: number | null;
  map_lat?: number | null;
  map_lng?: number | null;
  distance_km?: number | null;
}

function SearchInner() {
  const t = useTranslations('public.search');
  const locale = useLocale();
  const isAr = locale === 'ar';
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activeLocationLabel, setActiveLocationLabel] = useState<string>('');
  const [nearestAreaName, setNearestAreaName] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [showAreaFallback, setShowAreaFallback] = useState(false);
  const [selectedFallbackArea, setSelectedFallbackArea] = useState('');
  const [geoMessage, setGeoMessage] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  const runNearbySearch = useCallback(
    async (
      q: string,
      geo?: { lat: number; lng: number } | null,
      areaHint?: string | null,
    ) => {
      setLoading(true);
      setSearched(true);
      try {
        const params = new URLSearchParams({ type: 'all' });
        if (q.trim()) params.set('q', q.trim());
        if (geo) {
          params.set('lat', String(geo.lat));
          params.set('lng', String(geo.lng));
        } else if (areaHint) {
          const areaObj = findLebanonArea(areaHint);
          if (areaObj) {
            params.set('lat', String(areaObj.lat));
            params.set('lng', String(areaObj.lng));
          } else {
            params.set('area', areaHint);
          }
        }

        const res = await fetch(`/api/public/search?${params.toString()}`);
        const json = (await res.json()) as {
          data?: SearchResultItem[];
          total?: number;
          nearest_area?: { nameEn: string; nameAr: string; distanceKm: number } | null;
        };
        if (res.ok) {
          setResults(json.data ?? []);
          setTotal(json.total ?? 0);
          if (json.nearest_area) {
            setNearestAreaName(isAr ? json.nearest_area.nameAr : json.nearest_area.nameEn);
          } else {
            setNearestAreaName(null);
          }
        } else {
          setResults([]);
          setTotal(0);
        }
      } catch {
        setResults([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    [isAr],
  );

  const requestDeviceLocation = useCallback(
    (searchQuery: string) => {
      setGeoMessage('');
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGeoMessage(t('geoUnsupported'));
        setShowAreaFallback(true);
        return;
      }

      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          setLocating(false);
          if (!isWithinLebanonBounds(latitude, longitude)) {
            setGeoMessage(t('lebanonOnlyGeoNotice'));
            setShowAreaFallback(true);
            return;
          }
          const nextCoords = { lat: latitude, lng: longitude };
          setCoords(nextCoords);
          setShowAreaFallback(false);
          const saved = writeSavedUserLocation({ lat: latitude, lng: longitude, source: 'gps' });
          if (saved?.area) {
            const matched = findLebanonArea(saved.area);
            setActiveLocationLabel(matched ? (isAr ? matched.nameAr : matched.nameEn) : saved.area);
          }
          void runNearbySearch(searchQuery, nextCoords);
        },
        () => {
          setLocating(false);
          setGeoMessage(t('geoPermissionDenied'));
          setShowAreaFallback(true);
        },
        { enableHighAccuracy: false, timeout: 8000 },
      );
    },
    [isAr, runNearbySearch, t],
  );

  useEffect(() => {
    let active = true;
    const initialQ = searchParams.get('q') ?? '';
    const initialAreaParam = searchParams.get('area') ?? searchParams.get('location') ?? '';

    const init = async () => {
      // 1. Respect explicit area/location URL param if linked externally
      if (initialAreaParam) {
        const resolved = resolveLebanonLocation({ area: initialAreaParam, city: initialAreaParam });
        if (resolved.lat !== null && resolved.lng !== null) {
          const nextCoords = { lat: resolved.lat, lng: resolved.lng };
          if (!active) return;
          setCoords(nextCoords);
          setActiveLocationLabel(resolved.city ?? resolved.area ?? initialAreaParam);
          void runNearbySearch(initialQ, nextCoords, resolved.area);
          return;
        }
      }

      // 2. Check signed-in user's saved dashboard/patient location
      try {
        const meRes = await fetch('/api/public/auth/me', { cache: 'no-store' });
        if (meRes.ok) {
          const meJson = (await meRes.json()) as {
            data?: {
              location?: {
                governorate?: string | null;
                area?: string | null;
                city?: string | null;
                location_lat?: number | null;
                location_lng?: number | null;
              };
            };
          };
          const loc = meJson.data?.location;
          if (loc && (loc.area || loc.city || (loc.location_lat && loc.location_lng))) {
            const resolved = resolveLebanonLocation({
              governorate: loc.governorate,
              area: loc.area,
              city: loc.city,
              lat: loc.location_lat,
              lng: loc.location_lng,
            });
            if (resolved.lat !== null && resolved.lng !== null && active) {
              const nextCoords = { lat: resolved.lat, lng: resolved.lng };
              setCoords(nextCoords);
              const matched = findLebanonArea(resolved.area);
              setActiveLocationLabel(
                matched ? (isAr ? matched.nameAr : matched.nameEn) : (resolved.city ?? resolved.area ?? ''),
              );
              writeSavedUserLocation({ ...resolved, source: 'profile' });
              void runNearbySearch(initialQ, nextCoords, resolved.area);
              return;
            }
          }
        }
      } catch {
        // Ignore auth lookup errors on public search
      }

      // 3. Check locally saved location (from dashboard settings or prior GPS)
      const localLoc = readSavedUserLocation();
      if (localLoc && localLoc.lat !== null && localLoc.lng !== null && active) {
        const nextCoords = { lat: localLoc.lat, lng: localLoc.lng };
        setCoords(nextCoords);
        const matched = findLebanonArea(localLoc.area);
        setActiveLocationLabel(
          matched ? (isAr ? matched.nameAr : matched.nameEn) : (localLoc.city ?? localLoc.area ?? ''),
        );
        void runNearbySearch(initialQ, nextCoords, localLoc.area);
        return;
      }

      // 4. If browser already granted geolocation permission, auto-discover immediately
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          if (perm.state === 'granted' && active) {
            requestDeviceLocation(initialQ);
            return;
          }
        } catch {
          // Permissions API unavailable
        }
      }

      // 5. Run initial query search if user passed ?q=...
      if (initialQ && active) {
        void runNearbySearch(initialQ, null);
      }
    };

    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runNearbySearch(query, coords);
  };

  const handleFallbackAreaSelect = (areaName: string) => {
    setSelectedFallbackArea(areaName);
    if (!areaName) return;
    const areaObj = LEBANON_AREAS.find((a) => a.nameEn === areaName);
    if (!areaObj) return;
    const nextCoords = { lat: areaObj.lat, lng: areaObj.lng };
    setCoords(nextCoords);
    setGeoMessage('');
    setActiveLocationLabel(isAr ? areaObj.nameAr : areaObj.nameEn);
    writeSavedUserLocation({
      governorate: areaObj.governorateId,
      area: areaObj.nameEn,
      city: areaObj.nameEn,
      lat: areaObj.lat,
      lng: areaObj.lng,
      source: 'area',
    });
    void runNearbySearch(query, nextCoords);
  };

  const iconFor = (itemType: string) => {
    if (itemType === 'clinic') return <Building2 className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />;
    if (itemType === 'doctor') return <Stethoscope className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />;
    if (itemType === 'service') return <Briefcase className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />;
    return <MapPin className="h-5 w-5 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />;
  };

  const hrefFor = (item: SearchResultItem): string => {
    if (item.type === 'clinic') return `/clinic/${item.clinic_slug}`;
    if (item.type === 'doctor') return `/clinic/${item.clinic_slug}/doctors/${item.id}`;
    if (item.type === 'service') return `/clinic/${item.clinic_slug}/book?service=${encodeURIComponent(item.id)}`;
    return '/search';
  };

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E7A8B] focus:outline-none focus:ring-2 focus:ring-[#0E7A8B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500';

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16">
      <div className="mt-8 text-center">
        <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-xl border border-[#0E7A8B]/25 bg-[#0E7A8B]/5 px-3 py-1 text-xs font-medium text-[#0E7A8B] dark:border-[#3FA7B6]/30 dark:bg-[#0E7A8B]/15 dark:text-[#3FA7B6]">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('lebanonOnlyBadge')}</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('title')}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('smartLocationSubtitle')}</p>
      </div>

      {/* Location-First Smart Prompt */}
      <div className="mt-6 rounded-2xl border border-[#0E7A8B]/25 bg-white p-5 shadow-xs dark:border-[#3FA7B6]/25 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
              <Navigation className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {coords ? t('smartLocationActiveTitle') : t('smartLocationAskTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {nearestAreaName || activeLocationLabel
                  ? t('showingNearbyArea', { area: nearestAreaName || activeLocationLabel })
                  : t('smartLocationAskDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={locating}
              onClick={() => requestDeviceLocation(query)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7A8B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B5E6B] disabled:opacity-60"
            >
              {locating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LocateFixed className="h-3.5 w-3.5" />}
              <span>{coords ? t('refreshLocation') : t('shareLocation')}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAreaFallback((prev) => !prev)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t('changeCityButton')}
            </button>
          </div>
        </div>

        {(geoMessage || showAreaFallback) && (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            {geoMessage && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                {geoMessage}
              </p>
            )}
            {showAreaFallback && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label htmlFor="smart-fallback-area" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t('chooseCityFallback')}
                </label>
                <select
                  id="smart-fallback-area"
                  value={selectedFallbackArea}
                  onChange={(e) => handleFallbackAreaSelect(e.target.value)}
                  className={`${inputClass} sm:max-w-xs`}
                >
                  <option value="">{t('allAreas')}</option>
                  {LEBANON_AREAS.map((a) => (
                    <option key={a.id} value={a.nameEn}>
                      {isAr ? a.nameAr : a.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Minimal Search Input Only — Filters Hidden */}
      <form onSubmit={handleSubmit} className="mt-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              className={`${inputClass} ps-10`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('queryPlaceholder')}
              aria-label={t('query')}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="whitespace-nowrap rounded-xl bg-[#0E7A8B] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B5E6B] disabled:opacity-60"
          >
            {t('search')}
          </button>
        </div>
      </form>

      {loading && (
        <div className="mt-10 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#0E7A8B] dark:text-[#3FA7B6]" aria-label={t('loading')} />
        </div>
      )}

      {!loading && searched && results.length === 0 && (
        <div className="mt-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('noResults')}</p>
        </div>
      )}

      {!loading && results.length > 0 && (() => {
        const mapPins: LebanonMapClinicPin[] = results
          .filter(
            (item): item is SearchResultItem & { map_lat: number; map_lng: number } =>
              typeof item.map_lat === 'number' &&
              typeof item.map_lng === 'number' &&
              isWithinLebanonBounds(item.map_lat, item.map_lng),
          )
          .reduce<LebanonMapClinicPin[]>((acc, item) => {
            const key = item.clinic_slug || item.id;
            if (acc.some((p) => (p.slug || p.id) === key)) return acc;
            acc.push({
              id: item.id,
              name: item.clinic_name || item.name,
              slug: item.clinic_slug ?? null,
              governorate: item.governorate ?? null,
              area: item.area ?? null,
              city: item.city ?? null,
              address: item.address ?? null,
              lat: item.map_lat,
              lng: item.map_lng,
              distanceKm: item.distance_km ?? null,
            });
            return acc;
          }, []);

        return (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400 dark:text-slate-500">{t('resultsCount', { count: total })}</p>
              {mapPins.length > 0 && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      viewMode === 'list'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>{t('listView')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('map')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      viewMode === 'map'
                        ? 'bg-white text-[#0E7A8B] shadow-2xs dark:bg-slate-800 dark:text-[#3FA7B6]'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    <span>{t('mapView')}</span>
                  </button>
                </div>
              )}
            </div>

            {viewMode === 'map' && mapPins.length > 0 && (
              <div className="mt-3">
                <LebanonClinicsMap
                  clinics={mapPins}
                  userCoords={coords}
                  heightClassName="h-[380px] sm:h-[440px]"
                />
              </div>
            )}

            <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {results.map((item, idx) => {
                const gov = item.governorate ? findGovernorate(item.governorate) : null;
                const govLabel = gov ? (isAr ? gov.nameAr : gov.nameEn) : item.governorate;
                const placeParts = [
                  item.area || item.city,
                  govLabel && govLabel !== (item.area || item.city) ? govLabel : null,
                  item.address,
                ].filter(Boolean);

                return (
                  <li key={`${item.type}-${item.id}-${idx}`}>
                    <Link
                      href={hrefFor(item)}
                      className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E7A8B]/10 dark:bg-[#0E7A8B]/20">
                        {iconFor(item.type)}
                      </span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {t(`type.${item.type}`)}
                          {item.clinic_name ? ` · ${item.clinic_name}` : ''}
                          {item.duration_minutes ? ` · ${t('durationMinutes', { minutes: item.duration_minutes })}` : ''}
                        </span>
                        {(placeParts.length > 0 || (item.map_lat != null && item.map_lng != null)) && (
                          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {placeParts.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0 text-[#0E7A8B] dark:text-[#3FA7B6]" aria-hidden="true" />
                                <span>{placeParts.join(', ')}, Lebanon</span>
                              </span>
                            )}
                            {item.map_lat != null && item.map_lng != null && (
                              <span className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500" dir="ltr">
                                {item.map_lat.toFixed(4)}° N, {item.map_lng.toFixed(4)}° E
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                      {item.distance_km != null && (
                        <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium tabular-nums text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {item.distance_km} km
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        );
      })()}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchInner />
    </Suspense>
  );
}
