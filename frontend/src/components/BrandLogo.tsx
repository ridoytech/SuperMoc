'use client';

import React from 'react';

interface BrandLogoProps {
  size?: number;
  radius?: number;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
}

/** Displays the SuperMoc IELTS Studio iconic app emblem image in an Apple-style squircle. */
export default function BrandLogo({
  size = 34,
  radius,
  alt = 'SuperMoc IELTS Logo',
  className = '',
  style,
}: BrandLogoProps) {
  const rx = radius ?? Math.round(size * 0.28);
  return (
    <img
      src="/supermoc-logo.jpg"
      alt={alt}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        borderRadius: rx,
        objectFit: 'cover',
        display: 'block',
        flex: 'none',
        boxShadow: '0 2px 8px rgba(226, 83, 3, 0.22)',
        ...style,
      }}
    />
  );
}
