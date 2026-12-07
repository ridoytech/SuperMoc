import type { Metadata, Viewport } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import { UiFeedbackProvider } from '@/components/UiFeedback';

export const metadata: Metadata = {
  title: 'SuperMoc — IELTS Studio',
  description: 'IELTS Listening, Reading, Writing, and Speaking practice studio.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SuperMoc',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#f6ede3',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500&family=Inter:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <UiFeedbackProvider>
          <Navbar />
          {children}
        </UiFeedbackProvider>
      </body>
    </html>
  );
}
