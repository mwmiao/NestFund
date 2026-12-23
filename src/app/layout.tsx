import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import '@fontsource-variable/inter';
import '@fontsource-variable/mona-sans/standard.css';
import '@fontsource/maple-mono/400.css';
import '@fontsource/maple-mono/600.css';
import '@fontsource/maple-mono/700.css';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import './globals.css';
import { BottomNav } from '@/components/layout/BottomNav';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { AccountsProvider } from '@/components/AccountsProvider';
import { Flash } from '@/components/Flash';
import { PwaClient } from '@/components/pwa/PwaClient';
import { I18nProvider } from '@/i18n/client';
import { getI18n } from '@/i18n/server';
import { CANVAS, PALETTE_COOKIE, asPalette } from '@/lib/palettes';
import { visibleAccounts } from '@/lib/repo';
import { ACCOUNT_IDS } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  // Pages set their own title; the template appends the app name ("Orçamento mensal · NestFund").
  title: { default: 'NestFund', template: '%s · NestFund' },
  description: 'Personal finance dashboard for budgeting, expense tracking, savings goals and long-term investing.',
  icons: { icon: '/icon.svg', apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }] },
  manifest: '/manifest.webmanifest',
  // iOS "Add to Home Screen": opens full screen with its own name, and numbers are never turned into phone links.
  appleWebApp: { capable: true, title: 'NestFund', statusBarStyle: 'default' },
  formatDetection: { telephone: false, email: false, address: false },
  // Older iOS versions only look for this tag; newer ones read the manifest.
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

/** Before first paint: with no saved theme, follow the device's light/dark setting. */
const THEME_BOOT = "if(!/(?:^|; )theme=/.test(document.cookie)){document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme: dark)').matches)}";

/** The look chosen on this device: a palette, and light or dark. */
async function appearance() {
  const jar = await cookies();
  const chosen = jar.get('theme')?.value;
  // Until a theme is chosen on this device the device's own setting decides (see THEME_BOOT); the server renders dark meanwhile.
  return { theme: (chosen === 'light' ? 'light' : 'dark') as 'dark' | 'light', palette: asPalette(jar.get(PALETTE_COOKIE)?.value) };
}

export async function generateViewport(): Promise<Viewport> {
  const { theme, palette } = await appearance();
  return { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: CANVAS[palette][theme] };
}

/**
 * The accounts list only personalises the pickers. If the database is unreachable the shell must still render, so the
 * page's own error boundary (error.tsx) can explain the problem with the navigation intact.
 */
function accountsOrAll() {
  try {
    return visibleAccounts();
  } catch (error) {
    console.error('Could not read the hidden accounts; showing every account.', error);
    return [...ACCOUNT_IDS];
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, savingsBank, t } = await getI18n();
  const { theme, palette } = await appearance();
  return (
    <html lang={locale} className={theme === 'dark' ? 'dark' : ''} data-palette={palette} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-screen">
        <a
          href="#main-content"
          className="btn-primary sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-control focus:px-4 focus:py-2.5"
        >
          {t('nav.skipToContent')}
        </a>
        <I18nProvider locale={locale} savingsBank={savingsBank}>
          <AccountsProvider visible={accountsOrAll()}>
            <Sidebar />
            <Header />
            <div className="lg:pl-60">
              <main
                id="main-content"
                tabIndex={-1}
                className="mx-auto max-w-5xl 2xl:max-w-7xl uw:max-w-none px-4 pb-24 pt-5 outline-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8"
              >
                {children}
              </main>
            </div>
            <BottomNav />
            <PwaClient />
            <Suspense fallback={null}>
              <Flash />
            </Suspense>
          </AccountsProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
