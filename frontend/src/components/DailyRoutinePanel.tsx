'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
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
  durationMin?: number;
  isDefault?: boolean;
}

export interface DailyHistoryEntry {
  completedIds: string[];
  taskSnapshot?: Array<{
    id: string;
    label: string;
    category: string;
    target?: string;
    durationMin?: number;
  }>;
  updatedAt: string;
}

export const DEFAULT_DAILY_TASKS: DailyTask[] = [
  { id: 'shadowing', label: 'Shadowing practice', category: 'Speaking', target: '20–30 min', durationMin: 30, isDefault: true },
  { id: 'vocab-30', label: 'New vocab 30+', category: 'Vocabulary', target: '30+ words', durationMin: 45, isDefault: true },
  { id: 'full-mock', label: '1 full mock', category: 'Mock Test', target: 'Full test', durationMin: 150, isDefault: true },
  { id: 'reading-solution', label: 'Reading solution', category: 'Reading', target: 'Review mistakes', durationMin: 60, isDefault: true },
  { id: 'writing-solution', label: 'Writing solution', category: 'Writing', target: 'Task 1 / Task 2', durationMin: 60, isDefault: true },
  { id: 'speaking', label: 'Speaking', category: 'Speaking', target: 'Cue card + P3', durationMin: 30, isDefault: true },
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

const GOAL_PRESETS = [2, 4, 6, 8, 10];
const DURATION_PRESETS = [
  { label: '15m', min: 15 },
  { label: '30m', min: 30 },
  { label: '45m', min: 45 },
  { label: '1h', min: 60 },
  { label: '1.5h', min: 90 },
  { label: '2h', min: 120 },
  { label: '2.5h', min: 150 },
];

function fmtMinutes(min?: number): string {
  if (!min || min <= 0) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function getPastDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return dateKey(d);
}

function parseLocalDate(key: string): Date {
  const [y, m, dd] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, dd || 1);
}

function getEarliestTrackedKey(history: Record<string, DailyHistoryEntry>, todayK: string): string {
  const valid = Object.keys(history)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= todayK)
    .sort();
  return valid[0] || todayK;
}

function formatDayHeading(key: string): string {
  const todayK = getPastDateKey(0);
  const yestK = getPastDateKey(1);
  const tomK = getPastDateKey(-1);
  const d = parseLocalDate(key);
  const short = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  if (key === todayK) return `Today · ${short}`;
  if (key === yestK) return `Yesterday · ${short}`;
  if (key === tomK) return `Tomorrow · ${short}`;
  return short;
}

function resolveDayTasks(
  key: string,
  history: Record<string, DailyHistoryEntry>,
  currentTasks: DailyTask[],
): Array<{ id: string; label: string; category: string; target?: string; durationMin?: number }> {
  const entry = history[key];
  if (entry?.taskSnapshot && entry.taskSnapshot.length > 0) {
    return entry.taskSnapshot;
  }
  return currentTasks;
}

function ProgressRing({
  percent,
  size = 124,
  stroke = 11,
  color,
  mainText,
  subText,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color: string;
  mainText: string;
  subText: string;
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
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.55, ease: EASE_APPLE }}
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
        <span className="tnum" style={{ fontSize: size >= 115 ? 23 : 18, fontWeight: 700, color: color === '#22c55e' ? '#22c55e' : 'var(--fg)', lineHeight: 1 }}>
          {mainText}
        </span>
        <span className="tnum" style={{ fontSize: 10.5, color: 'var(--mut)', marginTop: 4 }}>
          {subText}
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

/* ==================== APPLE-STYLE TASK MODAL ==================== */
function TaskModal({
  open,
  editingTask,
  onClose,
  onSave,
}: {
  open: boolean;
  editingTask: DailyTask | null;
  onClose: () => void;
  onSave: (data: { id?: string; label: string; category: string; target: string; durationMin?: number }) => void;
}) {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('Speaking');
  const [target, setTarget] = useState('');
  const [durationMin, setDurationMin] = useState<number>(30);
  const [customHours, setCustomHours] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setLabel(editingTask.label);
      setCategory(editingTask.category || 'Study');
      setTarget(editingTask.target || '');
      const dm = editingTask.durationMin || 0;
      setDurationMin(dm);
      setCustomHours(dm > 0 ? String(Number((dm / 60).toFixed(2))) : '');
    } else {
      setLabel('');
      setCategory('Speaking');
      setTarget('');
      setDurationMin(30);
      setCustomHours('0.5');
    }
  }, [open, editingTask]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  function handlePreset(min: number) {
    setDurationMin(min);
    setCustomHours(String(Number((min / 60).toFixed(2))));
  }

  function handleCustomHourChange(val: string) {
    setCustomHours(val);
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      setDurationMin(Math.min(720, Math.round(num * 60)));
    } else if (val.trim() === '') {
      setDurationMin(0);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) return;
    onSave({
      ...(editingTask ? { id: editingTask.id } : {}),
      label: cleanLabel,
      category,
      target: target.trim(),
      durationMin: durationMin > 0 ? durationMin : undefined,
    });
    onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            background: 'rgba(10, 10, 14, 0.62)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <motion.form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
            style={{
              width: '100%',
              maxWidth: 460,
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 26,
              padding: '22px 24px',
              boxShadow: '0 24px 64px rgba(0,0,0,0.42)',
              display: 'grid',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--fg)' }}>
                  {editingTask ? 'Edit Task' : 'New Daily Task'}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--mut)' }}>
                  কাজ, ক্যাটাগরি ও কত ঘণ্টা পড়বে তা সেট করো
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                  color: 'var(--mut)',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            {/* Task Name */}
            <div style={{ display: 'grid', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)' }}>Task Name</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Listening Map Drill"
                autoFocus
                required
                style={{
                  height: 42,
                  borderRadius: 12,
                  padding: '0 14px',
                  border: '1px solid var(--line)',
                  background: 'var(--surface-2)',
                  color: 'var(--fg)',
                  fontSize: 14.5,
                  outline: 'none',
                }}
              />
            </div>

            {/* Category Pill Chips (replaces native select) */}
            <div style={{ display: 'grid', gap: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)' }}>Category</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {CATEGORY_OPTIONS.map((cat) => {
                  const active = category === cat;
                  const clr = CATEGORY_COLORS[cat] || '#64748b';
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 12px',
                        borderRadius: 999,
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: `1px solid ${active ? clr : 'var(--line)'}`,
                        background: active ? `${clr}22` : 'var(--surface-2)',
                        color: active ? clr : 'var(--fg-2)',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: clr }} />
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Study Duration (Hours / Minutes) */}
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)' }}>
                  Study Time (কত ঘণ্টা / মিনিট)
                </label>
                {durationMin > 0 && (
                  <span className="tnum" style={{ fontSize: 12, fontWeight: 700, color: 'var(--a)' }}>
                    {fmtMinutes(durationMin)}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {DURATION_PRESETS.map((p) => {
                  const active = durationMin === p.min;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handlePreset(p.min)}
                      style={{
                        padding: '6px 11px',
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: `1px solid ${active ? 'var(--a)' : 'var(--line)'}`,
                        background: active ? 'var(--a)' : 'var(--surface-2)',
                        color: active ? '#fff' : 'var(--fg)',
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  max="12"
                  value={customHours}
                  onChange={(e) => handleCustomHourChange(e.target.value)}
                  placeholder="Custom hours (e.g. 1.5)"
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: 10,
                    padding: '0 12px',
                    border: '1px solid var(--line)',
                    background: 'var(--surface-2)',
                    color: 'var(--fg)',
                    fontSize: 13.5,
                  }}
                />
                <span style={{ fontSize: 12.5, color: 'var(--mut)', fontWeight: 600 }}>hours</span>
              </div>
            </div>

            {/* Optional Note / Target */}
            <div style={{ display: 'grid', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)' }}>Goal Note (optional)</label>
              <input
                type="text"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="e.g. 30+ words / Review mistakes"
                style={{
                  height: 38,
                  borderRadius: 10,
                  padding: '0 12px',
                  border: '1px solid var(--line)',
                  background: 'var(--surface-2)',
                  color: 'var(--fg)',
                  fontSize: 13.5,
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" onClick={onClose} className="btn btn-ghost btn-pill btn-sm" style={{ padding: '8px 16px' }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-pill btn-sm" style={{ padding: '8px 20px', fontWeight: 700 }}>
                {editingTask ? 'Save Changes' : 'Add to Routine'}
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ==================== EMBEDDED STUDY CLOCK ==================== */
export function EmbeddedStudyClock({
  userId,
  plannedMinTotal,
  onGoalChange,
  onDailyMapUpdate,
}: {
  userId: number | null;
  plannedMinTotal: number;
  onGoalChange?: (hours: number) => void;
  onDailyMapUpdate?: (map: Record<string, number>) => void;
}) {
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [goalHours, setGoalHours] = useState(8);
  const [editingGoal, setEditingGoal] = useState(false);
  const [customGoalInput, setCustomGoalInput] = useState('8');
  const [attemptDaily, setAttemptDaily] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!userId) return;
    try {
      const saved = Number(localStorage.getItem(goalKey(userId)) || 8);
      if (Number.isFinite(saved) && saved >= 0.5 && saved <= 20) {
        setGoalHours(saved);
        setCustomGoalInput(String(saved));
        onGoalChange?.(saved);
      }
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

  const todayK = dateKey(new Date());
  const todayDisplaySec = Math.max(todaySec, Number(attemptDaily[todayK] || 0));
  const targetSec = goalHours * 3600;
  const todayPct = targetSec > 0 ? Math.min(100, (todayDisplaySec / targetSec) * 100) : 0;
  const remainingSec = Math.max(0, targetSec - todayDisplaySec);
  const todayAchieved = targetSec > 0 && todayDisplaySec >= targetSec;

  function applyGoal(h: number) {
    const safe = Math.min(18, Math.max(0.5, Number(h.toFixed(1))));
    setGoalHours(safe);
    setCustomGoalInput(String(safe));
    setEditingGoal(false);
    onGoalChange?.(safe);
    if (userId) {
      try {
        localStorage.setItem(goalKey(userId), String(safe));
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
        borderRadius: 26,
        padding: '22px 24px',
        marginBottom: 18,
        boxShadow: '0 10px 34px rgba(0,0,0,0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 22,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ flex: '1 1 300px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              fontWeight: 700,
              color: 'var(--mut)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}
          >
            <Clock size={13} /> Daily Study Clock
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11.5,
              fontWeight: 600,
              color: paused ? '#f59e0b' : '#22c55e',
              background: paused ? 'rgba(245,158,11,0.12)' : 'rgba(34,197,94,0.12)',
              padding: '2px 9px',
              borderRadius: 999,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: paused ? '#f59e0b' : '#22c55e' }} />
            {paused ? 'Paused' : 'Tracking Live'}
          </span>
          {plannedMinTotal > 0 && (
            <span className="badge neutral mono" style={{ fontSize: 11 }}>
              Tasks: {fmtMinutes(plannedMinTotal)}
            </span>
          )}
        </div>

        <div
          className="tnum"
          style={{
            fontSize: 'clamp(34px, 6vw, 48px)',
            fontWeight: 700,
            color: todayAchieved ? '#22c55e' : 'var(--a)',
            lineHeight: 1.08,
            marginTop: 10,
            letterSpacing: '-0.02em',
          }}
        >
          {fmtDuration(todayDisplaySec)}
        </div>
        <div style={{ fontSize: 13.5, color: 'var(--fg-2)', marginTop: 5 }}>
          {todayAchieved
            ? `দারুণ! আজকের ${goalHours}h টার্গেট পূরণ হয়েছে।`
            : `${fmtDuration(remainingSec)} বাকি · লক্ষ্য ${goalHours}h`}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={togglePause}
            className={`btn btn-pill ${paused ? 'btn-primary' : 'btn-soft'}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 20px', fontSize: 13.5, fontWeight: 700 }}
          >
            {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} />}
            <span>{paused ? 'Start / Resume' : 'Pause'}</span>
          </button>

          {todayDisplaySec > 0 && (
            <button
              type="button"
              onClick={handleResetToday}
              className="btn btn-sm btn-ghost btn-pill"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--mut)' }}
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Daily Target Selector + Custom Hours Input */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 14, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 2 }}>
            <Target size={13} /> Goal:
          </span>
          {GOAL_PRESETS.map((h) => {
            const on = Math.abs(goalHours - h) < 0.05;
            return (
              <button
                key={h}
                type="button"
                onClick={() => applyGoal(h)}
                style={{
                  padding: '3px 10px',
                  height: 26,
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: on ? 'var(--a)' : 'var(--surface-2)',
                  color: on ? '#fff' : 'var(--fg)',
                  border: `1px solid ${on ? 'var(--a)' : 'var(--line)'}`,
                }}
              >
                {h}h
              </button>
            );
          })}
          {!editingGoal ? (
            <button
              type="button"
              onClick={() => setEditingGoal(true)}
              style={{
                padding: '3px 10px',
                height: 26,
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 600,
                cursor: 'pointer',
                background: 'var(--surface-2)',
                color: 'var(--fg-2)',
                border: '1px dashed var(--line)',
              }}
            >
              {GOAL_PRESETS.some((h) => Math.abs(goalHours - h) < 0.05) ? 'Custom' : `${goalHours}h ✎`}
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = Number(customGoalInput);
                if (Number.isFinite(val) && val > 0) applyGoal(val);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="18"
                value={customGoalInput}
                onChange={(e) => setCustomGoalInput(e.target.value)}
                autoFocus
                style={{
                  width: 60,
                  height: 26,
                  borderRadius: 8,
                  padding: '0 8px',
                  fontSize: 12,
                  border: '1px solid var(--a)',
                  background: 'var(--surface-2)',
                  color: 'var(--fg)',
                }}
              />
              <button type="submit" className="btn btn-primary btn-pill" style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}>
                Set
              </button>
            </form>
          )}
        </div>
      </div>

      <ProgressRing
        percent={todayPct}
        size={130}
        stroke={12}
        color={todayAchieved ? '#22c55e' : 'var(--a)'}
        mainText={`${Math.round(todayPct)}%`}
        subText={todayAchieved ? 'Target Hit!' : `of ${goalHours}h`}
      />
    </motion.section>
  );
}

/* ==================== DAILY TO-DO VIEW ==================== */
export function DailyTodoView({
  tasks,
  history,
  studyMap,
  initialDateKey,
  onToggleTask,
  onSaveTask,
  onDeleteTask,
  onRestoreDefaults,
  onOpenHistory,
}: {
  tasks: DailyTask[];
  history: Record<string, DailyHistoryEntry>;
  studyMap: Record<string, number>;
  initialDateKey?: string | null;
  onToggleTask: (dateK: string, taskId: string) => void;
  onSaveTask: (data: { id?: string; label: string; category: string; target: string; durationMin?: number }) => void;
  onDeleteTask: (taskId: string) => void;
  onRestoreDefaults: () => void;
  onOpenHistory: () => void;
}) {
  const todayK = getPastDateKey(0);
  const yestK = getPastDateKey(1);
  const [selectedKey, setSelectedKey] = useState(initialDateKey || todayK);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<DailyTask | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });

  useEffect(() => {
    if (initialDateKey) setSelectedKey(initialDateKey);
  }, [initialDateKey]);

  const stripDays = useMemo(() => {
    const earliestK = getEarliestTrackedKey(history, todayK);
    const pastDiff = Math.max(
      0,
      Math.min(14, Math.round((parseLocalDate(todayK).getTime() - parseLocalDate(earliestK).getTime()) / 86400000)),
    );
    const upcomingCount = 13; // Today + next 13 days (2 full weeks)
    const arr: Array<{ key: string; label: string; dayNum: string; isToday: boolean; done: number; total: number; pct: number }> = [];
    for (let offset = -pastDiff; offset <= upcomingCount; offset++) {
      const k = getPastDateKey(-offset);
      const d = parseLocalDate(k);
      const dt = resolveDayTasks(k, history, tasks);
      const comp = new Set(history[k]?.completedIds || []);
      const done = dt.filter((t) => comp.has(t.id)).length;
      const total = dt.length;
      const isMonthStart = d.getDate() === 1;
      arr.push({
        key: k,
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: isMonthStart ? `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })}` : String(d.getDate()),
        isToday: offset === 0,
        done,
        total,
        pct: total > 0 ? (done / total) * 100 : 0,
      });
    }
    return arr;
  }, [history, tasks, todayK]);

  const hasYesterdayData = Boolean(history[yestK]) || Number(studyMap[yestK] || 0) > 0;

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const todayBtn = el.querySelector<HTMLButtonElement>(`[data-day-key="${todayK}"]`);
    if (todayBtn) el.scrollLeft = Math.max(0, todayBtn.offsetLeft - 4);
  }, [todayK]);

  const activeTasks = useMemo(() => resolveDayTasks(selectedKey, history, tasks), [selectedKey, history, tasks]);
  const completedSet = useMemo(() => new Set(history[selectedKey]?.completedIds || []), [history, selectedKey]);
  const activeDone = activeTasks.filter((t) => completedSet.has(t.id)).length;
  const activeTotal = activeTasks.length;
  const activePct = activeTotal > 0 ? (activeDone / activeTotal) * 100 : 0;
  const activePlannedMin = activeTasks.reduce((sum, t) => sum + (t.durationMin || 0), 0);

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
      if (allDone) count++;
      else if (i === 0) continue;
      else break;
    }
    return count;
  }, [history, tasks]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Drag-to-scroll upcoming date strip */}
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
              data-day-key={d.key}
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
                border: `1px solid ${active ? 'var(--a)' : d.isToday ? 'rgba(249,115,22,0.55)' : 'var(--line)'}`,
                background: active ? 'var(--a)' : 'var(--surface)',
                color: active ? '#fff' : 'var(--fg)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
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
          borderRadius: 26,
          padding: '22px 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <ProgressRing
              percent={activePct}
              size={92}
              stroke={9}
              color={activeDone === activeTotal && activeTotal > 0 ? '#22c55e' : 'var(--a)'}
              mainText={`${activeDone}/${activeTotal}`}
              subText={`${Math.round(activePct)}%`}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>
                  {formatDayHeading(selectedKey)}
                </h2>
                {streak > 0 && (
                  <span
                    className="badge"
                    style={{
                      background: 'rgba(249,115,22,0.12)',
                      color: 'var(--a)',
                      borderColor: 'rgba(249,115,22,0.28)',
                      fontSize: 11.5,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Flame size={12} /> {streak}d streak
                  </span>
                )}
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--mut)' }}>
                {activeDone === activeTotal && activeTotal > 0
                  ? 'সব কাজ সম্পন্ন! অসাধারণ!'
                  : `${activeTotal - activeDone}টি কাজ বাকি`}
                {activePlannedMin > 0 ? ` · প্ল্যান ${fmtMinutes(activePlannedMin)}` : ''}
                {studyMap[selectedKey] ? ` · পড়া ${fmtShortHM(studyMap[selectedKey])}` : ''}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="btn btn-sm btn-primary btn-pill"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 16px', fontWeight: 700 }}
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

        {/* Checklist */}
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
                  background: done ? 'rgba(34,197,94,0.07)' : 'var(--surface-2)',
                  border: `1px solid ${done ? 'rgba(34,197,94,0.34)' : 'var(--line)'}`,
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 4, flexWrap: 'wrap' }}>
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
                      {task.durationMin ? (
                        <span
                          className="tnum"
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: 'var(--fg-2)',
                            background: 'rgba(255,255,255,0.06)',
                            padding: '1px 8px',
                            borderRadius: 999,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Clock size={10} /> {fmtMinutes(task.durationMin)}
                        </span>
                      ) : null}
                      {task.target && <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>{task.target}</span>}
                    </div>
                  </div>
                </button>

                {selectedKey === todayK && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(task);
                        setModalOpen(true);
                      }}
                      title="Edit task & time"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--mut)',
                        cursor: 'pointer',
                        padding: 6,
                        borderRadius: 8,
                        opacity: 0.72,
                      }}
                    >
                      <Pencil size={13.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      title="Remove task"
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
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Yesterday Summary (shown only when yesterday has tracked history or study time) */}
      {hasYesterdayData && (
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
            <span key={`yd-${t.id}`} className="badge ok" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '4px 10px' }}>
              <CheckCircle2 size={12} /> {t.label}
            </span>
          ))}
          {yestMissedList.map((t) => (
            <span key={`ym-${t.id}`} className="badge bad" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '4px 10px' }}>
              <XCircle size={12} /> {t.label} (বাকি)
            </span>
          ))}
        </div>
      </section>
      )}

      <TaskModal
        open={modalOpen}
        editingTask={editingTask}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSave={onSaveTask}
      />
    </div>
  );
}

/* ==================== DAILY HISTORY VIEW ==================== */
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
    const todayK = getPastDateKey(0);
    const keySet = new Set<string>([todayK]);
    for (const k of Object.keys(history)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k <= todayK) keySet.add(k);
    }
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
            {yest ? `${yest.doneList.length}/${yest.total}` : '—'}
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
                <button type="button" onClick={() => onJumpDate(d.key)} className="btn btn-xs btn-ghost btn-pill" style={{ fontSize: 11.5 }}>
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

/* ==================== WEEKLY REPORT VIEW ==================== */
export function WeeklyReportView({
  tasks,
  history,
  studyMap,
  goalHours,
}: {
  tasks: DailyTask[];
  history: Record<string, DailyHistoryEntry>;
  studyMap: Record<string, number>;
  goalHours: number;
}) {
  const report = useMemo(() => {
    const targetSec = Math.max(1800, goalHours * 3600);
    const weeklyTargetSec = targetSec * 7;
    const todayK = getPastDateKey(0);
    const earliestK = getEarliestTrackedKey(history, todayK);
    const days: Array<{
      key: string;
      shortDay: string;
      fullLabel: string;
      isToday: boolean;
      isTracked: boolean;
      done: number;
      total: number;
      pct: number;
      studySec: number;
      hitGoal: boolean;
    }> = [];

    const catStats = new Map<string, { done: number; total: number }>();
    const taskStats = new Map<string, { label: string; done: number; total: number }>();

    for (let i = 6; i >= 0; i--) {
      const k = getPastDateKey(i);
      const d = parseLocalDate(k);
      const isTracked = k >= earliestK || Boolean(history[k]);
      const dt = isTracked ? resolveDayTasks(k, history, tasks) : [];
      const comp = new Set(history[k]?.completedIds || []);
      let done = 0;

      for (const t of dt) {
        const isDone = comp.has(t.id);
        if (isDone) done++;
        const cs = catStats.get(t.category) || { done: 0, total: 0 };
        cs.total++;
        if (isDone) cs.done++;
        catStats.set(t.category, cs);

        const ts = taskStats.get(t.label) || { label: t.label, done: 0, total: 0 };
        ts.total++;
        if (isDone) ts.done++;
        taskStats.set(t.label, ts);
      }

      const studySec = Number(studyMap[k] || 0);
      days.push({
        key: k,
        shortDay: i === 0 ? 'আজ' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        fullLabel: formatDayHeading(k),
        isToday: i === 0,
        isTracked,
        done,
        total: dt.length,
        pct: dt.length > 0 ? Math.round((done / dt.length) * 100) : 0,
        studySec,
        hitGoal: studySec >= targetSec,
      });
    }

    const trackedDays = days.filter((d) => d.isTracked);
    const totalTasksDone = trackedDays.reduce((s, d) => s + d.done, 0);
    const totalTasksAll = trackedDays.reduce((s, d) => s + d.total, 0);
    const taskRatePct = totalTasksAll > 0 ? Math.round((totalTasksDone / totalTasksAll) * 100) : 0;

    const totalStudySec = days.reduce((s, d) => s + d.studySec, 0);
    const studyRatePct = Math.min(100, Math.round((totalStudySec / weeklyTargetSec) * 100));
    const goalHitDays = days.filter((d) => d.hitGoal).length;
    const avgStudySec = totalStudySec / Math.max(1, trackedDays.length);
    const bestDay = [...trackedDays].sort((a, b) => b.studySec - a.studySec || b.done - a.done)[0] || days[days.length - 1];

    const categories = [...catStats.entries()]
      .map(([name, s]) => ({ name, done: s.done, total: s.total, pct: s.total > 0 ? Math.round((s.done / s.total) * 100) : 0 }))
      .sort((a, b) => b.pct - a.pct);

    const taskList = [...taskStats.values()].sort((a, b) => b.done - a.done);
    const topTask = taskList.find((t) => t.done > 0) || null;
    const weakTask = [...taskList].reverse().find((t) => t.done < t.total) || null;

    const maxBarSec = Math.max(targetSec * 1.15, ...days.map((d) => d.studySec), 3600);
    return {
      days,
      totalTasksDone,
      totalTasksAll,
      taskRatePct,
      totalStudySec,
      weeklyTargetSec,
      studyRatePct,
      goalHitDays,
      avgStudySec,
      bestDay,
      categories,
      topTask,
      weakTask,
      maxBarSec,
      targetLinePct: Math.min(92, (targetSec / maxBarSec) * 100),
    };
  }, [tasks, history, studyMap, goalHours]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {/* Weekly Hero */}
      <section
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 26,
          padding: '22px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 22,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ flex: '1 1 300px', minWidth: 0 }}>
          <span
            className="badge"
            style={{
              background: 'var(--soft)',
              color: 'var(--a)',
              borderColor: 'var(--soft-bd)',
              fontSize: 11,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Sparkles size={12} /> WEEKLY REPORT (LAST 7 DAYS)
          </span>
          <h2 style={{ margin: '10px 0 4px', fontSize: 22, fontWeight: 700 }}>
            {report.taskRatePct >= 80
              ? 'অসাধারণ সপ্তাহ! ধারাবাহিকতা বজায় রাখো।'
              : report.taskRatePct >= 45
                ? 'ভালো অগ্রগতি—বাকি কাজগুলোতে আরও ফোকাস দাও।'
                : 'এই সপ্তাহে নতুন করে শক্তভাবে শুরু করো!'}
          </h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--mut)' }}>
            মোট পড়া হয়েছে <strong style={{ color: 'var(--fg)' }}>{fmtShortHM(report.totalStudySec)}</strong> / {Math.round(report.weeklyTargetSec / 3600)}h সাপ্তাহিক টার্গেট ({report.studyRatePct}%)
          </p>
        </div>
        <ProgressRing
          percent={report.taskRatePct}
          size={118}
          stroke={11}
          color={report.taskRatePct >= 80 ? '#22c55e' : 'var(--a)'}
          mainText={`${report.taskRatePct}%`}
          subText={`${report.totalTasksDone}/${report.totalTasksAll} tasks`}
        />
      </section>

      {/* KPI Row */}
      <div className="stats-4">
        <div className="stat-card">
          <small>Tasks Done (7d)</small>
          <strong className="tnum">{report.totalTasksDone}/{report.totalTasksAll}</strong>
        </div>
        <div className="stat-card">
          <small>Total Study</small>
          <strong className="tnum" style={{ color: 'var(--a)' }}>{fmtShortHM(report.totalStudySec)}</strong>
        </div>
        <div className="stat-card">
          <small>Goal Hit Days</small>
          <strong className="tnum" style={{ color: report.goalHitDays > 0 ? '#22c55e' : 'var(--fg)' }}>
            {report.goalHitDays}/7
          </strong>
        </div>
        <div className="stat-card">
          <small>Daily Average</small>
          <strong className="tnum">{fmtShortHM(report.avgStudySec)}</strong>
        </div>
      </div>

      {/* 7-Day Study + Task Combo Bar Chart */}
      <section
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 24,
          padding: '20px 22px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15.5 }}>
            <TrendingUp size={17} color="var(--a)" />
            <span>৭ দিনের পড়াশোনা ও টাস্ক চার্ট ({goalHours}h Goal)</span>
          </div>
          <span style={{ fontSize: 12, color: 'var(--mut)' }}>সবুজ = ডেইলি টার্গেট পূরণ</span>
        </div>

        <div style={{ position: 'relative', height: 190, paddingTop: 22 }}>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `calc(40px + ${report.targetLinePct * 0.68}%)`,
              borderTop: '1.5px dashed rgba(34,197,94,0.45)',
              pointerEvents: 'none',
              display: 'flex',
              justifyContent: 'flex-end',
            }}
          >
            <span style={{ fontSize: 10.5, color: '#22c55e', fontWeight: 700, marginTop: -15, background: 'var(--surface)', padding: '0 4px' }}>
              {goalHours}h goal
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: '100%' }}>
            {report.days.map((d) => {
              const barPct = Math.max(d.studySec > 0 ? 6 : 2, (d.studySec / report.maxBarSec) * 68);
              return (
                <div
                  key={d.key}
                  title={`${d.fullLabel} · ${fmtShortHM(d.studySec)} · ${d.done}/${d.total} tasks`}
                  style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 5 }}
                >
                  <span className="tnum" style={{ fontSize: 10.5, color: 'var(--mut)' }}>
                    {d.studySec > 0 ? fmtShortHM(d.studySec) : ''}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 42,
                      height: `${barPct}%`,
                      borderRadius: 10,
                      background: d.hitGoal ? '#22c55e' : d.studySec > 0 ? (d.isToday ? 'var(--a)' : 'rgba(249,115,22,0.55)') : 'rgba(148,163,184,0.16)',
                      transition: 'height 0.45s ease',
                    }}
                  />
                  <span style={{ fontSize: 11.5, fontWeight: d.isToday ? 700 : 500, color: d.isToday ? 'var(--a)' : 'var(--fg)' }}>
                    {d.shortDay}
                  </span>
                  <span className="tnum" style={{ fontSize: 10, color: d.pct >= 100 ? '#22c55e' : 'var(--mut)', fontWeight: 600 }}>
                    {d.isTracked ? `${d.done}/${d.total}` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Category Breakdown + Highlights */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 22,
            padding: '18px 20px',
            display: 'grid',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 15 }}>
            <BarChart3 size={16} color="var(--a)" />
            <span>ক্যাটাগরি অনুযায়ী পারফরম্যান্স</span>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {report.categories.map((c) => {
              const clr = CATEGORY_COLORS[c.name] || '#64748b';
              return (
                <div key={c.name} style={{ display: 'grid', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: clr }} />
                      {c.name}
                    </span>
                    <span className="tnum" style={{ color: 'var(--mut)', fontSize: 12 }}>
                      {c.done}/{c.total} ({c.pct}%)
                    </span>
                  </div>
                  <div style={{ height: 7, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
                    <div style={{ width: `${c.pct}%`, height: '100%', borderRadius: 999, background: clr, transition: 'width 0.45s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 22,
            padding: '18px 20px',
            display: 'grid',
            gap: 12,
            alignContent: 'start',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 15 }}>
            <Award size={16} color="#22c55e" />
            <span>সাপ্তাহিক হাইলাইটস</span>
          </div>

          <div style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 14, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, color: 'var(--mut)', fontWeight: 600 }}>সবচেয়ে ভালো দিন (Best Day)</div>
            <div style={{ fontSize: 14.5, fontWeight: 700, marginTop: 3 }}>
              {report.bestDay ? `${report.bestDay.fullLabel} · ${fmtShortHM(report.bestDay.studySec)}` : '—'}
            </div>
          </div>

          <div style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.28)', borderRadius: 14, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, color: '#22c55e', fontWeight: 700 }}>সবচেয়ে নিয়মিত কাজ</div>
            <div style={{ fontSize: 14.5, fontWeight: 600, marginTop: 3 }}>
              {report.topTask ? `${report.topTask.label} (${report.topTask.done}/${report.topTask.total})` : 'এখনও কোনো টাস্ক সম্পন্ন হয়নি'}
            </div>
          </div>

          <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.28)', borderRadius: 14, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, color: '#ef4444', fontWeight: 700 }}>বেশি মিস হয়েছে</div>
            <div style={{ fontSize: 14.5, fontWeight: 600, marginTop: 3 }}>
              {report.weakTask ? `${report.weakTask.label} (${report.weakTask.done}/${report.weakTask.total})` : 'সব কাজ ঠিকমতো সম্পন্ন!'}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
