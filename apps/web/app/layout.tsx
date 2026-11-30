import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { appearanceBootScript } from '@/lib/appearance/boot-script';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Hikiuke', template: '%s · Hikiuke' },
  description:
    'A personal agent you hand work to and walk away from. It asks before anything that matters, and you can always watch, step in or stop it.',
  applicationName: 'Hikiuke',
  // Added to a phone's home screen, it opens full screen like an app.
  appleWebApp: { capable: true, title: 'Hikiuke', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef0f3' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0b0e' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${geistMono.variable}`}>
      <head>
        {/* Paints the saved theme, accent and wallpaper before anything shows, so nothing flashes. */}
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: our own script, built from constants
          dangerouslySetInnerHTML={{ __html: appearanceBootScript(null) }}
        />
      </head>
      <body className="min-h-svh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
