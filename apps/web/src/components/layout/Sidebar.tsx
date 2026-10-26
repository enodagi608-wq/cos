'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { cn } from '@/lib/utils/cn';
import { useAuth } from '@/providers/AuthProvider';
import { isRTL } from '@/lib/i18n/rtl';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Stethoscope,
  UserRound,
  FileText,
  ClipboardList,
  BarChart3,
  Settings,
  CreditCard,
  LifeBuoy,
  MessageSquareText,
  X,
  LogOut,
  Building2,
  ChevronRight,
} from 'lucide-react';

const navGroups = [
  {
    label: 'Operations',
    items: [
      { href: '/dashboard', label: 'nav.dashboard', icon: LayoutDashboard },
      { href: '/reception', label: 'nav.reception', icon: Users },
      { href: '/appointments', label: 'nav.appointments', icon: Calendar },
      { href: '/calendar', label: 'nav.calendar', icon: ClipboardList },
    ],
  },
  {
    label: 'Management',
    items: [
      { href: '/patients', label: 'nav.patients', icon: UserRound },
      { href: '/doctors', label: 'nav.doctors', icon: Stethoscope },
      { href: '/services', label: 'nav.services', icon: FileText },
      { href: '/communication', label: 'nav.communication', icon: MessageSquareText },
      { href: '/reports', label: 'nav.reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/settings', label: 'nav.settings', icon: Settings },
      { href: '/subscription', label: 'nav.subscription', icon: CreditCard },
      { href: '/support', label: 'nav.support', icon: LifeBuoy },
    ],
  },
];

interface SidebarProps {
  onCloseMobile?: () => void;
  isMobile?: boolean;
}

export function Sidebar({ onCloseMobile, isMobile = false }: SidebarProps) {
  const pathname = usePathname();
  const locale = useLocale();
  const rtl = isRTL(locale);
  const t = useTranslations();
  const { profile, signOut } = useAuth();

  const handleLinkClick = () => {
    if (isMobile && onCloseMobile) {
      onCloseMobile();
    }
  };

  const isActive = (href: string) =>
    href === '/dashboard'
      ? pathname === '/dashboard' || pathname === '/'
      : pathname.startsWith(href);

  return (
    <aside
      className={cn(
        'flex h-full w-64 flex-col bg-slate-950 text-white',
        rtl && 'rtl-flip-soft',
      )}
      dir={rtl ? 'rtl' : 'ltr'}
    >
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/8 px-4">
        <Link
          href="/dashboard"
          onClick={handleLinkClick}
          className="flex items-center gap-3 group"
        >
          {/* Logo mark */}
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 shadow-lg shadow-blue-500/30">
            <span className="text-sm font-black text-white tracking-tight">C</span>
            <div className="absolute inset-0 rounded-xl ring-1 ring-white/10" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-bold tracking-tight text-white">COS</span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-slate-500 mt-0.5">
              Clinic OS
            </span>
          </div>
        </Link>
        {isMobile && onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white transition-colors"
            aria-label="Close menu"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600 select-none">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={handleLinkClick}
                    className={cn(
                      'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                      active
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                        : 'text-slate-400 hover:bg-white/6 hover:text-slate-200',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4.5 w-4.5 shrink-0 transition-transform duration-150',
                        active
                          ? 'text-white'
                          : 'text-slate-500 group-hover:text-slate-300 group-hover:scale-105',
                      )}
                    />
                    <span className="flex-1 truncate">{t(item.label)}</span>
                    {active && (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-blue-300 opacity-70" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User/Clinic Footer */}
      <div className="shrink-0 border-t border-white/8 p-3">
        <div className="rounded-xl bg-white/4 border border-white/6 p-3">
          {/* Clinic Info */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 ring-1 ring-blue-500/20">
              <Building2 className="h-4 w-4 text-blue-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-200 leading-none">
                {profile?.clinic_name || 'My Clinic'}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 status-dot-live" />
                <span className="text-[10px] text-slate-500 capitalize">{profile?.role || 'active'}</span>
              </div>
            </div>
          </div>

          {/* User Row */}
          <div className="mt-3 flex items-center justify-between border-t border-white/6 pt-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {/* Avatar */}
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-violet-600 text-[10px] font-bold text-white">
                {(profile?.display_name || profile?.email || 'U').charAt(0).toUpperCase()}
              </div>
              <span className="truncate text-[11px] text-slate-400 max-w-[100px]">
                {profile?.display_name || profile?.email || 'Logged in'}
              </span>
            </div>
            <button
              onClick={() => { void signOut(); }}
              title="Sign out"
              aria-label="Sign out"
              className="flex items-center justify-center h-7 w-7 rounded-lg text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
