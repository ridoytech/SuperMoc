'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Check,
  ExternalLink,
  Lightbulb,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { apiFetch, fmtTime } from '@/lib/api';
import { SPRING_SNAPPY } from '@/components/MotionPrimitives';

interface AttemptReportModalProps {
  attemptId: number | null;
  onClose: () => void;
  onUpdated?: () => void;
}

/** Displays a full IELTS attempt score report inside an animated modal dialog. */
export default function AttemptReportModal({
  attemptId,
  onClose,
  onUpdated,
}: AttemptReportModalProps) {
  const [attempt, setAttempt] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<'wrong' | 'all' | 'right'>('wrong');
  const [manualKey, setManualKey] = useState('');
  const [busyAi, setBusyAi] = useState(false);
  const [busyRegrade, setBusyRegrade] = useState(false);
  const [togglingQ, setTogglingQ] = useState<number | null>(null);

  useEffect(() => {
    if (!attemptId) {
      setAttempt(null);
      setErr('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setAttempt(null);
    setErr('');
    setManualKey('');

    apiFetch(`/attempts/${attemptId}`)
      .then((data) => {
        if (cancelled) return;
        setAttempt(data);
        if (Array.isArray(data.gradingJson)) {
          const hasWrong = data.gradingJson.some((r: any) => !r.ok);
          setFilter(hasWrong ? 'wrong' : 'all');
        }
      })
      .catch((e: any) => {
        if (!cancelled) setErr(e?.message || 'Attempt not found');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  useEffect(() => {
    if (!attemptId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attemptId, onClose]);

  async function handleExplainOrEvaluate() {
    if (!attemptId) return;
    setBusyAi(true);
    setErr('');
    try {
      const updated = await apiFetch(`/attempts/${attemptId}/explain`, { method: 'POST' });
      setAttempt((prev: any) => ({ ...prev, ...updated }));
      onUpdated?.();
    } catch (e: any) {
      setErr(e?.message || 'AI evaluation failed');
    } finally {
      setBusyAi(false);
    }
  }

  async function handleToggle(qNum: number) {
    if (!attemptId) return;
    setTogglingQ(qNum);
    try {
      const updated = await apiFetch(`/attempts/${attemptId}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionNumber: qNum }),
      });
      setAttempt((prev: any) => ({ ...prev, ...updated }));
      onUpdated?.();
    } finally {
      setTogglingQ(null);
    }
  }

  async function handleRegrade() {
    if (!attemptId) return;
    setErr('');
    setBusyRegrade(true);
    try {
      const updated = await apiFetch(`/attempts/${attemptId}/regrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manualKeyText: manualKey }),
      });
      setAttempt((prev: any) => ({ ...prev, ...updated }));
      onUpdated?.();
    } catch (e: any) {
      setErr(e?.message || 'Could not parse key');
    } finally {
      setBusyRegrade(false);
    }
  }

  function renderSpeakingBody() {
    const g = attempt.gradingJson || {};
    const ansObj = attempt.answersJson || {};
    return (
      <>
        <div
          className="card"
          style={{
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 13, color: 'var(--mut)' }}>Estimated Speaking Band</div>
            <div className="tnum" style={{ fontSize: 34, fontWeight: 700, color: 'var(--a)', lineHeight: 1.1, marginTop: 4 }}>
              {attempt.bandScore ?? g.overallBand ?? '—'}
            </div>
          </div>
          <button type="button" className="btn btn-soft btn-sm btn-pill" disabled={busyAi} onClick={handleExplainOrEvaluate}>
            <RefreshCw size={13} strokeWidth={1.7} className={busyAi ? 'spin' : undefined} />
            <span>{busyAi ? 'Evaluating...' : 'Run AI Speaking review'}</span>
          </button>
        </div>

        {(g.error || err) && (
          <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)', marginBottom: 14 }}>
            <AlertCircle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {g.error || err}
          </div>
        )}

        {g.criteria && (
          <div className="stats-4" style={{ marginBottom: 16 }}>
            {Object.entries(g.criteria).map(([k, v]) => (
              <div key={k} className="stat-card" style={{ padding: 12 }}>
                <small>{k}</small>
                <strong className="mono" style={{ fontSize: 20 }}>
                  {String(v)}
                </strong>
              </div>
            ))}
          </div>
        )}

        {g.feedbackEn && (
          <div className="card" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 600 }}>Examiner assessment</h3>
            <p style={{ margin: 0, color: 'var(--fg-2)', whiteSpace: 'pre-wrap', fontSize: 14 }}>{g.feedbackEn}</p>
          </div>
        )}

        {Array.isArray(g.upgrades) && g.upgrades.length > 0 && (
          <div className="card" style={{ marginBottom: 14, background: 'var(--ok-bg)', borderColor: 'var(--ok-bd)' }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14.5, fontWeight: 600 }}>Natural Band 7.5+ phrasing</h4>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
              {g.upgrades.map((u: string, i: number) => (
                <li key={i}>{u}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="card">
          <h4 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600 }}>Submitted transcripts / notes</h4>
          {(['part1', 'part2', 'part3'] as const).map((k, idx) => (
            <div key={k} style={{ marginBottom: idx === 2 ? 0 : 12 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--mut)', marginBottom: 4 }}>Part {idx + 1}</div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: 'var(--surface-2)', padding: 11, borderRadius: 10, fontSize: 13.5 }}>
                {ansObj[k] || '(No transcript recorded)'}
              </pre>
            </div>
          ))}
        </div>
      </>
    );
  }

  function renderWritingBody() {
    const g = attempt.gradingJson || {};
    const ansObj = attempt.answersJson || {};
    return (
      <>
        <div
          className="card"
          style={{
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 13, color: 'var(--mut)' }}>IELTS Writing Overall Band</div>
            <div className="tnum" style={{ fontSize: 34, fontWeight: 700, color: 'var(--a)', lineHeight: 1.1, marginTop: 4 }}>
              {attempt.bandScore ?? g.overallBand ?? '—'}
            </div>
          </div>
          <button type="button" className="btn btn-soft btn-sm btn-pill" disabled={busyAi} onClick={handleExplainOrEvaluate}>
            <RefreshCw size={13} strokeWidth={1.7} className={busyAi ? 'spin' : undefined} />
            <span>{busyAi ? 'Evaluating essays...' : 'Re-run AI Evaluation'}</span>
          </button>
        </div>

        {(g.error || err) && (
          <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)', marginBottom: 14 }}>
            <AlertCircle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {g.error || err}
          </div>
        )}

        {[1, 2].map((num) => {
          const tData = num === 1 ? g.task1 : g.task2;
          const essayText = ansObj[num === 1 ? 'task1' : 'task2'] || '';
          const fb = tData?.feedbackEn || tData?.feedbackBn;
          return (
            <div key={num} className="card" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 600 }}>Task {num} Feedback</h3>
                {tData?.band && <span className="badge ok mono tnum">Band {tData.band}</span>}
              </div>

              {tData?.criteria && (
                <div className="stats-4" style={{ marginBottom: 12 }}>
                  {Object.entries(tData.criteria).map(([k, v]) => (
                    <div key={k} className="stat-card" style={{ padding: 10 }}>
                      <small>{k}</small>
                      <strong className="mono" style={{ fontSize: 18 }}>
                        {String(v)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}

              {fb && (
                <div style={{ padding: 12, borderRadius: 12, background: 'var(--soft)', border: '1px solid var(--soft-bd)', marginBottom: 10 }}>
                  <div style={{ fontWeight: 600, color: 'var(--ad)', marginBottom: 4, fontSize: 13 }}>Examiner Feedback</div>
                  <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{fb}</p>
                </div>
              )}

              {Array.isArray(tData?.mistakes) && tData.mistakes.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 4 }}>Corrections</div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                    {tData.mistakes.map((m: string, idx: number) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              {tData?.sampleUpgrade && (
                <div style={{ padding: 11, borderRadius: 10, background: 'var(--ok-bg)', border: '1px solid var(--ok-bd)', marginBottom: 10 }}>
                  <div style={{ fontWeight: 600, color: 'var(--ok)', marginBottom: 4, fontSize: 13 }}>High-Band Sample Paragraph</div>
                  <p style={{ margin: 0, fontSize: 13.5 }}>{tData.sampleUpgrade}</p>
                </div>
              )}

              <details>
                <summary style={{ cursor: 'pointer', fontWeight: 500, color: 'var(--mut)', fontSize: 13.5 }}>
                  View submitted essay
                </summary>
                <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: 'var(--surface-2)', padding: 12, borderRadius: 10, marginTop: 8, fontSize: 13.5 }}>
                  {essayText || '(Empty)'}
                </pre>
              </details>
            </div>
          );
        })}
      </>
    );
  }

  function renderObjectiveBody() {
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
      <>
        {items.length > 0 && (
          <div className="card" style={{ marginBottom: 16, display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
            <div
              style={{
                padding: '14px 20px',
                borderRadius: 15,
                background: 'linear-gradient(180deg, #ff7a1a 0%, #e25303 100%)',
                color: '#fff',
                textAlign: 'center',
                minWidth: 130,
              }}
            >
              <div className="tnum" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1 }}>
                {attempt.rawScore} / {attempt.totalQuestions}
              </div>
              {attempt.bandScore != null && (
                <div className="tnum" style={{ marginTop: 5, fontSize: 13, fontWeight: 600 }}>
                  Band {attempt.bandScore}
                </div>
              )}
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div className="btn-row" style={{ marginBottom: 10 }}>
                <span className="badge ok mono tnum">
                  <Check size={13} strokeWidth={1.8} /> Correct: {items.length - wrongItems.length}
                </span>
                <span className="badge bad mono tnum">
                  <X size={13} strokeWidth={1.8} /> Missed: {wrongItems.length}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 8 }}>
                {(attempt.partScoresJson || []).map((ps: any) => (
                  <div key={ps.part} style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 10, padding: '7px 10px' }}>
                    <div className="mono tnum" style={{ fontSize: 12, fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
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

        {wrongItems.length > 0 && (
          <div
            className="card"
            style={{
              background: 'var(--bad-bg)',
              borderColor: 'var(--bad-bd)',
              color: 'var(--bad)',
              marginBottom: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span className="mono tnum" style={{ fontSize: 13, fontWeight: 500 }}>
              Missed: {wrongItems.map((r) => `Q${r.n}`).join(', ')}
            </span>
            <button type="button" className="btn btn-primary btn-sm btn-pill" disabled={busyAi} onClick={handleExplainOrEvaluate}>
              {busyAi ? <Loader2 size={14} className="spin" /> : <Lightbulb size={14} strokeWidth={1.7} />}
              <span>{busyAi ? 'Generating...' : 'Explain missed answers'}</span>
            </button>
          </div>
        )}

        {err && (
          <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)', marginBottom: 12 }}>
            {err}
          </div>
        )}

        {summaryTips.length > 0 && (
          <div className="card" style={{ background: 'var(--warn-bg)', borderColor: 'var(--warn-bd)', marginBottom: 14 }}>
            <h4 style={{ margin: '0 0 6px', fontWeight: 600, fontSize: 15 }}>Next-step study focus</h4>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
              {summaryTips.map((t, idx) => (
                <li key={idx}>{t}</li>
              ))}
            </ul>
          </div>
        )}

        {items.length > 0 && (
          <>
            <div className="seg" style={{ marginBottom: 12 }}>
              {(
                [
                  { id: 'wrong', label: `Missed (${wrongItems.length})` },
                  { id: 'all', label: `All (${items.length})` },
                  { id: 'right', label: `Correct (${items.length - wrongItems.length})` },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={active ? 'on' : ''}
                    style={{ position: 'relative', background: 'transparent' }}
                    onClick={() => setFilter(tab.id)}
                  >
                    {active && (
                      <motion.span
                        layoutId="admin-report-filter-pill"
                        transition={SPRING_SNAPPY}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          borderRadius: 8,
                          background: 'var(--surface)',
                          boxShadow: '0 1px 4px rgba(28, 25, 23, 0.1)',
                          zIndex: 0,
                        }}
                        aria-hidden="true"
                      />
                    )}
                    <span style={{ position: 'relative', zIndex: 1 }}>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {shown.map((r) => {
              const exp = expObj[r.n] || expObj[String(r.n)];
              return (
                <div key={r.n} className={`rev-card ${r.ok ? 'y' : 'n'}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div className="btn-row">
                      <span className={`badge mono ${r.ok ? 'ok' : 'bad'}`}>Q{r.n}</span>
                      <span className={`badge ${r.ok ? 'ok' : 'bad'}`}>Student: {r.mine || '—'}</span>
                      <span className="badge ok">Key: {r.k}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={togglingQ === r.n}
                      onClick={() => handleToggle(r.n)}
                    >
                      {togglingQ === r.n && <Loader2 size={13} className="spin" />}
                      <span>{togglingQ === r.n ? 'Updating...' : r.ok ? 'Mark wrong' : 'Mark correct'}</span>
                    </button>
                  </div>
                  {exp && (
                    <div style={{ marginTop: 10, padding: 11, borderRadius: 10, background: 'var(--soft)', fontSize: 13, display: 'grid', gap: 4 }}>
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

        <details className="card" open={items.length === 0} style={{ marginTop: 14 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 500, fontSize: 14 }}>
            {items.length === 0 ? 'Paste Answer Key to calculate score' : 'Update Answer Key'}
          </summary>
          <p style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 8 }}>
            Enter one question number and answer per line (e.g. <code className="mono">1 Jamieson</code>):
          </p>
          <textarea
            className="inp mono"
            style={{ minHeight: 100 }}
            value={manualKey}
            onChange={(e) => setManualKey(e.target.value)}
            placeholder={'1 Jamieson\n2 afternoon\n...'}
          />
          <button type="button" className="btn btn-primary btn-sm" disabled={busyRegrade} style={{ marginTop: 10 }} onClick={handleRegrade}>
            {busyRegrade && <Loader2 size={14} className="spin" />}
            <span>{busyRegrade ? 'Recalculating...' : 'Recalculate score'}</span>
          </button>
        </details>
      </>
    );
  }

  return (
    <AnimatePresence>
      {attemptId !== null && (
        <motion.div
          className="ios-sheet-backdrop"
          style={{ zIndex: 85 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Student Submission Report"
            className="ios-sheet"
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={SPRING_SNAPPY}
            style={{
              maxWidth: 880,
              maxHeight: '88dvh',
              background: 'var(--bg)',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              overflow: 'hidden',
            }}
          >
            {/* Sticky Modal Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '16px 20px',
                background: 'var(--surface)',
                borderBottom: '1px solid var(--line)',
                flex: 'none',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>
                    {attempt?.mockTest?.title || `Submission #${attemptId}`}
                  </h2>
                  {attempt?.module && <span className="badge neutral">{attempt.module}</span>}
                </div>
                {attempt && (
                  <div className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                    {attempt.studentName} · Duration {fmtTime(attempt.timeSpentSec)}
                    {attempt.completedAt ? ` · ${new Date(attempt.completedAt).toLocaleString()}` : ''}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
                <Link
                  href={`/attempts/${attemptId}`}
                  className="btn btn-ghost btn-sm btn-pill"
                  title="Open full page report"
                >
                  <ExternalLink size={13} />
                  <span>Full Page</span>
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close report modal"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    background: 'var(--surface-2)',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'var(--fg)',
                  }}
                >
                  <X size={17} strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* Scrollable Report Body */}
            <div style={{ overflowY: 'auto', padding: '18px 20px 24px', flex: 1 }}>
              {loading ? (
                <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--mut)', display: 'grid', gap: 10, justifyItems: 'center' }}>
                  <Loader2 size={24} className="spin" style={{ color: 'var(--a)' }} />
                  <span>Loading submission report...</span>
                </div>
              ) : !attempt ? (
                <div className="card" style={{ background: 'var(--bad-bg)', borderColor: 'var(--bad-bd)', color: 'var(--bad)' }}>
                  {err || 'Unable to load report.'}
                </div>
              ) : attempt.module === 'SPEAKING' ? (
                renderSpeakingBody()
              ) : attempt.module === 'WRITING' ? (
                renderWritingBody()
              ) : (
                renderObjectiveBody()
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
