'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { animate, MotionConfig, motion } from 'framer-motion';

export const EASE_APPLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 26,
};

/** Global Framer Motion configuration respecting OS reduced-motion preferences. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Smooth page entrance transition keyed to the active App Router pathname. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: EASE_APPLE }}
    >
      {children}
    </motion.div>
  );
}

/** Container that staggers child entrance animations sequentially. */
export function StaggerGroup({
  children,
  className,
  style,
  delayChildren = 0.03,
  stagger = 0.045,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  delayChildren?: number;
  stagger?: number;
}) {
  return (
    <motion.div
      className={className}
      style={style}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            delayChildren,
            staggerChildren: stagger,
          },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/** Child item paired with StaggerGroup for coordinated reveal. */
export function StaggerItem({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <motion.div
      className={className}
      style={style}
      variants={{
        hidden: { opacity: 0, y: 14, scale: 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.32, ease: EASE_APPLE },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/** Animated count-up display for dashboard metrics and numeric badges. */
export function AnimatedNumber({
  value,
  decimals = 0,
  fallback = '—',
}: {
  value: number | null | undefined;
  decimals?: number;
  fallback?: string;
}) {
  const [display, setDisplay] = useState<string>(fallback);

  useEffect(() => {
    if (value == null || Number.isNaN(Number(value))) {
      setDisplay(fallback);
      return;
    }
    const target = Number(value);
    const controls = animate(0, target, {
      duration: 0.65,
      ease: EASE_APPLE,
      onUpdate: (latest) => {
        setDisplay(decimals > 0 ? latest.toFixed(decimals) : String(Math.round(latest)));
      },
    });
    return () => controls.stop();
  }, [value, decimals, fallback]);

  return <>{display}</>;
}
