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
} from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { createClient } from '@/lib/supabase/client';

const NAV = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { href: '/clinics', label: 'Clinics', icon: Building2 },
  { href: '/plans', label: 'Plans', icon: Package },
  { href: '/usage', label: 'Usage', icon: BarChart3 },
  { href: '/support', label: 'Support', icon: LifeBuoy },
  { href: '/announcements', label: 'Announcements', icon: Megaphone },
  { href: '/flags', label: 'Feature Flags', icon: Flag },
  { href: '/payments', label: 'Payments', icon: Wallet },
  { href: '/system', label: 'System', icon: ServerCog },
];

export default function AdminShell({ children, email }: { children: React.ReactNode; email: string }) {
  const [queryClient] = useState(() => new QueryClient());
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen bg-[#0F172A] text-[#E2E8F0]">
        <aside className="fixed inset-y-0 left-0 w-56 border-r border-[#1E293B] bg-[#0B1526] p-4">
          <div className="mb-6 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3B82F6] text-sm font-bold text-white">
              C
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F1F5F9]">COS Admin</p>
              <p className="text-xs text-[#64748B]">{email}</p>
            </div>
          </div>
          <nav className="space-y-1">
            {NAV.map((item) => {
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                    active
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#F1F5F9]',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <button
            onClick={signOut}
            className="mt-8 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F87171]"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </aside>
        <main className="ml-56 flex-1 p-6">{children}</main>
      </div>
    </QueryClientProvider>
  );
}
