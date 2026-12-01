'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Globe, Menu, X } from 'lucide-react';
import { getAppUrl } from '@/lib/app-url';

function BrandMark() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 shrink-0">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E7A8B] text-white shadow-xs">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 4v16M4 12h16" strokeLinecap="round" />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight text-[#0F172A]">COS</span>
    </Link>
  );
}

export function MarketingHeader({ activePath = '/' }: { activePath?: string }) {
  const t = useTranslations('nav');
  const common = useTranslations('common');
  const locale = useLocale();
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleLocale = () => {
    const next = locale === 'ar' ? 'en' : 'ar';
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;
    window.location.reload();
  };

  const navLinks = [
    { href: '/features', label: t('features') },
    { href: '/contact', label: t('contact') },
  ];

  const searchUrl = getAppUrl('/search');
  const loginUrl = getAppUrl('/login');

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-[#FAFCFC]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <BrandMark />

        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {navLinks.map((item) => {
            const active = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap text-sm font-medium transition-colors ${
                  active ? 'text-[#0E7A8B]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <a
            href={searchUrl}
            className="whitespace-nowrap text-sm font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
          >
            {t('findClinic')}
          </a>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex shrink-0">
          <button
            type="button"
            onClick={toggleLocale}
            aria-label={common('language')}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#334155] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
          >
            <Globe className="h-3.5 w-3.5 text-[#0E7A8B]" />
            <span>{common('switchTo')}</span>
          </button>
          <a
            href={loginUrl}
            className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-xl bg-[#0E7A8B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#095B69]"
          >
            {t('login')}
          </a>
        </div>

        <div className="flex items-center gap-2 md:hidden shrink-0">
          <button
            type="button"
            onClick={toggleLocale}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#334155]"
            aria-label={common('language')}
          >
            <Globe className="h-3.5 w-3.5 text-[#0E7A8B]" />
            <span>{locale === 'ar' ? 'EN' : 'AR'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A]"
            aria-label={mobileOpen ? t('closeMenu') : t('menu')}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E2E8F0] bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC]"
              >
                {item.label}
              </Link>
            ))}
            <a
              href={searchUrl}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              {t('findClinic')}
            </a>
            <div className="mt-2 border-t border-[#E2E8F0] pt-3">
              <a
                href={loginUrl}
                onClick={() => setMobileOpen(false)}
                className="block w-full rounded-xl bg-[#0E7A8B] px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-[#095B69]"
              >
                {t('login')}
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export function MarketingFooter() {
  const nav = useTranslations('nav');
  const footer = useTranslations('footer');
  const privacyUrl = getAppUrl('/privacy');
  const termsUrl = getAppUrl('/terms');
  const searchUrl = getAppUrl('/search');
  const loginUrl = getAppUrl('/login');

  return (
    <footer className="border-t border-[#E2E8F0] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandMark />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#475569]">{footer('tagline')}</p>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              {footer('product')}
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/features" className="text-[#334155] hover:text-[#0E7A8B]">
                  {nav('features')}
                </Link>
              </li>
              <li>
                <a href={searchUrl} className="text-[#334155] hover:text-[#0E7A8B]">
                  {nav('findClinic')}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              {footer('company')}
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/contact" className="text-[#334155] hover:text-[#0E7A8B]">
                  {nav('contact')}
                </Link>
              </li>
              <li>
                <a href={loginUrl} className="text-[#334155] hover:text-[#0E7A8B]">
                  {nav('login')}
                </a>
              </li>
              <li>
                <a href={privacyUrl} className="text-[#334155] hover:text-[#0E7A8B]">
                  {footer('privacy')}
                </a>
              </li>
              <li>
                <a href={termsUrl} className="text-[#334155] hover:text-[#0E7A8B]">
                  {footer('terms')}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B]">
          {footer('copyright')}
        </div>
      </div>
    </footer>
  );
}
