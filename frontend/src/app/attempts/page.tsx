'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, ChevronLeft, ChevronRight, Headphones, Mic, PenLine } from 'lucide-react';
import { apiFetch, fmtTime, getAuthUser, ModuleKey } from '@/lib/api';

const MODULE_ICONS: Record<ModuleKey, any> = {
  LISTENING: Headphones,
  READING: BookOpen,
  WRITING: PenLine,
  SPEAKING: Mic,
};

export default function AttemptsListPage() {
  const router = useRouter();
  const [attempts, setAttempts] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/login');
      return;
    }
    apiFetch<any>(`/attempts?userId=${auth.id}`)
      .then((res) => {
        setAttempts(res?.attempts || []);
        setStats(res?.stats || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [router]);

  function formatScore(a: any) {
    if (a.bandScore != null) return `Band ${Number(a.bandScore).toFixed(1)}`;
    if (a.rawScore != null && a.totalQuestions) return `${a.rawScore} / ${a.totalQuestions}`;
    return 'Saved';
  }

  return (
    <main className="page">
      <div style={{ marginBottom: 12 }}>
        <Link
          href="/dashboard"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            color: 'var(--a)',
            fontSize: 15,
            fontWeight: 500,
          }}
        >
          <ChevronLeft size={20} strokeWidth={2} />
          <span>Modules</span>
        </Link>
      </div>

      <h1 className="app-title" style={{ marginBottom: 16 }}>
        History
      </h1>

      <div className="stats-4">
        <div className="stat-card">
          <small>Listening Avg</small>
          <strong className="tnum">{stats?.avgListeningBand != null ? stats.avgListeningBand : '—'}</strong>
        </div>
        <div className="stat-card">
          <small>Reading Avg</small>
          <strong className="tnum">{stats?.avgReadingBand != null ? stats.avgReadingBand : '—'}</strong>
        </div>
        <div className="stat-card">
          <small>Writing Avg</small>
          <strong className="tnum">{stats?.avgWritingBand != null ? stats.avgWritingBand : '—'}</strong>
        </div>
        <div className="stat-card">
          <small>Speaking Avg</small>
          <strong className="tnum">{stats?.avgSpeakingBand != null ? stats.avgSpeakingBand : '—'}</strong>
        </div>
      </div>

      <div className="section-lbl">Completed Attempts</div>
      <div className="ios-group">
        {loading ? (
          <div className="ios-row" style={{ color: 'var(--mut)', fontSize: 14 }}>
            Loading attempt history...
          </div>
        ) : attempts.length === 0 ? (
          <div className="ios-row" style={{ color: 'var(--mut)', fontSize: 14 }}>
            No attempts recorded yet.
          </div>
        ) : (
          attempts.map((a) => {
            const Icon = MODULE_ICONS[a.module as ModuleKey] || Headphones;
            return (
              <Link key={a.id} href={`/attempts/${a.id}?from=${encodeURIComponent('/attempts')}`} className="ios-row ios-row-btn">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div className="squircle-icon" style={{ width: 34, height: 34, borderRadius: 9, flex: 'none' }}>
                    <Icon size={16} strokeWidth={1.9} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {a.mockTest?.title || `Test #${a.mockTestId}`}
                    </div>
                    <div className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                      {a.module[0] + a.module.slice(1).toLowerCase()} · {fmtTime(a.timeSpentSec)} ·{' '}
                      {a.completedAt ? new Date(a.completedAt).toLocaleDateString() : '—'}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                  <span className="tnum" style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--ad)' }}>
                    {formatScore(a)}
                  </span>
                  <ChevronRight size={16} style={{ color: '#c7c7cc' }} />
                </div>
              </Link>
            );
          })
        )}
      </div>
    </main>
  );
}
