'use client';

import { useEffect } from 'react';
import { OfflineIndicator } from '@/components/pwa/OfflineIndicator';

export default function PwaInit() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Prevent Next.js dev error overlay from surfacing `[object Event]` when HMR WebSocket/EventSource
    // connections fail in proxied preview environments where HMR is disabled.
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (!reason || typeof reason !== 'object' || reason instanceof Error) return;
      if (
        (typeof Event !== 'undefined' && reason instanceof Event) ||
        (reason as { isTrusted?: unknown }).isTrusted === true
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection, true);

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
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }

    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection, true);
    };
  }, []);

  return <OfflineIndicator />;
}
