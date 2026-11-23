import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#fafafa',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: 'Smart Door — Kontrol Pintu IoT',
  description:
    'Aplikasi PWA minimalis untuk meremote IoT Smart Door melalui kontrol buka/tutup pintu, manajemen akun, log aktivitas, dan integrasi ESP32 MQTT.',
  applicationName: 'SmartDoor',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SmartDoor',
  },
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Smart Door — Kontrol Pintu IoT',
    description:
      'Aplikasi PWA minimalis untuk meremote IoT Smart Door melalui kontrol buka/tutup pintu, manajemen akun, log aktivitas, dan integrasi ESP32 MQTT.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Smart Door — Kontrol Pintu IoT',
    description:
      'Aplikasi PWA minimalis untuk meremote IoT Smart Door melalui kontrol buka/tutup pintu, manajemen akun, log aktivitas, dan integrasi ESP32 MQTT.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="SmartDoor" />
      </head>
      <body
        className="min-h-screen bg-neutral-50 text-neutral-900 font-sans antialiased selection:bg-neutral-900 selection:text-white"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
