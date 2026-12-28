'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Sparkles } from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import AiCoachCard, { CoachReport } from '@/components/AiCoachCard';
import NikolasLogo from '@/components/NikolasLogo';

export default function AiCoachPage() {
  const router = useRouter();
  const [userName, setUserName] = useState('Student');
  const [stats, setStats] = useState<any>(null);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [coach, setCoach] = useState<CoachReport | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<'en' | 'bn'>('en');

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/login');
      return;
    }
    setUserName(auth.name || 'Student');

    Promise.all([
      apiFetch<any>(`/coach/dashboard?userId=${auth.id}&lang=en`).catch(() => ({ coach: null, updatedAt: null })),
      apiFetch<any>(`/attempts?userId=${auth.id}`).catch(() => ({ attempts: [], stats: null })),
    ])
      .then(([coachData, attemptData]) => {
        setAttempts(attemptData?.attempts || []);
        setStats(attemptData?.stats || null);
        if (coachData?.coach) {
          setCoach(coachData.coach);
          setUpdatedAt(coachData.updatedAt || null);
        } else {
          handleGenerate('en');
        }
      })
      .finally(() => setLoading(false));
  }, [router]);

  async function handleGenerate(targetLang?: 'en' | 'bn') {
    const auth = getAuthUser();
    if (!auth || generating) return;
    const activeLang = targetLang || lang;
    setGenerating(true);
    setError(null);
    try {
      const res = await apiFetch<{ coach: CoachReport; updatedAt: string }>('/coach/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: auth.id, lang: activeLang }),
      });
      if (res?.coach) {
        setCoach(res.coach);
        setUpdatedAt(res.updatedAt || new Date().toISOString());
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to generate AI Coach roadmap.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleChangeLang(nextLang: 'en' | 'bn') {
    if (nextLang === lang || generating || translating) return;
    setLang(nextLang);
    const auth = getAuthUser();
    if (!auth) return;
    setTranslating(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/coach/dashboard?userId=${auth.id}&lang=${nextLang}`);
      if (res?.coach) {
        setCoach(res.coach);
        setUpdatedAt(res.updatedAt || null);
        return;
      }
      await handleGenerate(nextLang);
    } catch (err: any) {
      setError(err?.message || 'Unable to translate plan.');
    } finally {
      setTranslating(false);
    }
  }

  return (
    <main className="page" style={{ maxWidth: 940 }}>
      {/* Apple-style Hero Header */}
      <div className="page-head" style={{ marginBottom: 18 }}>
        <div>
          <h1 className="app-title">AI Band Coach</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--mut)' }}>
            Personalized mistake diagnosis, study routine &amp; roadmap for {userName}
          </p>
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 999,
            background: 'var(--soft)',
            border: '1px solid var(--soft-bd)',
            color: 'var(--a)',
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          <Sparkles size={13} />
          <span>Live DB Analysis</span>
        </div>
      </div>

      {/* Apple Inset Stats Row */}
      <div className="stats-4" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <small>Completed Mocks</small>
          <strong className="tnum">{loading ? '—' : stats?.completedAttempts ?? attempts.length}</strong>
        </div>
        <div className="stat-card">
          <small>Listening Avg</small>
          <strong className="tnum">{stats?.moduleAvg?.LISTENING ?? '—'}</strong>
        </div>
        <div className="stat-card">
          <small>Reading Avg</small>
          <strong className="tnum">{stats?.moduleAvg?.READING ?? '—'}</strong>
        </div>
        <div className="stat-card">
          <small>Writing / Speaking</small>
          <strong className="tnum">
            {stats?.moduleAvg?.WRITING ?? '—'} / {stats?.moduleAvg?.SPEAKING ?? '—'}
          </strong>
        </div>
      </div>

      {/* Main Apple-style AI Coach Report */}
      <div style={{ marginBottom: 22 }}>
        <AiCoachCard
          title={lang === 'bn' ? 'সামগ্রিক ব্যান্ড ডায়াগনসিস ও স্টাডি প্ল্যান' : 'Overall Band Diagnosis & Study Plan'}
          subtitle={
            lang === 'bn'
              ? 'আপনার সব মকের স্কোর, ভুল উত্তর ও দৈনিক ভোকাবুলারি/প্যারাফ্রেজ অগ্রগতির ভিত্তিতে তৈরি'
              : 'Analyzes your scores, wrong answers, and daily Vocabulary/Paraphrase habits'
          }
          coach={coach}
          loading={generating}
          error={error}
          updatedAt={updatedAt}
          onGenerate={() => handleGenerate(lang)}
          lang={lang}
          onChangeLang={handleChangeLang}
          translating={translating}
        />
      </div>

      {/* Apple Inset Grouped Actions: Professor Nikolas + Recent Mock Feedback */}
      <div className="section-lbl">Mentor &amp; Recent Mock Reviews</div>
      <div className="ios-group">
        <Link href="/nikolas" className="ios-row ios-row-btn">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <NikolasLogo size={36} rounded={10} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--fg)' }}>
                Ask Nikolas
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                Chat in English or বাংলা about any mistake, grammar rule, or study plan
              </div>
            </div>
          </div>
          <ChevronRight size={16} style={{ color: 'var(--mut)', flexShrink: 0 }} />
        </Link>

        {attempts.slice(0, 4).map((a) => (
          <Link key={a.id} href={`/attempts/${a.id}?from=${encodeURIComponent('/coach')}`} className="ios-row ios-row-btn">
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 500,
                  fontSize: 14.5,
                  color: 'var(--fg)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {a.mockTest?.title || `Test #${a.mockTestId}`}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                {a.module[0] + a.module.slice(1).toLowerCase()} · View post-mock AI diagnosis
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              {a.bandScore != null && (
                <span className="badge tnum" style={{ fontWeight: 600 }}>
                  Band {a.bandScore}
                </span>
              )}
              <ChevronRight size={16} style={{ color: 'var(--mut)' }} />
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
