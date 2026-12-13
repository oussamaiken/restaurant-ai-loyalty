import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { PageTransition } from '@/components/PageTransition';
import { PwaRegister } from '@/components/PwaRegister';
import { LanguageProvider } from '@/lib/i18n';
import { LANG_COOKIE_NAME, normalizeLang } from '@/lib/language';
import './globals.css';

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://ourtablo.com'
).replace(/\/+$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'OurTablo — AI Dining Loyalty, Table Reservations & Floor Plans for Restaurants & Cafés',
  description:
    'Turn every dining table into a 24/7 reservation, interactive floor plan, QR digital menu, Spin-the-Wheel welcome gift, and 5-star review engine for restaurants and cafés.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'OurTablo — AI Dining Loyalty, Table Reservations & Floor Plans',
    description:
      'All-in-one Restaurant POS, interactive floor plan, reservations, kitchen display, and VIP loyalty.',
    url: SITE_URL,
    siteName: 'OurTablo',
    type: 'website',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'OurTablo',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#F25C05',
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const cookieStore = await cookies();
  const cookieRaw = cookieStore.get(LANG_COOKIE_NAME)?.value;
  const savedLang = normalizeLang(cookieRaw);
  const initialLang = savedLang ?? 'en';

  return (
    <html lang={initialLang} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-full bg-[#FAF8F5] text-stone-900 font-sans antialiased">
        <LanguageProvider initialLang={initialLang} hasExplicitCookie={Boolean(savedLang)}>
          <PwaRegister />
          <PageTransition>{children}</PageTransition>
        </LanguageProvider>
      </body>
    </html>
  );
}
