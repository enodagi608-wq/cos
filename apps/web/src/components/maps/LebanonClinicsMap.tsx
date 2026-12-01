'use client';

import { useMemo, useState } from 'react';
import { useLocale } from 'next-intl';
import { Link } from '@/lib/i18n/config';
import { isWithinLebanonBounds } from '@/lib/lebanon/areas';
import {
  LEBANON_BORDER_POLYGON,
  LEBANON_REFERENCE_CITIES,
  kmToLebanonSvgRadius,
  projectLebanonCoord,
  unprojectLebanonPoint,
} from '@/lib/lebanon/map-projection';
import { Building2, ExternalLink, MapPin, Minus, Navigation, Plus, RotateCcw, X } from 'lucide-react';

export interface LebanonMapClinicPin {
  id: string;
  name: string;
  slug?: string | null;
  governorate?: string | null;
  area?: string | null;
  city?: string | null;
  address?: string | null;
  lat: number;
  lng: number;
  distanceKm?: number | null;
  isCurrentClinic?: boolean;
}

interface LebanonClinicsMapProps {
  clinics: LebanonMapClinicPin[];
  userCoords?: { lat: number; lng: number } | null;
  selectedClinicId?: string | null;
  onSelectClinic?: (clinicId: string | null) => void;
  /** Enables clicking inside Lebanon's bounds to place/update GPS coordinates (used in settings). */
  pickMode?: boolean;
  onPickCoordinates?: (coords: { lat: number; lng: number }) => void;
  heightClassName?: string;
}

const SVG_W = 640;
const SVG_H = 760;

export function LebanonClinicsMap({
  clinics,
  userCoords,
  selectedClinicId,
  onSelectClinic,
  pickMode = false,
  onPickCoordinates,
  heightClassName = 'h-[420px] sm:h-[500px]',
}: LebanonClinicsMapProps) {
  const locale = useLocale();
  const isAr = locale === 'ar';

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [pickWarning, setPickWarning] = useState(false);

  const activeSelectedId = selectedClinicId !== undefined ? selectedClinicId : internalSelectedId;
  const setActiveSelectedId = (id: string | null) => {
    if (onSelectClinic) onSelectClinic(id);
    else setInternalSelectedId(id);
  };

  // Filter pins strictly inside Lebanon geography
  const validClinics = useMemo(
    () => clinics.filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && isWithinLebanonBounds(c.lat, c.lng)),
    [clinics],
  );

  const validUserCoords = useMemo(() => {
    if (!userCoords) return null;
    if (!Number.isFinite(userCoords.lat) || !Number.isFinite(userCoords.lng)) return null;
    return isWithinLebanonBounds(userCoords.lat, userCoords.lng) ? userCoords : null;
  }, [userCoords]);

  const borderPath = useMemo(() => {
    const pts = LEBANON_BORDER_POLYGON.map(([lat, lng]) => projectLebanonCoord(lat, lng, SVG_W, SVG_H));
    if (pts.length === 0) return '';
    return pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
  }, []);

  const userPoint = useMemo(() => {
    if (!validUserCoords) return null;
    return projectLebanonCoord(validUserCoords.lat, validUserCoords.lng, SVG_W, SVG_H);
  }, [validUserCoords]);

  const radius10Px = useMemo(() => kmToLebanonSvgRadius(10, SVG_W, SVG_H), []);
  const radius25Px = useMemo(() => kmToLebanonSvgRadius(25, SVG_W, SVG_H), []);

  const selectedClinic = useMemo(
    () => validClinics.find((c) => c.id === activeSelectedId) ?? null,
    [validClinics, activeSelectedId],
  );

  const focusPoint = useMemo(() => {
    if (selectedClinic) return projectLebanonCoord(selectedClinic.lat, selectedClinic.lng, SVG_W, SVG_H);
    if (userPoint) return userPoint;
    return { x: SVG_W / 2, y: SVG_H / 2 };
  }, [selectedClinic, userPoint]);

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pickMode || !onPickCoordinates) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const normX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const normY = ((e.clientY - rect.top) / rect.height) * SVG_H;

    // Account for current zoom transform around view center
    const cx = SVG_W / 2;
    const cy = SVG_H / 2;
    const rawX = (normX - cx - pan.x) / zoom + cx;
    const rawY = (normY - cy - pan.y) / zoom + cy;

    const coords = unprojectLebanonPoint(rawX, rawY, SVG_W, SVG_H);
    if (!coords) {
      setPickWarning(true);
      return;
    }
    setPickWarning(false);
    onPickCoordinates(coords);
  };

  const shiftPan = (dx: number, dy: number) => {
    setPan((prev) => ({
      x: Math.max(-220, Math.min(220, prev.x + dx)),
      y: Math.max(-260, Math.min(260, prev.y + dy)),
    }));
  };

  const transformStyle = `translate(${SVG_W / 2 + pan.x}, ${SVG_H / 2 + pan.y}) scale(${zoom}) translate(${-SVG_W / 2}, ${-SVG_H / 2})`;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-sky-50/70 dark:border-slate-800 dark:bg-slate-950 ${heightClassName}`}
    >
      {/* Top-start Lebanon Lock Badge */}
      <div className="pointer-events-none absolute start-3 top-3 z-10 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200">
          <MapPin className="h-3.5 w-3.5 text-[#0E7A8B] dark:text-[#3FA7B6]" />
          <span>{isAr ? 'خريطة لبنان' : 'Lebanon Map View'}</span>
          <span className="tabular-nums text-slate-400">· {validClinics.length}</span>
        </div>
        {pickMode && (
          <div className="rounded-xl border border-[#0E7A8B]/30 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#0E7A8B] shadow-xs dark:bg-slate-900/95 dark:text-[#3FA7B6]">
            {isAr ? 'انقر على الخريطة لتحديد إحداثيات العيادة' : 'Click inside Lebanon to place clinic pin'}
          </div>
        )}
      </div>

      {/* Top-end Zoom & Focus Controls */}
      <div className="absolute end-3 top-3 z-10 flex flex-col gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-xs backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3.2, Math.round((z + 0.4) * 10) / 10))}
          title={isAr ? 'تكبير' : 'Zoom in'}
          aria-label={isAr ? 'تكبير' : 'Zoom in'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.4) * 10) / 10))}
          title={isAr ? 'تصغير' : 'Zoom out'}
          aria-label={isAr ? 'تصغير' : 'Zoom out'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        {userPoint && (
          <button
            type="button"
            onClick={() => {
              const targetZoom = Math.max(zoom, 1.8);
              setZoom(targetZoom);
              setPan({
                x: (SVG_W / 2 - focusPoint.x) * targetZoom * 0.6,
                y: (SVG_H / 2 - focusPoint.y) * targetZoom * 0.6,
              });
            }}
            title={isAr ? 'تركيز على موقعي' : 'Center on my coordinates'}
            aria-label={isAr ? 'تركيز على موقعي' : 'Center on my coordinates'}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#0E7A8B] transition-colors hover:bg-[#0E7A8B]/10 dark:text-[#3FA7B6]"
          >
            <Navigation className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={handleResetView}
          title={isAr ? 'إعادة ضبط الخريطة' : 'Reset Lebanon view'}
          aria-label={isAr ? 'إعادة ضبط الخريطة' : 'Reset Lebanon view'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Subtle Pan Arrows when zoomed in */}
      {zoom > 1 && (
        <div className="absolute bottom-3 end-3 z-10 grid grid-cols-3 gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 text-[10px] shadow-xs dark:border-slate-700 dark:bg-slate-900/95">
          <span />
          <button type="button" onClick={() => shiftPan(0, 60)} className="h-5 w-5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">▲</button>
          <span />
          <button type="button" onClick={() => shiftPan(60, 0)} className="h-5 w-5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">◀</button>
          <button type="button" onClick={handleResetView} className="h-5 w-5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">•</button>
          <button type="button" onClick={() => shiftPan(-60, 0)} className="h-5 w-5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">▶</button>
          <span />
          <button type="button" onClick={() => shiftPan(0, -60)} className="h-5 w-5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">▼</button>
          <span />
        </div>
      )}

      {/* Interactive Lebanon SVG Canvas */}
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className={`h-full w-full select-none ${pickMode ? 'cursor-crosshair' : ''}`}
        role="img"
        aria-label={isAr ? 'خريطة العيادات في لبنان' : 'Interactive map of clinics in Lebanon'}
        onClick={handleSvgClick}
      >
        <defs>
          <linearGradient id="cos-sea-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(14, 122, 139, 0.14)" />
            <stop offset="100%" stopColor="rgba(14, 122, 139, 0.02)" />
          </linearGradient>
        </defs>

        {/* Sea backdrop */}
        <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#cos-sea-grad)" />

        <g transform={transformStyle}>
          {/* Graticule lines for Lebanese latitude/longitude */}
          {[33.25, 33.5, 33.75, 34.0, 34.25, 34.5].map((latLine) => {
            const p1 = projectLebanonCoord(latLine, 35.05, SVG_W, SVG_H);
            const p2 = projectLebanonCoord(latLine, 36.68, SVG_W, SVG_H);
            return (
              <line
                key={`lat-${latLine}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="currentColor"
                className="text-slate-300/40 dark:text-slate-700/40"
                strokeDasharray="3 5"
                strokeWidth={0.8}
              />
            );
          })}
          {[35.25, 35.5, 35.75, 36.0, 36.25, 36.5].map((lngLine) => {
            const p1 = projectLebanonCoord(33.04, lngLine, SVG_W, SVG_H);
            const p2 = projectLebanonCoord(34.72, lngLine, SVG_W, SVG_H);
            return (
              <line
                key={`lng-${lngLine}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="currentColor"
                className="text-slate-300/40 dark:text-slate-700/40"
                strokeDasharray="3 5"
                strokeWidth={0.8}
              />
            );
          })}

          {/* Lebanon National Territory */}
          <path
            d={borderPath}
            className="fill-white stroke-[#0E7A8B]/55 dark:fill-slate-900 dark:stroke-[#3FA7B6]/55"
            strokeWidth={2 / zoom}
            strokeLinejoin="round"
          />

          {/* Mediterranean Sea Label */}
          <text
            x={86}
            y={310}
            transform="rotate(-70 86 310)"
            className="fill-[#0E7A8B]/45 text-[11px] font-semibold tracking-widest uppercase dark:fill-[#3FA7B6]/40"
          >
            {isAr ? 'البحر الأبيض المتوسط' : 'MEDITERRANEAN SEA'}
          </text>

          {/* Reference Lebanese Cities */}
          {LEBANON_REFERENCE_CITIES.map((city) => {
            const pt = projectLebanonCoord(city.lat, city.lng, SVG_W, SVG_H);
            return (
              <g key={city.id} transform={`translate(${pt.x}, ${pt.y})`} className="pointer-events-none">
                <circle r={2.2 / zoom} className="fill-slate-400/70 dark:fill-slate-500/70" />
                <text
                  x={6 / zoom}
                  y={3 / zoom}
                  style={{ fontSize: `${10 / zoom}px` }}
                  className="fill-slate-500/80 font-medium dark:fill-slate-400/80"
                >
                  {isAr ? city.nameAr : city.nameEn}
                </text>
              </g>
            );
          })}

          {/* Distance Rings around User GPS Coordinates */}
          {userPoint && (
            <g className="pointer-events-none">
              <circle
                cx={userPoint.x}
                cy={userPoint.y}
                r={radius25Px}
                fill="none"
                stroke="#0E7A8B"
                strokeOpacity={0.22}
                strokeWidth={1.2 / zoom}
                strokeDasharray="5 4"
              />
              <circle
                cx={userPoint.x}
                cy={userPoint.y}
                r={radius10Px}
                fill="#0E7A8B"
                fillOpacity={0.07}
                stroke="#0E7A8B"
                strokeOpacity={0.4}
                strokeWidth={1.2 / zoom}
              />
            </g>
          )}

          {/* Clinic Pins */}
          {validClinics.map((clinic) => {
            const pt = projectLebanonCoord(clinic.lat, clinic.lng, SVG_W, SVG_H);
            const selected = clinic.id === activeSelectedId;
            const pinRadius = (selected ? 10 : clinic.isCurrentClinic ? 9 : 7.5) / zoom;
            return (
              <g
                key={clinic.id}
                transform={`translate(${pt.x}, ${pt.y})`}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSelectedId(clinic.id);
                }}
              >
                {(selected || clinic.isCurrentClinic) && (
                  <circle
                    r={pinRadius * 1.75}
                    className={clinic.isCurrentClinic ? 'fill-emerald-500/20' : 'fill-[#0E7A8B]/20'}
                  />
                )}
                <circle
                  r={pinRadius}
                  className={
                    clinic.isCurrentClinic
                      ? 'fill-emerald-600 stroke-white dark:fill-emerald-500 dark:stroke-slate-950'
                      : selected
                        ? 'fill-amber-500 stroke-white dark:stroke-slate-950'
                        : 'fill-[#0E7A8B] stroke-white hover:fill-[#0B5E6B] dark:fill-[#3FA7B6] dark:stroke-slate-950'
                  }
                  strokeWidth={2 / zoom}
                />
                {selected && (
                  <g transform={`translate(0, ${-15 / zoom})`}>
                    <text
                      textAnchor="middle"
                      style={{ fontSize: `${11 / zoom}px` }}
                      className="fill-slate-900 font-bold dark:fill-white"
                    >
                      {clinic.name}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* User GPS Marker */}
          {userPoint && (
            <g transform={`translate(${userPoint.x}, ${userPoint.y})`} className="pointer-events-none">
              <circle r={13 / zoom} className="fill-blue-500/20" />
              <circle
                r={5.5 / zoom}
                className="fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-slate-950"
                strokeWidth={2 / zoom}
              />
            </g>
          )}
        </g>
      </svg>

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-3 start-3 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-300">
        {userPoint && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-blue-500/30" />
            {isAr ? 'موقعك' : 'Your Location'}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#0E7A8B] dark:bg-[#3FA7B6]" />
          {isAr ? 'العيادات القريبة' : 'Nearby Clinics'}
        </span>
        {validClinics.some((c) => c.isCurrentClinic) && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-600" />
            {isAr ? 'عيادتك' : 'Your Clinic'}
          </span>
        )}
      </div>

      {/* Out-of-bounds click feedback when picking */}
      {pickMode && pickWarning && (
        <div className="absolute bottom-12 start-3 z-10 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/90 dark:text-amber-300">
          {isAr ? 'يرجى تحديد نقطة داخل الحدود الجغرافية للبنان.' : 'Select a point strictly inside Lebanon bounds (33.04–34.72° N, 35.05–36.68° E).'}
        </div>
      )}

      {/* Selected Clinic Floating Info Card */}
      {selectedClinic && !pickMode && (
        <div className="absolute inset-x-3 bottom-12 z-20 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-md backdrop-blur-xs sm:inset-x-auto sm:start-3 sm:w-80 dark:border-slate-700 dark:bg-slate-900/95">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0E7A8B]/10 text-[#0E7A8B] dark:bg-[#0E7A8B]/20 dark:text-[#3FA7B6]">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{selectedClinic.name}</p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {[selectedClinic.area || selectedClinic.city, selectedClinic.address, 'Lebanon']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-400 dark:text-slate-500" dir="ltr">
                  {selectedClinic.lat.toFixed(4)}° N, {selectedClinic.lng.toFixed(4)}° E
                  {selectedClinic.distanceKm != null ? ` · ${selectedClinic.distanceKm} km` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveSelectedId(null)}
              aria-label="Close"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {selectedClinic.slug && (
            <div className="mt-2 flex justify-end border-t border-slate-100 pt-2 dark:border-slate-800">
              <Link
                href={`/clinic/${selectedClinic.slug}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
              >
                <span>{isAr ? 'عرض ملف العيادة' : 'View clinic profile'}</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
