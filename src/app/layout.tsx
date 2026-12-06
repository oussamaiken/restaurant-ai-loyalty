import type { Metadata, Viewport } from 'next';
import { PageTransition } from '@/components/PageTransition';
import './globals.css';

export const metadata: Metadata = {
  title: 'TablePulse AI — AI Guest Retention & Loyalty Platform for Restaurants',
  description:
    'Turn every table QR scan into a spin-the-wheel welcome gift, allergen-aware AI menu concierge, Google review booster, and repeat VIP guest.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="min-h-full bg-[#FAF8F5] text-stone-900 font-sans antialiased">
        <PageTransition>{children}</PageTransition>
      </body>
    </html>
  );
}
