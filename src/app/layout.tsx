import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TablePulse AI — Restaurant Loyalty & AI Menu Concierge',
  description:
    'Scan-to-claim table rewards, Gemini-powered allergen-aware menu assistant, staff redemption, and automated lifecycle marketing.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full bg-stone-50 text-stone-900 font-sans antialiased">{children}</body>
    </html>
  );
}
