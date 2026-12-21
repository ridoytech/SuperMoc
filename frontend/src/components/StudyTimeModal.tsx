'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Flame, Pause, Play, Target, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function fmtShortHM(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = s / 3600;
  if (h >= 1) return `${h.toFixed(1).replace(/\.0$/, '')}h`;
  const m = Math.round(s / 60);
  return `${m}m`;
}

function storageKey(userId: number) {
  return `supermoc_study_time_v1_${userId}`;
}

function goalKey(userId: number) {
  return `supermoc_study_goal_h_${userId}`;
}

function pausedKey(userId: number) {
  return `supermoc_study_paused_${userId}`;
}

function runningSinceKey(userId: number) {
  return `supermoc_study_running_since_${userId}`;
}

function runningDayKey(userId: number) {
  return `supermoc_study_running_day_${userId}`;
}

function readDailyMap(userId: number): Record<string, number> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeDailyMap(userId: number, map: Record<string, number>) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(map));
  } catch {}
}

/** Flush elapsed real wall-clock seconds into localStorage for the active day (works across background tabs & reloads). */
function flushElapsed(userId: number): { todaySec: number; paused: boolean } {
  let isPaused = false;
  try {
    isPaused = localStorage.getItem(pausedKey(userId)) === '1';
  } catch {}

  const map = readDailyMap(userId);
  const nowMs = Date.now();
  const todayK = dateKey(new Date(nowMs));

  if (isPaused) {
    return { todaySec: Number(map[todayK] || 0), paused: true };
  }

  let sinceMs = 0;
  let storedDay = '';
  try {
    sinceMs = Number(localStorage.getItem(runningSinceKey(userId)) || 0);
    storedDay = localStorage.getItem(runningDayKey(userId)) || '';
  } catch {}

  if (!sinceMs || sinceMs > nowMs) {
    try {
      localStorage.setItem(runningSinceKey(userId), String(nowMs));
      localStorage.setItem(runningDayKey(userId), todayK);
    } catch {}
    return { todaySec: Number(map[todayK] || 0), paused: false };
  }

  const deltaSec = Math.floor((nowMs - sinceMs) / 1000);
  if (deltaSec >= 1) {
    // Cap absurd gap (e.g. PC slept for >16 hours) to avoid fake inflated numbers
    const safeDelta = Math.min(deltaSec, 16 * 3600);
    const targetDay = storedDay || todayK;
    if (targetDay === todayK) {
      map[todayK] = Number(map[todayK] || 0) + safeDelta;
    } else {
      // Crossed midnight: credit seconds up to midnight to previous day, rest to today
      const midnight = new Date(nowMs);
      midnight.setHours(0, 0, 0, 0);
      const secToday = Math.max(0, Math.floor((nowMs - midnight.getTime()) / 1000));
      const secPrev = Math.max(0, safeDelta - secToday);
      map[targetDay] = Number(map[targetDay] || 0) + secPrev;
      map[todayK] = Number(map[todayK] || 0) + secToday;
    }
    writeDailyMap(userId, map);
    try {
      // Keep sub-second remainder for accurate ticking
      localStorage.setItem(runningSinceKey(userId), String(sinceMs + deltaSec * 1000));
      localStorage.setItem(runningDayKey(userId), todayK);
    } catch {}
  }

  return { todaySec: Number(map[todayK] || 0), paused: false };
}

export function useStudyTimeTracker(userId: number | null) {
  const [todaySec, setTodaySec] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const state = flushElapsed(userId);
    setTodaySec(state.todaySec);
    setPaused(state.paused);

    const tick = () => {
      const next = flushElapsed(userId);
      setTodaySec(next.todaySec);
      setPaused(next.paused);
    };

    const interval = setInterval(tick, 1000);
    const onVisible = () => tick();
    const onFocus = () => tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [userId]);

  const togglePause = () => {
    if (!userId) return;
    const current = flushElapsed(userId);
    const nextPaused = !current.paused;
    try {
      localStorage.setItem(pausedKey(userId), nextPaused ? '1' : '0');
      if (nextPaused) {
        localStorage.removeItem(runningSinceKey(userId));
        localStorage.removeItem(runningDayKey(userId));
      } else {
        const now = Date.now();
        localStorage.setItem(runningSinceKey(userId), String(now));
        localStorage.setItem(runningDayKey(userId), dateKey(new Date(now)));
      }
    } catch {}
    setTodaySec(current.todaySec);
    setPaused(nextPaused);
  };

  return { todaySec, paused, togglePause };
}

export default function StudyTimeModal({
  open,
  onClose,
  userId,
  todaySec,
  paused,
  onTogglePause,
}: {
  open: boolean;
  onClose: () => void;
  userId: number;
  todaySec: number;
  paused: boolean;
  onTogglePause: () => void;
}) {
  const [attemptDaily, setAttemptDaily] = useState<Record<string, number>>({});
  const [goalHours, setGoalHours] = useState(4);

  useEffect(() => {
    if (!open || !userId) return;
    try {
      const savedGoal = Number(localStorage.getItem(goalKey(userId)) || 4);
      if ([2, 4, 6, 8].includes(savedGoal)) setGoalHours(savedGoal);
    } catch {}

    apiFetch<any>(`/attempts?userId=${userId}`)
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
  }, [open, userId]);

  const localMap = useMemo(() => (open ? readDailyMap(userId) : {}), [open, userId, todaySec]);

  const last7 = useMemo(() => {
    const days: Array<{ key: string; label: string; sec: number; isToday: boolean }> = [];
    const now = new Date();
    const todayK = dateKey(now);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const k = dateKey(d);
      const liveSec = Number(k === todayK ? todaySec : localMap[k] || 0);
      const mockSec = Number(attemptDaily[k] || 0);
      const sec = Math.max(liveSec, mockSec);
      days.push({
        key: k,
        label: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        sec,
        isToday: i === 0,
      });
    }
    return days;
  }, [localMap, attemptDaily, todaySec]);

  if (!open) return null;

  const todayDisplaySec = last7[last7.length - 1]?.sec || 0;
  const weekTotalSec = last7.reduce((sum, d) => sum + d.sec, 0);
  const avgSec = weekTotalSec / 7;
  const bestSec = Math.max(0, ...last7.map((d) => d.sec));
  const maxBarSec = Math.max(bestSec, goalHours * 3600, 1800);
  const goalPct = Math.min(100, (todayDisplaySec / (goalHours * 3600)) * 100);

  function updateGoal(h: number) {
    setGoalHours(h);
    try {
      localStorage.setItem(goalKey(userId), String(h));
    } catch {}
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0, 0, 0, 0.52)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 24,
          padding: 22,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.36)',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'var(--soft)',
                color: 'var(--a)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Clock size={18} />
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--fg)' }}>Daily Study Time</div>
              <div style={{ fontSize: 12, color: paused ? '#f59e0b' : 'var(--ok, #22c55e)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: paused ? '#f59e0b' : '#22c55e', display: 'inline-block' }} />
                {paused ? 'Paused' : 'Tracking active session'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              width: 32,
              height: 32,
              borderRadius: 999,
              background: 'var(--surface-2)',
              border: '1px solid var(--line)',
              color: 'var(--fg)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Today Hero Stat */}
        <div
          style={{
            padding: '18px 16px',
            borderRadius: 18,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--mut)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Today&apos;s Study Time
          </div>
          <div className="tnum" style={{ fontSize: 38, fontWeight: 700, color: 'var(--a)', lineHeight: 1.15, marginTop: 4 }}>
            {fmtDuration(todayDisplaySec)}
          </div>

          <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={onTogglePause}
              className={`btn btn-sm btn-pill ${paused ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 18px',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} />}
              <span>{paused ? 'Resume Timer' : 'Pause Timer'}</span>
            </button>
          </div>

          {/* Goal Progress */}
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', marginBottom: 5 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Target size={12} /> Goal: {goalHours}h / day
              </span>
              <span className="tnum" style={{ fontWeight: 600, color: 'var(--fg)' }}>{Math.round(goalPct)}%</span>
            </div>
            <div style={{ height: 7, borderRadius: 999, background: 'var(--surface)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${goalPct}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: goalPct >= 100 ? '#22c55e' : 'var(--a)',
                  transition: 'width 0.35s ease',
                }}
              />
            </div>
          </div>

          {/* Quick Goal Pills */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 12 }}>
            {[2, 4, 6, 8].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => updateGoal(h)}
                className="btn btn-sm btn-pill"
                style={{
                  padding: '3px 10px',
                  fontSize: 11.5,
                  background: goalHours === h ? 'var(--a)' : 'var(--surface)',
                  color: goalHours === h ? '#fff' : 'var(--mut)',
                  border: `1px solid ${goalHours === h ? 'var(--a)' : 'var(--line)'}`,
                }}
              >
                {h}h
              </button>
            ))}
          </div>
        </div>

        {/* 7-Day Bar Chart */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--mut)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
            Last 7 Days
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 8,
              alignItems: 'end',
              height: 118,
              padding: '10px 8px 0',
              borderRadius: 16,
              background: 'var(--surface-2)',
              border: '1px solid var(--line)',
            }}
          >
            {last7.map((d) => {
              const barPct = d.sec > 0 ? Math.max(8, (d.sec / maxBarSec) * 100) : 3;
              return (
                <div
                  key={d.key}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5,
                    height: '100%',
                    justifyContent: 'flex-end',
                    paddingBottom: 8,
                  }}
                >
                  <span className="tnum" style={{ fontSize: 10, color: d.isToday ? 'var(--a)' : 'var(--mut)', fontWeight: 600 }}>
                    {d.sec > 0 ? fmtShortHM(d.sec) : '—'}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 26,
                      height: `${barPct}%`,
                      borderRadius: 6,
                      background: d.isToday ? 'var(--a)' : d.sec > 0 ? 'var(--soft-bd)' : 'var(--surface)',
                      minHeight: 4,
                      transition: 'height 0.3s ease',
                    }}
                  />
                  <span style={{ fontSize: 10.5, fontWeight: d.isToday ? 700 : 500, color: d.isToday ? 'var(--fg)' : 'var(--mut)' }}>
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Summary Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)', textAlign: 'center' }}>
            <div className="tnum" style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>{fmtShortHM(weekTotalSec)}</div>
            <div style={{ fontSize: 11, color: 'var(--mut)' }}>7-Day Total</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)', textAlign: 'center' }}>
            <div className="tnum" style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>{fmtShortHM(avgSec)}</div>
            <div style={{ fontSize: 11, color: 'var(--mut)' }}>Daily Avg</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--line)', textAlign: 'center' }}>
            <div className="tnum" style={{ fontSize: 15, fontWeight: 700, color: 'var(--a)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Flame size={13} /> {fmtShortHM(bestSec)}
            </div>
            <div style={{ fontSize: 11, color: 'var(--mut)' }}>Best Day</div>
          </div>
        </div>
      </div>
    </div>
  );
}
