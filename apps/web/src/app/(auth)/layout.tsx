import Link from 'next/link';
import { ShieldCheck, CalendarCheck, Lock, Sparkles } from 'lucide-react';
import { AuthLanguageToggle } from './AuthLanguageToggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col bg-gradient-to-br from-slate-900 via-slate-800 to-primary/40">
      {/* Top Navigation Bar */}
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/60 bg-white/80 px-4 backdrop-blur-md transition-colors sm:px-8 dark:border-slate-800/60 dark:bg-slate-900/80">
        <Link href="/search" className="flex items-center gap-3 group">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-primary-dark font-bold text-white shadow-lg shadow-primary/25 transition-transform group-hover:scale-105">
            <span className="text-sm font-black">C</span>
            <div className="absolute inset-0 rounded-xl ring-1 ring-white/20" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">COS</span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">Clinic Operating System</span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/search"
            className="hidden text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 sm:inline-flex items-center gap-1.5 dark:text-slate-400 dark:hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary dark:text-primary-light" />
            Find a Clinic
          </Link>
          <AuthLanguageToggle />
        </div>
      </header>

      {/* Main Form Area */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-2xl animate-fade-in">
          {children}
        </div>
      </main>

      {/* Trust Footer */}
      <footer className="border-t border-slate-200/50 bg-white/40 px-4 py-5 backdrop-blur-xs dark:border-slate-800/50 dark:bg-slate-950/40">
        <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-5 sm:gap-8">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/40">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <span className="font-medium">HIPAA &amp; GDPR Ready</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950/40">
              <CalendarCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            </div>
            <span className="font-medium">Zero Double-Booking</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-950/40">
              <Lock className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
            </div>
            <span className="font-medium">Bank-Grade Encryption</span>
          </div>
        </div>
        <p className="mt-4 text-center text-[11px] text-slate-400 dark:text-slate-500">
          © 2026 COS · All rights reserved
        </p>
      </footer>
    </div>
  );
}
