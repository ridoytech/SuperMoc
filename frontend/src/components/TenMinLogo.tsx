import React from 'react';

export const TEN_MIN_RED = '#EC2128';
export const TEN_MIN_RED_DARK = '#C6161D';
export const TEN_MIN_RED_SOFT = 'rgba(236, 33, 40, 0.10)';
export const TEN_MIN_RED_BORDER = 'rgba(236, 33, 40, 0.28)';

export default function TenMinLogo({
  variant = 'light',
  height = 28,
  style,
}: {
  variant?: 'light' | 'dark';
  height?: number;
  style?: React.CSSProperties;
}) {
  if (variant === 'dark') {
    return (
      <img
        src="/10ms-logo-dark.jpg"
        alt="10 Minute School"
        style={{
          height,
          width: 'auto',
          objectFit: 'contain',
          borderRadius: 6,
          display: 'block',
          ...style,
        }}
      />
    );
  }

  return (
    <img
      src="/10ms-logo.webp"
      alt="10 Minute School"
      style={{
        height,
        width: 'auto',
        objectFit: 'contain',
        borderRadius: 6,
        display: 'block',
        ...style,
      }}
    />
  );
}
