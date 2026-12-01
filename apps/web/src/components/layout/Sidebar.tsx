'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { cn } from '@/lib/utils/cn';
import { useAuth } from '@/providers/AuthProvider';
import { isRTL } from '@/lib/i18n/rtl';
import { usePlatformSettings } from '@/lib/usePlatformSettings';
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
  ChevronDown,
  Clock3,
  Activity,
  Check,
} from 'lucide-react';

type StaffNavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Array<'owner' | 'manager' | 'receptionist' | 'doctor' | 'nurse'>;
};

const navGroups: Array<{
  key: string;
  label: string;
  labelAr: string;
  items: StaffNavItem[];
}> = [
  {
    key: 'operations',
    label: 'Operations',
    labelAr: 'العمليات',
    items: [
      { href: '/dashboard', label: 'nav.dashboard', icon: LayoutDashboard, roles: ['owner', 'manager', 'receptionist'] },
      { href: '/reception', label: 'nav.reception', icon: Users, roles: ['owner', 'manager', 'receptionist'] },
      { href: '/doctor', label: 'nav.doctorWorkspace', icon: Activity, roles: ['owner', 'manager', 'doctor', 'nurse'] },
      { href: '/appointments', label: 'nav.appointments', icon: Calendar },
      { href: '/calendar', label: 'nav.calendar', icon: ClipboardList },
      { href: '/waitlist', label: 'nav.waitlist', icon: Clock3, roles: ['owner', 'manager', 'receptionist'] },
    ],
  },
  {
    key: 'management',
    label: 'Management',
    labelAr: 'الإدارة',
    items: [
      { href: '/patients', label: 'nav.patients', icon: UserRound },
      { href: '/doctors', label: 'nav.doctors', icon: Stethoscope, roles: ['owner', 'manager'] },
      { href: '/services', label: 'nav.services', icon: FileText, roles: ['owner', 'manager'] },
      { href: '/communication', label: 'nav.communication', icon: MessageSquareText, roles: ['owner', 'manager', 'receptionist'] },
      { href: '/reports', label: 'nav.reports', icon: BarChart3, roles: ['owner', 'manager'] },
    ],
  },
  {
    key: 'account',
    label: 'Account',
    labelAr: 'الحساب',
    items: [
      { href: '/settings', label: 'nav.settings', icon: Settings, roles: ['owner', 'manager'] },
      { href: '/subscription', label: 'nav.subscription', icon: CreditCard, roles: ['owner'] },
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
  const router = useRouter();
  const locale = useLocale();
  const rtl = isRTL(locale);
  const t = useTranslations();
  const { profile, signOut, switchClinic } = useAuth();
  const platform = usePlatformSettings();
  const [clinicMenuOpen, setClinicMenuOpen] = useState(false);
  const [switchingClinicId, setSwitchingClinicId] = useState<string | null>(null);

  const handleLinkClick = () => {
    if (isMobile && onCloseMobile) {
      onCloseMobile();
    }
  };

  const isActive = (href: string) =>
    href === '/dashboard'
      ? pathname === '/dashboard' || pathname === '/'
      : href === '/doctors'
        ? pathname === '/doctors' || pathname.startsWith('/doctors/')
        : pathname.startsWith(href);

  const handleSwitchClinic = async (clinicId: string) => {
    if (clinicId === profile?.clinic_id) {
      setClinicMenuOpen(false);
      return;
    }
    setSwitchingClinicId(clinicId);
    try {
      await switchClinic(clinicId);
      setClinicMenuOpen(false);
      router.refresh();
    } finally {
      setSwitchingClinicId(null);
    }
  };

  const clinics = profile?.clinics ?? [];
  const activeRole = profile?.role;
  const brandLabel = platform.platform_name || 'COS';
  const showCustomLogo = Boolean(platform.logo_url && platform.logo_url !== '/icon.svg');
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.roles || !activeRole || activeRole === 'super_admin' || activeRole === 'support') return true;
        return item.roles.includes(activeRole as 'owner' | 'manager' | 'receptionist' | 'doctor' | 'nurse');
      }),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <aside
      className={cn(
        'flex h-full w-64 flex-col bg-slate-950 text-white border-e border-slate-800/80',
      )}
      dir={rtl ? 'rtl' : 'ltr'}
    >
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link
          href={activeRole === 'doctor' || activeRole === 'nurse' ? '/doctor' : activeRole === 'receptionist' ? '/reception' : '/dashboard'}
          onClick={handleLinkClick}
          className="group flex items-center gap-3"
        >
          {showCustomLogo ? (
            <img
              src={platform.logo_url}
              alt={brandLabel}
              className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-sm"
            />
          ) : (
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0E7A8B] to-[#0B5E6B] shadow-sm">
              <span className="text-sm font-extrabold text-white tracking-tight">
                {brandLabel.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          <span className="truncate text-[15px] font-bold tracking-tight text-white">{brandLabel}</span>
        </Link>
        {isMobile && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.key}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500 select-none">
              {rtl ? group.labelAr : group.label}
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
                      'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#0E7A8B] text-white shadow-xs'
                        : 'text-slate-400 hover:bg-white/6 hover:text-slate-100',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        active ? 'text-white' : 'text-slate-500 group-hover:text-slate-300',
                      )}
                    />
                    <span className="flex-1 truncate">{t(item.label)}</span>
                    {active && (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/80 rtl:rotate-180" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Multi-clinic & User Footer */}
      <div className="shrink-0 border-t border-white/10 p-3">
        <div className="relative rounded-xl bg-white/5 border border-white/10 p-3">
          {/* Clinic Switcher */}
          <button
            type="button"
            onClick={() => clinics.length > 1 && setClinicMenuOpen((prev) => !prev)}
            className={cn(
              'flex w-full items-center gap-2.5 text-start',
              clinics.length > 1 ? 'cursor-pointer hover:opacity-90' : 'cursor-default',
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0E7A8B]/20 ring-1 ring-[#3FA7B6]/30">
              <Building2 className="h-4 w-4 text-[#3FA7B6]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-100 leading-none">
                {profile?.clinic_name || 'My Clinic'}
              </p>
              <p className="mt-1 text-[10px] text-slate-400 capitalize">
                {profile?.role || 'staff'}
              </p>
            </div>
            {clinics.length > 1 && (
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform',
                  clinicMenuOpen && 'rotate-180',
                )}
              />
            )}
          </button>

          {clinicMenuOpen && clinics.length > 1 && (
            <div className="mt-2 space-y-1 border-t border-white/10 pt-2">
              {clinics.map((c) => (
                <button
                  key={c.clinic_id}
                  type="button"
                  disabled={switchingClinicId === c.clinic_id}
                  onClick={() => void handleSwitchClinic(c.clinic_id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors',
                    c.clinic_id === profile?.clinic_id
                      ? 'bg-[#0E7A8B]/30 text-white font-semibold'
                      : 'text-slate-300 hover:bg-white/10',
                  )}
                >
                  <span className="truncate">{c.name}</span>
                  {c.clinic_id === profile?.clinic_id && <Check className="h-3.5 w-3.5 shrink-0 text-[#3FA7B6]" />}
                </button>
              ))}
            </div>
          )}

          {/* User Row */}
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
            <Link
              href="/profile"
              onClick={handleLinkClick}
              className="flex items-center gap-2 min-w-0 hover:opacity-90"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0E7A8B] to-emerald-600 text-[10px] font-bold text-white">
                {(profile?.display_name || profile?.email || 'U').charAt(0).toUpperCase()}
              </div>
              <span className="truncate text-[11px] text-slate-300 max-w-[115px]">
                {profile?.display_name || profile?.email || 'Profile'}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => { void signOut(); }}
              title={t('auth.logout')}
              aria-label={t('auth.logout')}
              className="flex items-center justify-center h-7 w-7 rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
