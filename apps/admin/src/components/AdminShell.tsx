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
  LogOut,
  Globe,
  Menu,
  X,
} from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { cn } from '@/lib/cn';
import { createClient } from '@/lib/supabase/client';
import { useAdminLanguage } from '@/app/AdminLanguageProvider';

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
  { href: '/system', labelKey: 'shell.system', icon: ServerCog },
];

export default function AdminShell({ children, email }: { children: React.ReactNode; email: string }) {
  const [queryClient] = useState(() => new QueryClient());
  const pathname = usePathname();
  const router = useRouter();
  const { locale, dir, t, setLocale } = useAdminLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) setCollapsed(true);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const navClass = (item: (typeof NAV)[number]) => {
    const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
    return cn(
      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
      active ? 'bg-[#1E293B] text-[#F1F5F9]' : 'text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F1F5F9]',
    );
  };

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen bg-[#0F172A] text-[#E2E8F0]">
        {/* Mobile hamburger */}
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="fixed left-3 top-3 z-50 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#1E293B] text-[#F1F5F9] md:hidden"
          aria-label={t('common.close')}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        {/* Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 z-40 border-r border-[#1E293B] bg-[#0B1526] transition-all duration-200',
            dir === 'rtl' ? 'right-0 left-auto' : 'left-0',
            collapsed ? 'w-0' : 'w-56',
            mobileOpen ? 'translate-x-0' : (dir === 'rtl' ? 'translate-x-full' : '-translate-x-full'),
            'md:translate-x-0',
          )}
        >
          <div className={cn('flex h-14 items-center gap-2 px-4', collapsed && 'justify-center')}>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3B82F6] text-sm font-bold text-white">
              C
            </div>
            {!collapsed && (
              <div>
                <p className="text-sm font-semibold text-[#F1F5F9]">COS Admin</p>
                <p className="text-xs text-[#64748B]">{email}</p>
              </div>
            )}
          </div>
          <nav className="space-y-1 p-2">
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
                  {!collapsed && <span>{t(item.labelKey)}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="absolute bottom-3 left-2 right-2 space-y-2">
            <button
              onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F1F5F9]"
            >
              <Globe className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{t('common.language')}: {locale === 'ar' ? t('common.en') : t('common.ar')}</span>}
            </button>
            <button
              onClick={signOut}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F87171]"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{t('shell.signOut')}</span>}
            </button>
          </div>
        </aside>

        {/* Backdrop */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/50 md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <main
          className={cn(
            'flex-1 p-4 md:p-6 transition-all duration-200',
            collapsed ? 'md:ml-0' : 'md:ml-56',
            dir === 'rtl' ? 'md:mr-56' : '',
          )}
        >
          {children}
        </main>
      </div>
    </QueryClientProvider>
  );
}