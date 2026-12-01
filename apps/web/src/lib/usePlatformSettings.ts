'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_PLATFORM_SETTINGS,
  type PlatformSettings,
} from '@/lib/platform-settings';

let cachedSettings: PlatformSettings | null = null;
let inflightPromise: Promise<PlatformSettings> | null = null;

async function fetchPlatformSettingsClient(): Promise<PlatformSettings> {
  if (cachedSettings) return cachedSettings;
  if (!inflightPromise) {
    inflightPromise = fetch('/api/public/platform-settings', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return DEFAULT_PLATFORM_SETTINGS;
        const json = (await res.json()) as { data?: PlatformSettings };
        return json.data ?? DEFAULT_PLATFORM_SETTINGS;
      })
      .catch(() => DEFAULT_PLATFORM_SETTINGS)
      .then((resolved) => {
        cachedSettings = resolved;
        return resolved;
      });
  }
  return inflightPromise;
}

export function usePlatformSettings(): PlatformSettings {
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);

  useEffect(() => {
    let active = true;
    if (cachedSettings) {
      setSettings(cachedSettings);
      return () => {
        active = false;
      };
    }
    void fetchPlatformSettingsClient().then((data) => {
      if (active) setSettings(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return settings;
}
