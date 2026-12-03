import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { AuthProvider } from '@/providers/AuthProvider';
import { QueryProvider } from '@/providers/QueryProvider';
import { getDirection } from '@/lib/i18n/rtl';
import { getPlatformSettings } from '@/lib/platform-settings';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import PwaInit from '@/components/pwa/PwaInit';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPlatformSettings();
  return {
    title: `${settings.platform_name} — ${settings.tagline_en}`,
    description: 'Smart appointment scheduling and clinic management platform',
    manifest: '/manifest.webmanifest',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: settings.short_name || settings.platform_name,
    },
    icons: {
      icon: [
        { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        { url: '/icon.svg', type: 'image/svg+xml' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const settings = await getPlatformSettings();
  return {
    themeColor: settings.theme_color || '#0E7A8B',
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  const direction = getDirection(locale);

  return (
    <html lang={locale} dir={direction} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  window.addEventListener('unhandledrejection', function(ev) {
                    var r = ev && ev.reason;
                    if (!r || typeof r !== 'object' || r instanceof Error) return;
                    if ((typeof Event !== 'undefined' && r instanceof Event) || r.isTrusted === true) {
                      ev.preventDefault();
                      if (typeof ev.stopImmediatePropagation === 'function') {
                        ev.stopImmediatePropagation();
                      }
                    }
                  }, true);
                } catch (e) {}
                try {
                  var theme = localStorage.getItem('cos-theme') || 'system';
                  var resolved = theme;
                  if (theme === 'system') {
                    resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                  }
                  var root = document.documentElement;
                  if (resolved === 'dark') {
                    root.classList.add('dark');
                    root.setAttribute('data-theme', 'dark');
                  } else {
                    root.classList.remove('dark');
                    root.setAttribute('data-theme', 'light');
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">
        <ThemeProvider>
          <NextIntlClientProvider messages={messages}>
            <PwaInit />
            <QueryProvider>
              <AuthProvider>{children}</AuthProvider>
            </QueryProvider>
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
