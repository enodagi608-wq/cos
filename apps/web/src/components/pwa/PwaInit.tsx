'use client';

import { useEffect } from 'react';

export default function PwaInit() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    if ('Notification' in window && Notification.permission === 'default') {
      const t = setTimeout(() => {
        Notification.requestPermission().finally(() => {
          localStorage.setItem('cos_notif_asked', '1');
        });
      }, 3000);
      return () => clearTimeout(t);
    }
  }, []);
  return null;
} 
