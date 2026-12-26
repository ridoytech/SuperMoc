'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  dateKey,
  fmtDuration,
  fmtShortHM,
  goalKey,
  readDailyMap,
  useStudyTimeTracker,
} from '@/components/StudyTimeModal';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';
import { useConfirm, useToast } from '@/components/UiFeedback';

export interface DailyTask {
  id: string;
  label: string;
  category: string;
  target?: string;
  isDefault?: boolean;
}

export interface DailyHistoryEntry {
  completedIds: string[];
  taskSnapshot?: Array<{ id: string; label: string; category: string; target?: string }>;
  updatedAt: string;
}

export const DEFAULT_DAILY_TASKS: DailyTask[] = [
  { id: 'shadowing', label: 'Shadowing practice', category: 'Speaking', target: '20–30 min', isDefault: true },
  { id: 'vocab-30', label: 'New vocab 30+', category: 'Vocabulary', target: '30+ words', isDefault: true },
  { id: 'full-mock', label: '1 full mock', category: 'Mock Test', target: 'Full test', isDefault: true },
  { id: 'reading-solution', label: 'Reading solution', category: 'Reading', target: 'Review mistakes', isDefault: true },
  { id: 'writing-solution', label: 'Writing solution', category: 'Writing', target: 'Task 1 / Task 2', isDefault: true },
  { id: 'speaking', label: 'Speaking', category: 'Speaking', target: 'Cue card + P3', isDefault: true },
];

const CATEGORY_OPTIONS = ['Speaking', 'Vocabulary', 'Mock Test', 'Reading', 'Writing', 'Listening', 'Study'];
const CATEGORY_COLORS: Record<string, string> = {
  Speaking: '#f97316',
  Vocabulary: '#8b5cf6',
  'Mock Test': '#0ea5e9',
  Reading: '#22c55e',
  Writing: '#ec4899',
  Listening: '#eab308',
  Study: '#64748b',
};

const GOAL_OPTIONS = [4, 6, 8, 10];

function StudyRing({
  percent,
  size = 122,
  stroke = 11,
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
        <span className="tnum" style={{ fontSize: 22, fontWeight: 700, color: achieved ? '#22c55e' : 'var(--fg)', lineHeight: 1 }}>
          {Math.round(percent)}%
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--mut)', marginTop: 4 }}>
          {achieved ? 'Target Hit!' : 'of goal'}
        </span>
      </div>
    </div>
  );
}

function TodoRing({ percent, done, total }: { percent: number; done: number; total: number }) {
  const size = 94;
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  const complete = total > 0 && done >= total;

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
          stroke={complete ? '#22c55e' : 'var(--a)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.45, ease: EASE_APPLE }}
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
        <span className="tnum" style={{ fontSize: 19, fontWeight: 700, color: complete ? '#22c55e' : 'var(--fg)', lineHeight: 1 }}>
          {done}/{total}
        </span>
        <span className="tnum" style={{ fontSize: 10, color: 'var(--mut)', marginTop: 3 }}>
          {Math.round(percent)}%
        </span>
      </div>
    </div>
  );
}

function MiniDayRing({ percent }: { percent: number }) {
  const size = 20;
  const stroke = 2.6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;

  if (percent >= 100) {
    return (
      <span
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          background: '#22c55e',
          color: '#fff',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Check size={11} strokeWidth={2.8} />
      </span>
    );
  }
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(128,128,128,0.28)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

function getPastDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return dateKey(d);
}

function formatDayHeading(key: string): string {
  const todayK = getPastDateKey(0);
  const yestK = getPastDateKey(1);
  const [y, m, dd] = key.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, dd || 1);
  const short = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  if (key === todayK) return `আজ · ${short}`;
  if (key === yestK) return `গতকাল · ${short}`;
  return short;
}

function resolveDayTasks(
  key: string,
  history: Record<string, DailyHistoryEntry>,
  currentTasks: DailyTask[],
): Array<{ id: string; label: string; category: string; target?: string }> {
  const entry = history[key];
  if (entry?.taskSnapshot && entry.taskSnapshot.length > 0) {
    return entry.taskSnapshot;
  }
  return currentTasks;
}

export function EmbeddedStudyClock({
  userId,
  onDailyMapUpdate,
}: {
  userId: number | null;
  onDailyMapUpdate?: (map: Record<string, number>) => void;
}) {
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [goalHours, setGoalHours] = useState(8);
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);
  const [showChart, setShowChart] = useState(false);
  const [attemptDaily, setAttemptDaily] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!userId) return;
    try {
      const saved = Number(localStorage.getItem(goalKey(userId)) || 8);
      if (GOAL_OPTIONS.includes(saved)) setGoalHours(saved);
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
  }, [userId]);

  const { todaySec, paused, togglePause, resetToday } = useStudyTimeTracker(userId);
  const localMap = useMemo(() => (userId ? readDailyMap(userId) : {}), [userId, todaySec]);

  useEffect(() => {
    if (!onDailyMapUpdate) return;
    const merged: Record<string, number> = { ...localMap };
    for (const [k, v] of Object.entries(attemptDaily)) {
      merged[k] = Math.max(Number(merged[k] || 0), Number(v || 0));
    }
    const todayK = dateKey(new Date());
    merged[todayK] = Math.max(Number(merged[todayK] || 0), todaySec);
    onDailyMapUpdate(merged);
  }, [localMap, attemptDaily, todaySec, onDailyMapUpdate]);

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
      message: "This clears today's tracked study time back to 0s. Previous days stay saved.",
      confirmLabel: 'Reset Timer',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    resetToday();
    toast.success("Today's study timer reset.");
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_APPLE }}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: 24,
        padding: '20px 22px',
        marginBottom: 18,
        boxShadow: '0 8px 28px rgba(0,0,0,0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 300px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--mut)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <Clock size={13} /> Study Clock
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: paused ? '#f59e0b' : '#22c55e' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: paused ? '#f59e0b' : '#22c55e' }} />
              {paused ? 'Paused' : 'Live'}
            </span>
          </div>

          <div className="tnum" style={{ fontSize: 'clamp(30px, 5vw, 42px)', fontWeight: 700, color: todayAchieved ? '#22c55e' : 'var(--a)', lineHeight: 1.1, marginTop: 6 }}>
            {fmtDuration(todayDisplaySec)}
          </div>
          <div style={{ fontSize: 13, color: 'var(--fg-2)', marginTop: 4 }}>
            {todayAchieved
              ? `${goalHours}h টার্গেট সম্পন্ন!`
              : `${fmtDuration(remainingSec)} বাকি (${goalHours}h টার্গেট)`}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={togglePause}
              className={`btn btn-sm btn-pill ${paused ? 'btn-primary' : 'btn-soft'}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', fontWeight: 600 }}
            >
              {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} />}
              <span>{paused ? 'Start / Resume' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowChart((v) => !v)}
              className="btn btn-sm btn-ghost btn-pill"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <BarChart3 size={14} />
              <span>{showChart ? 'Hide Chart' : 'Analytics'}</span>
            </button>

            {todayDisplaySec > 0 && (
              <button
                type="button"
                onClick={handleResetToday}
                className="btn btn-sm btn-ghost btn-pill"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--mut)' }}
                title="Reset today's timer"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11.5, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Target size={12} /> Target:
            </span>
            {GOAL_OPTIONS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => updateGoal(h)}
                className="btn btn-sm btn-pill"
                style={{
                  padding: '2px 10px',
                  height: 24,
                  fontSize: 11.5,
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

        <StudyRing percent={todayPct} achieved={todayAchieved} />
      </div>

      <AnimatePresence initial={false}>
        {showChart && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: EASE_APPLE }}
            style={{ overflow: 'hidden' }}
          >
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: 'var(--fg)' }}>
                  <TrendingUp size={15} style={{ color: 'var(--a)' }} /> Daily Target Analysis ({goalHours}h Goal)
                </div>
                <div className="seg" style={{ margin: 0, padding: 2, borderRadius: 999 }}>
                  <button type="button" className={rangeDays === 7 ? 'on' : ''} onClick={() => setRangeDays(7)} style={{ padding: '4px 10px', fontSize: 11.5 }}>
                    7D
                  </button>
                  <button type="button" className={rangeDays === 14 ? 'on' : ''} onClick={() => setRangeDays(14)} style={{ padding: '4px 10px', fontSize: 11.5 }}>
                    14D
                  </button>
                </div>
              </div>

              <div className="stats-4" style={{ marginBottom: 14 }}>
                <div className="stat-card" style={{ padding: '10px 12px' }}>
                  <small>Target Hit</small>
                  <strong className="tnum" style={{ fontSize: 17, color: hitCount > 0 ? '#22c55e' : 'var(--fg)' }}>{hitCount}/{rangeDays}</strong>
                </div>
                <div className="stat-card" style={{ padding: '10px 12px' }}>
                  <small>Total</small>
                  <strong className="tnum" style={{ fontSize: 17 }}>{fmtShortHM(totalRangeSec)}</strong>
                </div>
                <div className="stat-card" style={{ padding: '10px 12px' }}>
                  <small>Average</small>
                  <strong className="tnum" style={{ fontSize: 17 }}>{fmtShortHM(avgRangeSec)}</strong>
                </div>
                <div className="stat-card" style={{ padding: '10px 12px' }}>
                  <small>Best Day</small>
                  <strong className="tnum" style={{ fontSize: 17, color: 'var(--a)' }}>{fmtShortHM(bestSec)}</strong>
                </div>
              </div>

              <div style={{ position: 'relative', height: 150, paddingTop: 18 }}>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: `calc(24px + ${targetLineBottomPct * 0.78}%)`,
                    borderTop: '1.5px dashed rgba(34,197,94,0.45)',
                    pointerEvents: 'none',
                    display: 'flex',
                    justifyContent: 'flex-end',
                  }}
                >
                  <span style={{ fontSize: 10, color: '#22c55e', fontWeight: 700, marginTop: -14, background: 'var(--surface)', padding: '0 4px' }}>
                    {goalHours}h goal
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: rangeDays === 7 ? 10 : 5, height: '100%' }}>
                  {daysData.map((d) => {
                    const barPct = Math.max(d.sec > 0 ? 4 : 0, (d.sec / maxChartSec) * 78);
                    return (
                      <div key={d.key} title={`${d.fullLabel}: ${fmtShortHM(d.sec)}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 6 }}>
                        <div style={{ width: '100%', maxWidth: 36, height: `${barPct}%`, borderRadius: 8, background: d.achieved ? '#22c55e' : d.isToday ? 'var(--a)' : 'rgba(249,115,22,0.45)', transition: 'height 0.4s ease' }} />
                        <span style={{ fontSize: 10.5, color: d.isToday ? 'var(--a)' : 'var(--mut)', fontWeight: d.isToday ? 700 : 500 }}>
                          {d.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

export function DailyTodoView({
  tasks,
  history,
  studyMap,
  initialDateKey,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onRestoreDefaults,
  onOpenHistory,
}: {
  tasks: DailyTask[];
  history: Record<string, DailyHistoryEntry>;
  studyMap: Record<string, number>;
  initialDateKey?: string | null;
  onToggleTask: (dateK: string, taskId: string) => void;
  onAddTask: (label: string, category: string, target: string) => void;
  onDeleteTask: (taskId: string) => void;
  onRestoreDefaults: () => void;
  onOpenHistory: () => void;
}) {
  const todayK = getPastDateKey(0);
  const yestK = getPastDateKey(1);
  const [selectedKey, setSelectedKey] = useState(initialDateKey || todayK);
  useEffect(() => {
    if (initialDateKey) setSelectedKey(initialDateKey);
  }, [initialDateKey]);
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] = useState('Speaking');
  const [newTarget, setNewTarget] = useState('');
  const stripRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });

  const stripDays = useMemo(() => {
    const arr: Array<{ key: string; label: string; dayNum: string; done: number; total: number; pct: number }> = [];
    for (let i = 9; i >= 0; i--) {
      const k = getPastDateKey(i);
      const [y, m, dd] = k.split('-').map(Number);
      const d = new Date(y, (m || 1) - 1, dd || 1);
      const dt = resolveDayTasks(k, history, tasks);
      const comp = new Set(history[k]?.completedIds || []);
      const done = dt.filter((t) => comp.has(t.id)).length;
      const total = dt.length;
      arr.push({
        key: k,
        label: i === 0 ? 'আজ' : i === 1 ? 'গতকাল' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: String(dd),
        done,
        total,
        pct: total > 0 ? (done / total) * 100 : 0,
      });
    }
    return arr;
  }, [history, tasks]);

  useEffect(() => {
    const el = stripRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const activeTasks = useMemo(() => resolveDayTasks(selectedKey, history, tasks), [selectedKey, history, tasks]);
  const completedSet = useMemo(() => new Set(history[selectedKey]?.completedIds || []), [history, selectedKey]);
  const activeDone = activeTasks.filter((t) => completedSet.has(t.id)).length;
  const activeTotal = activeTasks.length;
  const activePct = activeTotal > 0 ? (activeDone / activeTotal) * 100 : 0;

  const yestTasks = useMemo(() => resolveDayTasks(yestK, history, tasks), [yestK, history, tasks]);
  const yestDoneSet = useMemo(() => new Set(history[yestK]?.completedIds || []), [history, yestK]);
  const yestDoneList = yestTasks.filter((t) => yestDoneSet.has(t.id));
  const yestMissedList = yestTasks.filter((t) => !yestDoneSet.has(t.id));

  const streak = useMemo(() => {
    let count = 0;
    for (let i = 0; i < 60; i++) {
      const k = getPastDateKey(i);
      const dt = resolveDayTasks(k, history, tasks);
      const comp = new Set(history[k]?.completedIds || []);
      const allDone = dt.length > 0 && dt.every((t) => comp.has(t.id));
      if (allDone) {
        count++;
      } else if (i === 0) {
        continue;
      } else {
        break;
      }
    }
    return count;
  }, [history, tasks]);

  function handleSubmitNew(e: React.FormEvent) {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    onAddTask(label, newCategory, newTarget.trim());
    setNewLabel('');
    setNewTarget('');
    setAdding(false);
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Drag-to-scroll 10-day strip */}
      <div
        ref={stripRef}
        onPointerDown={(e) => {
          const el = stripRef.current;
          if (!el || e.pointerType === 'touch') return;
          dragRef.current = { active: true, startX: e.clientX, scrollLeft: el.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const el = stripRef.current;
          if (!el || !dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.startX;
          if (Math.abs(dx) > 4) dragRef.current.moved = true;
          el.scrollLeft = dragRef.current.scrollLeft - dx;
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerLeave={() => {
          dragRef.current.active = false;
        }}
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          scrollbarWidth: 'none',
          cursor: 'grab',
          padding: '2px 2px 6px',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {stripDays.map((d) => {
          const active = d.key === selectedKey;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                if (dragRef.current.moved) return;
                setSelectedKey(d.key);
              }}
              style={{
                flex: '0 0 auto',
                minWidth: 74,
                padding: '10px 12px',
                borderRadius: 16,
                border: `1px solid ${active ? 'var(--a)' : 'var(--line)'}`,
                background: active ? 'var(--a)' : 'var(--surface)',
                color: active ? '#fff' : 'var(--fg)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                transition: 'transform 0.15s ease, background 0.15s ease',
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 600, opacity: active ? 0.95 : 0.7 }}>{d.label}</span>
              <span className="tnum" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1 }}>{d.dayNum}</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: active ? '#fff' : 'var(--a)' }}>
                <MiniDayRing percent={d.pct} />
                <span className="tnum" style={{ fontSize: 10.5, fontWeight: 600 }}>{d.done}/{d.total}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main To-Do Card */}
      <section
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 24,
          padding: '20px 22px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <TodoRing percent={activePct} done={activeDone} total={activeTotal} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>
                  {formatDayHeading(selectedKey)}
                </h2>
                {streak > 0 && (
                  <span className="badge" style={{ background: 'rgba(249,115,22,0.12)', color: 'var(--a)', borderColor: 'rgba(249,115,22,0.28)', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Flame size={12} /> {streak}d streak
                  </span>
                )}
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--mut)' }}>
                {activeDone === activeTotal && activeTotal > 0
                  ? 'আজকের সব টাস্ক সম্পন্ন! দারুণ!'
                  : `${activeTotal - activeDone}টি কাজ বাকি আছে`}
                {studyMap[selectedKey] ? ` · পড়া হয়েছে ${fmtShortHM(studyMap[selectedKey])}` : ''}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              className="btn btn-sm btn-primary btn-pill"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Plus size={14} /> Add Task
            </button>
            <button
              type="button"
              onClick={onRestoreDefaults}
              className="btn btn-sm btn-ghost btn-pill"
              title="Restore default 6 IELTS daily tasks"
            >
              Defaults
            </button>
          </div>
        </div>

        {/* Add Task Composer */}
        <AnimatePresence initial={false}>
          {adding && (
            <motion.form
              onSubmit={handleSubmitNew}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              style={{ overflow: 'hidden', marginBottom: 14 }}
            >
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  padding: 12,
                  borderRadius: 16,
                  background: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                }}
              >
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Task name (e.g. Listening Map Drill)"
                  style={{ flex: '2 1 180px', height: 36, borderRadius: 10, padding: '0 12px', border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--fg)', fontSize: 13.5 }}
                  autoFocus
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  style={{ flex: '1 1 110px', height: 36, borderRadius: 10, padding: '0 10px', border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--fg)', fontSize: 13 }}
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  placeholder="Target (optional)"
                  style={{ flex: '1 1 110px', height: 36, borderRadius: 10, padding: '0 12px', border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--fg)', fontSize: 13 }}
                />
                <button type="submit" className="btn btn-sm btn-primary btn-pill" style={{ height: 36, padding: '0 16px' }}>
                  Save
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Task Checklist */}
        <div style={{ display: 'grid', gap: 9 }}>
          {activeTasks.map((task) => {
            const done = completedSet.has(task.id);
            const catColor = CATEGORY_COLORS[task.category] || '#64748b';
            return (
              <motion.div
                key={task.id}
                layout
                transition={SPRING_SNAPPY}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '13px 15px',
                  borderRadius: 16,
                  background: done ? 'rgba(34,197,94,0.06)' : 'var(--surface-2)',
                  border: `1px solid ${done ? 'rgba(34,197,94,0.32)' : 'var(--line)'}`,
                }}
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(selectedKey, task.id)}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: 'var(--fg)',
                    minWidth: 0,
                  }}
                >
                  <motion.span
                    whileTap={{ scale: 0.84 }}
                    transition={SPRING_SNAPPY}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 8,
                      border: `2px solid ${done ? '#22c55e' : 'rgba(148,163,184,0.55)'}`,
                      background: done ? '#22c55e' : 'transparent',
                      color: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {done && <Check size={14} strokeWidth={3} />}
                  </motion.span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 600,
                        textDecoration: done ? 'line-through' : 'none',
                        opacity: done ? 0.65 : 1,
                        lineHeight: 1.35,
                      }}
                    >
                      {task.label}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: catColor,
                          background: `${catColor}18`,
                          padding: '1px 8px',
                          borderRadius: 999,
                        }}
                      >
                        {task.category}
                      </span>
                      {task.target && (
                        <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>{task.target}</span>
                      )}
                    </div>
                  </div>
                </button>

                {selectedKey === todayK && (
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    title="Remove task from daily list"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--mut)',
                      cursor: 'pointer',
                      padding: 6,
                      borderRadius: 8,
                      opacity: 0.65,
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Yesterday Snapshot Card */}
      <section
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 22,
          padding: '16px 20px',
          display: 'grid',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={16} color="var(--a)" />
            <strong style={{ fontSize: 15 }}>গতকালের সারাংশ (Yesterday)</strong>
            <span className="badge mono" style={{ fontSize: 11 }}>
              {yestDoneList.length}/{yestTasks.length} done
            </span>
            {studyMap[yestK] ? (
              <span className="badge neutral mono" style={{ fontSize: 11 }}>
                {fmtShortHM(studyMap[yestK])}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="btn btn-sm btn-ghost btn-pill"
            style={{ color: 'var(--a)', fontWeight: 600 }}
          >
            Full History →
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {yestDoneList.map((t) => (
            <span
              key={`yd-${t.id}`}
              className="badge ok"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '4px 10px' }}
            >
              <CheckCircle2 size={12} /> {t.label}
            </span>
          ))}
          {yestMissedList.map((t) => (
            <span
              key={`ym-${t.id}`}
              className="badge bad"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '4px 10px' }}
            >
              <XCircle size={12} /> {t.label} (বাকি)
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}

export function DailyHistoryView({
  tasks,
  history,
  studyMap,
  onJumpDate,
}: {
  tasks: DailyTask[];
  history: Record<string, DailyHistoryEntry>;
  studyMap: Record<string, number>;
  onJumpDate?: (k: string) => void;
}) {
  const days = useMemo(() => {
    const keySet = new Set<string>();
    for (let i = 0; i < 14; i++) keySet.add(getPastDateKey(i));
    for (const k of Object.keys(history)) keySet.add(k);
    const sorted = [...keySet].sort().reverse().slice(0, 30);

    return sorted.map((k) => {
      const dt = resolveDayTasks(k, history, tasks);
      const comp = new Set(history[k]?.completedIds || []);
      const doneList = dt.filter((t) => comp.has(t.id));
      const missedList = dt.filter((t) => !comp.has(t.id));
      const total = dt.length;
      const pct = total > 0 ? Math.round((doneList.length / total) * 100) : 0;
      return {
        key: k,
        heading: formatDayHeading(k),
        doneList,
        missedList,
        total,
        pct,
        studySec: Number(studyMap[k] || 0),
        hasActivity: doneList.length > 0 || Number(studyMap[k] || 0) > 0,
      };
    });
  }, [history, tasks, studyMap]);

  const yest = days.find((d) => d.key === getPastDateKey(1));
  const last7 = days.slice(0, 7);
  const avg7 = Math.round(last7.reduce((s, d) => s + d.pct, 0) / Math.max(1, last7.length));
  const perfectDays = days.filter((d) => d.total > 0 && d.doneList.length === d.total).length;
  const totalStudy7 = last7.reduce((s, d) => s + d.studySec, 0);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="stats-4">
        <div className="stat-card">
          <small>গতকাল (Yesterday)</small>
          <strong className="tnum" style={{ color: yest && yest.pct >= 100 ? '#22c55e' : 'var(--a)' }}>
            {yest ? `${yest.doneList.length}/${yest.total}` : '0/6'}
          </strong>
        </div>
        <div className="stat-card">
          <small>৭ দিনের গড়</small>
          <strong className="tnum">{avg7}%</strong>
        </div>
        <div className="stat-card">
          <small>পূর্ণ দিন (100%)</small>
          <strong className="tnum" style={{ color: '#22c55e' }}>{perfectDays}</strong>
        </div>
        <div className="stat-card">
          <small>৭ দিনে পড়াশোনা</small>
          <strong className="tnum">{fmtShortHM(totalStudy7)}</strong>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {days.map((d) => (
          <div
            key={d.key}
            style={{
              background: 'var(--surface)',
              border: `1px solid ${d.pct >= 100 ? 'rgba(34,197,94,0.38)' : 'var(--line)'}`,
              borderRadius: 20,
              padding: '15px 18px',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <strong style={{ fontSize: 14.5 }}>{d.heading}</strong>
                <span className={`badge mono ${d.pct >= 100 ? 'ok' : d.doneList.length > 0 ? '' : 'bad'}`} style={{ fontSize: 11.5 }}>
                  {d.doneList.length}/{d.total} ({d.pct}%)
                </span>
                {d.studySec > 0 && (
                  <span className="badge neutral mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} /> {fmtShortHM(d.studySec)}
                  </span>
                )}
              </div>
              {onJumpDate && (
                <button
                  type="button"
                  onClick={() => onJumpDate(d.key)}
                  className="btn btn-xs btn-ghost btn-pill"
                  style={{ fontSize: 11.5 }}
                >
                  Edit
                </button>
              )}
            </div>

            <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${d.pct}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: d.pct >= 100 ? '#22c55e' : 'var(--a)',
                  transition: 'width 0.35s ease',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#22c55e', textTransform: 'uppercase', marginBottom: 6 }}>
                  সম্পন্ন ({d.doneList.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {d.doneList.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--mut)' }}>কোনো টাস্ক সম্পন্ন হয়নি</span>
                  ) : (
                    d.doneList.map((t) => (
                      <span key={t.id} className="badge ok" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={11} /> {t.label}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#ef4444', textTransform: 'uppercase', marginBottom: 6 }}>
                  বাকি ছিল ({d.missedList.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {d.missedList.length === 0 ? (
                    <span style={{ fontSize: 12, color: '#22c55e' }}>সব কাজ শেষ!</span>
                  ) : (
                    d.missedList.map((t) => (
                      <span key={t.id} className="badge bad" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <XCircle size={11} /> {t.label}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
