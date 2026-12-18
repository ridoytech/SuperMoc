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
        width={Math.round(size * 0.66)}
        height={Math.round(size * 0.66)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Antenna & AI spark */}
        <line x1="12" y1="3.2" x2="12" y2="6.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="12" cy="2.6" r="1.25" fill="currentColor" />
        {/* Bot head */}
        <rect
          x="4.2"
          y="6.4"
          width="15.6"
          height="12.2"
          rx="4.2"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        {/* Side ears / audio nodes */}
        <path d="M2.5 11.2V13.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M21.5 11.2V13.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        {/* Friendly bot eyes */}
        <circle cx="9.2" cy="11.8" r="1.35" fill="currentColor" />
        <circle cx="14.8" cy="11.8" r="1.35" fill="currentColor" />
        {/* Warm helpful smile */}
        <path
          d="M9.4 15.1C10.2 15.9 13.8 15.9 14.6 15.1"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
