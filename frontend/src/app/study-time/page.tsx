'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Clock,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import {
  dateKey,
  fmtDuration,
  fmtShortHM,
  goalKey,
  readDailyMap,
  useStudyTimeTracker,
} from '@/components/StudyTimeModal';
import { EASE_APPLE } from '@/components/MotionPrimitives';
import { useConfirm, useToast } from '@/components/UiFeedback';

const GOAL_OPTIONS = [4, 6, 8, 10];

function StudyRing({
  percent,
  size = 176,
  stroke = 14,
  achieved,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  achieved: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-3, rgba(128,128,128,0.18))"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={achieved ? '#22c55e' : 'var(--a)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.6, ease: EASE_APPLE }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <span className="tnum" style={{ fontSize: 30, fontWeight: 700, color: achieved ? '#22c55e' : 'var(--fg)', lineHeight: 1 }}>
          {Math.round(percent)}%
        </span>
        <span style={{ fontSize: 12, color: 'var(--mut)', marginTop: 6 }}>
          {achieved ? 'Target Hit!' : 'of daily goal'}
        </span>
      </div>
    </div>
  );
}

export default function StudyTimePage() {
  const router = useRouter();
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [userId, setUserId] = useState<number | null>(null);
  const [goalHours, setGoalHours] = useState(8);
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [attemptDaily, setAttemptDaily] = useState<Record<string, number>>({});

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/login');
      return;
    }
    setUserId(auth.id);
    try {
      const saved = Number(localStorage.getItem(goalKey(auth.id)) || 8);
      if (GOAL_OPTIONS.includes(saved)) setGoalHours(saved);
    } catch {}

    apiFetch<any>(`/attempts?userId=${auth.id}`)
      .then((res) => {
        const list: any[] = res?.attempts || [];
        const byDay: Record<string, number> = {};
        for (const a of list) {
          const dt = a.completedAt || a.createdAt;
          if (!dt) continue;
          const k = dateKey(new Date(dt));
          byDay[k] = (byDay[k] || 0) + Math.max(0, Number(a.timeSpentSec || 0));
        }
        setAttemptDaily(byDay);
      })
      .catch(() => {});
  }, [router]);

  const { todaySec, paused, togglePause, resetToday } = useStudyTimeTracker(userId);
  const localMap = useMemo(() => (userId ? readDailyMap(userId) : {}), [userId, todaySec]);

  const daysData = useMemo(() => {
    const list: Array<{
      key: string;
      shortLabel: string;
      fullLabel: string;
      sec: number;
      isToday: boolean;
      achieved: boolean;
      pct: number;
    }> = [];
    const now = new Date();
    const todayK = dateKey(now);
    const targetSec = goalHours * 3600;

    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const k = dateKey(d);
      const liveSec = Number(k === todayK ? todaySec : localMap[k] || 0);
      const mockSec = Number(attemptDaily[k] || 0);
      const sec = Math.max(liveSec, mockSec);
      const pct = targetSec > 0 ? Math.min(100, (sec / targetSec) * 100) : 0;
      list.push({
        key: k,
        shortLabel: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: rangeDays === 7 ? 'short' : 'narrow' }),
        fullLabel: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        sec,
        isToday: i === 0,
        achieved: sec >= targetSec,
        pct,
      });
    }
    return list;
  }, [rangeDays, goalHours, todaySec, localMap, attemptDaily]);

  const targetSec = goalHours * 3600;
  const todayItem = daysData[daysData.length - 1];
  const todayDisplaySec = todayItem?.sec || 0;
  const todayPct = Math.min(100, (todayDisplaySec / targetSec) * 100);
  const remainingSec = Math.max(0, targetSec - todayDisplaySec);
  const todayAchieved = todayDisplaySec >= targetSec;

  const totalRangeSec = daysData.reduce((sum, d) => sum + d.sec, 0);
  const avgRangeSec = totalRangeSec / daysData.length;
  const bestSec = Math.max(0, ...daysData.map((d) => d.sec));
  const hitCount = daysData.filter((d) => d.achieved).length;
  const maxChartSec = Math.max(bestSec, targetSec * 1.15, 3600);
  const targetLineBottomPct = Math.min(95, (targetSec / maxChartSec) * 100);

  function updateGoal(h: number) {
    setGoalHours(h);
    if (userId) {
      try {
        localStorage.setItem(goalKey(userId), String(h));
      } catch {}
    }
  }

  async function handleResetToday() {
    const ok = await confirmDialog({
      title: "Reset today's timer?",
      message: "This will clear today's tracked study time back to 0s. Previous days stay saved.",
      confirmLabel: 'Reset Timer',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    resetToday();
    toast.success("Today's study timer has been reset.");
  }

  return (
    <main className="page" style={{ maxWidth: 940, paddingBottom: 40 }}>
      {/* Header */}
      <div className="page-head" style={{ marginBottom: 18 }}>
        <div>
          <h1 className="app-title">Study Time &amp; Analytics</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--mut)' }}>
            Auto-pauses when you close the tab or turn off your PC
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: paused ? '#f59e0b' : '#22c55e' }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: paused ? '#f59e0b' : '#22c55e',
              display: 'inline-block',
            }}
          />
          {paused ? 'Paused' : 'Tracking Live'}
        </div>
      </div>

      {/* Apple Hero Card: Live Timer + Progress Ring */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_APPLE }}
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 26,
          padding: '26px 28px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 24,
          flexWrap: 'wrap',
          marginBottom: 20,
          boxShadow: '0 8px 32px rgba(0,0,0,0.06)',
        }}
      >
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--mut)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <Clock size={14} /> Today&apos;s Study Time
          </div>
          <div className="tnum" style={{ fontSize: 'clamp(36px, 6vw, 52px)', fontWeight: 700, color: todayAchieved ? '#22c55e' : 'var(--a)', lineHeight: 1.1, marginTop: 6 }}>
            {fmtDuration(todayDisplaySec)}
          </div>
          <div style={{ fontSize: 14, color: 'var(--fg-2)', marginTop: 6 }}>
            {todayAchieved
              ? `Goal achieved! You completed your ${goalHours}h target today.`
              : `${fmtDuration(remainingSec)} remaining to reach your ${goalHours}h daily target.`}
          </div>

          {/* Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={togglePause}
              className={`btn btn-pill ${paused ? 'btn-primary' : 'btn-ghost'}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 22px', fontSize: 14, fontWeight: 600 }}
            >
              {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} />}
              <span>{paused ? 'Start / Resume' : 'Pause Timer'}</span>
            </button>

            {todayDisplaySec > 0 && (
              <button
                type="button"
                onClick={handleResetToday}
                className="btn btn-ghost btn-sm btn-pill"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mut)' }}
                title="Reset today's timer to 0"
              >
                <RotateCcw size={13} />
                <span>Reset Today</span>
              </button>
            )}
          </div>

          {/* Goal Switcher Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Target size={13} /> Daily Target:
            </span>
            {GOAL_OPTIONS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => updateGoal(h)}
                className="btn btn-sm btn-pill"
                style={{
                  padding: '4px 12px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: goalHours === h ? 'var(--a)' : 'var(--surface-2)',
                  color: goalHours === h ? '#fff' : 'var(--fg)',
                  border: `1px solid ${goalHours === h ? 'var(--a)' : 'var(--line)'}`,
                }}
              >
                {h}h
              </button>
            ))}
          </div>
        </div>

        <div style={{ margin: '0 auto' }}>
          <StudyRing percent={todayPct} achieved={todayAchieved} />
        </div>
      </motion.section>

      {/* KPI Cards */}
      <div className="stats-4" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <small>Target Hit ({rangeDays}d)</small>
          <strong className="tnum" style={{ color: hitCount > 0 ? '#22c55e' : 'var(--fg)' }}>
            {hitCount}/{rangeDays}
          </strong>
        </div>
        <div className="stat-card">
          <small>Total Studied</small>
          <strong className="tnum">{fmtShortHM(totalRangeSec)}</strong>
        </div>
        <div className="stat-card">
          <small>Daily Average</small>
          <strong className="tnum">{fmtShortHM(avgRangeSec)}</strong>
        </div>
        <div className="stat-card">
          <small>Best Day</small>
          <strong className="tnum" style={{ color: 'var(--a)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Flame size={16} /> {fmtShortHM(bestSec)}
          </strong>
        </div>
      </div>

      {/* Target Achievement Chart */}
      <section
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 24,
          padding: 22,
          marginBottom: 20,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 16, fontWeight: 700, color: 'var(--fg)' }}>
              <TrendingUp size={17} style={{ color: 'var(--a)' }} /> Daily Target Analysis ({goalHours}h Goal)
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
              Green bars reached your {goalHours}h goal · Dashed line marks target
            </div>
          </div>

          <div className="seg" style={{ margin: 0, padding: 3, borderRadius: 999 }}>
            <button
              type="button"
              className={rangeDays === 7 ? 'on' : ''}
              onClick={() => setRangeDays(7)}
              style={{ padding: '5px 12px', fontSize: 12, borderRadius: 999 }}
            >
              7 Days
            </button>
            <button
              type="button"
              className={rangeDays === 14 ? 'on' : ''}
              onClick={() => setRangeDays(14)}
              style={{ padding: '5px 12px', fontSize: 12, borderRadius: 999 }}
            >
              14 Days
            </button>
          </div>
        </div>

        <div
          style={{
            position: 'relative',
            height: 220,
            padding: '22px 12px 10px',
            borderRadius: 18,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
          }}
        >
          {/* Dashed Target Line */}
          <div
            style={{
              position: 'absolute',
              left: 12,
              right: 12,
              bottom: `calc(${targetLineBottomPct}% + 26px)`,
              borderTop: '1.5px dashed #22c55e',
              opacity: 0.75,
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                position: 'absolute',
                left: 0,
                top: -18,
                fontSize: 10.5,
                fontWeight: 700,
                color: '#22c55e',
                background: 'var(--surface-2)',
                padding: '0 5px',
                borderRadius: 4,
              }}
            >
              {goalHours}h Goal
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${rangeDays}, 1fr)`,
              gap: rangeDays === 7 ? 12 : 6,
              alignItems: 'end',
              height: '100%',
              position: 'relative',
              zIndex: 1,
            }}
          >
            {daysData.map((d) => {
              const barPct = d.sec > 0 ? Math.max(4, (d.sec / maxChartSec) * 100) : 2;
              const barColor = d.achieved ? '#22c55e' : d.isToday ? 'var(--a)' : d.sec > 0 ? 'var(--soft-bd)' : 'var(--surface)';
              return (
                <div
                  key={d.key}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: 6,
                    height: '100%',
                  }}
                >
                  <span className="tnum" style={{ fontSize: 10.5, fontWeight: 600, color: d.achieved ? '#22c55e' : d.isToday ? 'var(--a)' : 'var(--mut)' }}>
                    {d.sec > 0 ? fmtShortHM(d.sec) : ''}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: rangeDays === 7 ? 38 : 22,
                      height: `${barPct}%`,
                      borderRadius: 8,
                      background: barColor,
                      minHeight: 4,
                      transition: 'height 0.35s ease',
                    }}
                  />
                  <span style={{ fontSize: 11, fontWeight: d.isToday ? 700 : 500, color: d.isToday ? 'var(--fg)' : 'var(--mut)' }}>
                    {d.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Daily Breakdown List */}
      <div className="section-lbl">Daily Target Breakdown</div>
      <div className="ios-group">
        {[...daysData].reverse().map((d) => (
          <div key={d.key} className="ios-row" style={{ gap: 14, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 110 }}>
              <div style={{ fontWeight: d.isToday ? 700 : 600, fontSize: 14, color: 'var(--fg)' }}>{d.fullLabel}</div>
              <div className="tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                {fmtShortHM(d.sec)} / {goalHours}h
              </div>
            </div>

            <div style={{ flex: 1, minWidth: 120, height: 7, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${d.pct}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: d.achieved ? '#22c55e' : 'var(--a)',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>

            <div style={{ minWidth: 88, textAlign: 'right' }}>
              {d.achieved ? (
                <span className="badge ok" style={{ gap: 4, fontSize: 11.5 }}>
                  <CheckCircle2 size={12} /> Achieved
                </span>
              ) : (
                <span className="badge neutral tnum" style={{ fontSize: 11.5 }}>
                  {Math.round(d.pct)}%
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
