import React from 'react';

export default function NikolasLogo({
  size = 32,
  rounded = 10,
}: {
  size?: number;
  rounded?: number;
}) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: rounded,
        background: 'linear-gradient(135deg, var(--a) 0%, var(--ad) 100%)',
        color: '#ffffff',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.16)',
      }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M5 18.5V5.5L12 14.5L19 5.5V18.5"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="5.2" r="1.6" fill="currentColor" />
      </svg>
    </span>
  );
}
