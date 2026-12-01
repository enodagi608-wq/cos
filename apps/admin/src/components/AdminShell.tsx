'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  CreditCard,
  Building2,
  Package,
  BarChart3,
  LifeBuoy,
  Megaphone,
  Flag,
  Wallet,
  ServerCog,
  SlidersHorizontal,
  LogOut,
  Globe,
  Menu,
  X,
} from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useState } from 'react';
import { cn } from '@/lib/cn';
import { createClient } from '@/lib/supabase/client';
import { useAdminLanguage } from '@/app/AdminLanguageProvider';
import type { PlatformRole } from '@/lib/admin/auth';

const AdminRoleContext = createContext<PlatformRole>('super_admin');

export function useAdminRole(): PlatformRole {
  return useContext(AdminRoleContext);
}

const NAV = [
  { href: '/', labelKey: 'shell.overview', icon: LayoutDashboard },
  { href: '/subscriptions', labelKey: 'shell.subscriptions', icon: CreditCard },
  { href: '/clinics', labelKey: 'shell.clinics', icon: Building2 },
  { href: '/plans', labelKey: 'shell.plans', icon: Package },
  { href: '/usage', labelKey: 'shell.usage', icon: BarChart3 },
  { href: '/support', labelKey: 'shell.support', icon: LifeBuoy },
  { href: '/announcements', labelKey: 'shell.announcements', icon: Megaphone },
  { href: '/flags', labelKey: 'shell.flags', icon: Flag },
  { href: '/payments', labelKey: 'shell.payments', icon: Wallet },
  { href: '/settings', labelKey: 'shell.cmsSettings', icon: SlidersHorizontal },
  { href: '/system', labelKey: 'shell.system', icon: ServerCog },
];

export default function AdminShell({
  children,
  email,
  role = 'super_admin',
}: {
  children: React.ReactNode;
  email: string;
  role?: PlatformRole;
}) {
  const [queryClient] = useState(() => new QueryClient());
  const pathname = usePathname();
  const router = useRouter();
  const { locale, dir, t, setLocale } = useAdminLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const navClass = (item: (typeof NAV)[number]) => {
    const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
    return cn(
      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
      active
        ? 'bg-[#0E7A8B]/15 text-[#3FA7B6] border border-[#0E7A8B]/30'
        : 'text-[#94A3B8] border border-transparent hover:bg-[#1E293B] hover:text-[#F1F5F9]',
    );
  };

  return (
    <AdminRoleContext.Provider value={role}>
      <QueryClientProvider client={queryClient}>
        <div className="flex min-h-screen bg-[#0F172A] text-[#E2E8F0]">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="fixed start-3 top-3 z-50 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#334155] bg-[#1E293B] text-[#F1F5F9] shadow-md md:hidden"
            aria-label={mobileOpen ? t('common.close') : 'Menu'}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Sidebar */}
          <aside
            className={cn(
              'fixed inset-y-0 z-40 flex w-60 flex-col border-e border-[#1E293B] bg-[#0B1526] transition-transform duration-200',
              dir === 'rtl' ? 'right-0 left-auto' : 'left-0 right-auto',
              mobileOpen ? 'translate-x-0' : dir === 'rtl' ? 'translate-x-full' : '-translate-x-full',
              'md:translate-x-0',
            )}
          >
            <div className="flex h-14 items-center gap-2.5 border-b border-[#1E293B] px-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0E7A8B] text-sm font-bold text-white">
                C
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#F1F5F9]">COS Admin</p>
                <p className="truncate text-xs text-[#64748B]">{email}</p>
              </div>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-2.5">
              {NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={navClass(item)}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="space-y-1.5 border-t border-[#1E293B] p-2.5">
              <button
                type="button"
                onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F1F5F9]"
              >
                <Globe className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {t('common.language')}: {locale === 'ar' ? t('common.en') : t('common.ar')}
                </span>
              </button>
              <button
                type="button"
                onClick={signOut}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F87171]"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{t('shell.signOut')}</span>
              </button>
            </div>
          </aside>

          {/* Backdrop */}
          {mobileOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/60 md:hidden"
              onClick={() => setMobileOpen(false)}
            />
          )}

          <main className="min-w-0 flex-1 overflow-x-hidden p-4 pt-16 transition-all duration-200 md:ms-60 md:p-6 md:pt-6">
            {children}
          </main>
        </div>
      </QueryClientProvider>
    </AdminRoleContext.Provider>
  );
}