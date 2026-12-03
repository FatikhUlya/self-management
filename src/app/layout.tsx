import type { Metadata, Viewport } from 'next';
import { Inter, Outfit } from 'next/font/google';
import 'lenis/dist/lenis.css';
import '@/styles/tokens.css';
import './globals.css';
import { AppProviders } from '@/providers/AppProviders';
import { AppShell } from '@/components/layout/AppShell';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

// Both fonts are bundled at build time: the browser never calls a font service.
const sansFont = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });
const displayFont = Outfit({ subsets: ['latin'], display: 'swap', variable: '--font-display' });
const fontVars = `${sansFont.variable} ${displayFont.variable}`;

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F4F5F6' },
    { media: '(prefers-color-scheme: dark)', color: '#08090B' },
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
