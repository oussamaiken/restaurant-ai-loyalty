import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'OurTablo — Restaurant POS & Floor Management',
    short_name: 'OurTablo',
    description:
      'Restaurant POS, interactive floor plan, table reservations, kitchen display, and dining loyalty.',
    start_url: '/admin',
    scope: '/',
    display: 'standalone',
    background_color: '#FFFBF7',
    theme_color: '#F25C05',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
