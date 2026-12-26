'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  CalendarDays,
  BookOpen,
  PlayCircle,
  Sparkles,
  Lock,
  Target,
  Clock,
  Lightbulb,
  Moon,
  BarChart3,
  CheckCircle2,
  ListTodo,
  History,
  Loader2,
} from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import {
  ROUTINE_DAYS,
  ROUTINE_OVERVIEW,
  getAllCheckableIds,
} from '@/lib/routineData';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';
import {
  DEFAULT_DAILY_TASKS,
  DailyHistoryEntry,
  DailyHistoryView,
  DailyTask,
  DailyTodoView,
  EmbeddedStudyClock,
} from '@/components/DailyRoutinePanel';

type RoutineTab = 'daily' | 'history' | 'days' | 'overview' | 'resources';

function DonutRing({
  percent,
  size = 132,
  stroke = 12,
  done,
  total,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  done: number;
  total: number;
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
          stroke="var(--surface-3, rgba(255,255,255,0.09))"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--a)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.65, ease: EASE_APPLE }}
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
        <span className="tnum" style={{ fontSize: 26, fontWeight: 700, color: 'var(--fg)', lineHeight: 1 }}>
          {Math.round(percent)}%
        </span>
        <span className="tnum" style={{ fontSize: 11.5, color: 'var(--mut)', marginTop: 4 }}>
          {done}/{total} done
        </span>
      </div>
    </div>
  );
}

function MiniRing({ percent }: { percent: number }) {
  const size = 22;
  const stroke = 2.8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  const complete = percent >= 100;

  if (complete) {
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
        <Check size={12} strokeWidth={2.8} />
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

export default function RoutinePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [tab, setTab] = useState<RoutineTab>('daily');
  const [activeDayNum, setActiveDayNum] = useState(1);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [spelling, setSpelling] = useState<Record<string, boolean>>({});
  const [dailyTasks, setDailyTasks] = useState<DailyTask[]>(DEFAULT_DAILY_TASKS);
  const [dailyHistory, setDailyHistory] = useState<Record<string, DailyHistoryEntry>>({});
  const [dailyDateKey, setDailyDateKey] = useState<string | null>(null);
  const [studyMap, setStudyMap] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dayStripRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });

  function onStripPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = dayStripRef.current;
    if (!el || e.pointerType === 'touch') return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  }

  function onStripPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = dayStripRef.current;
    if (!el || !dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 4) dragStateRef.current.moved = true;
    el.scrollLeft = dragStateRef.current.scrollLeft - dx;
  }

  function onStripPointerUp() {
    dragStateRef.current.active = false;
  }

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/');
      return;
    }
    setUserId(auth.id);
    apiFetch<any>(`/routine?userId=${auth.id}`)
      .then((res) => {
        setEnabled(Boolean(res?.enabled));
        if (res?.progress) {
          setChecked(res.progress.checked || {});
          setSpelling(res.progress.spelling || {});
          if (Array.isArray(res.progress.dailyTasks) && res.progress.dailyTasks.length > 0) {
            setDailyTasks(res.progress.dailyTasks);
          }
          if (res.progress.dailyHistory && typeof res.progress.dailyHistory === 'object') {
            setDailyHistory(res.progress.dailyHistory);
          }
        }
      })
      .catch(() => {
        setEnabled(false);
      })
      .finally(() => setLoading(false));
  }, [router]);

  function scheduleSave(
    nextChecked: Record<string, boolean>,
    nextSpelling: Record<string, boolean>,
    nextDailyTasks: DailyTask[] = dailyTasks,
    nextDailyHistory: Record<string, DailyHistoryEntry> = dailyHistory,
  ) {
    if (!userId) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaving(true);
    saveTimerRef.current = setTimeout(() => {
      apiFetch('/routine/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          progress: {
            checked: nextChecked,
            spelling: nextSpelling,
            dailyTasks: nextDailyTasks,
            dailyHistory: nextDailyHistory,
          },
        }),
      })
        .catch(() => {})
        .finally(() => setSaving(false));
    }, 350);
  }

  function toggleTask(id: string) {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      scheduleSave(next, spelling, dailyTasks, dailyHistory);
      return next;
    });
  }

  function toggleSpelling(word: string) {
    setSpelling((prev) => {
      const next = { ...prev, [word]: !prev[word] };
      scheduleSave(checked, next, dailyTasks, dailyHistory);
      return next;
    });
  }

  function handleToggleDailyTask(dateK: string, taskId: string) {
    setDailyHistory((prev) => {
      const existing = prev[dateK];
      const baseTasks =
        existing?.taskSnapshot && existing.taskSnapshot.length > 0
          ? existing.taskSnapshot
          : dailyTasks.map(({ id, label, category, target }) => ({ id, label, category, target }));
      const set = new Set(existing?.completedIds || []);
      if (set.has(taskId)) set.delete(taskId);
      else set.add(taskId);
      const nextHistory = {
        ...prev,
        [dateK]: {
          completedIds: [...set],
          taskSnapshot: baseTasks,
          updatedAt: new Date().toISOString(),
        },
      };
      scheduleSave(checked, spelling, dailyTasks, nextHistory);
      return nextHistory;
    });
  }

  function handleAddDailyTask(label: string, category: string, target: string) {
    const id = `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const nextTasks: DailyTask[] = [
      ...dailyTasks,
      { id, label, category, ...(target ? { target } : {}), isDefault: false },
    ];
    setDailyTasks(nextTasks);
    const now = new Date();
    const todayK = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const existing = dailyHistory[todayK];
    const nextHistory = {
      ...dailyHistory,
      [todayK]: {
        completedIds: existing?.completedIds || [],
        taskSnapshot: nextTasks.map(({ id: tid, label: tlbl, category: tcat, target: tt }) => ({
          id: tid,
          label: tlbl,
          category: tcat,
          target: tt,
        })),
        updatedAt: new Date().toISOString(),
      },
    };
    setDailyHistory(nextHistory);
    scheduleSave(checked, spelling, nextTasks, nextHistory);
  }

  function handleDeleteDailyTask(taskId: string) {
    const nextTasks = dailyTasks.filter((t) => t.id !== taskId);
    if (nextTasks.length === 0) return;
    setDailyTasks(nextTasks);
    const now = new Date();
    const todayK = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const existing = dailyHistory[todayK];
    const nextHistory = {
      ...dailyHistory,
      [todayK]: {
        completedIds: (existing?.completedIds || []).filter((id) => id !== taskId),
        taskSnapshot: nextTasks.map(({ id: tid, label: tlbl, category: tcat, target: tt }) => ({
          id: tid,
          label: tlbl,
          category: tcat,
          target: tt,
        })),
        updatedAt: new Date().toISOString(),
      },
    };
    setDailyHistory(nextHistory);
    scheduleSave(checked, spelling, nextTasks, nextHistory);
  }

  function handleRestoreDefaultDailyTasks() {
    setDailyTasks(DEFAULT_DAILY_TASKS);
    scheduleSave(checked, spelling, DEFAULT_DAILY_TASKS, dailyHistory);
  }

  const allIds = useMemo(() => getAllCheckableIds(), []);
  const overallDone = useMemo(() => allIds.filter((id) => checked[id]).length, [allIds, checked]);
  const overallTotal = allIds.length;
  const overallPct = overallTotal ? (overallDone / overallTotal) * 100 : 0;
  const remainingCount = overallTotal - overallDone;

  const dayStats = useMemo(() => {
    return ROUTINE_DAYS.map((d) => {
      const ids = [...d.slots.map((s) => s.id), ...d.nightChecks.map((c) => c.id)];
      const done = ids.filter((id) => checked[id]).length;
      const pct = ids.length ? (done / ids.length) * 100 : 0;
      return { day: d.day, done, total: ids.length, pct };
    });
  }, [checked]);

  const completedDays = dayStats.filter((d) => d.total > 0 && d.done === d.total).length;
  const activeDay = ROUTINE_DAYS.find((d) => d.day === activeDayNum) || ROUTINE_DAYS[0];
  const activeDayStat = dayStats.find((s) => s.day === activeDay.day) || { done: 0, total: 1, pct: 0 };
  const spellingDone = ROUTINE_OVERVIEW.spellingWords.filter((w) => spelling[w]).length;

  if (loading) {
    return (
      <main className="page" style={{ maxWidth: 960, display: 'grid', placeItems: 'center', minHeight: 360 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: 'var(--mut)', fontSize: 14 }}>
          <Loader2 size={18} className="spin" /> Loading your sprint routine...
        </div>
      </main>
    );
  }

  if (!enabled) {
    return (
      <main
        className="page"
        style={{
          maxWidth: 640,
          fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            marginTop: 40,
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 24,
            padding: '40px 28px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: 'var(--soft)',
              color: 'var(--a)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Lock size={24} />
          </div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--fg)' }}>
            Daily Routine Private
          </h1>
          <p style={{ margin: 0, fontSize: 14.5, color: 'var(--mut)', maxWidth: 420, lineHeight: 1.6 }}>
            এই ব্যক্তিগত Daily Routine (To-Do, History ও Study Clock) এবং ১১ দিনের Listening Sprint শুধু অনুমোদিত ইউজারদের জন্য। অ্যাক্সেস পেতে Admin প্যানেল থেকে রুটিন চালু করে দিন।
          </p>
          <Link href="/hub" className="btn btn-primary btn-pill" style={{ marginTop: 6 }}>
            Back to Modules
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main
      className="page"
      style={{
        maxWidth: 980,
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
        paddingBottom: 40,
      }}
    >
      {/* Apple-style Hero Card with Donut/Pie Progress Chart */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_APPLE }}
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 26,
          padding: '24px 26px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 24,
          flexWrap: 'wrap',
          marginBottom: 18,
          boxShadow: '0 8px 32px rgba(0,0,0,0.06)',
        }}
      >
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            <span
              className="badge"
              style={{
                background: 'var(--soft)',
                color: 'var(--a)',
                borderColor: 'var(--soft-bd)',
                fontWeight: 700,
                fontSize: 11,
                letterSpacing: '0.04em',
              }}
            >
              {ROUTINE_OVERVIEW.badge}
            </span>
            {saving && (
              <span style={{ fontSize: 12, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Loader2 size={12} className="spin" /> Saving...
              </span>
            )}
          </div>

          <h1 style={{ margin: 0, fontSize: 'clamp(26px, 4vw, 34px)', fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.025em', lineHeight: 1.15 }}>
            {ROUTINE_OVERVIEW.headline}
          </h1>
          <p style={{ margin: '8px 0 18px', fontSize: 14.5, color: 'var(--fg-2)', lineHeight: 1.6, maxWidth: 520 }}>
            {ROUTINE_OVERVIEW.subline}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: 10,
            }}
          >
            <div style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 14, padding: '10px 12px' }}>
              <div className="tnum" style={{ fontSize: 20, fontWeight: 700, color: 'var(--a)' }}>{completedDays}/11</div>
              <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>দিন সম্পন্ন</div>
            </div>
            <div style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 14, padding: '10px 12px' }}>
              <div className="tnum" style={{ fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>{remainingCount}</div>
              <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>কাজ বাকি</div>
            </div>
            <div style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 14, padding: '10px 12px' }}>
              <div className="tnum" style={{ fontSize: 20, fontWeight: 700, color: '#22c55e' }}>31+</div>
              <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>টার্গেট (Band 7)</div>
            </div>
            <div style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 14, padding: '10px 12px' }}>
              <div className="tnum" style={{ fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>{spellingDone}/{ROUTINE_OVERVIEW.spellingWords.length}</div>
              <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>Spelling শিখেছ</div>
            </div>
          </div>
        </div>

        {/* Animated Pie / Donut Progress Ring */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            padding: '14px 20px',
            borderRadius: 22,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            margin: '0 auto',
          }}
        >
          <DonutRing percent={overallPct} done={overallDone} total={overallTotal} />
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--fg)' }}>
            {overallPct >= 100
              ? 'সব কাজ শেষ! অসাধারণ!'
              : overallPct >= 50
                ? 'দারুণ গতি — চালিয়ে যাও!'
                : 'আজকের কাজ থেকে শুরু করো'}
          </div>
        </div>
      </motion.section>

      {/* Embedded Live Study Clock (moved here from top bar) */}
      <EmbeddedStudyClock userId={userId} onDailyMapUpdate={setStudyMap} />

      {/* Apple Segmented Control Tabs */}
      <div
        className="seg"
        style={{
          marginBottom: 18,
          width: '100%',
          maxWidth: 740,
          overflowX: 'auto',
          scrollbarWidth: 'none',
        }}
      >
        <button type="button" className={tab === 'daily' ? 'on' : ''} onClick={() => setTab('daily')} style={{ flex: '1 0 auto', whiteSpace: 'nowrap' }}>
          <ListTodo size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          Daily To-Do
        </button>
        <button type="button" className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')} style={{ flex: '1 0 auto', whiteSpace: 'nowrap' }}>
          <History size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          History
        </button>
        <button type="button" className={tab === 'days' ? 'on' : ''} onClick={() => setTab('days')} style={{ flex: '1 0 auto', whiteSpace: 'nowrap' }}>
          <CalendarDays size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          ১১ দিনের রুটিন
        </button>
        <button type="button" className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')} style={{ flex: '1 0 auto', whiteSpace: 'nowrap' }}>
          <BarChart3 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          স্কোর বিশ্লেষণ
        </button>
        <button type="button" className={tab === 'resources' ? 'on' : ''} onClick={() => setTab('resources')} style={{ flex: '1 0 auto', whiteSpace: 'nowrap' }}>
          <BookOpen size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          বই ও Spelling
        </button>
      </div>

      <AnimatePresence mode="wait">
        {tab === 'daily' && (
          <motion.div
            key="tab-daily"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
          >
            <DailyTodoView
              tasks={dailyTasks}
              history={dailyHistory}
              studyMap={studyMap}
              initialDateKey={dailyDateKey}
              onToggleTask={handleToggleDailyTask}
              onAddTask={handleAddDailyTask}
              onDeleteTask={handleDeleteDailyTask}
              onRestoreDefaults={handleRestoreDefaultDailyTasks}
              onOpenHistory={() => setTab('history')}
            />
          </motion.div>
        )}

        {tab === 'history' && (
          <motion.div
            key="tab-history"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
          >
            <DailyHistoryView
              tasks={dailyTasks}
              history={dailyHistory}
              studyMap={studyMap}
              onJumpDate={(k) => {
                setDailyDateKey(k);
                setTab('daily');
              }}
            />
          </motion.div>
        )}

        {tab === 'days' && (
          <motion.div
            key="tab-days"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
          >
            {/* Horizontal Draggable Day Pill Strip (no visible scrollbar) */}
            <div
              ref={dayStripRef}
              className="no-scrollbar"
              onPointerDown={onStripPointerDown}
              onPointerMove={onStripPointerMove}
              onPointerUp={onStripPointerUp}
              onPointerCancel={onStripPointerUp}
              onPointerLeave={onStripPointerUp}
              style={{
                display: 'flex',
                gap: 8,
                overflowX: 'auto',
                paddingBottom: 6,
                marginBottom: 14,
                cursor: 'grab',
                userSelect: 'none',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {ROUTINE_DAYS.map((d) => {
                const st = dayStats.find((s) => s.day === d.day) || { done: 0, total: 1, pct: 0 };
                const active = d.day === activeDayNum;
                return (
                  <motion.button
                    key={d.day}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => {
                      if (dragStateRef.current.moved) {
                        dragStateRef.current.moved = false;
                        return;
                      }
                      setActiveDayNum(d.day);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '9px 14px',
                      borderRadius: 14,
                      background: active ? 'var(--a)' : 'var(--surface)',
                      color: active ? '#ffffff' : 'var(--fg)',
                      border: `1px solid ${active ? 'var(--a)' : 'var(--line)'}`,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      fontFamily: 'inherit',
                      fontWeight: 600,
                      fontSize: 13.5,
                    }}
                  >
                    <MiniRing percent={st.pct} />
                    <span>Day {d.day}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Active Day Detail Card */}
            <motion.div
              key={activeDay.day}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: EASE_APPLE }}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--line)',
                borderRadius: 24,
                padding: '22px 24px',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
              }}
            >
              {/* Day Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className="badge" style={{ background: 'var(--soft)', color: 'var(--a)', borderColor: 'var(--soft-bd)', fontWeight: 700 }}>
                      DAY {activeDay.day}
                    </span>
                    <span className="badge neutral" style={{ fontSize: 11.5 }}>
                      <Clock size={12} /> {activeDay.hoursLabel}
                    </span>
                  </div>
                  <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--fg)' }}>{activeDay.title}</h2>
                  <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--mut)' }}>{activeDay.subtitle}</p>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div className="tnum" style={{ fontSize: 20, fontWeight: 700, color: activeDayStat.pct >= 100 ? '#22c55e' : 'var(--a)' }}>
                    {Math.round(activeDayStat.pct)}%
                  </div>
                  <div className="tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                    {activeDayStat.done}/{activeDayStat.total} completed
                  </div>
                </div>
              </div>

              {/* Per-day Progress Bar */}
              <div style={{ height: 7, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${activeDayStat.pct}%` }}
                  transition={{ duration: 0.45, ease: EASE_APPLE }}
                  style={{
                    height: '100%',
                    borderRadius: 999,
                    background: activeDayStat.pct >= 100 ? '#22c55e' : 'var(--a)',
                  }}
                />
              </div>

              {/* Daily Goal Pill */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--soft)',
                  border: '1px solid var(--soft-bd)',
                  fontSize: 14,
                  color: 'var(--fg)',
                }}
              >
                <Target size={16} style={{ color: 'var(--a)', flexShrink: 0 }} />
                <span>
                  <strong>আজকের লক্ষ্য:</strong> {activeDay.goal}
                </span>
              </div>

              {/* Schedule Checkable List */}
              <div>
                <div className="section-lbl" style={{ marginBottom: 8 }}>সময়সূচি (কাজ শেষ হলে টিক দাও)</div>
                <div className="ios-group" style={{ margin: 0 }}>
                  {activeDay.slots.map((slot) => {
                    const isDone = Boolean(checked[slot.id]);
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => toggleTask(slot.id)}
                        className="ios-row ios-row-btn"
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          opacity: isDone ? 0.65 : 1,
                          transition: 'opacity 0.18s ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, width: '100%' }}>
                          <motion.span
                            whileTap={{ scale: 0.85 }}
                            transition={SPRING_SNAPPY}
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 7,
                              marginTop: 2,
                              flexShrink: 0,
                              border: isDone ? 'none' : '1.8px solid var(--mut)',
                              background: isDone ? '#22c55e' : 'transparent',
                              color: '#fff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {isDone && <Check size={14} strokeWidth={2.8} />}
                          </motion.span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              className="mono"
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: isDone ? '#22c55e' : 'var(--a)',
                                marginBottom: 2,
                              }}
                            >
                              {slot.time}
                            </div>
                            <div
                              style={{
                                fontSize: 14.2,
                                color: 'var(--fg)',
                                lineHeight: 1.5,
                                textDecoration: isDone ? 'line-through' : 'none',
                              }}
                            >
                              {slot.task}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Videos & Tips Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                {activeDay.videos.length > 0 && (
                  <div
                    style={{
                      padding: 16,
                      borderRadius: 16,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: 'var(--fg)' }}>
                      <PlayCircle size={16} style={{ color: '#ef4444' }} /> আজকের Video / Channel
                    </div>
                    {activeDay.videos.map((v, i) => (
                      <a
                        key={i}
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(v.searchQuery)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'var(--surface)',
                          border: '1px solid var(--line)',
                          fontSize: 13.2,
                          color: 'var(--fg)',
                          textDecoration: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <span>{v.label}</span>
                        <PlayCircle size={14} style={{ color: '#ef4444', flexShrink: 0 }} />
                      </a>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    padding: 16,
                    borderRadius: 16,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--line)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: 'var(--fg)' }}>
                    <Lightbulb size={16} style={{ color: '#f59e0b' }} /> আজকের টিপস
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {activeDay.tips.map((t, i) => (
                      <li key={i} style={{ fontSize: 13.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Night Checklist */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: 'var(--fg)', marginBottom: 8 }}>
                  <Moon size={15} style={{ color: 'var(--a)' }} /> রাতে টিক দাও
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                  {activeDay.nightChecks.map((nc) => {
                    const isDone = Boolean(checked[nc.id]);
                    return (
                      <button
                        key={nc.id}
                        type="button"
                        onClick={() => toggleTask(nc.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '11px 14px',
                          borderRadius: 14,
                          background: isDone ? 'rgba(34, 197, 94, 0.12)' : 'var(--surface-2)',
                          border: `1px solid ${isDone ? 'rgba(34, 197, 94, 0.35)' : 'var(--line)'}`,
                          color: 'var(--fg)',
                          fontSize: 13.5,
                          fontWeight: 500,
                          cursor: 'pointer',
                          textAlign: 'left',
                          fontFamily: 'inherit',
                        }}
                      >
                        <span
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 6,
                            flexShrink: 0,
                            background: isDone ? '#22c55e' : 'transparent',
                            border: isDone ? 'none' : '1.6px solid var(--mut)',
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {isDone && <Check size={13} strokeWidth={2.8} />}
                        </span>
                        <span style={{ textDecoration: isDone ? 'line-through' : 'none' }}>{nc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        {tab === 'overview' && (
          <motion.div
            key="tab-overview"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
            style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            {/* Part Diagnosis */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 18, fontWeight: 700 }}>তোমার স্কোরশিট থেকে কী বোঝা যায় (C11 T3)</h2>
              <div style={{ display: 'grid', gap: 12 }}>
                {ROUTINE_OVERVIEW.partDiagnosis.map((pd) => (
                  <div key={pd.part} style={{ padding: 14, borderRadius: 16, background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 15 }}>{pd.part}</strong>
                      <span className={`badge ${pd.tone === 'bad' ? 'bad' : 'ok'} tnum`}>
                        {pd.now} → টার্গেট {pd.target}/10
                      </span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'var(--surface)', overflow: 'hidden', marginBottom: 8 }}>
                      <div style={{ width: `${pd.pctNow}%`, height: '100%', background: pd.tone === 'bad' ? '#ef4444' : '#22c55e', borderRadius: 999 }} />
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>{pd.note}</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 12, background: 'var(--soft)', border: '1px solid var(--soft-bd)', fontSize: 13.5 }}>
                <strong>হিসাব:</strong> 21 + ২ (Part 1) + ৫ (Part 2) + ৪ (Part 4) = <strong>৩২ (Band 7.0+)</strong>।
              </div>
            </div>

            {/* Checkpoints & Band Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
              <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>Checkpoint (সৎ ধারণা)</h3>
                <div className="ios-group" style={{ margin: 0 }}>
                  {ROUTINE_OVERVIEW.checkpoints.map((cp) => (
                    <div key={cp.when} className="ios-row" style={{ gap: 10 }}>
                      <div>
                        <strong style={{ fontSize: 14 }}>{cp.when}</strong>
                        <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>{cp.note}</div>
                      </div>
                      <span className="badge tnum" style={{ background: 'var(--soft)', color: 'var(--a)', borderColor: 'var(--soft-bd)', flexShrink: 0 }}>
                        {cp.target}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>Band স্কোর টেবিল (Listening)</h3>
                <div className="ios-group" style={{ margin: 0 }}>
                  {ROUTINE_OVERVIEW.bandTable.map((bt) => (
                    <div
                      key={bt.correct}
                      className="ios-row"
                      style={{
                        background: bt.highlight ? 'var(--soft)' : undefined,
                        fontWeight: bt.highlight ? 700 : 500,
                      }}
                    >
                      <span className="tnum" style={{ fontSize: 14 }}>{bt.correct} সঠিক</span>
                      <span className="badge tnum" style={bt.highlight ? { background: 'var(--a)', color: '#fff', borderColor: 'var(--a)' } : undefined}>
                        Band {bt.band}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Part Strategies & Exam Tips */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>পরীক্ষার টিপস</h3>
              <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 7 }}>
                {ROUTINE_OVERVIEW.examTips.map((tip, i) => (
                  <li key={i} style={{ fontSize: 14, color: 'var(--fg-2)', lineHeight: 1.55 }}>{tip}</li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}

        {tab === 'resources' && (
          <motion.div
            key="tab-resources"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_APPLE }}
            style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            {/* Interactive Spelling List */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Spelling List (সবচেয়ে বেশি আসে)</h2>
                <span className="badge ok tnum">
                  <CheckCircle2 size={13} /> {spellingDone} / {ROUTINE_OVERVIEW.spellingWords.length} mastered
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {ROUTINE_OVERVIEW.spellingWords.map((word) => {
                  const done = Boolean(spelling[word]);
                  return (
                    <motion.button
                      key={word}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING_SNAPPY}
                      onClick={() => toggleSpelling(word)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 13px',
                        borderRadius: 999,
                        background: done ? 'rgba(34, 197, 94, 0.14)' : 'var(--surface-2)',
                        border: `1px solid ${done ? 'rgba(34, 197, 94, 0.38)' : 'var(--line)'}`,
                        color: done ? '#22c55e' : 'var(--fg)',
                        fontSize: 13.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        fontFamily: "'Inter', sans-serif",
                      }}
                    >
                      {done && <Check size={13} strokeWidth={2.8} />}
                      {word}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* YouTube Channels */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>YouTube Channels</h3>
              <div className="ios-group" style={{ margin: 0 }}>
                {ROUTINE_OVERVIEW.channels.map((ch) => (
                  <a
                    key={ch.name}
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(ch.q)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ios-row ios-row-btn"
                  >
                    <div>
                      <strong style={{ fontSize: 14.5, color: 'var(--fg)' }}>{ch.name}</strong>
                      <div style={{ fontSize: 12.8, color: 'var(--mut)' }}>{ch.focus}</div>
                    </div>
                    <PlayCircle size={18} style={{ color: '#ef4444', flexShrink: 0 }} />
                  </a>
                ))}
              </div>
            </div>

            {/* Books */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>প্রধান বই</h3>
              <div className="ios-group" style={{ margin: 0 }}>
                {ROUTINE_OVERVIEW.books.map((b) => (
                  <div key={b.title} className="ios-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}>
                    <strong style={{ fontSize: 14.5, color: 'var(--fg)' }}>{b.title}</strong>
                    <span style={{ fontSize: 13, color: 'var(--mut)' }}>{b.note}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Part Strategy */}
            <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 22, padding: 20 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>Part অনুযায়ী কৌশল</h3>
              <div className="ios-group" style={{ margin: 0 }}>
                {ROUTINE_OVERVIEW.partStrategies.map((ps) => (
                  <div key={ps.part} className="ios-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 14.5, color: 'var(--a)' }}>{ps.part}</strong>
                      <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>{ps.desc}</span>
                    </div>
                    <span style={{ fontSize: 13.5, color: 'var(--fg-2)' }}>{ps.rule}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
