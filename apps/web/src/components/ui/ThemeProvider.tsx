'use client';

import { useTheme } from '@/lib/theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { resolved } = useTheme();
  return <div className={resolved === 'dark' ? 'dark' : ''}>{children}</div>;
}
