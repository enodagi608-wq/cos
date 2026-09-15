'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils/cn';
import { useTranslations } from 'next-intl';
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
} from 'lucide-react';

const navItems = [
  { href: '/dashboard', label: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/appointments', label: 'nav.appointments', icon: Calendar },
  { href: '/calendar', label: 'nav.calendar', icon: ClipboardList },
  { href: '/doctors', label: 'nav.doctors', icon: Stethoscope },
  { href: '/patients', label: 'nav.patients', icon: UserRound },
  { href: '/services', label: 'nav.services', icon: FileText },
  { href: '/reception', label: 'nav.reception', icon: Users },
  { href: '/communication', label: 'nav.communication', icon: MessageSquareText },
  { href: '/reports', label: 'nav.reports', icon: BarChart3 },
  { href: '/settings', label: 'nav.settings', icon: Settings },
  { href: '/subscription', label: 'nav.subscription', icon: CreditCard },
  { href: '/support', label: 'nav.support', icon: LifeBuoy },
];

export function Sidebar() {
  const pathname = usePathname();
  const t = useTranslations();

  return (
    <aside className="flex w-64 flex-col bg-[#0F172A] text-white">
      <div className="flex h-16 items-center gap-2 px-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-sm font-bold">
          C
        </div>
        <span className="text-lg font-semibold">COS</span>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:bg-[#1E293B] hover:text-white',
              )}
            >
              <Icon className="h-5 w-5" />
              {t(item.label)}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
