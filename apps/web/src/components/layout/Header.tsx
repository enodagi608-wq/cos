'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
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
  Check,
  CheckCheck,
  MessageSquareText,
  Mail,
  MessageCircle,
  Smartphone,
} from 'lucide-react';
import { GlobalSearch } from '@/components/search/GlobalSearch';
import { useAuth } from '@/providers/AuthProvider';
import { switchLanguage } from '@/lib/i18n/switchLanguage';
import { useTheme } from '@/lib/theme';
import { useRealtimeTable, useLocalRealtimeEvent, emitLocalRealtimeEvent } from '@/lib/realtime/useRealtimeChannel';
import { PWAInstallButton } from '@/components/pwa/PWAInstallButton';

interface HeaderNotification {
  id: string;
  channel: string;
  title: string;
  body: string;
  status: string;
  is_read?: boolean;
  created_at: string;
}

interface HeaderProps {
  onOpenMobileNav?: () => void;
}

export function Header({ onOpenMobileNav }: HeaderProps) {
  const t = useTranslations();
  const locale = useLocale();
  const { profile, user, signOut } = useAuth();
  const { resolved: resolvedTheme, setTheme } = useTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<HeaderNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    if (!profile?.clinic_id) return;
    try {
      const res = await fetch('/api/communication/notifications?page_size=6', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: HeaderNotification[]; unread_count?: number };
      setNotifications(json.data ?? []);
      setUnreadCount(typeof json.unread_count === 'number' ? json.unread_count : 0);
    } catch {
      // Ignore transient offline errors in header
    }
  }, [profile?.clinic_id]);

  useEffect(() => {
    if (!profile?.clinic_id) return;
    const timer = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [profile?.clinic_id, loadNotifications]);

  useRealtimeTable<Record<string, unknown>>({
    table: 'notifications',
    filter: profile?.clinic_id ? `clinic_id=eq.${profile.clinic_id}` : undefined,
    enabled: Boolean(profile?.clinic_id),
    debounceMs: 600,
    onChange: (payload) => {
      if (payload.eventType === 'UPDATE' && payload.new?.id && typeof payload.new?.is_read === 'boolean') {
        const updatedId = String(payload.new.id);
        const nextRead = payload.new.is_read;
        setNotifications((prev) => prev.map((n) => (n.id === updatedId ? { ...n, is_read: nextRead } : n)));
        if (nextRead) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        return;
      }
      void loadNotifications();
    },
  });

  useLocalRealtimeEvent(
    'notifications',
    () => {
      void loadNotifications();
    },
    Boolean(profile?.clinic_id),
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
        setNotifMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  const isDark = resolvedTheme === 'dark';

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  const handleToggleLanguage = () => {
    const nextLocale = locale === 'ar' ? 'en' : 'ar';
    switchLanguage(nextLocale);
  };

  const markAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await fetch(`/api/communication/notifications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_read: true }),
    }).catch(() => {});
    emitLocalRealtimeEvent('notifications', { id });
  };

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    await fetch('/api/communication/notifications/read-all', { method: 'POST' }).catch(() => {});
    emitLocalRealtimeEvent('notifications', { all: true });
  };

  const displayName = profile?.display_name || user?.email?.split('@')[0] || 'User';
  const initial = displayName.charAt(0).toUpperCase();
  const isAr = locale === 'ar';

  const channelIcon = (ch: string) => {
    if (ch === 'whatsapp') return <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
    if (ch === 'sms') return <Smartphone className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />;
    return <Mail className="h-3.5 w-3.5 text-[#0E7A8B] dark:text-[#3FA7B6]" />;
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md transition-colors sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
        {/* Left: Hamburger + Search */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Open sidebar navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="group flex h-9 min-w-0 items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 transition-all hover:border-slate-300 hover:bg-white hover:text-slate-900 sm:w-64 md:w-80 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Search className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300" />
            <span className="flex-1 truncate text-start">
              {t('common.searchPlaceholder')}
            </span>
            <kbd className="hidden shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline-flex items-center gap-0.5 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              <span>⌘</span>K
            </kbd>
          </button>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton compact className="me-1" />
          {/* Language Toggle */}
          <button
            type="button"
            onClick={handleToggleLanguage}
            title={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
            aria-label={isAr ? 'Switch to English' : 'التبديل إلى العربية'}
            className="flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Globe className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" />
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

          {/* Notifications Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifMenuOpen((prev) => !prev);
                setUserMenuOpen(false);
                void loadNotifications();
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              title={t('communication.notifications.title')}
              aria-label={t('communication.notifications.title')}
              aria-expanded={notifMenuOpen}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNotifMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute end-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] animate-scale-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t('communication.notifications.title')}
                      </span>
                      {unreadCount > 0 && (
                        <span className="rounded-md bg-[#0E7A8B]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#0E7A8B] dark:text-[#3FA7B6]">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0E7A8B] hover:underline dark:text-[#3FA7B6]"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        {isAr ? 'تحديد الكل كمقروء' : 'Mark all read'}
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        {t('communication.notifications.empty')}
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                            !n.is_read ? 'bg-[#0E7A8B]/[0.04] dark:bg-[#0E7A8B]/10' : ''
                          }`}
                        >
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                            {channelIcon(n.channel)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                            <p className="line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">{n.body}</p>
                            <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                              {new Date(n.created_at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}
                            </p>
                          </div>
                          {!n.is_read && (
                            <button
                              type="button"
                              onClick={() => void markAsRead(n.id)}
                              title={isAr ? 'تحديد كمقروء' : 'Mark read'}
                              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="grid grid-cols-2 border-t border-slate-100 bg-slate-50/70 text-center text-xs font-medium dark:border-slate-800 dark:bg-slate-800/40">
                    <Link
                      href="/communication/notifications"
                      onClick={() => setNotifMenuOpen(false)}
                      className="border-e border-slate-200 px-3 py-2.5 text-[#0E7A8B] hover:bg-slate-100/70 dark:border-slate-800 dark:text-[#3FA7B6] dark:hover:bg-slate-800"
                    >
                      {isAr ? 'كل الإشعارات' : 'All notifications'}
                    </Link>
                    <Link
                      href="/communication/chat"
                      onClick={() => setNotifMenuOpen(false)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-slate-700 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                      {isAr ? 'المحادثات' : 'Live chat'}
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

          {/* User dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                setUserMenuOpen((prev) => !prev);
                setNotifMenuOpen(false);
              }}
              className="flex items-center gap-2 rounded-xl py-1.5 pe-2 ps-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              aria-label="User account menu"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#0E7A8B] to-emerald-600 text-xs font-bold text-white shadow-xs">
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

            {userMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setUserMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className="absolute end-0 top-full z-50 mt-2 w-60 animate-scale-in rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden dark:border-slate-800 dark:bg-slate-900"
                  role="menu"
                >
                  <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0E7A8B] to-emerald-600 text-sm font-bold text-white">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{displayName}</p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-1.5">
                    <Link
                      href="/profile"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      role="menuitem"
                    >
                      <User className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <span>{t('nav.profile')}</span>
                    </Link>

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
                  </div>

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
                      <span>{t('auth.logout')}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
