'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { useLocale } from 'next-intl';
import { Search, Users, Stethoscope, FileText, Calendar, X, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isRTL } from '@/lib/i18n/rtl';

interface SearchItem {
  id: string;
  name: string;
  type: 'patient' | 'doctor' | 'service' | 'appointment';
  subtitle: string;
  url: string;
}

interface SearchResponse {
  patients: SearchItem[];
  doctors: SearchItem[];
  services: SearchItem[];
  appointments: SearchItem[];
}

type CategoryKey = keyof typeof CATEGORY_CONFIG;

const CATEGORY_CONFIG = {
  patients: { icon: Users, label: 'Patients', color: 'text-[#2563EB]' },
  doctors: { icon: Stethoscope, label: 'Doctors', color: 'text-[#10B981]' },
  services: { icon: FileText, label: 'Services', color: 'text-[#F59E0B]' },
  appointments: { icon: Calendar, label: 'Appointments', color: 'text-[#8B5CF6]' },
} as const;

interface GlobalSearchProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function GlobalSearch({ open: controlledOpen, onOpenChange: controlledOnOpenChange }: GlobalSearchProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = useCallback(
    (value: boolean) => {
      if (!isControlled) setInternalOpen(value);
      controlledOnOpenChange?.(value);
    },
    [isControlled, controlledOnOpenChange],
  );

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const locale = useLocale();
  const rtl = isRTL(locale);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flatResults: (SearchItem & { category: CategoryKey })[] = [];
  if (results) {
    for (const key of Object.keys(CATEGORY_CONFIG) as CategoryKey[]) {
      const items = results[key];
      if (items?.length) {
        items.forEach((item) => {
          flatResults.push({ ...item, category: key });
        });
      }
    }
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setResults(null);
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (query.length < 2) {
      setResults(null);
      return;
    }

    setLoading(true);
    setSelectedIndex(0);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (res.ok) {
          setResults(await res.json());
        }
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const navigateTo = useCallback(
    (url: string) => {
      setOpen(false);
      router.push(url);
    },
    [router, setOpen],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, flatResults.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (flatResults[selectedIndex]) {
          navigateTo(flatResults[selectedIndex].url);
        }
        break;
    }
  };

  const hasResults = flatResults.length > 0;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          className={cn(
            'fixed z-50 w-full max-w-2xl rounded-2xl bg-white shadow-2xl focus:outline-none',
            'left-1/2 -translate-x-1/2 top-[15vh]',
            'max-sm:inset-0 max-sm:top-0 max-sm:rounded-none',
          )}
          onKeyDown={handleKeyDown}
          dir={rtl ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4">
            <Search className="h-5 w-5 shrink-0 text-[#64748B]" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patients, doctors, services, appointments..."
              className="h-14 w-full bg-transparent text-base text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
              autoComplete="off"
            />
            {query && (
              <button onClick={() => setQuery('')} className="shrink-0 text-[#64748B] hover:text-[#0F172A]">
                <X className="h-4 w-4" />
              </button>
            )}
            <kbd className="hidden shrink-0 rounded-md border border-[#E2E8F0] px-2 py-0.5 text-xs text-[#64748B] sm:inline-block">
              ESC
            </kbd>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-2">
            {loading && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-[#64748B]" />
              </div>
            )}

            {!loading && query.length >= 2 && !hasResults && (
              <div className="py-12 text-center">
                <p className="text-sm text-[#64748B]">
                  No results found for{' '}
                  <span className="font-medium text-[#0F172A]">&ldquo;{query}&rdquo;</span>
                </p>
              </div>
            )}

            {!loading && query.length < 2 && (
              <div className="py-12 text-center">
                <p className="text-sm text-[#64748B]">Type at least 2 characters to search</p>
              </div>
            )}

            {!loading && hasResults && (
              <div>
                {(Object.keys(CATEGORY_CONFIG) as CategoryKey[]).map((category) => {
                  const items = results?.[category];
                  if (!items?.length) return null;
                  const config = CATEGORY_CONFIG[category];
                  const Icon = config.icon;

                  return (
                    <div key={category}>
                      <div className={cn('flex items-center gap-2 px-3 py-2', rtl && 'flex-row-reverse')}>
                        <Icon className={cn('h-4 w-4', config.color)} />
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                          {config.label}
                        </span>
                      </div>
                      {items.map((item) => {
                        const flatIdx = flatResults.findIndex(
                          (r) => r.id === item.id && r.category === category,
                        );
                        const isSelected = flatIdx === selectedIndex;

                        return (
                          <button
                            key={`${category}-${item.id}`}
                            onClick={() => navigateTo(item.url)}
                            onMouseEnter={() => setSelectedIndex(flatIdx)}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                              isSelected ? 'bg-[#F1F5F9]' : 'hover:bg-[#F8FAFC]',
                              rtl && 'text-right',
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[#0F172A]">
                                <HighlightMatch text={item.name} query={query} />
                              </p>
                              <p className="truncate text-xs text-[#64748B]">{item.subtitle}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  if (!query) return text;

  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-[#2563EB]">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}
