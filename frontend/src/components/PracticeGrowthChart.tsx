'use client';

import React, { useState } from 'react';

export interface PracticeSeriesPoint {
  date: string;
  label: string;
  vocab: number;
  paraphrase: number;
  total: number;
}

export function PracticeGrowthChart({
  series,
  mode = 'all',
  title = '7-Day Practice Growth',
  subtitle,
}: {
  series: PracticeSeriesPoint[];
  mode?: 'VOCABULARY' | 'PARAPHRASE' | 'all';
  title?: string;
  subtitle?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const data = series || [];
  const getVal = (p: PracticeSeriesPoint) =>
    mode === 'VOCABULARY' ? p.vocab : mode === 'PARAPHRASE' ? p.paraphrase : p.total;

  const maxVal = Math.max(5, ...data.map((d) => getVal(d)));

  const W = 520;
  const H = 175;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const step = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(34, step * 0.56);

  const active =
    hoverIdx !== null && data[hoverIdx] ? data[hoverIdx] : data[data.length - 1];

  const trendPath = data
    .map((d, idx) => {
      const cx = padL + step * idx + step / 2;
      const cy = padT + plotH - (getVal(d) / maxVal) * plotH;
      return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="card" style={{ padding: 18 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
          marginBottom: 10,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: 15.5, fontWeight: 600 }}>{title}</div>
          <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
            {active
              ? mode === 'all'
                ? `${active.label} (${active.date}): ${active.vocab} vocab · ${active.paraphrase} paraphrase cleared`
                : `${active.label} (${active.date}): ${getVal(active)} cleared`
              : subtitle || 'Daily cleared progress'}
          </div>
        </div>
        {mode === 'all' && (
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--mut)', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#E25303', display: 'inline-block' }} />
              Vocabulary
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#248A3D', display: 'inline-block' }} />
              Paraphrase
            </span>
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {[0, 0.5, 1].map((tick, i) => {
          const y = padT + plotH * (1 - tick);
          const val = Math.round(maxVal * tick);
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="rgba(65, 42, 20, 0.09)"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#7D6F63">
                {val}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padL + step * idx + step / 2;
          const x = cx - barW / 2;
          const totalH = (getVal(d) / maxVal) * plotH;
          const yTop = padT + plotH - totalH;
          const isHot = hoverIdx === idx;

          if (mode === 'all') {
            const vH = (d.vocab / maxVal) * plotH;
            const pH = (d.paraphrase / maxVal) * plotH;
            const yPara = padT + plotH - pH;
            const yVocab = yPara - vH;
            return (
              <g
                key={d.date}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <rect
                  x={x}
                  y={padT}
                  width={barW}
                  height={plotH}
                  rx={6}
                  fill="rgba(140, 82, 35, 0.05)"
                />
                {pH > 0 && (
                  <rect
                    x={x}
                    y={yPara}
                    width={barW}
                    height={pH}
                    rx={vH > 0 ? 0 : 6}
                    fill="#248A3D"
                    opacity={isHot ? 1 : 0.88}
                  />
                )}
                {vH > 0 && (
                  <rect
                    x={x}
                    y={yVocab}
                    width={barW}
                    height={vH}
                    rx={6}
                    fill="#E25303"
                    opacity={isHot ? 1 : 0.9}
                  />
                )}
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isHot ? 600 : 500}
                  fill={isHot ? '#1A130D' : '#7D6F63'}
                >
                  {d.label}
                </text>
              </g>
            );
          }

          const accent = mode === 'PARAPHRASE' ? '#248A3D' : '#E25303';
          return (
            <g
              key={d.date}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect
                x={x}
                y={padT}
                width={barW}
                height={plotH}
                rx={6}
                fill="rgba(140, 82, 35, 0.05)"
              />
              {totalH > 0 && (
                <rect
                  x={x}
                  y={yTop}
                  width={barW}
                  height={totalH}
                  rx={6}
                  fill={accent}
                  opacity={isHot ? 1 : 0.85}
                />
              )}
              {getVal(d) > 0 && (
                <text
                  x={cx}
                  y={Math.max(12, yTop - 5)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={600}
                  fill={accent}
                >
                  {getVal(d)}
                </text>
              )}
              <text
                x={cx}
                y={H - 8}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight={isHot ? 600 : 500}
                fill={isHot ? '#1A130D' : '#7D6F63'}
              >
                {d.label}
              </text>
            </g>
          );
        })}

        {trendPath && mode !== 'all' && (
          <path
            d={trendPath}
            fill="none"
            stroke="rgba(26, 19, 13, 0.25)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        )}
      </svg>
    </div>
  );
}

export function PracticePieChart({
  totalItems,
  completed,
  todayCleared,
  dailyTarget,
  series,
  kind,
}: {
  totalItems: number;
  completed: number;
  todayCleared: number;
  dailyTarget: number;
  series: PracticeSeriesPoint[];
  kind: 'VOCABULARY' | 'PARAPHRASE';
}) {
  const isVocab = kind === 'VOCABULARY';
  const safeTotal = Math.max(1, totalItems);
  const todayCount = Math.min(completed, Math.max(0, todayCleared));
  const earlierCount = Math.max(0, completed - todayCount);
  const remainingCount = Math.max(0, totalItems - completed);
  const pct = totalItems > 0 ? Math.round((completed / totalItems) * 100) : 0;

  const r = 48;
  const c = 2 * Math.PI * r;
  const todayLen = (todayCount / safeTotal) * c;
  const earlierLen = (earlierCount / safeTotal) * c;

  return (
    <div className="card" style={{ padding: 20, display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {isVocab ? 'Vocabulary Growth Pie' : 'Paraphrase Growth Pie'}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
            Today: {todayCleared} / {dailyTarget} target
          </div>
        </div>
        <span className="badge ok tnum">{completed} / {totalItems} cleared</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
        <svg width="132" height="132" viewBox="0 0 132 132" style={{ flex: 'none' }}>
          <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(65,42,20,0.08)" strokeWidth="16" />
          {earlierLen > 0 && (
            <circle
              cx="66"
              cy="66"
              r={r}
              fill="none"
              stroke="#248A3D"
              strokeWidth="16"
              strokeDasharray={`${earlierLen} ${c - earlierLen}`}
              strokeDashoffset={0}
              transform="rotate(-90 66 66)"
            />
          )}
          {todayLen > 0 && (
            <circle
              cx="66"
              cy="66"
              r={r}
              fill="none"
              stroke="#E25303"
              strokeWidth="16"
              strokeDasharray={`${todayLen} ${c - todayLen}`}
              strokeDashoffset={-earlierLen}
              transform="rotate(-90 66 66)"
            />
          )}
          <text x="66" y="63" textAnchor="middle" fontSize="21" fontWeight="700" fill="#1C1917">
            {pct}%
          </text>
          <text x="66" y="79" textAnchor="middle" fontSize="10.5" fill="#7D6F63">
            Mastered
          </text>
        </svg>

        <div style={{ flex: 1, minWidth: 160, display: 'grid', gap: 9 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#E25303' }} />
              Cleared Today
            </span>
            <strong className="tnum">{todayCount}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#248A3D' }} />
              Earlier Cleared
            </span>
            <strong className="tnum">{earlierCount}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: 'rgba(65,42,20,0.18)' }} />
              Remaining
            </span>
            <strong className="tnum">{remainingCount}</strong>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '0.5px solid var(--line)' }}>
            {(series || []).map((d) => {
              const v = isVocab ? d.vocab : d.paraphrase;
              return (
                <div
                  key={d.date}
                  style={{
                    padding: '4px 7px',
                    borderRadius: 8,
                    background: v > 0 ? 'rgba(226, 83, 3, 0.1)' : 'var(--surface-2)',
                    fontSize: 11,
                    display: 'grid',
                    justifyItems: 'center',
                    minWidth: 34,
                  }}
                >
                  <span style={{ color: 'var(--mut)', fontSize: 10 }}>{d.label}</span>
                  <strong className="tnum" style={{ color: v > 0 ? 'var(--ad)' : 'var(--fg)' }}>{v}</strong>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
