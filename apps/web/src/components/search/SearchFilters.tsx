'use client';

import { useState } from 'react';
import { Filter, X } from 'lucide-react';
import { Drawer, Content } from 'vaul';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

interface FilterOption {
  value: string;
  label: string;
}

interface SearchFiltersProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (filters: SearchFilters) => void;
  current?: SearchFilters;
}

export interface SearchFilters {
  city?: string;
  specialty?: string;
  rating?: number;
  availability?: 'today' | 'this_week' | 'none';
}

const CITIES: FilterOption[] = [
  { value: 'Riyadh', label: 'Riyadh' },
  { value: 'Jeddah', label: 'Jeddah' },
  { value: 'Dammam', label: 'Dammam' },
  { value: 'Medina', label: 'Medina' },
  { value: 'Mecca', label: 'Mecca' },
];

const SPECIALTIES: FilterOption[] = [
  { value: 'general-medicine', label: 'General Medicine' },
  { value: 'dentistry', label: 'Dentistry' },
  { value: 'pediatrics', label: 'Pediatrics' },
  { value: 'dermatology', label: 'Dermatology' },
  { value: 'cardiology', label: 'Cardiology' },
  { value: 'orthopedics', label: 'Orthopedics' },
];

const RATINGS: FilterOption[] = [
  { value: '4', label: '4 stars & up' },
  { value: '3', label: '3 stars & up' },
];

const AVAILABILITY: FilterOption[] = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This week' },
];

export function SearchFilters({
  open,
  onOpenChange,
  onApply,
  current,
}: SearchFiltersProps) {
  const [city, setCity] = useState(current?.city ?? '');
  const [specialty, setSpecialty] = useState(current?.specialty ?? '');
  const [rating, setRating] = useState<SearchFilters['rating'] | null>(current?.rating ?? null);
  const [availability, setAvailability] = useState<SearchFilters['availability']>(current?.availability ?? 'none');

  const handleToggleCity = (value: string) => setCity(city === value ? '' : value);
  const handleToggleSpecialty = (value: string) => setSpecialty(specialty === value ? '' : value);
  const handleToggleRating = (value: string) => {
    const num = Number(value);
    setRating(rating != null && rating >= num ? null : num);
  };
  const handleToggleAvailability = (value: 'today' | 'this_week') =>
    setAvailability(availability === value ? 'none' : value);
  const handleReset = () => {
    setCity('');
    setSpecialty('');
    setRating(null);
    setAvailability('none');
  };
  const handleApply = () => {
    const filters: SearchFilters = {};
    if (city) filters.city = city;
    if (specialty) filters.specialty = specialty;
    if (rating != null) filters.rating = rating;
    if (availability !== 'none') filters.availability = availability;
    onApply(filters);
    onOpenChange(false);
  };

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} modal>
      <Content className="bg-white border border-slate-200 rounded-2xl shadow-xl p-0 w-[360px] dark:border-slate-800 dark:bg-slate-900">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            aria-label="Close filters"
          >
            <X className="h-5 w-5" />
          </button>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Filters</h3>
        </div>

        <div className="p-6 space-y-6">
          <section>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">City</p>
            <div className="grid grid-cols-2 gap-2">
              {CITIES.map((c) => (
                <Button
                  key={c.value}
                  type="button"
                  variant={city === c.value ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => handleToggleCity(c.value)}
                  className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {c.label}
                </Button>
              ))}
            </div>
          </section>

          <section>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Specialty</p>
            <div className="grid grid-cols-2 gap-2">
              {SPECIALTIES.map((s) => (
                <Button
                  key={s.value}
                  type="button"
                  variant={specialty === s.value ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => handleToggleSpecialty(s.value)}
                  className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {s.label}
                </Button>
              ))}
            </div>
          </section>

          <section>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Rating</p>
            <div className="flex gap-2">
              {RATINGS.map((r) => (
                <Button
                  key={r.value}
                  type="button"
                  variant={rating != null && rating >= Number(r.value) ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => handleToggleRating(r.value)}
                  className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {r.label}
                </Button>
              ))}
            </div>
          </section>

          <section>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">Availability</p>
            <div className="grid grid-cols-2 gap-2">
              {AVAILABILITY.map((a) => (
                <Button
                  key={a.value}
                  type="button"
                  variant={availability === a.value ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => handleToggleAvailability(a.value as 'today' | 'this_week')}
                  className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {a.label}
                </Button>
              ))}
            </div>
          </section>
        </div>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleReset} className="flex-1 text-xs">
              Reset
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleApply} className="flex-1 text-xs">
              Apply
            </Button>
          </div>
        </div>
      </Content>
    </Drawer.Root>
  );
}

interface FiltersTriggerProps {
  setOpen: (open: boolean) => void;
  activeCount: number;
}

export function FiltersTrigger({ setOpen, activeCount }: FiltersTriggerProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setOpen(true)}
      className="hidden md:flex items-center gap-2 px-3 py-2 text-sm text-slate-600 dark:text-slate-400"
      aria-label="Open filters"
    >
      <Filter className="h-4 w-4" />
      <span>Filters</span>
      {activeCount > 0 && (
        <Badge variant="primary" size="xs" className="ml-auto">
          {activeCount}
        </Badge>
      )}
    </Button>
  );
}
