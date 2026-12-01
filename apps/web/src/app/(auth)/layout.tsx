import Link from 'next/link';
import { ShieldCheck, CalendarCheck, Lock, Search } from 'lucide-react';
import { AuthLanguageToggle } from './AuthLanguageToggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-mesh-medical relative flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md transition-colors sm:px-8 dark:border-slate-800/80 dark:bg-slate-950/85">
        <Link href="/search" className="group flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E7A8B] font-bold text-white shadow-xs transition-transform group-hover:scale-105">
            <span className="text-sm font-black">C</span>
          </div>
          <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">COS</span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/search"
            className="hidden items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-[#0E7A8B] sm:inline-flex dark:text-slate-300 dark:hover:text-[#3FA7B6]"
          >
            <Search className="h-3.5 w-3.5" />
            Find a Clinic
          </Link>
          <AuthLanguageToggle />
        </div>
      </header>

      {/* Main Form Area */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md animate-fade-in">
          {children}
        </div>
      </main>

      {/* Trust Footer */}
      <footer className="border-t border-slate-200/70 bg-white/60 px-4 py-4 backdrop-blur-xs dark:border-slate-800/70 dark:bg-slate-950/60">
        <div className="mx-auto flex max-w-lg flex-wrap items-center justify-center gap-5 sm:gap-8">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">HIPAA &amp; GDPR Ready</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <CalendarCheck className="h-4 w-4 text-[#0E7A8B] dark:text-[#3FA7B6]" />
            <span className="font-medium">Zero Double-Booking</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Lock className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="font-medium">Bank-Grade Encryption</span>
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
          © 2026 COS · All rights reserved
        </p>
      </footer>
    </div>
  );
}
