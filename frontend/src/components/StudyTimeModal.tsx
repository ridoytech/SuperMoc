'use client';

import { useEffect, useState } from 'react';

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fmtDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m ${String(sec).padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`;
  return `${sec}s`;
}

export function fmtShortHM(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = s / 3600;
  if (h >= 1) return `${h.toFixed(1).replace(/\.0$/, '')}h`;
  const m = Math.round(s / 60);
  return `${m}m`;
}

export function storageKey(userId: number) {
  return `supermoc_study_time_v1_${userId}`;
}

export function goalKey(userId: number) {
  return `supermoc_study_goal_h_${userId}`;
}

function pausedKey(userId: number) {
  return `supermoc_study_paused_${userId}`;
}

function lastTickKey(userId: number) {
  return `supermoc_study_last_tick_${userId}`;
}

function runningDayKey(userId: number) {
  return `supermoc_study_running_day_${userId}`;
}

function unloadedAtKey(userId: number) {
  return `supermoc_study_unloaded_at_${userId}`;
}

export function readDailyMap(userId: number): Record<string, number> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeDailyMap(userId: number, map: Record<string, number>) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(map));
  } catch {}
}

/**
 * Heartbeat-safe elapsed timer:
 * - Only credits gaps <= 90s (so closing the tab, turning off PC, or sleeping NEVER adds fake hours).
 * - Automatically pauses on tab close (`pagehide` / `beforeunload`).
 * - Still works accurately when switching to another open tab (e.g. YouTube/PDF).
 */
function tickElapsed(userId: number, isMountCheck = false): { todaySec: number; paused: boolean } {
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

  let lastMs = 0;
  let storedDay = '';
  let unloadedAt = 0;
  try {
    lastMs = Number(localStorage.getItem(lastTickKey(userId)) || 0);
    storedDay = localStorage.getItem(runningDayKey(userId)) || '';
    unloadedAt = Number(localStorage.getItem(unloadedAtKey(userId)) || 0);
    if (isMountCheck && unloadedAt > 0) {
      localStorage.removeItem(unloadedAtKey(userId));
    }
  } catch {}

  const gapMs = lastMs > 0 ? nowMs - lastMs : 0;

  // Distinguish quick page refresh (<= 15s or reload nav) vs actual tab close / PC shutdown (> 15s)
  const isReloadNav =
    isMountCheck &&
    typeof performance !== 'undefined' &&
    (performance.getEntriesByType?.('navigation')?.[0] as any)?.type === 'reload';
  const wasClosedLong =
    isMountCheck && unloadedAt > 0 && !isReloadNav && nowMs - unloadedAt > 15_000;

  // If the tab was closed / PC slept / turned off for more than 90 seconds (or unloaded > 15s), auto-pause WITHOUT adding dead hours!
  if (isMountCheck && ((lastMs > 0 && gapMs > 90_000) || wasClosedLong)) {
    try {
      localStorage.setItem(pausedKey(userId), '1');
      localStorage.removeItem(lastTickKey(userId));
      localStorage.removeItem(runningDayKey(userId));
    } catch {}
    return { todaySec: Number(map[todayK] || 0), paused: true };
  }

  if (!lastMs || lastMs > nowMs || gapMs > 90_000) {
    // Either brand-new start or slept >90s mid-session: auto-pause if mid-session gap >90s
    if (lastMs > 0 && gapMs > 90_000) {
      try {
        localStorage.setItem(pausedKey(userId), '1');
        localStorage.removeItem(lastTickKey(userId));
        localStorage.removeItem(runningDayKey(userId));
      } catch {}
      return { todaySec: Number(map[todayK] || 0), paused: true };
    }
    try {
      localStorage.setItem(lastTickKey(userId), String(nowMs));
      localStorage.setItem(runningDayKey(userId), todayK);
    } catch {}
    return { todaySec: Number(map[todayK] || 0), paused: false };
  }

  const deltaSec = Math.floor(gapMs / 1000);
  if (deltaSec >= 1) {
    const targetDay = storedDay || todayK;
    if (targetDay === todayK) {
      map[todayK] = Number(map[todayK] || 0) + deltaSec;
    } else {
      const midnight = new Date(nowMs);
      midnight.setHours(0, 0, 0, 0);
      const secToday = Math.max(0, Math.floor((nowMs - midnight.getTime()) / 1000));
      const secPrev = Math.max(0, deltaSec - secToday);
      map[targetDay] = Number(map[targetDay] || 0) + secPrev;
      map[todayK] = Number(map[todayK] || 0) + secToday;
    }
    writeDailyMap(userId, map);
    try {
      localStorage.setItem(lastTickKey(userId), String(lastMs + deltaSec * 1000));
      localStorage.setItem(runningDayKey(userId), todayK);
    } catch {}
  }

  return { todaySec: Number(map[todayK] || 0), paused: false };
}

function forcePauseOnExit(userId: number) {
  try {
    if (localStorage.getItem(pausedKey(userId)) === '1') return;
    tickElapsed(userId, false);
    localStorage.setItem(unloadedAtKey(userId), String(Date.now()));
  } catch {}
}

export function useStudyTimeTracker(userId: number | null) {
  const [todaySec, setTodaySec] = useState(0);
  const [paused, setPaused] = useState(true);

  useEffect(() => {
    if (!userId) return;
    const initial = tickElapsed(userId, true);
    setTodaySec(initial.todaySec);
    setPaused(initial.paused);

    const onTick = () => {
      const next = tickElapsed(userId, false);
      setTodaySec(next.todaySec);
      setPaused(next.paused);
    };

    const interval = setInterval(onTick, 1000);
    const onExit = () => forcePauseOnExit(userId);
    const onStorage = () => {
      const map = readDailyMap(userId);
      setTodaySec(Number(map[dateKey(new Date())] || 0));
      try {
        setPaused(localStorage.getItem(pausedKey(userId)) === '1');
      } catch {}
    };

    window.addEventListener('beforeunload', onExit);
    window.addEventListener('pagehide', onExit);
    window.addEventListener('storage', onStorage);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', onExit);
      window.removeEventListener('pagehide', onExit);
      window.removeEventListener('storage', onStorage);
    };
  }, [userId]);

  const togglePause = () => {
    if (!userId) return;
    let isCurrentlyPaused = true;
    try {
      isCurrentlyPaused = localStorage.getItem(pausedKey(userId)) === '1';
    } catch {}
    const nextPaused = !isCurrentlyPaused;
    try {
      if (nextPaused) {
        tickElapsed(userId, false);
        localStorage.setItem(pausedKey(userId), '1');
        localStorage.removeItem(lastTickKey(userId));
        localStorage.removeItem(runningDayKey(userId));
      } else {
        const now = Date.now();
        localStorage.setItem(pausedKey(userId), '0');
        localStorage.setItem(lastTickKey(userId), String(now));
        localStorage.setItem(runningDayKey(userId), dateKey(new Date(now)));
      }
    } catch {}
    const map = readDailyMap(userId);
    setTodaySec(Number(map[dateKey(new Date())] || 0));
    setPaused(nextPaused);
  };

  const resetToday = () => {
    if (!userId) return;
    const map = readDailyMap(userId);
    const todayK = dateKey(new Date());
    map[todayK] = 0;
    writeDailyMap(userId, map);
    try {
      localStorage.setItem(pausedKey(userId), '1');
      localStorage.removeItem(lastTickKey(userId));
      localStorage.removeItem(runningDayKey(userId));
    } catch {}
    setTodaySec(0);
    setPaused(true);
  };

  return { todaySec, paused, togglePause, resetToday };
}
