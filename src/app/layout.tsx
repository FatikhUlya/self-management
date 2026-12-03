import type { Metadata, Viewport } from 'next';
import { Instrument_Serif } from 'next/font/google';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { GeistPixelCircle } from 'geist/font/pixel/circle';
import '@/styles/tokens.css';
import './globals.css';
import { AppProviders } from '@/providers/AppProviders';
import { AppShell } from '@/components/layout/AppShell';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

// All fonts are bundled at build time: the browser never calls a font service.
const serifFont = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-serif',
});
const fontVars = [GeistSans.variable, GeistMono.variable, GeistPixelCircle.variable, serifFont.variable].join(' ');

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F3F3EE' },
    { media: '(prefers-color-scheme: dark)', color: '#0E0F0C' },
  ],
};

export const metadata: Metadata = {
  title: 'Life OS',
  description: 'Buku kerja pribadi untuk tugas, habit, jurnal, goal, keuangan, dan kesehatan.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
