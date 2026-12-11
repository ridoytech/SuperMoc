'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';

export default function SiteFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith('/exam/')) {
    return null;
  }

  return (
    <footer className="site-footer" aria-label="Site footer">
      <div className="site-footer-in">
        <span className="site-footer-brand">SuperMoc IELTS Studio</span>
        <span className="site-footer-sep" aria-hidden="true">·</span>
        <span className="site-footer-credit">
          Developed by{' '}
          <a
            href="https://www.facebook.com/irfanhasan007"
            target="_blank"
            rel="noopener noreferrer"
            className="site-footer-link"
          >
            <span>Irfan Hasan Hridoy</span>
            <ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" />
          </a>
        </span>
      </div>
    </footer>
  );
}
