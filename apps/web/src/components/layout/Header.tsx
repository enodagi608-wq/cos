'use client';

import { useState } from 'react';
import { Search, Bell, Sun, Globe } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlobalSearch } from '@/components/search/GlobalSearch';

export function Header() {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <header className="flex h-16 items-center gap-4 border-b border-[#E2E8F0] bg-white px-6">
        <div className="relative flex-1">
          <button
            onClick={() => setSearchOpen(true)}
            className="flex h-10 w-full max-w-md cursor-pointer items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#64748B] transition-colors hover:text-[#0F172A]"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="flex-1 text-left">Search patients, doctors, appointments...</span>
            <kbd className="hidden shrink-0 rounded-md border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-xs text-[#64748B] sm:inline-block">
              ⌘K
            </kbd>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon">
            <Globe className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon">
            <Sun className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="h-5 w-5" />
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EF4444]" />
          </Button>
          <div className="ml-2 flex items-center gap-2 pl-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2563EB] text-xs font-medium text-white">
              A
            </div>
            <span className="text-sm font-medium text-[#0F172A]">Admin</span>
          </div>
        </div>
      </header>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
