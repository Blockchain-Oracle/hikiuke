import type { MetadataRoute } from 'next';

/**
 * Installs Hikiuke on a phone's home screen as its own app (standalone, no browser bars), with
 * alerts through Web Push, until the native apps ship (PLAN S09).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Hikiuke',
    short_name: 'Hikiuke',
    description: 'A personal agent in a chat. Hand it over, walk away.',
    start_url: '/chats',
    display: 'standalone',
    background_color: '#0b0b0e',
    theme_color: '#0b0b0e',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  };
}
