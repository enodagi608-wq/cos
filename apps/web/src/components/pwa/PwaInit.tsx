'use client';

import { useEffect } from 'react';
import { OfflineIndicator } from '@/components/pwa/OfflineIndicator';

export default function PwaInit() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isTopLevel = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    if (
      process.env.NODE_ENV === 'production' &&
      isTopLevel &&
      'serviceWorker' in navigator
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  return <OfflineIndicator />;
}
