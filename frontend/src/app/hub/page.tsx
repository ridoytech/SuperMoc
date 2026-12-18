'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { AudioLines, BookA, BookOpen, CheckCircle2, ChevronRight, Clock, Headphones, LockOpen, Mic, PenLine, Repeat, Send } from 'lucide-react';
import { apiFetch, getAuthUser, MODULE_CATALOG, ModuleKey } from '@/lib/api';
import { PracticeGrowthChart, PracticeSeriesPoint } from '@/components/PracticeGrowthChart';
import { AnimatedNumber, EASE_APPLE, SPRING_SNAPPY, StaggerGroup, StaggerItem } from '@/components/MotionPrimitives';
import TenMinLogo, { TEN_MIN_RED, TEN_MIN_RED_BORDER, TEN_MIN_RED_SOFT } from '@/components/TenMinLogo';
import { useToast } from '@/components/UiFeedback';
import AiCoachCard, { CoachReport } from '@/components/AiCoachCard';

const MODULE_ICONS: Record<ModuleKey, any> = {
  LISTENING: Headphones,
  READING: BookOpen,
  WRITING: PenLine,
  SPEAKING: Mic,
};

export default function ModuleHubPage() {
  const router = useRouter();
  const toast = useToast();
  const [tests, setTests] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [practiceOverview, setPracticeOverview] = useState<{
    vocab: { totalItems: number; completed: number; todayCleared: number; dailyTarget: number };
    paraphrase: { totalItems: number; completed: number; todayCleared: number; dailyTarget: number };
    series7d: PracticeSeriesPoint[];
  } | null>(null);
  const [tenMinStatus, setTenMinStatus] = useState<'NONE' | 'OFFERED' | 'REQUESTED' | 'APPROVED' | 'REJECTED'>('NONE');
  const [tenMinLectures, setTenMinLectures] = useState<any[]>([]);
  const [tenMinBusy, setTenMinBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('');
  const [dashboardCoach, setDashboardCoach] = useState<CoachReport | null>(null);
  const [coachUpdatedAt, setCoachUpdatedAt] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/');
      return;
    }
    setUserName(auth.name);

    Promise.all([
      apiFetch<any[]>('/tests'),
      apiFetch<any>(`/attempts?userId=${auth.id}`),
      apiFetch<any>(`/practice/overview?userId=${auth.id}`),
      apiFetch<any>(`/ten-min/status?userId=${auth.id}`).catch(() => ({ status: 'NONE' })),
      apiFetch<any>(`/coach/dashboard?userId=${auth.id}`).catch(() => ({ coach: null, updatedAt: null })),
    ])
      .then(async ([testRows, attemptData, pracData, tmStatus, coachData]) => {
        const publicTests = (testRows || []).filter(
          (t) => t.isPublic !== false && !String(t.book?.slug || '').startsWith('10ms-'),
        );
        setTests(publicTests);
        setAttempts(attemptData?.attempts || []);
        setStats(attemptData?.stats || null);
        setPracticeOverview(pracData || null);
        if (coachData?.coach) {
          setDashboardCoach(coachData.coach);
          setCoachUpdatedAt(coachData.updatedAt || null);
        }
        const st = tmStatus?.status || 'NONE';
        setTenMinStatus(st);
        if (st === 'APPROVED') {
          try {
            const mods = await apiFetch<any>(`/ten-min/modules?userId=${auth.id}`);
            setTenMinLectures(mods?.lectures || []);
          } catch {}
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [router]);

  async function handleRequestTenMin() {
    const auth = getAuthUser();
    if (!auth || tenMinBusy) return;
    setTenMinBusy(true);
    try {
      const res = await apiFetch<any>('/ten-min/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: auth.id }),
      });
      setTenMinStatus(res?.status || 'REQUESTED');
      toast.success('10 Minute School content request sent to Admin!');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to send request.');
    } finally {
      setTenMinBusy(false);
    }
  }

  async function handleGenerateDashboardCoach() {
    const auth = getAuthUser();
    if (!auth || coachLoading) return;
    setCoachLoading(true);
    setCoachError(null);
    try {
      const res = await apiFetch<{ coach: CoachReport; updatedAt: string }>('/coach/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: auth.id }),
      });
      if (res?.coach) {
        setDashboardCoach(res.coach);
        setCoachUpdatedAt(res.updatedAt || new Date().toISOString());
      }
    } catch (err: any) {
      setCoachError(err?.message || 'Unable to generate AI Coach roadmap.');
    } finally {
      setCoachLoading(false);
    }
  }

  function formatAttemptResult(a: any) {
    if (a.bandScore != null) return `Band ${Number(a.bandScore).toFixed(1)}`;
    if (a.rawScore != null && a.totalQuestions) return `${a.rawScore} / ${a.totalQuestions}`;
    return 'Saved';
  }

  return (
    <main className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="app-title">Modules</h1>
          <p style={{ margin: '3px 0 0', fontSize: 14, color: 'var(--mut)' }}>
            {userName ? `Ready to practice, ${userName.split(' ')[0]}` : 'Select an IELTS section'}
          </p>
        </div>
        <span className="tnum" style={{ fontSize: 13, color: 'var(--mut)' }}>
          {tests.length} {tests.length === 1 ? 'paper' : 'papers'} in studio
        </span>
      </div>

      {/* Compact Overview Summary Strip */}
      <StaggerGroup className="stats-4" style={{ marginBottom: 22 }} stagger={0.05}>
        <StaggerItem className="stat-card">
          <small>Papers Ready</small>
          <strong className="tnum">
            {loading ? '—' : <AnimatedNumber value={tests.length} />}
          </strong>
        </StaggerItem>
        <StaggerItem className="stat-card">
          <small>Completed Mocks</small>
          <strong className="tnum">
            {loading ? '—' : <AnimatedNumber value={stats?.totalAttempts ?? attempts.length} />}
          </strong>
        </StaggerItem>
        <StaggerItem className="stat-card">
          <small>Listening Avg</small>
          <strong className="tnum">
            {stats?.avgListeningBand != null ? (
              <AnimatedNumber value={Number(stats.avgListeningBand)} decimals={1} />
            ) : (
              '—'
            )}
          </strong>
        </StaggerItem>
        <StaggerItem className="stat-card">
          <small>Reading Avg</small>
          <strong className="tnum">
            {stats?.avgReadingBand != null ? (
              <AnimatedNumber value={Number(stats.avgReadingBand)} decimals={1} />
            ) : (
              '—'
            )}
          </strong>
        </StaggerItem>
      </StaggerGroup>

      {/* Private 10 Minute School Exclusive Content Card (only shown when offered/requested/approved) */}
      {(tenMinStatus === 'OFFERED' || tenMinStatus === 'REQUESTED' || tenMinStatus === 'APPROVED') && (
        <motion.section
          style={{ marginBottom: 24 }}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: EASE_APPLE }}
        >
          <div
            className="card"
            style={{
              padding: '18px 20px',
              borderRadius: 20,
              border: '1px solid var(--line)',
              background: 'radial-gradient(circle at 0% 0%, rgba(236, 33, 40, 0.14), transparent 55%), var(--surface)',
              color: 'var(--fg)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                <div
                  style={{
                    background: '#ffffff',
                    padding: '8px 11px',
                    borderRadius: 12,
                    border: '1px solid rgba(236, 33, 40, 0.22)',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.08)',
                    flex: 'none',
                  }}
                >
                  <TenMinLogo height={24} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: 17.5, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--fg)' }}>
                      10 Minute School IELTS Modules
                    </h2>
                    <span
                      className="badge"
                      style={{
                        background: TEN_MIN_RED_SOFT,
                        color: TEN_MIN_RED,
                        borderColor: TEN_MIN_RED_BORDER,
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      Private Batch
                    </span>
                  </div>
                  <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--mut)', lineHeight: 1.45 }}>
                    {tenMinStatus === 'OFFERED'
                      ? 'Admin unlocked an invitation for you. Request access to unlock Lecture 2 & Lecture 3 Listening practices.'
                      : tenMinStatus === 'REQUESTED'
                        ? 'Your request has been sent to Admin. Once approved, all modules will unlock automatically.'
                        : 'Unlocked module by module: Lecture 2 (Form Completion & Extra Practice) + Lecture 3 (Table Completion).'}
                  </p>
                </div>
              </div>

              <div style={{ flex: 'none' }}>
                {tenMinStatus === 'OFFERED' && (
                  <button
                    type="button"
                    disabled={tenMinBusy}
                    onClick={handleRequestTenMin}
                    className="btn btn-pill"
                    style={{
                      background: TEN_MIN_RED,
                      color: '#ffffff',
                      fontWeight: 600,
                      fontSize: 14,
                      padding: '10px 18px',
                      boxShadow: '0 4px 14px rgba(236, 33, 40, 0.28)',
                    }}
                  >
                    <Send size={14} />
                    <span>{tenMinBusy ? 'Requesting...' : 'Request 10 Min Contents'}</span>
                  </button>
                )}
                {tenMinStatus === 'REQUESTED' && (
                  <span
                    className="badge"
                    style={{
                      background: TEN_MIN_RED_SOFT,
                      color: TEN_MIN_RED,
                      borderColor: TEN_MIN_RED_BORDER,
                      padding: '8px 14px',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    <Clock size={14} />
                    <span>Waiting Admin Approval</span>
                  </span>
                )}
                {tenMinStatus === 'APPROVED' && (
                  <Link
                    href="/ten-minute"
                    className="btn btn-pill"
                    style={{
                      background: TEN_MIN_RED,
                      color: '#ffffff',
                      fontWeight: 600,
                      padding: '10px 18px',
                      boxShadow: '0 4px 14px rgba(236, 33, 40, 0.28)',
                    }}
                  >
                    <LockOpen size={15} />
                    <span>Open Modules</span>
                    <ChevronRight size={15} />
                  </Link>
                )}
              </div>
            </div>

            {tenMinStatus === 'APPROVED' && tenMinLectures.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 12,
                  marginTop: 16,
                  paddingTop: 14,
                  borderTop: '1px solid var(--line)',
                }}
              >
                {tenMinLectures.map((lec) => {
                  const totalItems = (lec.categories || []).reduce((s: number, c: any) => s + (c.tests?.length || 0), 0);
                  return (
                    <Link
                      key={lec.id}
                      href={`/ten-minute?lecture=${lec.id}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '12px 14px',
                        borderRadius: 14,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--line)',
                        color: 'var(--fg)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                          <CheckCircle2 size={14} color={TEN_MIN_RED} />
                          <strong style={{ fontSize: 14.5, color: 'var(--fg)' }}>{lec.title}</strong>
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                          {(lec.categories || []).map((c: any) => `${c.label} (${c.tests?.length || 0})`).join(' · ')}
                        </div>
                      </div>
                      <span
                        className="badge tnum"
                        style={{
                          background: TEN_MIN_RED_SOFT,
                          color: TEN_MIN_RED,
                          borderColor: TEN_MIN_RED_BORDER,
                          fontWeight: 600,
                          flex: 'none',
                        }}
                      >
                        {totalItems} sets →
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </motion.section>
      )}

      {/* 2x2 Apple Fitness/Shortcuts Style Module Tiles */}
      <StaggerGroup
        className="module-grid hub-tiles"
        style={{ marginBottom: 26 }}
        delayChildren={0.03}
        stagger={0.03}
      >
        {MODULE_CATALOG.map((mod) => {
          const Icon = MODULE_ICONS[mod.key];
          const count = tests.filter((t) => t.module === mod.key).length;
          const avgMap: Record<ModuleKey, number | null | undefined> = {
            LISTENING: stats?.avgListeningBand,
            READING: stats?.avgReadingBand,
            WRITING: stats?.avgWritingBand,
            SPEAKING: stats?.avgSpeakingBand,
          };
          const avgBand = avgMap[mod.key];

          return (
            <StaggerItem key={mod.key}>
              <motion.div
                whileHover={{ y: -2 }}
                whileTap={{ y: 0 }}
                transition={{ duration: 0.16, ease: EASE_APPLE }}
                style={{ height: '100%' }}
              >
                <Link href={`/modules/${mod.slug}`} className="module-tile" style={{ height: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div className="squircle-icon filled">
                      <Icon size={19} strokeWidth={2} />
                    </div>
                    <span className="badge neutral tnum">
                      {loading ? '—' : `${count} ${count === 1 ? 'paper' : 'papers'}`}
                    </span>
                  </div>

                  <div style={{ marginTop: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600, letterSpacing: '-0.02em' }}>
                        {mod.label}
                      </h2>
                      <ChevronRight size={17} style={{ color: 'var(--mut)' }} />
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--mut)', marginTop: 2 }}>
                      {mod.durationLabel}
                      {avgBand != null ? ` · Avg ${avgBand}` : ''}
                    </div>
                  </div>
                </Link>
              </motion.div>
            </StaggerItem>
          );
        })}
      </StaggerGroup>

      {/* Vocabulary & Paraphrase Daily Growth Overview */}
      <motion.section
        style={{ marginBottom: 26, display: 'grid', gap: 14 }}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: 0.06, ease: EASE_APPLE }}
      >
        <div className="section-lbl" style={{ marginBottom: 0 }}>Vocabulary &amp; Paraphrase Growth</div>
        <div className="grid-2 split-wide" style={{ alignItems: 'stretch' }}>
          <PracticeGrowthChart
            series={practiceOverview?.series7d || []}
            mode="all"
            title="Daily Cleared Growth"
            subtitle="Vocabulary & Paraphrase completions over the last 7 days"
          />
          <div style={{ display: 'grid', gap: 12 }}>
            <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16, ease: EASE_APPLE }}>
              <Link href="/vocabulary" className="module-tile" style={{ padding: 18, minHeight: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div className="squircle-icon filled" style={{ width: 38, height: 38, flex: 'none' }}>
                      <BookA size={18} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 16 }}>Vocabulary Lab</div>
                      <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                        Today: {practiceOverview?.vocab.todayCleared ?? 0} / {practiceOverview?.vocab.dailyTarget ?? 10}
                      </div>
                    </div>
                  </div>
                  <span className="badge ok tnum">
                    {practiceOverview?.vocab.completed ?? 0} / {practiceOverview?.vocab.totalItems ?? 0} cleared
                  </span>
                </div>
              </Link>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16, ease: EASE_APPLE }}>
              <Link href="/paraphrase" className="module-tile" style={{ padding: 18, minHeight: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div className="squircle-icon" style={{ width: 38, height: 38, flex: 'none', background: 'rgba(36,138,61,0.12)', color: 'var(--ok)' }}>
                      <Repeat size={18} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 16 }}>Paraphrase Lab</div>
                      <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                        Today: {practiceOverview?.paraphrase.todayCleared ?? 0} / {practiceOverview?.paraphrase.dailyTarget ?? 10}
                      </div>
                    </div>
                  </div>
                  <span className="badge ok tnum">
                    {practiceOverview?.paraphrase.completed ?? 0} / {practiceOverview?.paraphrase.totalItems ?? 0} cleared
                  </span>
                </div>
              </Link>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.16, ease: EASE_APPLE }}>
              <Link
                href="/voice"
                className="module-tile"
                style={{
                  padding: 18,
                  minHeight: 0,
                  background: 'linear-gradient(135deg, rgba(255, 107, 0, 0.08) 0%, var(--surface) 70%)',
                  borderColor: 'var(--soft-bd)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div className="squircle-icon filled" style={{ width: 38, height: 38, flex: 'none' }}>
                      <AudioLines size={18} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 16 }}>Live Voice Tutor</div>
                      <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                        Real-time AI speaking with instant interrupt
                      </div>
                    </div>
                  </div>
                  <span className="badge">Live Call →</span>
                </div>
              </Link>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* AI Band Coach & Professor Nikolas */}
      <motion.section
        style={{ marginBottom: 26, display: 'grid', gap: 14 }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.12, ease: EASE_APPLE }}
      >
        <Link
          href="/nikolas"
          className="module-tile"
          style={{
            padding: '16px 18px',
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            background: 'var(--surface)',
            borderColor: 'var(--soft-bd)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <img
              src="/nikolas-avatar.jpg?v=2"
              alt="Professor Nikolas"
              width={48}
              height={48}
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                objectFit: 'cover',
                border: '1px solid var(--soft-bd)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15.5, color: 'var(--fg)' }}>Professor Nikolas</strong>
                <span className="badge" style={{ fontSize: 11 }}>English PhD · IELTS Mentor</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--mut)', marginTop: 2 }}>
                Connected to your live scores &amp; mistakes — ask for diagnosis, grammar fixes, or daily guidance.
              </div>
            </div>
          </div>
          <span className="btn btn-primary btn-sm btn-pill">
            Chat with Nikolas <ChevronRight size={14} />
          </span>
        </Link>

        <AiCoachCard
          title="Overall AI Band Coach & Study Roadmap"
          subtitle="Tracks your dashboard scores, recent mistakes, and daily vocab/paraphrase progress"
          coach={dashboardCoach}
          loading={coachLoading}
          error={coachError}
          updatedAt={coachUpdatedAt}
          onGenerate={() => handleGenerateDashboardCoach()}
          compact
        />
      </motion.section>

      {/* iOS Inset Grouped Recent Activity */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.16, ease: EASE_APPLE }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <div className="section-lbl">Recent Activity</div>
          {attempts.length > 0 && (
            <Link href="/attempts" style={{ fontSize: 13, fontWeight: 500, color: 'var(--a)', paddingBottom: 6 }}>
              See All
            </Link>
          )}
        </div>

        <div className="ios-group">
          {loading ? (
            <div className="ios-row" style={{ color: 'var(--mut)', fontSize: 14 }}>
              Loading history...
            </div>
          ) : attempts.length === 0 ? (
            <div className="ios-row" style={{ color: 'var(--mut)', fontSize: 14 }}>
              No completed attempts yet. Tap any module above to begin.
            </div>
          ) : (
            attempts.slice(0, 6).map((a) => {
              const ModIcon = MODULE_ICONS[a.module as ModuleKey] || Headphones;
              return (
                <Link key={a.id} href={`/attempts/${a.id}`} className="ios-row ios-row-btn">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div className="squircle-icon" style={{ width: 34, height: 34, borderRadius: 9, flex: 'none' }}>
                      <ModIcon size={16} strokeWidth={1.9} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 500, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {a.mockTest?.title || `Test #${a.mockTestId}`}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                        {a.module[0] + a.module.slice(1).toLowerCase()} ·{' '}
                        {a.completedAt ? new Date(a.completedAt).toLocaleDateString() : '—'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                    <span className="tnum" style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--ad)' }}>
                      {formatAttemptResult(a)}
                    </span>
                    <ChevronRight size={16} style={{ color: '#c7c7cc' }} />
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </motion.section>
    </main>
  );
}
