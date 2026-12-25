'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Award,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  Headphones,
  Lightbulb,
  Loader2,
  Pause,
  PieChart,
  Play,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, assetUrl, fmtTime } from '@/lib/api';

interface MistakeClipItem {
  n: number;
  part: number;
  questionText: string;
  mine: string;
  correct: string;
  audioUrl: string | null;
  audioDurationSec: number | null;
  startSec: number | null;
  endSec: number | null;
  transcript: string;
  whyWrong: string;
}

interface TypeBreakdownItem {
  qType: string;
  total: number;
  wrong: number;
  correct: number;
  accuracyPct: number;
  missedQs: number[];
}

interface PartBreakdownItem {
  part: number;
  total: number;
  wrong: number;
  correct: number;
  types: string[];
  missedQs: number[];
}

interface MistakeClipsReport {
  testTitle?: string;
  rawScore?: number;
  totalQuestions?: number;
  bandScore?: number | null;
  module: string;
  lang: 'en' | 'bn';
  summary: string;
  actionPlan?: string[];
  band7Roadmap?: string[];
  typeBreakdown?: TypeBreakdownItem[];
  partBreakdown?: PartBreakdownItem[];
  items: MistakeClipItem[];
}

function AudioClipPlayer({
  audioUrl,
  startSec,
  endSec,
}: {
  audioUrl: string;
  startSec: number;
  endSec: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<1 | 0.85>(1);
  const [progress, setProgress] = useState(0);

  const safeStart = Math.max(0, startSec);
  const safeEnd = Math.max(safeStart + 4, endSec);
  const clipLen = safeEnd - safeStart;

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate]);

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) el.pause();
    };
  }, []);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    if (el.readyState < 1) {
      pendingSeekRef.current = safeStart;
    } else if (el.currentTime < safeStart || el.currentTime >= safeEnd - 0.3) {
      el.currentTime = safeStart;
    }
    el.playbackRate = rate;
    el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '9px 12px',
        borderRadius: 12,
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        flexWrap: 'wrap',
      }}
    >
      <audio
        ref={audioRef}
        src={assetUrl(audioUrl)}
        preload="metadata"
        onLoadedMetadata={() => {
          const el = audioRef.current;
          if (!el) return;
          if (pendingSeekRef.current != null) {
            el.currentTime = pendingSeekRef.current;
            pendingSeekRef.current = null;
          }
        }}
        onTimeUpdate={() => {
          const el = audioRef.current;
          if (!el) return;
          if (el.currentTime >= safeEnd) {
            el.pause();
            el.currentTime = safeStart;
            setPlaying(false);
            setProgress(0);
            return;
          }
          setProgress(Math.min(100, Math.max(0, ((el.currentTime - safeStart) / clipLen) * 100)));
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        className="btn btn-primary btn-sm btn-pill"
        style={{ height: 30, padding: '0 12px', fontSize: 12, flexShrink: 0 }}
      >
        {playing ? <Pause size={13} /> : <Play size={13} />}
        <span>
          {playing ? 'Pause' : 'Play Clip'} · {fmtTime(safeStart)}–{fmtTime(safeEnd)}
        </span>
      </button>

      <div
        style={{
          flex: 1,
          minWidth: 90,
          height: 5,
          borderRadius: 999,
          background: 'var(--surface-2)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: '100%',
            background: 'var(--a)',
            transition: 'width 0.12s linear',
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => setRate((r) => (r === 1 ? 0.85 : 1))}
        className="btn btn-ghost btn-sm btn-pill mono"
        style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
      >
        {rate}x
      </button>
    </div>
  );
}

function AccuracyDonut({ correct, total }: { correct: number; total: number }) {
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const r = 46;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;

  return (
    <div style={{ position: 'relative', width: 118, height: 118, flex: 'none' }}>
      <svg width={118} height={118} viewBox="0 0 118 118" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={59} cy={59} r={r} fill="none" stroke="rgba(239, 68, 68, 0.25)" strokeWidth={12} />
        <circle
          cx={59}
          cy={59}
          r={r}
          fill="none"
          stroke="#22c55e"
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ transition: 'stroke-dasharray 0.5s ease' }}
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
        <strong className="mono" style={{ fontSize: 21, lineHeight: 1.1 }}>
          {pct}%
        </strong>
        <span style={{ fontSize: 11, color: 'var(--mut)', marginTop: 2 }}>
          {correct}/{total}
        </span>
      </div>
    </div>
  );
}

function renderWithBlanks(text: string) {
  const parts = text.split(/(_____+|_+|\{\{\d+\}\})/g);
  return parts.map((p, idx) =>
    /^(_____+|_+|\{\{\d+\}\})$/.test(p) ? (
      <span
        key={idx}
        style={{
          display: 'inline-block',
          minWidth: 54,
          padding: '1px 8px',
          margin: '0 3px',
          borderRadius: 6,
          border: '1px dashed rgba(249, 115, 22, 0.55)',
          background: 'rgba(249, 115, 22, 0.08)',
          color: 'var(--a)',
          fontWeight: 700,
          fontSize: 12,
          textAlign: 'center',
        }}
      >
        ____
      </span>
    ) : (
      <React.Fragment key={idx}>{p}</React.Fragment>
    ),
  );
}

function FormattedQuestion({
  text,
  mine,
  correct,
}: {
  text: string;
  mine: string;
  correct: string;
}) {
  const clean = text.trim();
  const optMatch = clean.match(/^(.*?)\s*\(([^()]*\|[^()]*)\)\s*$/s);
  const mineSet = new Set(
    mine
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter(Boolean),
  );
  const correctSet = new Set(
    correct
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter(Boolean),
  );

  if (optMatch) {
    const stem = optMatch[1].trim();
    const rawOpts = optMatch[2]
      .split(/\s*\|\s*(?=[A-H](?:[\s\.\)\|:]))/i)
      .map((o) => o.trim())
      .filter(Boolean);

    if (rawOpts.length >= 2) {
      return (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--fg)', whiteSpace: 'pre-line' }}>
            {renderWithBlanks(stem)}
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            {rawOpts.map((opt, idx) => {
              const m = opt.match(/^([A-H])[\s\.\)\|:]+(.+)$/i);
              const letter = m ? m[1].toUpperCase() : String.fromCharCode(65 + idx);
              const label = m ? m[2].trim() : opt;
              const isCorrectOpt = correctSet.has(letter);
              const isMineOpt = mineSet.has(letter) && !isCorrectOpt;

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '8px 12px',
                    borderRadius: 12,
                    border: isCorrectOpt
                      ? '1px solid rgba(34, 197, 94, 0.45)'
                      : isMineOpt
                        ? '1px solid rgba(239, 68, 68, 0.45)'
                        : '1px solid var(--line)',
                    background: isCorrectOpt
                      ? 'rgba(34, 197, 94, 0.08)'
                      : isMineOpt
                        ? 'rgba(239, 68, 68, 0.08)'
                        : 'var(--surface)',
                    fontSize: 13.5,
                    lineHeight: 1.45,
                  }}
                >
                  <span
                    className="mono"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 8,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: 12,
                      flexShrink: 0,
                      background: isCorrectOpt
                        ? 'rgba(34, 197, 94, 0.2)'
                        : isMineOpt
                          ? 'rgba(239, 68, 68, 0.2)'
                          : 'rgba(255,255,255,0.06)',
                      color: isCorrectOpt ? '#4ade80' : isMineOpt ? '#f87171' : 'var(--fg)',
                    }}
                  >
                    {letter}
                  </span>
                  <span style={{ color: 'var(--fg)', paddingTop: 2 }}>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
  }

  if (clean.includes(' · ')) {
    const segments = clean
      .split(' · ')
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length >= 2) {
      const mainLine = segments[segments.length - 1];
      const contextLines = segments.slice(0, -1);
      return (
        <div
          style={{
            display: 'grid',
            gap: 6,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'var(--surface)',
            border: '1px solid var(--line)',
          }}
        >
          <div style={{ fontSize: 12, color: 'var(--mut)', fontWeight: 600 }}>
            {contextLines.join(' · ')}
          </div>
          <div style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.55, color: 'var(--fg)', whiteSpace: 'pre-line' }}>
            {renderWithBlanks(mainLine)}
          </div>
        </div>
      );
    }
  }

  return (
    <div style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.55, color: 'var(--fg)', whiteSpace: 'pre-line' }}>
      {renderWithBlanks(clean)}
    </div>
  );
}

export default function AttemptMistakesPage() {
  const { id } = useParams<{ id: string }>();
  const [lang, setLang] = useState<'en' | 'bn'>('bn');
  const [report, setReport] = useState<MistakeClipsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isBn = lang === 'bn';

  async function loadReport(targetLang: 'en' | 'bn', force = false) {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ clips: MistakeClipsReport }>(`/attempts/${id}/mistake-clips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: targetLang, force }),
      });
      setReport(res?.clips || null);
    } catch (e: any) {
      setError(e?.message || 'Unable to analyze mistakes.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport(lang, false);
  }, [id, lang]);

  const partList = report?.partBreakdown || [];
  const typeList = report?.typeBreakdown || [];
  const totalQ = report?.totalQuestions || partList.reduce((s, p) => s + p.total, 0);
  const correctQ = report?.rawScore ?? partList.reduce((s, p) => s + p.correct, 0);
  const weakestPart = [...partList].sort((a, b) => b.wrong - a.wrong)[0];

  return (
    <main
      className="page"
      style={{
        maxWidth: 1080,
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Top Navigation & Controls */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <Link
          href={`/attempts/${id}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            color: 'var(--a)',
            fontSize: 14.5,
            fontWeight: 600,
          }}
        >
          <ChevronLeft size={18} />
          <span>{isBn ? 'Score Report-এ ফিরে যান' : 'Back to Score Report'}</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              display: 'inline-flex',
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 999,
              padding: 3,
            }}
          >
            {(['bn', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                disabled={loading}
                onClick={() => setLang(l)}
                style={{
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px 12px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                  background: lang === l ? 'var(--a)' : 'transparent',
                  color: lang === l ? '#fff' : 'var(--mut)',
                }}
              >
                {l === 'bn' ? 'বাংলা' : 'EN'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => loadReport(lang, true)}
            className="btn btn-soft btn-sm btn-pill"
          >
            <RefreshCw size={13} className={loading ? 'spin' : undefined} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Header Banner */}
      <div
        className="card"
        style={{
          padding: '20px 22px',
          borderRadius: 22,
          marginBottom: 18,
          background: 'radial-gradient(circle at 0% 0%, rgba(var(--a-rgb), 0.14), transparent 55%), var(--surface)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
            <span className="badge neutral" style={{ fontSize: 11 }}>
              {report?.module || 'MOCK'} ANALYSIS
            </span>
            {report?.bandScore != null && (
              <span className="badge ok mono">Band {Number(report.bandScore).toFixed(1)}</span>
            )}
          </div>
          <h1 className="app-title" style={{ margin: 0, fontSize: 23, letterSpacing: '-0.02em' }}>
            {report?.testTitle || (isBn ? 'ভুলের বিস্তারিত বিশ্লেষণ' : 'Mistake Analysis & Audio Clips')}
          </h1>
          {report?.summary && (
            <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--mut)', maxWidth: 740 }}>
              {report.summary}
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div
          className="card"
          style={{
            padding: '54px 20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
            color: 'var(--mut)',
          }}
        >
          <Loader2 size={24} className="spin" color="var(--a)" />
          <div style={{ fontSize: 14 }}>
            {isBn
              ? 'পার্ট-ভিত্তিক চার্ট, অডিও ক্লিপ ও Band 7+ গাইড তৈরি হচ্ছে...'
              : 'Building part-by-part charts, extracting audio clips & Band 7+ roadmap...'}
          </div>
        </div>
      ) : error ? (
        <div className="card" style={{ padding: 24, color: 'var(--bad)' }}>
          {error}
        </div>
      ) : report ? (
        <div style={{ display: 'grid', gap: 18 }}>
          {/* Visual Analytics Row: Donut Pie Chart + Part Breakdown & Question-Type Bar Chart */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 16,
            }}
          >
            {/* Card 1: Donut Pie + 4-Part Breakdown */}
            <div className="card" style={{ padding: 18, borderRadius: 20, display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                <PieChart size={16} color="var(--a)" />
                <span>
                  {isBn
                    ? `পার্ট-ভিত্তিক স্কোর (${totalQ}টি প্রশ্নের হিসাব)`
                    : `Part-by-Part Score (${totalQ} Questions)`}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                <AccuracyDonut correct={correctQ} total={totalQ} />

                <div style={{ flex: 1, minWidth: 190, display: 'grid', gap: 8 }}>
                  {partList.map((p) => {
                    const isWeakest = weakestPart && weakestPart.part === p.part && p.wrong > 0;
                    return (
                      <div
                        key={p.part}
                        style={{
                          padding: '8px 11px',
                          borderRadius: 12,
                          background: 'var(--surface-2)',
                          border: isWeakest ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid var(--line)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span>
                              {report.module === 'READING' ? `Passage ${p.part}` : `Part ${p.part}`}
                            </span>
                            {isWeakest && (
                              <span className="badge bad" style={{ fontSize: 10, padding: '1px 6px' }}>
                                {isBn ? 'বেশি ভুল' : 'Most Missed'}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--mut)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {p.types.join(', ')}
                          </div>
                        </div>
                        <span className="mono" style={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                          {p.correct}/{p.total}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Card 2: Question-Type Mistake Bar Chart */}
            <div className="card" style={{ padding: 18, borderRadius: 20, display: 'grid', gap: 12, alignContent: 'start' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
                <BarChart3 size={16} color="var(--a)" />
                <span>{isBn ? 'Question Type অনুযায়ী ভুলের চার্ট' : 'Accuracy by Question Type'}</span>
              </div>

              <div style={{ display: 'grid', gap: 11 }}>
                {typeList.map((tb) => {
                  const wrongPct = tb.total ? Math.round((tb.wrong / tb.total) * 100) : 0;
                  return (
                    <div key={tb.qType} style={{ display: 'grid', gap: 5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, gap: 8 }}>
                        <span style={{ fontWeight: 600 }}>{tb.qType}</span>
                        <span className="mono" style={{ color: tb.wrong > 0 ? '#ef4444' : '#22c55e', fontWeight: 700 }}>
                          {tb.wrong}/{tb.total} {isBn ? 'ভুল' : 'wrong'} ({tb.accuracyPct}%)
                        </span>
                      </div>
                      <div style={{ height: 8, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden', display: 'flex' }}>
                        <div style={{ width: `${tb.accuracyPct}%`, background: '#22c55e', transition: 'width 0.35s ease' }} />
                        <div style={{ width: `${wrongPct}%`, background: '#ef4444', transition: 'width 0.35s ease' }} />
                      </div>
                      {tb.missedQs.length > 0 && (
                        <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>
                          {isBn ? 'ভুল প্রশ্ন:' : 'Missed:'} {tb.missedQs.map((q) => `Q${q}`).join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Fix Techniques & Band 7+ Roadmap */}
          {((report.actionPlan && report.actionPlan.length > 0) ||
            (report.band7Roadmap && report.band7Roadmap.length > 0)) && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 16,
              }}
            >
              {report.actionPlan && report.actionPlan.length > 0 && (
                <div className="card" style={{ padding: 18, borderRadius: 20, display: 'grid', gap: 10, alignContent: 'start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, color: 'var(--a)' }}>
                    <Lightbulb size={16} />
                    <span>{isBn ? 'ভুল সংশোধনের টেকনিক ও প্র্যাকটিস' : 'How to Fix These Mistakes'}</span>
                  </div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {report.actionPlan.map((tip, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 8, fontSize: 13.5, lineHeight: 1.5 }}>
                        <CheckCircle2 size={15} color="#22c55e" style={{ flexShrink: 0, marginTop: 3 }} />
                        <span>{tip}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {report.band7Roadmap && report.band7Roadmap.length > 0 && (
                <div className="card" style={{ padding: 18, borderRadius: 20, display: 'grid', gap: 10, alignContent: 'start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, color: '#22c55e' }}>
                    <Award size={16} />
                    <span>{isBn ? 'Band 7+ (৩০+/৪০) পাওয়ার করণীয়' : 'Roadmap to Band 7+ (30+/40)'}</span>
                  </div>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {report.band7Roadmap.map((step, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: 8, fontSize: 13.5, lineHeight: 1.5 }}>
                        <span className="badge ok mono" style={{ flexShrink: 0, height: 20, fontSize: 11 }}>
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Every Missed Question with Full Text, Audio Clip, Transcript & Reason */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontWeight: 700, fontSize: 16 }}>
              <Headphones size={17} color="var(--a)" />
              <span>
                {isBn
                  ? `ভুল হওয়া প্রশ্নগুলোর অডিও ক্লিপ ও ব্যাখ্যা (${report.items.length}টি)`
                  : `Missed Questions · Audio Clips & Explanations (${report.items.length})`}
              </span>
            </div>

            {report.items.length === 0 ? (
              <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--mut)' }}>
                {isBn ? 'দারুণ! কোনো ভুল উত্তর নেই।' : 'Great job! No missed questions.'}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {report.items.map((item) => (
                  <div
                    key={item.n}
                    className="card"
                    style={{ padding: 16, borderRadius: 18, display: 'grid', gap: 10 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="badge mono" style={{ fontWeight: 700 }}>
                        Q{item.n} · {report.module === 'READING' ? `P${item.part}` : `Part ${item.part}`}
                      </span>
                      <span className="badge bad mono">
                        {isBn ? 'আপনার উত্তর:' : 'Your answer:'} {item.mine || '—'}
                      </span>
                      <span className="badge ok mono">
                        {isBn ? 'সঠিক:' : 'Correct:'} {item.correct}
                      </span>
                    </div>

                    {item.questionText && (
                      <FormattedQuestion
                        text={item.questionText}
                        mine={item.mine}
                        correct={item.correct}
                      />
                    )}

                    {item.audioUrl && item.startSec != null && item.endSec != null && (
                      <AudioClipPlayer
                        audioUrl={item.audioUrl}
                        startSec={item.startSec}
                        endSec={item.endSec}
                      />
                    )}

                    {item.transcript && (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: 'var(--surface-2)',
                          borderLeft: '3px solid var(--a)',
                          fontSize: 13,
                          lineHeight: 1.5,
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--a)', marginBottom: 3, textTransform: 'uppercase' }}>
                          {report.module === 'LISTENING'
                            ? isBn
                              ? 'অডিওতে যা বলা হয়েছে'
                              : 'Audio Transcript Clip'
                            : isBn
                              ? 'প্যাসেজের প্রমাণ'
                              : 'Passage Evidence'}
                        </div>
                        &ldquo;{item.transcript}&rdquo;
                      </div>
                    )}

                    {item.whyWrong && (
                      <div style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--fg)' }}>
                        <strong style={{ color: 'var(--a)' }}>{isBn ? 'কেন ভুল হলো: ' : 'Why wrong: '}</strong>
                        {item.whyWrong}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}
