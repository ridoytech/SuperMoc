'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';

export default function SiteFooter() {
  const pathname = usePathname();
  if (pathname !== '/' && pathname !== '/hub') {
    return null;
  }

  return (
    <footer className="site-footer" aria-label="Site credit">
      <div className="site-footer-in">
        <span>Developed by</span>
        <a
          href="https://www.facebook.com/irfanhasan007"
          target="_blank"
          rel="noopener noreferrer"
          className="site-footer-link"
        >
          <span>Irfan Hasan Hridoy</span>
          <ArrowUpRight size={12} strokeWidth={1.8} aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}
