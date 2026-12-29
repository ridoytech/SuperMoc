'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';

export interface ClotheslineCardData {
  id: string;
  className: string;
  imgSrc: string;
  imgAlt: string;
  title: string;
  subtitle: string;
}

interface CardPhysics {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  baseAngle: number;
  anchorX: number;
  anchorY: number;
  ropeY: number;
  ropeVy: number;
}

interface PhysicsClotheslineProps {
  cards: ClotheslineCardData[];
  href: string;
  lang: 'bn' | 'en';
}

const BASE_ANGLES = [-7, -3.5, 0, 3.5, 7];

function quadBezierY(t: number): number {
  // Matches M -20 12 Q 720 126 1460 12 in 1440x130 viewBox
  return 12 + 228 * t * (1 - t);
}

/**
 * Interactive clothesline hero with real coupled damped-spring rope & pendulum physics.
 * Grab any polaroid card OR pluck the rope directly — releasing triggers realistic
 * elastic bounce, pendulum swing around the clothespin, and wave propagation to neighbors.
 */
export default function PhysicsClothesline({ cards, href, lang }: PhysicsClotheslineProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const hitPathRef = useRef<SVGPathElement | null>(null);
  const cardRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  // Mutable physics state kept outside React state for 60/120fps zero-re-render animation
  const stateRef = useRef<{
    items: CardPhysics[];
    ropePull: { active: boolean; x: number; y: number; vy: number; releaseVx: number; targetIdx: number | null };
    drag: {
      kind: 'card' | 'rope' | null;
      idx: number;
      pointerId: number;
      startX: number;
      startY: number;
      lastX: number;
      lastY: number;
      lastTime: number;
      velX: number;
      velY: number;
      moved: boolean;
    };
    suppressClickUntil: number;
    hoveredIdx: number | null;
    stageW: number;
    stageH: number;
    reducedMotion: boolean;
    enabled: boolean;
    startTime: number;
  }>({
    items: cards.map((_, i) => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: BASE_ANGLES[i] ?? 0,
      vAngle: 0,
      baseAngle: BASE_ANGLES[i] ?? 0,
      anchorX: 140 + i * 290,
      anchorY: quadBezierY((i + 0.5) / 5),
      ropeY: 0,
      ropeVy: 0,
    })),
    ropePull: { active: false, x: 720, y: 0, vy: 0, releaseVx: 0, targetIdx: null },
    drag: {
      kind: null,
      idx: -1,
      pointerId: -1,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      lastTime: 0,
      velX: 0,
      velY: 0,
      moved: false,
    },
    suppressClickUntil: 0,
    hoveredIdx: null,
    stageW: 1440,
    stageH: 130,
    reducedMotion: false,
    enabled: true,
    startTime: 0,
  });

  useEffect(() => {
    const s = stateRef.current;
    s.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    s.startTime = performance.now();

    const measure = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const sr = stage.getBoundingClientRect();
      s.stageW = Math.max(1, sr.width);
      s.enabled = window.innerWidth > 960;

      if (!s.enabled) {
        // Clear inline transforms so mobile horizontal carousel CSS works cleanly
        cardRefs.current.forEach((el) => {
          if (el) el.style.transform = '';
        });
        return;
      }

      const scaleX = 1440 / s.stageW;
      cardRefs.current.forEach((el, i) => {
        if (!el || !s.items[i]) return;
        const r = el.getBoundingClientRect();
        // Clothespin sits at top center of the card, accounting for current offset
        const centerX = r.left - sr.left + r.width / 2 - s.items[i].x;
        const svgX = centerX * scaleX;
        const t = Math.max(0.02, Math.min(0.98, (svgX + 20) / 1480));
        s.items[i].anchorX = svgX;
        s.items[i].anchorY = quadBezierY(t);
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', measure);

    let rafId = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const rawDt = (ts - lastTs) / 1000;
      lastTs = ts;
      const dt = Math.min(0.032, Math.max(0.004, rawDt));

      if (s.enabled) {
        const items = s.items;
        const drag = s.drag;
        const elapsed = (ts - s.startTime) / 1000;

        // 1. Coupled spring integration for every card
        for (let i = 0; i < items.length; i++) {
          const c = items[i];
          const isDraggingCard = drag.kind === 'card' && drag.idx === i;

          if (isDraggingCard) {
            // While grabbed: damped follow with natural slight rope resistance & gravity swing
            c.ropeY = c.y * 0.88;
            c.ropeVy = 0;
            continue;
          }

          // Ambient gentle breeze sway when idle
          const breeze =
            s.reducedMotion || s.hoveredIdx === i
              ? 0
              : Math.sin(elapsed * (1.05 + i * 0.14) + i * 1.35) * (i === 2 ? 1.3 : 1.7);
          const hoverBoost = s.hoveredIdx === i ? -9 : 0;
          const targetAngle = s.hoveredIdx === i ? 0 : c.baseAngle + breeze;

          // Neighbor coupling through the rope (real wave transfer!)
          let neighborY = 0;
          let neighborWeight = 0;
          if (i > 0) {
            neighborY += items[i - 1].y;
            neighborWeight += 1;
          }
          if (i < items.length - 1) {
            neighborY += items[i + 1].y;
            neighborWeight += 1;
          }
          const avgNeighborY = neighborWeight > 0 ? neighborY / neighborWeight : 0;

          // Spring restoring forces (tuned for lively, satisfying rubbery bounce!)
          const kY = 175;
          const dampY = 8.4;
          const kCouple = 92; // pulls neighbor cards along the sagging line
          const forceY =
            -kY * (c.y - hoverBoost) -
            kCouple * (c.y - avgNeighborY * 0.62) -
            dampY * c.vy;

          const kX = 145;
          const dampX = 9.2;
          const forceX = -kX * c.x - dampX * c.vx;

          // Pendulum angular spring (coupled weakly to horizontal acceleration so swinging feels authentic!)
          const kA = 95;
          const dampA = 5.4;
          const torque =
            -kA * (c.angle - targetAngle) -
            dampA * c.vAngle -
            c.vx * 0.085; // swinging lags behind horizontal tug

          c.vy += forceY * dt;
          c.y += c.vy * dt;
          c.vx += forceX * dt;
          c.x += c.vx * dt;
          c.vAngle += torque * dt;
          c.angle += c.vAngle * dt;

          // Clamp extreme displacement just in case of wild flicks
          c.x = Math.max(-130, Math.min(130, c.x));
          c.y = Math.max(-90, Math.min(155, c.y));
          c.angle = Math.max(-36, Math.min(36, c.angle));

          c.ropeY = c.y * 0.92;
        }

        // 2. Render each card directly via GPU transform (zero layout thrash!)
        for (let i = 0; i < items.length; i++) {
          const el = cardRefs.current[i];
          if (!el) continue;
          const c = items[i];
          const isGrabbed = drag.kind === 'card' && drag.idx === i;
          const isHovered = s.hoveredIdx === i && drag.kind === null;
          const scale = isGrabbed ? 1.045 : isHovered ? 1.03 : 1;
          el.style.transform = `translate3d(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px, 0) rotate(${c.angle.toFixed(2)}deg) scale(${scale})`;
          el.style.zIndex = isGrabbed ? '12' : isHovered ? '8' : '';
        }

        // 3. Draw elastic SVG clothesline rope through all 5 clothespin anchor points
        const pathEl = pathRef.current;
        const hitEl = hitPathRef.current;
        if (pathEl) {
          const pts: Array<{ x: number; y: number }> = [{ x: -24, y: 12 }];
          for (let i = 0; i < items.length; i++) {
            const c = items[i];
            pts.push({
              x: c.anchorX + c.x * (1440 / s.stageW) * 0.42,
              y: c.anchorY + c.ropeY * 0.85,
            });
          }
          // If dragging the bare rope itself, insert the exact pinched pluck point
          if (drag.kind === 'rope') {
            const px = s.ropePull.x;
            const py = s.ropePull.y;
            let insertAt = pts.length;
            for (let k = 1; k < pts.length; k++) {
              if (px < pts[k].x) {
                insertAt = k;
                break;
              }
            }
            pts.splice(insertAt, 0, { x: px, y: py });
          }
          pts.push({ x: 1464, y: 12 });

          // Smooth Catmull-Rom -> cubic Bézier spline for silky rope curvature
          let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
          const tension = drag.kind ? 0.65 : 0.9;
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[Math.max(0, i - 1)];
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = pts[Math.min(pts.length - 1, i + 2)];
            const cp1x = p1.x + ((p2.x - p0.x) / 6) * tension;
            const cp1y = p1.y + ((p2.y - p0.y) / 6) * tension;
            const cp2x = p2.x - ((p3.x - p1.x) / 6) * tension;
            const cp2y = p2.y - ((p3.y - p1.y) / 6) * tension;
            d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
          }
          pathEl.setAttribute('d', d);
          if (hitEl) hitEl.setAttribute('d', d);
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Pointer handlers for pulling cards
  const onCardPointerDown = (idx: number, e: React.PointerEvent<HTMLAnchorElement>) => {
    const s = stateRef.current;
    if (!s.enabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add('is-dragging');
    stageRef.current?.classList.add('is-pulling');
    s.drag = {
      kind: 'card',
      idx,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      velX: 0,
      velY: 0,
      moved: false,
    };
    const c = s.items[idx];
    c.vx = 0;
    c.vy = 0;
  };

  const onCardPointerMove = (idx: number, e: React.PointerEvent<HTMLAnchorElement>) => {
    const s = stateRef.current;
    const d = s.drag;
    if (d.kind !== 'card' || d.idx !== idx || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true;
    }
    if (!d.moved) return;

    const now = performance.now();
    const dt = Math.max(0.004, (now - d.lastTime) / 1000);
    const instVx = (e.clientX - d.lastX) / dt;
    const instVy = (e.clientY - d.lastY) / dt;
    d.velX = d.velX * 0.55 + instVx * 0.45;
    d.velY = d.velY * 0.55 + instVy * 0.45;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastTime = now;

    // Soft elastic resistance so pulling far feels taut like a real clothesline!
    const elastic = (val: number, max: number) => Math.sign(val) * max * (1 - Math.exp(-Math.abs(val) / max));
    const c = s.items[idx];
    c.x = elastic(dx, 92);
    c.y = elastic(dy, 125);
    c.angle = Math.max(-28, Math.min(28, c.baseAngle - c.x * 0.24));
    c.vAngle = 0;

    // Real-time gentle sympathetic tug on neighbors while dragging
    if (idx > 0) {
      s.items[idx - 1].vy += (c.y * 0.34 - s.items[idx - 1].y) * 0.16;
      s.items[idx - 1].vAngle += (-c.x * 0.08 - s.items[idx - 1].angle) * 0.05;
    }
    if (idx < s.items.length - 1) {
      s.items[idx + 1].vy += (c.y * 0.34 - s.items[idx + 1].y) * 0.16;
      s.items[idx + 1].vAngle += (-c.x * 0.08 - s.items[idx + 1].angle) * 0.05;
    }
  };

  const endCardDrag = (idx: number, e: React.PointerEvent<HTMLAnchorElement>) => {
    const s = stateRef.current;
    const d = s.drag;
    if (d.kind !== 'card' || d.idx !== idx || d.pointerId !== e.pointerId) return;

    e.currentTarget.classList.remove('is-dragging');
    stageRef.current?.classList.remove('is-pulling');
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (d.moved) {
      const c = s.items[idx];
      // Impart realistic flick velocity + snappy spring ripple!
      const clampedVx = Math.max(-1400, Math.min(1400, d.velX));
      const clampedVy = Math.max(-1400, Math.min(1400, d.velY));
      c.vx = clampedVx * 0.55;
      c.vy = clampedVy * 0.55;
      c.vAngle = -clampedVx * 0.12 + (c.baseAngle - c.angle) * 1.4;

      // Send a lively bounce impulse down the clothesline to neighbors
      for (let i = 0; i < s.items.length; i++) {
        if (i === idx) continue;
        const dist = Math.abs(i - idx);
        const factor = Math.pow(0.48, dist);
        s.items[i].vy += (-c.y * 2.6 + clampedVy * 0.25) * factor;
        s.items[i].vAngle += (i < idx ? 1 : -1) * Math.min(95, Math.abs(c.y) * 0.9 + 25) * factor;
      }

      s.suppressClickUntil = performance.now() + 260;
    }

    d.kind = null;
    d.idx = -1;
    d.moved = false;
  };

  // Pointer handlers for plucking the bare clothesline rope itself
  const onRopePointerDown = (e: React.PointerEvent<SVGPathElement>) => {
    const s = stateRef.current;
    const stage = stageRef.current;
    if (!s.enabled || !stage || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    stage.classList.add('is-pulling');
    const sr = stage.getBoundingClientRect();
    const scaleX = 1440 / s.stageW;
    const svgX = Math.max(40, Math.min(1400, (e.clientX - sr.left) * scaleX));
    const svgY = Math.max(4, Math.min(140, e.clientY - sr.top));

    s.drag = {
      kind: 'rope',
      idx: -1,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      velX: 0,
      velY: 0,
      moved: true,
    };
    s.ropePull = { active: true, x: svgX, y: svgY, vy: 0, releaseVx: 0, targetIdx: null };
  };

  const onRopePointerMove = (e: React.PointerEvent<SVGPathElement>) => {
    const s = stateRef.current;
    const stage = stageRef.current;
    if (s.drag.kind !== 'rope' || s.drag.pointerId !== e.pointerId || !stage) return;
    const sr = stage.getBoundingClientRect();
    const scaleX = 1440 / s.stageW;
    const svgX = Math.max(40, Math.min(1400, (e.clientX - sr.left) * scaleX));
    const dy = e.clientY - s.drag.startY;
    const t = Math.max(0.02, Math.min(0.98, (svgX + 20) / 1480));
    const baseY = quadBezierY(t);
    const pullY = Math.max(-65, Math.min(115, dy));

    s.ropePull.x = svgX;
    s.ropePull.y = baseY + pullY;

    // Tug nearby cards proportionally to closeness along the rope
    for (let i = 0; i < s.items.length; i++) {
      const dist = Math.abs(s.items[i].anchorX - svgX);
      const influence = Math.max(0, 1 - dist / 460);
      s.items[i].vy += (pullY * influence * 0.72 - s.items[i].y) * 0.25;
      s.items[i].vAngle += (s.items[i].anchorX < svgX ? 1 : -1) * influence * pullY * 0.04;
    }
  };

  const endRopeDrag = (e: React.PointerEvent<SVGPathElement>) => {
    const s = stateRef.current;
    if (s.drag.kind !== 'rope' || s.drag.pointerId !== e.pointerId) return;
    stageRef.current?.classList.remove('is-pulling');
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    // Snap wave impulse outward from pluck point!
    const pluckX = s.ropePull.x;
    const t = Math.max(0.02, Math.min(0.98, (pluckX + 20) / 1480));
    const snapAmount = s.ropePull.y - quadBezierY(t);
    for (let i = 0; i < s.items.length; i++) {
      const dist = Math.abs(s.items[i].anchorX - pluckX);
      const influence = Math.max(0.18, 1 - dist / 760);
      s.items[i].vy -= snapAmount * 6.5 * influence;
      s.items[i].vAngle += (i % 2 === 0 ? 1 : -1) * Math.min(110, Math.abs(snapAmount) * 1.4) * influence;
    }

    s.ropePull.active = false;
    s.drag.kind = null;
    s.drag.moved = false;
  };

  return (
    <div ref={stageRef} className="sm-line-stage" aria-label="SuperMoc core features preview">
      <svg
        className="sm-line-svg sm-line-physics-svg"
        viewBox="0 0 1440 130"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          ref={pathRef}
          className="sm-rope-stroke"
          d="M -20 12 Q 720 126 1460 12"
          fill="none"
          stroke="rgba(28, 25, 23, 0.2)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Generous invisible hit path so grabbing/plucking the rope feels effortless */}
        <path
          ref={hitPathRef}
          className="sm-rope-hit"
          d="M -20 12 Q 720 126 1460 12"
          fill="none"
          stroke="transparent"
          strokeWidth="36"
          onPointerDown={onRopePointerDown}
          onPointerMove={onRopePointerMove}
          onPointerUp={endRopeDrag}
          onPointerCancel={endRopeDrag}
        />
      </svg>

      <div className="sm-pinned-row">
        {cards.map((card, i) => (
          <Link
            key={card.id}
            href={href}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            className={`sm-pin-card sm-pin-physics ${card.className}`}
            draggable={false}
            onPointerEnter={() => {
              stateRef.current.hoveredIdx = i;
            }}
            onPointerLeave={() => {
              if (stateRef.current.hoveredIdx === i) stateRef.current.hoveredIdx = null;
            }}
            onPointerDown={(e) => onCardPointerDown(i, e)}
            onPointerMove={(e) => onCardPointerMove(i, e)}
            onPointerUp={(e) => endCardDrag(i, e)}
            onPointerCancel={(e) => endCardDrag(i, e)}
            onClick={(e) => {
              if (performance.now() < stateRef.current.suppressClickUntil) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
          >
            <span className="sm-clothespin" aria-hidden="true" />
            <div className="sm-pin-art sm-pin-photo">
              <img
                src={card.imgSrc}
                alt={card.imgAlt}
                className="sm-pin-img"
                draggable={false}
              />
            </div>
            <div className="sm-pin-body">
              <strong>{card.title}</strong>
              <span>{card.subtitle}</span>
            </div>
          </Link>
        ))}
      </div>

      <div className="sm-rope-hint" aria-hidden="true">
        {lang === 'bn' ? 'কার্ড বা দড়ি ধরে টেনে দেখুন' : 'Pull & bounce the cards or rope'}
      </div>
    </div>
  );
}
