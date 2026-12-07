'use client';

import React from 'react';
import { motion } from 'framer-motion';

export default function WelcomeDeskVector() {
  return (
    <motion.svg
      viewBox="0 0 300 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="SuperMoc IELTS app graphic"
      style={{ width: 250, height: 'auto', display: 'block', margin: '0 auto 14px' }}
      initial={{ opacity: 0, scale: 0.92, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Back tilted white sheet */}
      <g transform="rotate(-5 110 74)">
        <rect
          x="36"
          y="22"
          width="136"
          height="92"
          rx="16"
          fill="#FFFFFF"
          stroke="rgba(60, 60, 67, 0.1)"
          strokeWidth="1"
        />
      </g>

      {/* Center crisp app preview card */}
      <rect
        x="52"
        y="14"
        width="168"
        height="104"
        rx="18"
        fill="#FFFFFF"
        stroke="rgba(60, 60, 67, 0.12)"
        strokeWidth="1"
      />

      {/* Top mini waveform pill inside card */}
      <rect x="66" y="28" width="140" height="24" rx="12" fill="#F6EDE3" />
      <circle cx="78" cy="40" r="7" fill="#FF6B00" />
      <polygon points="76.5,37 76.5,43 81,40" fill="#FFFFFF" />
      <rect x="92" y="38.5" width="96" height="3" rx="1.5" fill="rgba(60, 60, 67, 0.14)" />
      <rect x="92" y="38.5" width="52" height="3" rx="1.5" fill="#FF6B00" />

      {/* Dashed inline blank line */}
      <circle cx="72" cy="70" r="3" fill="#FF6B00" />
      <line x1="82" y1="70" x2="128" y2="70" stroke="#1C1C1E" strokeOpacity="0.6" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="136" y1="73" x2="196" y2="73" stroke="#E25303" strokeWidth="1.8" strokeDasharray="4 3" strokeLinecap="round" />

      {/* Second line */}
      <circle cx="72" cy="92" r="3" fill="#FF6B00" />
      <line x1="82" y1="92" x2="148" y2="92" stroke="#1C1C1E" strokeOpacity="0.4" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="156" y1="95" x2="196" y2="95" stroke="rgba(60, 60, 67, 0.35)" strokeWidth="1.8" strokeDasharray="4 3" strokeLinecap="round" />

      {/* Floating Apple-orange app icon squircle overlapping bottom-right */}
      <motion.g
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="200" y="54" width="60" height="60" rx="16" fill="url(#orangeSquircle)" />
        <rect x="215" y="70" width="11" height="28" rx="2.5" fill="#FFFFFF" />
        <rect x="232" y="70" width="13" height="28" rx="2.5" stroke="#FFFFFF" strokeWidth="2.4" />
        <line x1="236" y1="78" x2="241" y2="78" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        <line x1="236" y1="84" x2="241" y2="84" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      </motion.g>

      <defs>
        <linearGradient id="orangeSquircle" x1="230" y1="54" x2="230" y2="114" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF7A1A" />
          <stop offset="1" stopColor="#E25303" />
        </linearGradient>
      </defs>
    </motion.svg>
  );
}
