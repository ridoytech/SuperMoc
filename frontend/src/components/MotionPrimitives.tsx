'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { animate, MotionConfig, motion } from 'framer-motion';

export const EASE_APPLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 34,
  mass: 0.7,
};

export const MODAL_EASE = {
  duration: 0.22,
  ease: EASE_APPLE,
};

/** Global Framer Motion configuration respecting OS reduced-motion preferences. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Smooth GPU-composited page entrance keyed to the active App Router pathname. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.19, ease: EASE_APPLE }}
      style={{ willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
}

/** Container that coordinates child entrance animations sequentially without layout thrashing. */
export function StaggerGroup({
  children,
  className,
  style,
  delayChildren = 0.01,
  stagger = 0.025,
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

/** Child item paired with StaggerGroup using transform/opacity-only compositing. */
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
      style={{ willChange: 'transform, opacity', ...style }}
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.22, ease: EASE_APPLE },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/** Zero-rerender count-up number animation updating textContent directly via ref. */
export function AnimatedNumber({
  value,
  decimals = 0,
  fallback = '—',
}: {
  value: number | null | undefined;
  decimals?: number;
  fallback?: string;
}) {
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (value == null || Number.isNaN(Number(value))) {
      el.textContent = fallback;
      return;
    }
    const target = Number(value);
    const controls = animate(0, target, {
      duration: 0.45,
      ease: EASE_APPLE,
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent =
            decimals > 0 ? latest.toFixed(decimals) : String(Math.round(latest));
        }
      },
    });
    return () => controls.stop();
  }, [value, decimals, fallback]);

  return <span ref={spanRef}>{fallback}</span>;
}
