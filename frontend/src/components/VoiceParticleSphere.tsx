'use client';

import React, { useEffect, useRef } from 'react';

export type SphereVoiceMode = 'free' | 'ielts' | 'coach' | 'debate';
export type SphereCallPhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'muted';

interface Palette {
  a: [number, number, number];
  b: [number, number, number];
  glow: string;
}

const MODE_PALETTES: Record<SphereVoiceMode, Palette> = {
  free: {
    a: [2, 132, 199], // #0284c7
    b: [56, 189, 248], // #38bdf8
    glow: 'rgba(2, 132, 199, 0.22)',
  },
  ielts: {
    a: [226, 83, 3], // #e25303
    b: [251, 146, 60], // #fb923c
    glow: 'rgba(226, 83, 3, 0.22)',
  },
  coach: {
    a: [21, 128, 61], // #15803d
    b: [74, 222, 128], // #4ade80
    glow: 'rgba(21, 128, 61, 0.2)',
  },
  debate: {
    a: [190, 18, 60], // #be123c
    b: [251, 113, 133], // #fb7185
    glow: 'rgba(190, 18, 60, 0.22)',
  },
};

const MUTED_PALETTE: Palette = {
  a: [138, 125, 114],
  b: [188, 176, 165],
  glow: 'rgba(138, 125, 114, 0.14)',
};

interface Particle {
  x: number;
  y: number;
  z: number;
  theta: number;
  phi: number;
  seed: number;
}

const PARTICLE_COUNT = 190;

function createFibonacciSphere(count: number): Particle[] {
  const pts: Particle[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const phi = goldenAngle * i;
    const x = Math.cos(phi) * radiusAtY;
    const z = Math.sin(phi) * radiusAtY;
    const theta = Math.acos(Math.max(-1, Math.min(1, y)));
    pts.push({ x, y, z, theta, phi, seed: (i * 1.6180339) % 1 });
  }
  return pts;
}

const SPHERE_POINTS = createFibonacciSphere(PARTICLE_COUNT);

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export default function VoiceParticleSphere({
  mode,
  phase,
  analyserRef,
  mutedRef,
  ariaLabel,
  onActivate,
}: {
  mode: SphereVoiceMode;
  phase: SphereCallPhase;
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  mutedRef: React.MutableRefObject<boolean>;
  ariaLabel: string;
  onActivate: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<SphereCallPhase>(phase);
  const modeRef = useRef<SphereVoiceMode>(mode);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let rotY = 0;
    let rotX = 0.24;
    let smoothEnergy = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let freqBuf: Uint8Array | null = null;
    let lastTime = performance.now();

    // Smoothly interpolated RGB color state so mode switches melt organically
    const curA = [...MODE_PALETTES[modeRef.current].a];
    const curB = [...MODE_PALETTES[modeRef.current].b];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const size = Math.max(160, Math.round(rect.width || 236));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return size;
    };

    let viewSize = resize();
    const onResize = () => {
      viewSize = resize();
    };
    window.addEventListener('resize', onResize);

    const projected: Array<{
      sx: number;
      sy: number;
      z: number;
      size: number;
      alpha: number;
      mix: number;
      sparkle: number;
    }> = new Array(PARTICLE_COUNT);

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const t = now / 1000;
      const curPhase = phaseRef.current;
      const targetPal = curPhase === 'muted' ? MUTED_PALETTE : MODE_PALETTES[modeRef.current];

      // Smooth palette morphing
      const colLerp = Math.min(1, dt * 6);
      for (let c = 0; c < 3; c++) {
        curA[c] = lerp(curA[c], targetPal.a[c], colLerp);
        curB[c] = lerp(curB[c], targetPal.b[c], colLerp);
      }

      // Sample live mic audio frequency bands
      let rawBass = 0;
      let rawMid = 0;
      let rawHigh = 0;
      const analyser = analyserRef.current;
      if (analyser && curPhase === 'listening' && !mutedRef.current) {
        if (!freqBuf || freqBuf.length !== analyser.frequencyBinCount) {
          freqBuf = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freqBuf as Uint8Array<ArrayBuffer>);
        for (let i = 1; i <= 5; i++) rawBass += freqBuf[i] || 0;
        for (let i = 6; i <= 16; i++) rawMid += freqBuf[i] || 0;
        for (let i = 17; i <= 34; i++) rawHigh += freqBuf[i] || 0;
        rawBass = rawBass / (5 * 255);
        rawMid = rawMid / (11 * 255);
        rawHigh = rawHigh / (18 * 255);
      } else if (curPhase === 'speaking') {
        rawBass = 0.45 + 0.35 * Math.sin(t * 7.8) * Math.sin(t * 2.9 + 0.6);
        rawMid = 0.4 + 0.35 * Math.sin(t * 10.4 + 1.2);
        rawHigh = 0.3 + 0.3 * Math.cos(t * 13.1 + 0.4);
      } else if (curPhase === 'thinking') {
        rawBass = 0.24 + 0.14 * Math.sin(t * 4.6);
        rawMid = 0.32 + 0.2 * Math.sin(t * 6.2 + 1.1);
        rawHigh = 0.26 + 0.18 * Math.cos(t * 7.4);
      }

      const rawEnergy = Math.min(1, rawBass * 0.55 + rawMid * 0.42 + rawHigh * 0.25);
      const attack = rawEnergy > smoothEnergy ? 0.24 : 0.08;
      smoothEnergy = lerp(smoothEnergy, rawEnergy, attack);
      smoothBass = lerp(smoothBass, rawBass, rawBass > smoothBass ? 0.26 : 0.1);
      smoothMid = lerp(smoothMid, rawMid, rawMid > smoothMid ? 0.24 : 0.1);
      smoothHigh = lerp(smoothHigh, rawHigh, rawHigh > smoothHigh ? 0.22 : 0.1);

      const speedMult = reducedMotion ? 0.3 : 1;
      if (curPhase === 'thinking') {
        rotY += dt * 1.95 * speedMult;
        rotX = 0.32 + Math.sin(t * 1.4) * 0.14;
      } else if (curPhase === 'speaking') {
        rotY += dt * (0.65 + smoothEnergy * 0.8) * speedMult;
        rotX = 0.24 + Math.sin(t * 2.2) * 0.16;
      } else if (curPhase === 'listening') {
        rotY += dt * (0.48 + smoothEnergy * 0.72) * speedMult;
        rotX = 0.22 + Math.sin(t * 1.1) * 0.09;
      } else if (curPhase === 'muted') {
        rotY += dt * 0.1 * speedMult;
        rotX = 0.18;
      } else {
        rotY += dt * 0.32 * speedMult;
        rotX = 0.22 + Math.sin(t * 0.65) * 0.08;
      }

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      ctx.clearRect(0, 0, viewSize, viewSize);
      const cx = viewSize / 2;
      const cy = viewSize / 2;
      const baseR = viewSize * (curPhase === 'muted' ? 0.29 : 0.315);

      // Soft ambient core halo behind the rotating 3D dot field
      const haloR = baseR * (1.28 + smoothEnergy * 0.34);
      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.08, cx, cy, haloR);
      const glowAlpha = curPhase === 'muted' ? 0.08 : 0.14 + smoothEnergy * 0.22;
      halo.addColorStop(
        0,
        `rgba(${Math.round(curB[0])}, ${Math.round(curB[1])}, ${Math.round(curB[2])}, ${glowAlpha.toFixed(3)})`,
      );
      halo.addColorStop(
        0.55,
        `rgba(${Math.round(curA[0])}, ${Math.round(curA[1])}, ${Math.round(curA[2])}, ${(glowAlpha * 0.32).toFixed(3)})`,
      );
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Delicate outer acoustic orbit whisper during active listening / speaking
      if (curPhase === 'listening' || curPhase === 'speaking') {
        const ringPulse = baseR * (1.16 + smoothEnergy * 0.22 + 0.03 * Math.sin(t * 4));
        ctx.strokeStyle = `rgba(${Math.round(curA[0])}, ${Math.round(curA[1])}, ${Math.round(curA[2])}, ${(0.1 + smoothEnergy * 0.22).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cx, cy, ringPulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Project all 3D points with phase-specific harmonic morphing
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = SPHERE_POINTS[i];
        let radial = 1;
        let sparkle = 0;
        let pyMod = p.y;
        let pxMod = p.x;
        let pzMod = p.z;

        if (curPhase === 'idle') {
          const wave = Math.sin(p.theta * 3 - t * 1.4 + p.phi) * 0.045;
          radial = 1 + wave + 0.025 * Math.sin(t * 1.2);
        } else if (curPhase === 'listening') {
          const lobe1 = Math.sin(p.theta * 3 + t * 5.2) * Math.cos(p.phi * 2 - t * 3.1);
          const lobe2 = Math.sin(p.theta * 5 - p.phi * 3 + t * 7.0);
          radial = 0.98 + smoothBass * 0.2 + lobe1 * (0.045 + smoothMid * 0.2) + lobe2 * (0.02 + smoothHigh * 0.14);
          sparkle = Math.max(0, (radial - 1.02) * 3.2);
        } else if (curPhase === 'thinking') {
          // Traveling latitude swirl wave pole-to-pole
          const band = Math.sin(p.theta * 4.5 - t * 6.8 + p.phi * 0.7);
          const twist = band * 0.24;
          const ct = Math.cos(twist);
          const st = Math.sin(twist);
          pxMod = p.x * ct - p.z * st;
          pzMod = p.x * st + p.z * ct;
          radial = 0.96 + band * 0.11;
          sparkle = Math.max(0, band);
        } else if (curPhase === 'speaking') {
          // Expressive layered vocal bloom
          const v1 = Math.sin(p.theta * 3.2 + p.phi * 2 + t * 7.2);
          const v2 = Math.cos(p.theta * 5 - p.phi * 3 - t * 5.6);
          radial = 1.02 + smoothEnergy * 0.16 + v1 * (0.06 + smoothMid * 0.18) + v2 * (0.04 + smoothBass * 0.12);
          sparkle = Math.max(0, v1 * 0.6 + smoothEnergy * 0.65);
        } else if (curPhase === 'muted') {
          // Subtle collapsed calm lattice
          pyMod = p.y * 0.78;
          radial = 0.92 + 0.015 * Math.sin(t * 0.9 + p.seed * 6);
        }

        const x0 = pxMod * radial;
        const y0 = pyMod * radial;
        const z0 = pzMod * radial;

        // Rotate Y then X
        const x1 = x0 * cosY - z0 * sinY;
        const z1 = x0 * sinY + z0 * cosY;
        const y2 = y0 * cosX - z1 * sinX;
        const z2 = y0 * sinX + z1 * cosX;

        const persp = 2.65 / (2.65 - z2);
        const sx = cx + x1 * baseR * persp;
        const sy = cy + y2 * baseR * persp;
        const depth = (z2 + 1.3) / 2.6; // ~0 back -> ~1 front
        const clampedDepth = Math.max(0, Math.min(1, depth));

        const size = (1.35 + clampedDepth * 2.55 + sparkle * 1.1) * (curPhase === 'muted' ? 0.78 : 1);
        const alpha =
          curPhase === 'muted'
            ? 0.14 + clampedDepth * 0.36
            : 0.16 + Math.pow(clampedDepth, 1.35) * 0.78 + sparkle * 0.14;
        const mix = Math.min(1, Math.max(0, 0.25 + (1 - clampedDepth) * 0.45 + sparkle * 0.45 + (p.y + 1) * 0.15));

        projected[i] = { sx, sy, z: z2, size, alpha: Math.min(1, alpha), mix, sparkle };
      }

      // Depth-sort back to front for crisp 3D volume
      projected.sort((u, v) => u.z - v.z);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const pt = projected[i];
        const r = Math.round(lerp(curA[0], curB[0], pt.mix));
        const g = Math.round(lerp(curA[1], curB[1], pt.mix));
        const b = Math.round(lerp(curA[2], curB[2], pt.mix));

        if (pt.sparkle > 0.65 && curPhase !== 'muted') {
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(pt.alpha * 0.22).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, pt.size * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${pt.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [analyserRef, mutedRef]);

  return (
    <button
      type="button"
      className={`voice-sphere-btn ${phase}`}
      onClick={onActivate}
      aria-label={ariaLabel}
    >
      <canvas ref={canvasRef} className="voice-sphere-canvas" aria-hidden="true" />
    </button>
  );
}
