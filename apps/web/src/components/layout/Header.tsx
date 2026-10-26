'use client';

import { useState, useEffect, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Globe,
  Menu,
  LogOut,
  Settings,
  LifeBuoy,
  ChevronDown,
  User,
} from 'lucide-react';
import { GlobalSearch } from '@/components/search/GlobalSearch';
import { useAuth } from '@/providers/AuthProvider';
import { switchLanguage } from '@/lib/i18n/switchLanguage';

interface HeaderProps {
  onOpenMobileNav?: () => void;
}

export function Header({ onOpenMobileNav }: HeaderProps) {
  const t = useTranslations();
  const locale = useLocale();
  const { profile, user, signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('cos-theme');
      if (stored === 'dark' || (!stored && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        setIsDark(true);
        document.documentElement.classList.add('dark');
      }
    }
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('cos-theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('cos-theme', 'light');
    }
  };

  const handleToggleLanguage = () => {
    const nextLocale = locale === 'ar' ? 'en' : 'ar';
    switchLanguage(nextLocale);
  };

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'User';
  const initial = displayName.charAt(0).toUpperCase();
  const isAr = locale === 'ar';

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md transition-colors sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
        {/* Left: Hamburger + Search */}
        <div className="flex items-center gap-2">
          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Open sidebar navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Search trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="group flex h-9 items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 transition-all hover:border-slate-300 hover:bg-white hover:text-slate-900 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:w-64 md:w-80 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Search className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-600 transition-colors dark:text-slate-500 dark:group-hover:text-slate-300" />
            <span className="flex-1 truncate text-left rtl:text-right">
              {t('common.searchPlaceholder') || 'Search patients, doctors...'}
            </span>
            <kbd className="hidden shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline-flex items-center gap-0.5 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              <span className="text-[11px]">⌘</span>K
            </kbd>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1">
          {/* Language Toggle */}
          <button
            type="button"
            onClick={handleToggleLanguage}
            title={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
            aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
            className="flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Globe className="h-4 w-4 text-primary-600 dark:text-primary-400" />
            <span className="hidden sm:inline">{isAr ? 'English' : 'عربي'}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600 dark:text-slate-300" />}
          </button>

          {/* Notifications */}
          <Link
            href="/communication/notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            title="Notifications"
            aria-label="View notifications"
          >
            <Bell className="h-4 w-4" />
            {/* Unread dot */}
            <span
              className="absolute right-2 top-2 flex h-2 w-2"
              aria-label="You have unread notifications"
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-600 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
            </span>
          </Link>

          {/* Divider */}
          <div className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

          {/* User dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-xl py-1.5 pe-2 ps-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              aria-label="User account menu"
            >
              {/* Avatar */}
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-primary-600 to-indigo-600 text-xs font-bold text-white shadow-sm">
                {initial}
              </div>
              <div className="hidden text-start sm:block">
                <p className="max-w-[100px] truncate text-xs font-semibold leading-none text-slate-900 dark:text-white">
                  {displayName}
                </p>
                <p className="mt-0.5 max-w-[100px] truncate text-[10px] capitalize text-slate-400 dark:text-slate-500">
                  {profile?.role || 'Staff'}
                </p>
              </div>
              <ChevronDown
                className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform sm:block ${
                  userMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Dropdown */}
            {userMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setUserMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className="absolute end-0 top-full z-50 mt-2 w-60 animate-scale-in rounded-2xl border border-slate-200 bg-white shadow-[0_10px_38px_-10px_rgba(15,23,42,0.20),0_2px_10px_-4px_rgba(15,23,42,0.10)] overflow-hidden dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_10px_38px_-10px_rgba(0,0,0,0.5)]"
                  role="menu"
                >
                  {/* User info header */}
                  <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-indigo-600 text-sm font-bold text-white shadow-sm">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{displayName}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
                      </div>
                    </div>
                  </div>

                  {/* Menu items */}
                  <div className="p-1.5">
                    <Link
                      href="/settings"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      role="menuitem"
                    >
                      <Settings className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <span>{t('nav.settings')}</span>
                    </Link>

                    <Link
                      href="/support"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      role="menuitem"
                    >
                      <LifeBuoy className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <span>{t('nav.support')}</span>
                    </Link>

                    <Link
                      href="/profile"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      role="menuitem"
                    >
                      <User className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <span>My Profile</span>
                    </Link>
                  </div>

                  {/* Sign out */}
                  <div className="border-t border-slate-100 p-1.5 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        void signOut();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      role="menuitem"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{t('auth.logout') || 'Sign Out'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Global Command Palette */}
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
