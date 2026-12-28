'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { BarChart3, History, ListTodo, Loader2, Lock } from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import { EASE_APPLE } from '@/components/MotionPrimitives';
import {
  DEFAULT_DAILY_TASKS,
  DailyHistoryEntry,
  DailyHistoryView,
  DailyTask,
  DailyTodoView,
  EmbeddedStudyClock,
  WeeklyReportView,
} from '@/components/DailyRoutinePanel';

type RoutineTab = 'daily' | 'history' | 'weekly';

function todayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function RoutinePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [tab, setTab] = useState<RoutineTab>('daily');
  const [dailyTasks, setDailyTasks] = useState<DailyTask[]>(DEFAULT_DAILY_TASKS);
  const [dailyHistory, setDailyHistory] = useState<Record<string, DailyHistoryEntry>>({});
  const [dailyDateKey, setDailyDateKey] = useState<string | null>(null);
  const [studyMap, setStudyMap] = useState<Record<string, number>>({});
  const [goalHours, setGoalHours] = useState(8);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/login');
      return;
    }
    setUserId(auth.id);
    apiFetch<any>(`/routine?userId=${auth.id}`)
      .then((res) => {
        setEnabled(Boolean(res?.enabled));
        if (res?.progress) {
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

  function persistDaily(nextTasks: DailyTask[], nextHistory: Record<string, DailyHistoryEntry>) {
    if (!userId) return;
    setSaving(true);
    apiFetch('/routine/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        progress: {
          dailyTasks: nextTasks,
          dailyHistory: nextHistory,
        },
      }),
    })
      .catch(() => {})
      .finally(() => setSaving(false));
  }

  function snapshotOf(list: DailyTask[]) {
    return list.map(({ id, label, category, target, durationMin }) => ({
      id,
      label,
      category,
      target,
      durationMin,
    }));
  }

  function handleToggleDailyTask(dateK: string, taskId: string) {
    setDailyHistory((prev) => {
      const existing = prev[dateK];
      const baseTasks =
        existing?.taskSnapshot && existing.taskSnapshot.length > 0
          ? existing.taskSnapshot
          : snapshotOf(dailyTasks);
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
      persistDaily(dailyTasks, nextHistory);
      return nextHistory;
    });
  }

  function handleSaveTask(data: { id?: string; label: string; category: string; target: string; durationMin?: number }) {
    let nextTasks: DailyTask[];
    if (data.id) {
      nextTasks = dailyTasks.map((t) =>
        t.id === data.id
          ? {
              ...t,
              label: data.label,
              category: data.category,
              target: data.target || undefined,
              durationMin: data.durationMin,
            }
          : t,
      );
    } else {
      const id = `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      nextTasks = [
        ...dailyTasks,
        {
          id,
          label: data.label,
          category: data.category,
          ...(data.target ? { target: data.target } : {}),
          ...(data.durationMin ? { durationMin: data.durationMin } : {}),
          isDefault: false,
        },
      ];
    }
    setDailyTasks(nextTasks);
    const todayK = todayYmd();
    const existing = dailyHistory[todayK];
    const nextHistory = {
      ...dailyHistory,
      [todayK]: {
        completedIds: existing?.completedIds || [],
        taskSnapshot: snapshotOf(nextTasks),
        updatedAt: new Date().toISOString(),
      },
    };
    setDailyHistory(nextHistory);
    persistDaily(nextTasks, nextHistory);
  }

  function handleDeleteDailyTask(taskId: string) {
    const nextTasks = dailyTasks.filter((t) => t.id !== taskId);
    if (nextTasks.length === 0) return;
    setDailyTasks(nextTasks);
    const todayK = todayYmd();
    const existing = dailyHistory[todayK];
    const nextHistory = {
      ...dailyHistory,
      [todayK]: {
        completedIds: (existing?.completedIds || []).filter((id) => id !== taskId),
        taskSnapshot: snapshotOf(nextTasks),
        updatedAt: new Date().toISOString(),
      },
    };
    setDailyHistory(nextHistory);
    persistDaily(nextTasks, nextHistory);
  }

  function handleRestoreDefaults() {
    setDailyTasks(DEFAULT_DAILY_TASKS);
    const todayK = todayYmd();
    const existing = dailyHistory[todayK];
    const nextHistory = {
      ...dailyHistory,
      [todayK]: {
        completedIds: existing?.completedIds || [],
        taskSnapshot: snapshotOf(DEFAULT_DAILY_TASKS),
        updatedAt: new Date().toISOString(),
      },
    };
    setDailyHistory(nextHistory);
    persistDaily(DEFAULT_DAILY_TASKS, nextHistory);
  }

  const plannedMinTotal = useMemo(
    () => dailyTasks.reduce((sum, t) => sum + (t.durationMin || 0), 0),
    [dailyTasks],
  );

  if (loading) {
    return (
      <main className="page" style={{ maxWidth: 960, display: 'grid', placeItems: 'center', minHeight: 360 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: 'var(--mut)', fontSize: 14 }}>
          <Loader2 size={18} className="spin" /> Loading your daily routine...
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
            এই ব্যক্তিগত Daily Routine (To-Do, Study Clock, History ও Weekly Report) শুধু অনুমোদিত ইউজারদের জন্য। অ্যাক্সেস পেতে Admin প্যানেল থেকে রুটিন চালু করে দিন।
          </p>
          <Link href="/dashboard" className="btn btn-primary btn-pill" style={{ marginTop: 6 }}>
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
        maxWidth: 960,
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
        paddingBottom: 48,
      }}
    >
      {/* Clean Page Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 className="app-title" style={{ margin: 0 }}>Daily Routine</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--mut)' }}>
            ডেইলি টু-ডু, স্টাডি ক্লক, হিস্ট্রি ও সাপ্তাহিক রিপোর্ট
          </p>
        </div>
        {saving && (
          <span style={{ fontSize: 12, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Loader2 size={12} className="spin" /> Saving...
          </span>
        )}
      </div>

      {/* Embedded Live Study Clock with Custom Target Hours */}
      <EmbeddedStudyClock
        userId={userId}
        plannedMinTotal={plannedMinTotal}
        onGoalChange={setGoalHours}
        onDailyMapUpdate={setStudyMap}
      />

      {/* Apple Segmented Control: 3 Clean Tabs */}
      <div className="seg" style={{ marginBottom: 18, width: '100%', maxWidth: 480 }}>
        <button type="button" className={tab === 'daily' ? 'on' : ''} onClick={() => setTab('daily')} style={{ flex: 1, whiteSpace: 'nowrap' }}>
          <ListTodo size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          Daily To-Do
        </button>
        <button type="button" className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')} style={{ flex: 1, whiteSpace: 'nowrap' }}>
          <History size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          History
        </button>
        <button type="button" className={tab === 'weekly' ? 'on' : ''} onClick={() => setTab('weekly')} style={{ flex: 1, whiteSpace: 'nowrap' }}>
          <BarChart3 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
          Weekly Report
        </button>
      </div>

      <AnimatePresence mode="wait">
        {tab === 'daily' && (
          <motion.div
            key="tab-daily"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_APPLE }}
          >
            <DailyTodoView
              tasks={dailyTasks}
              history={dailyHistory}
              studyMap={studyMap}
              initialDateKey={dailyDateKey}
              onToggleTask={handleToggleDailyTask}
              onSaveTask={handleSaveTask}
              onDeleteTask={handleDeleteDailyTask}
              onRestoreDefaults={handleRestoreDefaults}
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
            transition={{ duration: 0.2, ease: EASE_APPLE }}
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

        {tab === 'weekly' && (
          <motion.div
            key="tab-weekly"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_APPLE }}
          >
            <WeeklyReportView
              tasks={dailyTasks}
              history={dailyHistory}
              studyMap={studyMap}
              goalHours={goalHours}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
