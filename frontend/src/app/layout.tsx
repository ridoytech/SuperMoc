import type { Metadata, Viewport } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import FloatingTranslator from '@/components/FloatingTranslator';
import SiteFooter from '@/components/SiteFooter';
import { UiFeedbackProvider } from '@/components/UiFeedback';
import { MotionRoot, PageTransition } from '@/components/MotionPrimitives';

export const metadata: Metadata = {
  title: 'SuperMoc — IELTS Studio',
  description: 'IELTS Listening, Reading, Writing, and Speaking practice studio.',
  icons: {
    icon: '/supermoc-logo.jpg',
    apple: '/supermoc-logo.jpg',
  },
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
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('ims_studio_theme');if(t&&t!=='orange'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=clash-display@600,700&display=swap"
        />
      </head>
      <body>
        <MotionRoot>
          <UiFeedbackProvider>
            <Navbar />
            <PageTransition>{children}</PageTransition>
            <SiteFooter />
            <FloatingTranslator />
          </UiFeedbackProvider>
        </MotionRoot>
      </body>
    </html>
  );
}
