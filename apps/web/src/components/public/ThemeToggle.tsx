'use client';

import { Sun, Moon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/lib/theme';

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  const isDark = resolved === 'dark';
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggle}
      className="hidden md:flex items-center gap-2 px-3"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4" />
          <span className="text-xs font-medium">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-4 w-4" />
          <span className="text-xs font-medium">Dark</span>
        </>
      )}
    </Button>
  );
}
