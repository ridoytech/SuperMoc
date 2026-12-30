'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  Lightbulb,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { apiFetch, fmtTime, getStudioPreferences } from '@/lib/api';
import type { CoachReport } from '@/components/AiCoachCard';
import AiCoachModalCard from '@/components/AiCoachModalCard';

function safeInternalPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s.startsWith('/') || s.startsWith('//')) return null;
  if (s.startsWith('/exam/') || /\/attempts\/\d+\/mistakes/.test(s)) return null;
  return s;
}

function labelForBackPath(href: string, fallbackModule: string): string {
  const path = href.split('?')[0];
  if (path === '/ten-minute') return '10 Minute School';
  if (path === '/attempts') return 'History';
  if (path === '/coach') return 'AI Coach';
  if (path === '/dashboard' || path === '/hub') return 'Dashboard';
  if (path === '/routine') return 'Routine';
  if (path === '/books') return 'Books';
  if (path === '/') return 'Home';
  if (path.startsWith('/modules/')) {
    const m = path.slice('/modules/'.length).split('/')[0];
    return m ? m[0].toUpperCase() + m.slice(1) : fallbackModule;
  }
  return 'Back';
}

export default function AttemptResultPage() {
  const { id } = useParams<{ id: string }>();
  const [attempt, setAttempt] = useState<any>(null);
  const [fromPath, setFromPath] = useState<string | null>(null);
  const [filter, setFilter] = useState<'wrong' | 'all' | 'right'>('wrong');
  const [manualKey, setManualKey] = useState('');
  const [busyAi, setBusyAi] = useState(false);
  const [busyRegrade, setBusyRegrade] = useState(false);
  const [togglingQ, setTogglingQ] = useState<number | null>(null);
  const [allowManualOverride, setAllowManualOverride] = useState(false);
  const [err, setErr] = useState('');
  const [coach, setCoach] = useState<CoachReport | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachTranslating, setCoachTranslating] = useState(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [coachLang, setCoachLang] = useState<'en' | 'bn'>('en');

  async function runCoach(force = false, targetId?: string | number, targetLang?: 'en' | 'bn', isTranslate = false) {
    const attemptId = targetId ?? id;
    if (!attemptId) return;
    const activeLang = targetLang || coachLang;
    if (isTranslate) setCoachTranslating(true);
    else setCoachLoading(true);
    setCoachError(null);
    try {
      const res = await apiFetch<{ coach: CoachReport }>(`/attempts/${attemptId}/coach`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force, lang: activeLang }),
      });
      if (res?.coach) setCoach(res.coach);
    } catch (e: any) {
      setCoachError(e?.message || 'Unable to generate AI Coach report.');
    } finally {
      setCoachLoading(false);
      setCoachTranslating(false);
    }
  }

  function handleCoachLangChange(nextLang: 'en' | 'bn') {
    if (nextLang === coachLang || coachLoading || coachTranslating) return;
    setCoachLang(nextLang);
    runCoach(false, id, nextLang, true);
  }

  async function load() {
    try {
      const data = await apiFetch(`/attempts/${id}`);
      setAttempt(data);
      const rawCoach = data?.aiCoachJson;
      if (rawCoach && typeof rawCoach === 'object' && 'en' in rawCoach && rawCoach.en) {
        setCoach(rawCoach.en);
      } else if (rawCoach && !('bn' in rawCoach) && !/[\u0980-\u09FF]/.test(JSON.stringify(rawCoach))) {
        setCoach(rawCoach);
      } else if (data?.id) {
        runCoach(false, data.id, 'en');
      }
      if (Array.isArray(data.gradingJson)) {
        const hasWrong = data.gradingJson.some((r: any) => !r.ok);
        setFilter(hasWrong ? 'wrong' : 'all');
      }
    } catch (e: any) {
      setErr(e?.message || 'Attempt not found');
    }
  }

  useEffect(() => {
    const syncPref = () => setAllowManualOverride(getStudioPreferences().allowManualAnswerOverride);
    syncPref();
    window.addEventListener('storage', syncPref);
    window.addEventListener('focus', syncPref);
    return () => {
      window.removeEventListener('storage', syncPref);
      window.removeEventListener('focus', syncPref);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && id) {
      const storageKey = `ims_attempt_back_${id}`;
      const params = new URLSearchParams(window.location.search);
      const qFrom = safeInternalPath(params.get('from'));
      if (qFrom) {
        sessionStorage.setItem(storageKey, qFrom);
        setFromPath(qFrom);
      } else {
        let refPath: string | null = null;
        if (document.referrer) {
          try {
            const refUrl = new URL(document.referrer);
            if (refUrl.origin === window.location.origin) {
              refPath = safeInternalPath(`${refUrl.pathname}${refUrl.search}`);
            }
          } catch {}
        }
        if (refPath && !refPath.startsWith(`/attempts/${id}`)) {
          sessionStorage.setItem(storageKey, refPath);
          setFromPath(refPath);
        } else {
          const saved = safeInternalPath(sessionStorage.getItem(storageKey));
          if (saved) setFromPath(saved);
        }
      }
    }
    load();
  }, [id]);

  async function handleExplainOrEvaluate() {
    setBusyAi(true);
    setErr('');
    try {
      const updated = await apiFetch(`/attempts/${id}/explain`, { method: 'POST' });
      setAttempt((prev: any) => ({ ...prev, ...updated }));
    } catch (e: any) {
      setErr(e?.message || 'AI evaluation failed');
    } finally {
      setBusyAi(false);
    }
  }

  async function handleToggle(qNum: number) {
    setTogglingQ(qNum);
    try {
      const updated = await apiFetch(`/attempts/${id}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionNumber: qNum }),
      });
      setAttempt((prev: any) => ({ ...prev, ...updated }));
    } finally {
      setTogglingQ(null);
    }
  }

  async function handleRegrade() {
    setErr('');
    setBusyRegrade(true);
    try {
      const updated = await apiFetch(`/attempts/${id}/regrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manualKeyText: manualKey }),
      });
      setAttempt((prev: any) => ({ ...prev, ...updated }));
    } catch (e: any) {
      setErr(e?.message || 'Could not parse key');
    } finally {
      setBusyRegrade(false);
    }
  }

  if (!attempt) {
    return (
      <main className="page">
        <div className="card" style={{ color: 'var(--mut)' }}>{err || 'Loading report...'}</div>
      </main>
    );
  }

  const moduleSlug = String(attempt.module || 'LISTENING').toLowerCase();
  const isTenMinTitle = /^(?:Lecture\s+\d+|MCQ\s+Extra\s+\d+)/i.test(String(attempt.mockTest?.title || ''));
  const defaultBackHref = isTenMinTitle
    ? '/ten-minute'
    : attempt.module === 'SPEAKING'
      ? '/dashboard'
      : `/modules/${moduleSlug}`;
  const backHref = fromPath || defaultBackHref;
  const backLabel = labelForBackPath(backHref, moduleSlug[0].toUpperCase() + moduleSlug.slice(1));

  if (attempt.module === 'SPEAKING') {
    const g = attempt.gradingJson || {};
    const ansObj = attempt.answersJson || {};
    return (
      <main className="page" style={{ maxWidth: 920 }}>
        <div style={{ marginBottom: 12 }}>
          <Link
            href={backHref}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--a)', fontSize: 15, fontWeight: 500 }}
          >
            <ChevronLeft size={20} strokeWidth={2} />
            <span>{backLabel}</span>
          </Link>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="app-title" style={{ fontSize: 28 }}>
              {attempt.mockTest?.title}
            </h1>
            <small className="tnum" style={{ color: 'var(--mut)', fontSize: 13 }}>
              Speaking · Duration {fmtTime(attempt.timeSpentSec)} · {attempt.studentName}
            </small>
          </div>
          <Link href={`/exam/${attempt.mockTestId}?from=${encodeURIComponent(backHref)}`} className="btn btn-ghost btn-sm btn-pill">
            <RotateCcw size={13} strokeWidth={1.8} />
            <span>Practice again</span>
          </Link>
        </div>

        <div className="card" style={{ marginBottom: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ fontSize: 13, color: 'var(--mut)' }}>Estimated Speaking Band</div>
            <div className="tnum" style={{ fontSize: 38, fontWeight: 700, color: 'var(--a)', lineHeight: 1.1, marginTop: 4 }}>
              {attempt.bandScore ?? g.overallBand ?? '—'}
            </div>
          </div>
          <button type="button" className="btn btn-soft" disabled={busyAi} onClick={handleExplainOrEvaluate}>
            <RefreshCw size={14} strokeWidth={1.6} />
            <span>{busyAi ? 'Evaluating...' : 'Run AI Speaking review'}</span>
          </button>
        </div>

        {(g.error || err) && (
          <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)', marginBottom: 16 }}>
            <AlertCircle size={15} strokeWidth={1.6} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {g.error || err}
          </div>
        )}

        {g.criteria && (
          <div className="stats-4">
            {Object.entries(g.criteria).map(([k, v]) => (
              <div key={k} className="stat-card">
                <small>{k}</small>
                <strong className="mono">{String(v)}</strong>
              </div>
            ))}
          </div>
        )}

        {g.feedbackEn && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 500 }}>Examiner assessment</h2>
            <p style={{ margin: 0, color: 'var(--fg-2)', whiteSpace: 'pre-wrap' }}>{g.feedbackEn}</p>
          </div>
        )}

        {Array.isArray(g.upgrades) && g.upgrades.length > 0 && (
          <div className="card" style={{ marginBottom: 16, background: 'var(--ok-bg)', borderColor: 'var(--ok-bd)' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 500 }}>Natural Band 7.5+ phrasing</h3>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {g.upgrades.map((u: string, i: number) => (
                <li key={i}>{u}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="card">
          <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 500 }}>Your submitted transcripts / notes</h3>
          {(['part1', 'part2', 'part3'] as const).map((k, idx) => (
            <div key={k} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--mut)', marginBottom: 4 }}>Part {idx + 1}</div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: 'var(--surface-2)', padding: 12, borderRadius: 10 }}>
                {ansObj[k] || '(No transcript recorded)'}
              </pre>
            </div>
          ))}
        </div>

        <AiCoachModalCard
          coach={coach}
          loading={coachLoading}
          translating={coachTranslating}
          error={coachError}
          lang={coachLang}
          onChangeLang={handleCoachLangChange}
          onRefresh={() => runCoach(true, id, coachLang)}
        />
      </main>
    );
  }

  if (attempt.module === 'WRITING') {
    const g = attempt.gradingJson || {};
    const ansObj = attempt.answersJson || {};
    return (
      <main className="page" style={{ maxWidth: 920 }}>
        <div style={{ marginBottom: 12 }}>
          <Link
            href={backHref}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--a)', fontSize: 15, fontWeight: 500 }}
          >
            <ChevronLeft size={20} strokeWidth={2} />
            <span>{backLabel}</span>
          </Link>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="app-title" style={{ fontSize: 28 }}>
              {attempt.mockTest?.title}
            </h1>
            <small className="tnum" style={{ color: 'var(--mut)', fontSize: 13 }}>
              Writing · Duration {fmtTime(attempt.timeSpentSec)} · {attempt.studentName}
            </small>
          </div>
          <Link href={`/exam/${attempt.mockTestId}?from=${encodeURIComponent(backHref)}`} className="btn btn-ghost btn-sm btn-pill">
            <RotateCcw size={13} strokeWidth={1.8} />
            <span>Write again</span>
          </Link>
        </div>

        <div className="card" style={{ marginBottom: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ fontSize: 13, color: 'var(--mut)' }}>IELTS Writing Overall Band</div>
            <div className="tnum" style={{ fontSize: 38, fontWeight: 700, color: 'var(--a)', lineHeight: 1.1, marginTop: 4 }}>
              {attempt.bandScore ?? g.overallBand ?? '—'}
            </div>
          </div>
          <button type="button" className="btn btn-soft" disabled={busyAi} onClick={handleExplainOrEvaluate}>
            <RefreshCw size={14} strokeWidth={1.6} />
            <span>{busyAi ? 'Evaluating essays...' : 'Re-run AI Evaluation'}</span>
          </button>
        </div>

        {(g.error || err) && (
          <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)', marginBottom: 16 }}>
            <AlertCircle size={15} strokeWidth={1.6} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {g.error || err}
          </div>
        )}

        {[1, 2].map((num) => {
          const tData = num === 1 ? g.task1 : g.task2;
          const essayText = ansObj[num === 1 ? 'task1' : 'task2'] || '';
          const fb = tData?.feedbackEn || tData?.feedbackBn;
          return (
            <div key={num} className="card" style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Task {num} Feedback</h2>
                {tData?.band && <span className="badge ok mono tnum">Band {tData.band}</span>}
              </div>

              {tData?.criteria && (
                <div className="stats-4" style={{ marginBottom: 14 }}>
                  {Object.entries(tData.criteria).map(([k, v]) => (
                    <div key={k} className="stat-card" style={{ padding: 12 }}>
                      <small>{k}</small>
                      <strong className="mono" style={{ fontSize: 20 }}>
                        {String(v)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}

              {fb && (
                <div style={{ padding: 14, borderRadius: 12, background: 'var(--soft)', border: '1px solid var(--soft-bd)', marginBottom: 12 }}>
                  <div style={{ fontWeight: 500, color: 'var(--ad)', marginBottom: 4 }}>Examiner Feedback</div>
                  <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{fb}</p>
                </div>
              )}

              {Array.isArray(tData?.mistakes) && tData.mistakes.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontWeight: 500, marginBottom: 4 }}>Corrections</div>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {tData.mistakes.map((m: string, idx: number) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {tData?.sampleUpgrade && (
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--ok-bg)', border: '1px solid var(--ok-bd)', marginBottom: 12 }}>
                  <div style={{ fontWeight: 500, color: 'var(--ok)', marginBottom: 4 }}>High-Band Sample Paragraph</div>
                  <p style={{ margin: 0 }}>{tData.sampleUpgrade}</p>
                </div>
              )}

              <details>
                <summary style={{ cursor: 'pointer', fontWeight: 500, color: 'var(--mut)' }}>View submitted essay</summary>
                <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: 'var(--surface-2)', padding: 14, borderRadius: 10, marginTop: 10 }}>
                  {essayText || '(Empty)'}
                </pre>
              </details>
            </div>
          );
        })}

        <AiCoachModalCard
          coach={coach}
          loading={coachLoading}
          translating={coachTranslating}
          error={coachError}
          lang={coachLang}
          onChangeLang={handleCoachLangChange}
          onRefresh={() => runCoach(true, id, coachLang)}
        />
      </main>
    );
  }

  // LISTENING / READING RESULTS
  const items: any[] = Array.isArray(attempt.gradingJson) ? attempt.gradingJson : [];
  const wrongItems = items.filter((r) => !r.ok);
  const expObj = attempt.aiExplanationJson?.explanations || {};
  const summaryTips: string[] = attempt.aiExplanationJson?.summary_tips || [];

  const shown = items.filter((r) => {
    if (filter === 'wrong') return !r.ok;
    if (filter === 'right') return r.ok;
    return true;
  });

  return (
    <main className="page" style={{ maxWidth: 920 }}>
      <div style={{ marginBottom: 12 }}>
        <Link
          href={backHref}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--a)', fontSize: 15, fontWeight: 500 }}
        >
          <ChevronLeft size={20} strokeWidth={2} />
          <span>{backLabel}</span>
        </Link>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="app-title" style={{ fontSize: 28 }}>
            {attempt.mockTest?.title}
          </h1>
          <small className="tnum" style={{ color: 'var(--mut)', fontSize: 13 }}>
            Duration {fmtTime(attempt.timeSpentSec)} · {attempt.studentName}
          </small>
        </div>
        <Link href={`/exam/${attempt.mockTestId}?from=${encodeURIComponent(backHref)}`} className="btn btn-ghost btn-sm btn-pill">
          <RotateCcw size={13} strokeWidth={1.8} />
          <span>Retake</span>
        </Link>
      </div>

      {items.length > 0 && (
        <div className="card" style={{ marginBottom: 18, display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              padding: '16px 24px',
              borderRadius: 16,
              background: 'linear-gradient(180deg, #ff7a1a 0%, #e25303 100%)',
              color: '#fff',
              textAlign: 'center',
              minWidth: 142,
            }}
          >
            <div className="tnum" style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1 }}>
              {attempt.rawScore} / {attempt.totalQuestions}
            </div>
            {attempt.bandScore != null && (
              <div className="tnum" style={{ marginTop: 6, fontSize: 13, fontWeight: 500 }}>
                Band {attempt.bandScore}
              </div>
            )}
          </div>

          <div style={{ flex: 1 }}>
            <div className="btn-row" style={{ marginBottom: 10 }}>
              <span className="badge ok mono tnum">
                <Check size={13} strokeWidth={1.7} /> Correct: {items.length - wrongItems.length}
              </span>
              <span className="badge bad mono tnum">
                <X size={13} strokeWidth={1.7} /> Missed: {wrongItems.length}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10 }}>
              {(attempt.partScoresJson || []).map((ps: any) => (
                <div key={ps.part} style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 10, padding: '8px 12px' }}>
                  <div className="mono tnum" style={{ fontSize: 12.5, fontWeight: 500, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{attempt.module === 'LISTENING' ? `Part ${ps.part}` : `Passage ${ps.part}`}</span>
                    <span>
                      {ps.correct}/{ps.total}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <AiCoachModalCard
        attemptId={id}
        coach={coach}
        loading={coachLoading}
        translating={coachTranslating}
        error={coachError}
        lang={coachLang}
        onChangeLang={handleCoachLangChange}
        onRefresh={() => runCoach(true, id, coachLang)}
        missedSummary={wrongItems.length > 0 ? `Missed: ${wrongItems.map((r) => `Q${r.n}`).join(', ')}` : undefined}
      />

      {err && (
        <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)', marginBottom: 14 }}>
          {err}
        </div>
      )}

      {summaryTips.length > 0 && (
        <div className="card" style={{ background: 'var(--warn-bg)', borderColor: 'var(--warn-bd)', marginBottom: 16 }}>
          <h3 style={{ marginTop: 0, fontWeight: 500, fontSize: 16 }}>Next-step study focus</h3>
          <ul style={{ marginBottom: 0 }}>
            {summaryTips.map((t, idx) => (
              <li key={idx}>{t}</li>
            ))}
          </ul>
        </div>
      )}

      {items.length > 0 && (
        <>
          <div className="seg" style={{ marginBottom: 14 }}>
            <button type="button" className={filter === 'wrong' ? 'on' : ''} onClick={() => setFilter('wrong')}>
              Missed ({wrongItems.length})
            </button>
            <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
              All questions ({items.length})
            </button>
            <button type="button" className={filter === 'right' ? 'on' : ''} onClick={() => setFilter('right')}>
              Correct ({items.length - wrongItems.length})
            </button>
          </div>

          {shown.map((r) => {
            const exp = expObj[r.n] || expObj[String(r.n)];
            return (
              <div key={r.n} className={`rev-card ${r.ok ? 'y' : 'n'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div className="btn-row">
                    <span className={`badge mono ${r.ok ? 'ok' : 'bad'}`}>Q{r.n}</span>
                    <span className={`badge ${r.ok ? 'ok' : 'bad'}`}>Your answer: {r.mine || '—'}</span>
                    <span className="badge ok">Key: {r.k}</span>
                  </div>
                  {allowManualOverride && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={togglingQ === r.n}
                      onClick={() => handleToggle(r.n)}
                    >
                      {togglingQ === r.n && <Loader2 size={13} className="spin" />}
                      <span>{togglingQ === r.n ? 'Updating...' : r.ok ? 'Mark wrong' : 'Mark correct'}</span>
                    </button>
                  )}
                </div>
                {exp && (
                  <div style={{ marginTop: 10, padding: 12, borderRadius: 10, background: 'var(--soft)', fontSize: 13.5, display: 'grid', gap: 4 }}>
                    <div>
                      <BookOpen size={13} strokeWidth={1.6} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                      <strong>Evidence:</strong> {exp.evidence}
                    </div>
                    <div>
                      <strong>Why:</strong> {exp.reason}
                    </div>
                    {exp.tip && (
                      <div>
                        <strong>Tip:</strong> {exp.tip}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {/* Update Answer Key */}
      <details className="card" open={items.length === 0} style={{ marginTop: 18 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 500 }}>
          {items.length === 0 ? 'Paste Answer Key to calculate score' : 'Update Answer Key'}
        </summary>
        <p style={{ fontSize: 13, color: 'var(--mut)' }}>
          Enter one question number and answer per line (for example: <code className="mono">1 Jamieson</code>):
        </p>
        <textarea
          className="inp mono"
          value={manualKey}
          onChange={(e) => setManualKey(e.target.value)}
          placeholder={'1 Jamieson\n2 afternoon\n...'}
        />
        <button type="button" className="btn btn-primary" disabled={busyRegrade} style={{ marginTop: 10 }} onClick={handleRegrade}>
          {busyRegrade && <Loader2 size={14} className="spin" />}
          <span>{busyRegrade ? 'Recalculating...' : 'Recalculate score'}</span>
        </button>
      </details>
    </main>
  );
}
