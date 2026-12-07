'use client';

import React, { useState } from 'react';

interface TrafficPoint {
  label: string;
  hits: number;
  examStarts: number;
  signIns?: number;
}

export function TrafficAreaChart({
  series24h,
  series7d,
}: {
  series24h: TrafficPoint[];
  series7d: TrafficPoint[];
}) {
  const [range, setRange] = useState<'24h' | '7d'>('7d');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const data = range === '24h' ? series24h : series7d;
  const maxVal = Math.max(4, ...data.map((d) => d.hits));

  const W = 540;
  const H = 190;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const points = data.map((d, idx) => {
    const x = padL + (data.length <= 1 ? plotW / 2 : (idx / (data.length - 1)) * plotW);
    const yHits = padT + plotH - (d.hits / maxVal) * plotH;
    const yStarts = padT + plotH - (d.examStarts / maxVal) * plotH;
    return { ...d, x, yHits, yStarts, idx };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yHits.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const startLinePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yStarts.toFixed(1)}`)
    .join(' ');

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : points[points.length - 1];
  const gridTicks = [0, 0.5, 1];

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Traffic &amp; Mock Starts</div>
          <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
            {activePoint
              ? `${activePoint.label}: ${activePoint.hits} total hits · ${activePoint.examStarts} exam starts`
              : 'Live activity trend'}
          </div>
        </div>
        <div className="seg">
          <button type="button" className={range === '24h' ? 'on' : ''} onClick={() => setRange('24h')}>
            24h
          </button>
          <button type="button" className={range === '7d' ? 'on' : ''} onClick={() => setRange('7d')}>
            7 Days
          </button>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="trafficFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FF6B00" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FF6B00" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridTicks.map((t, i) => {
          const y = padT + plotH * (1 - t);
          const val = Math.round(maxVal * t);
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="rgba(65, 42, 20, 0.1)"
                strokeDasharray={t === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#7D6F63">
                {val}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#trafficFill)" />}
        {linePath && <path d={linePath} fill="none" stroke="#E25303" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />}
        {startLinePath && (
          <path d={startLinePath} fill="none" stroke="#248A3D" strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" />
        )}

        {points.map((p) => {
          const isHot = activePoint?.idx === p.idx;
          return (
            <g
              key={p.idx}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(p.idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect x={p.x - 16} y={padT} width="32" height={plotH + padB} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.yHits}
                r={isHot ? 4.8 : 3.2}
                fill="#FFFFFF"
                stroke="#E25303"
                strokeWidth="2.2"
              />
              <circle
                cx={p.x}
                cy={p.yStarts}
                r={isHot ? 4 : 2.5}
                fill="#248A3D"
              />
              <text x={p.x} y={H - 8} textAnchor="middle" fontSize="10.5" fill={isHot ? '#1C1917' : '#7D6F63'} fontWeight={isHot ? '600' : '400'}>
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--mut)', marginTop: 8 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 10, height: 3, borderRadius: 2, background: '#E25303', display: 'inline-block' }} />
          Total Traffic Hits
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 10, height: 3, borderRadius: 2, background: '#248A3D', display: 'inline-block' }} />
          Exam Starts
        </span>
      </div>
    </div>
  );
}

interface ModuleStatRow {
  module: string;
  papers: number;
  attempts: number;
  avgBand: number | null;
}

const MOD_COLORS: Record<string, string> = {
  LISTENING: '#E25303',
  READING: '#FF8A2B',
  WRITING: '#9A4414',
  SPEAKING: '#248A3D',
};

export function ModuleDonutChart({ stats }: { stats: ModuleStatRow[] }) {
  const totalPapers = Math.max(1, stats.reduce((s, x) => s + x.papers, 0));
  const totalAttempts = stats.reduce((s, x) => s + x.attempts, 0);

  const r = 46;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Module Coverage</div>
      <div style={{ fontSize: 12.5, color: 'var(--mut)', marginBottom: 14 }}>
        Distribution of papers &amp; attempts across all 4 skills
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <svg width="124" height="124" viewBox="0 0 124 124" style={{ flex: 'none' }}>
          <circle cx="62" cy="62" r={r} fill="none" stroke="rgba(65,42,20,0.08)" strokeWidth="14" />
          {stats.map((s) => {
            const frac = s.papers / totalPapers;
            const len = frac * c;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={s.module}
                cx="62"
                cy="62"
                r={r}
                fill="none"
                stroke={MOD_COLORS[s.module] || '#E25303'}
                strokeWidth="14"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 62 62)"
              />
            );
          })}
          <text x="62" y="59" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1C1917">
            {stats.reduce((s, x) => s + x.papers, 0)}
          </text>
          <text x="62" y="75" textAnchor="middle" fontSize="10.5" fill="#7D6F63">
            Papers
          </text>
        </svg>

        <div style={{ flex: 1, minWidth: 160, display: 'grid', gap: 9 }}>
          {stats.map((s) => {
            const pct = totalAttempts > 0 ? Math.round((s.attempts / totalAttempts) * 100) : Math.round((s.papers / totalPapers) * 100);
            return (
              <div key={s.module}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 99,
                        background: MOD_COLORS[s.module] || '#E25303',
                        display: 'inline-block',
                      }}
                    />
                    {s.module[0] + s.module.slice(1).toLowerCase()}
                  </span>
                  <span className="tnum" style={{ color: 'var(--mut)' }}>
                    {s.papers}p · {s.attempts} tries
                  </span>
                </div>
                <div style={{ height: 5, borderRadius: 99, background: 'rgba(65,42,20,0.08)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.max(8, pct)}%`,
                      borderRadius: 99,
                      background: MOD_COLORS[s.module] || '#E25303',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AttemptsBarChart({ stats }: { stats: ModuleStatRow[] }) {
  const maxAttempts = Math.max(4, ...stats.map((s) => s.attempts));

  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>Skill Activity &amp; Avg Band</div>
      <div style={{ fontSize: 12.5, color: 'var(--mut)', marginBottom: 16 }}>
        Completed mocks per module
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, alignItems: 'end', height: 140 }}>
        {stats.map((s) => {
          const barPct = Math.max(8, Math.round((s.attempts / maxAttempts) * 100));
          return (
            <div key={s.module} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 6 }}>
              <div className="tnum" style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg)' }}>
                {s.attempts}
              </div>
              <div style={{ width: '100%', maxWidth: 42, height: 84, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', background: 'rgba(65,42,20,0.06)', borderRadius: 10, padding: 3 }}>
                <div
                  style={{
                    width: '100%',
                    height: `${barPct}%`,
                    borderRadius: 7,
                    background: MOD_COLORS[s.module] || '#E25303',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--fg-2)' }}>
                {s.module[0] + s.module.slice(1).toLowerCase()}
              </div>
              <div className="tnum" style={{ fontSize: 11, color: 'var(--mut)' }}>
                {s.avgBand != null ? `Band ${s.avgBand}` : 'No band'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
