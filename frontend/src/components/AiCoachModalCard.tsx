'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  ChevronRight,
  Headphones,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch, assetUrl, fmtTime } from '@/lib/api';
import type { CoachReport } from '@/components/AiCoachCard';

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

interface MistakeClipsReport {
  module: string;
  lang: 'en' | 'bn';
  summary: string;
  actionPlan?: string[];
  typeBreakdown?: TypeBreakdownItem[];
  items: MistakeClipItem[];
}

interface AiCoachModalCardProps {
  attemptId?: string | number;
  coach: CoachReport | null;
  loading?: boolean;
  translating?: boolean;
  error?: string | null;
  lang: 'en' | 'bn';
  onChangeLang: (lang: 'en' | 'bn') => void;
  onRefresh: () => void;
  missedSummary?: string;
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
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<1 | 0.85>(1);
  const [progress, setProgress] = useState(0);

  const safeStart = Math.max(0, startSec);
  const safeEnd = Math.max(safeStart + 4, endSec);
  const clipLen = safeEnd - safeStart;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = rate;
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
    if (el.currentTime < safeStart || el.currentTime >= safeEnd - 0.3) {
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
          const pct = Math.min(100, Math.max(0, ((el.currentTime - safeStart) / clipLen) * 100));
          setProgress(pct);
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
        title="Toggle playback speed"
      >
        {rate}x
      </button>
    </div>
  );
}

export default function AiCoachModalCard({
  attemptId,
  coach,
  loading = false,
  lang,
  onChangeLang,
  missedSummary,
}: AiCoachModalCardProps) {
  const [open, setOpen] = useState(false);
  const [clipsByLang, setClipsByLang] = useState<Partial<Record<'en' | 'bn', MistakeClipsReport>>>({});
  const [clipsLoading, setClipsLoading] = useState(false);
  const [clipsError, setClipsError] = useState<string | null>(null);
  const isBn = lang === 'bn';

  async function fetchClips(targetLang: 'en' | 'bn', force = false) {
    if (!attemptId) return;
    if (!force && clipsByLang[targetLang]) return;
    setClipsLoading(true);
    setClipsError(null);
    try {
      const res = await apiFetch<{ clips: MistakeClipsReport }>(`/attempts/${attemptId}/mistake-clips`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: targetLang, force }),
      });
      if (res?.clips) {
        setClipsByLang((prev) => ({ ...prev, [targetLang]: res.clips }));
      }
    } catch (e: any) {
      setClipsError(e?.message || 'Unable to extract audio clips for missed questions.');
    } finally {
      setClipsLoading(false);
    }
  }

  useEffect(() => {
    if (open && attemptId) {
      fetchClips(lang, false);
    }
  }, [open, lang, attemptId]);

  const activeClips = clipsByLang[lang] || null;

  return (
    <>
      <div
        style={{
          marginBottom: 16,
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 20,
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap',
          fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background: 'var(--soft)',
              border: '1px solid var(--soft-bd)',
              color: 'var(--a)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Sparkles size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>
              {isBn ? 'ভুলের অডিও ক্লিপ ও কারণ দেখুন' : 'See Where You Lost Marks & Hear Exact Clips'}
            </div>
            <div
              style={{
                fontSize: 12.8,
                color: 'var(--mut)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {loading
                ? isBn
                  ? 'আপনার ভুলগুলো বিশ্লেষণ করা হচ্ছে...'
                  : 'Preparing mistake breakdown...'
                : coach?.headline
                  ? `${coach.headline}${missedSummary ? ` · ${missedSummary}` : ''}`
                  : isBn
                    ? `প্রতিটি ভুলের নির্দিষ্ট অডিও ক্লিপ শুনে কারণ বুঝে নিন${missedSummary ? ` · ${missedSummary}` : ''}`
                    : `Listen to the exact audio part for each missed answer & why it was wrong${missedSummary ? ` · ${missedSummary}` : ''}`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          {attemptId && (
            <Link
              href={`/nikolas?attemptId=${attemptId}`}
              className="btn btn-soft btn-sm btn-pill"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <MessageSquare size={13} />
              <span>{isBn ? 'নিকোলাসের সাথে পরামর্শ' : 'Counsel with Nikolas'}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="btn btn-primary btn-sm btn-pill"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <span>{isBn ? 'ভুল ও অডিও দেখুন' : 'View Mistakes & Audio'}</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(0, 0, 0, 0.56)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 720,
              maxHeight: '86dvh',
              overflowY: 'auto',
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 24,
              padding: 22,
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.36)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: 'var(--soft)',
                    border: '1px solid var(--soft-bd)',
                    color: 'var(--a)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Headphones size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                    {isBn ? 'ভুলের নির্দিষ্ট অডিও ক্লিপ ও বিশ্লেষণ' : 'Missed Questions · Exact Audio & Why Wrong'}
                  </h3>
                  <div style={{ fontSize: 12, color: 'var(--mut)' }}>
                    {isBn
                      ? 'প্রতিটি ভুল প্রশ্নের ঠিক সেই অংশের অডিও ও ব্যাখ্যা'
                      : 'Exact audio segment + transcript + reason for every missed question'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    display: 'inline-flex',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--line)',
                    borderRadius: 999,
                    padding: 3,
                  }}
                >
                  {(['en', 'bn'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      disabled={clipsLoading}
                      onClick={() => onChangeLang(l)}
                      style={{
                        border: 'none',
                        cursor: 'pointer',
                        padding: '4px 10px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: lang === l ? 'var(--a)' : 'transparent',
                        color: lang === l ? '#fff' : 'var(--mut)',
                      }}
                    >
                      {l === 'en' ? 'EN' : 'বাংলা'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={clipsLoading}
                  onClick={() => fetchClips(lang, true)}
                  className="btn btn-soft btn-sm btn-pill"
                  title="Re-analyze"
                >
                  <RefreshCw size={13} className={clipsLoading ? 'spin' : undefined} />
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="btn btn-ghost btn-sm"
                  style={{ width: 32, height: 32, padding: 0, borderRadius: '50%' }}
                  aria-label="Close"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {clipsLoading ? (
              <div
                style={{
                  padding: '36px 20px',
                  textAlign: 'center',
                  color: 'var(--mut)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Loader2 size={22} className="spin" color="var(--a)" />
                <div style={{ fontSize: 13.5 }}>
                  {isBn
                    ? 'অডিও থেকে প্রতিটি ভুল প্রশ্নের নির্দিষ্ট অংশ কেটে বের করা হচ্ছে...'
                    : 'Locating exact audio clips & analyzing each mistake...'}
                </div>
              </div>
            ) : clipsError ? (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--bad-bg)',
                  border: '1px solid var(--bad-bd)',
                  color: 'var(--bad)',
                  fontSize: 13,
                }}
              >
                {clipsError}
              </div>
            ) : activeClips ? (
              <>
                {activeClips.summary && (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: 'var(--soft)',
                      border: '1px solid var(--soft-bd)',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: 'var(--fg)',
                    }}
                  >
                    {activeClips.summary}
                  </div>
                )}

                {Array.isArray(activeClips.typeBreakdown) && activeClips.typeBreakdown.length > 0 && (
                  <div
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      borderRadius: 16,
                      padding: 14,
                      display: 'grid',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <BarChart3 size={14} color="var(--a)" />
                        {isBn ? 'কোন Question Type-এ কত ভুল হয়েছে' : 'Mistakes by Question Type'}
                      </span>
                      {attemptId && (
                        <Link
                          href={`/nikolas?attemptId=${attemptId}`}
                          className="btn btn-primary btn-sm btn-pill"
                          style={{ height: 28, padding: '0 11px', fontSize: 11.5 }}
                        >
                          <MessageSquare size={12} />
                          <span>{isBn ? 'Counsel with Nikolas' : 'Counsel with Nikolas'}</span>
                        </Link>
                      )}
                    </div>

                    <div style={{ display: 'grid', gap: 8 }}>
                      {activeClips.typeBreakdown.map((tb) => {
                        const wrongPct = tb.total ? Math.round((tb.wrong / tb.total) * 100) : 0;
                        return (
                          <div key={tb.qType} style={{ display: 'grid', gap: 4 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, gap: 8 }}>
                              <span style={{ fontWeight: 600 }}>{tb.qType}</span>
                              <span className="mono" style={{ color: tb.wrong > 0 ? '#ef4444' : '#22c55e', fontWeight: 600 }}>
                                {tb.wrong}/{tb.total} {isBn ? 'ভুল' : 'wrong'} ({tb.accuracyPct}%)
                              </span>
                            </div>
                            <div style={{ height: 6, borderRadius: 999, background: 'var(--surface)', overflow: 'hidden', display: 'flex' }}>
                              <div style={{ width: `${tb.accuracyPct}%`, background: '#22c55e', transition: 'width 0.3s ease' }} />
                              <div style={{ width: `${wrongPct}%`, background: '#ef4444', transition: 'width 0.3s ease' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {Array.isArray(activeClips.actionPlan) && activeClips.actionPlan.length > 0 && (
                      <div style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'grid', gap: 4 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--a)', textTransform: 'uppercase' }}>
                          {isBn ? 'সমাধান ও প্র্যাকটিস টেকনিক' : 'Quick Fix Techniques'}
                        </div>
                        {activeClips.actionPlan.map((tip, ti) => (
                          <div key={ti} style={{ fontSize: 12.5, color: 'var(--fg)', lineHeight: 1.4 }}>
                            • {tip}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeClips.items.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--mut)', fontSize: 14 }}>
                    {isBn ? 'কোনো ভুল উত্তর পাওয়া যায়নি!' : 'No missed questions in this test!'}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {activeClips.items.map((item) => (
                      <div
                        key={item.n}
                        style={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--line)',
                          borderRadius: 16,
                          padding: 14,
                          display: 'grid',
                          gap: 10,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="badge mono" style={{ fontWeight: 700 }}>
                              Q{item.n}
                            </span>
                            <span className="badge bad mono">
                              {isBn ? 'আপনার উত্তর:' : 'Your answer:'} {item.mine || '—'}
                            </span>
                            <span className="badge ok mono">
                              {isBn ? 'সঠিক:' : 'Correct:'} {item.correct}
                            </span>
                          </div>
                        </div>

                        {item.questionText && (
                          <div style={{ fontSize: 13, color: 'var(--mut)', lineHeight: 1.45 }}>
                            {item.questionText}
                          </div>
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
                              padding: '9px 12px',
                              borderRadius: 10,
                              background: 'var(--surface)',
                              borderLeft: '3px solid var(--a)',
                              fontSize: 13,
                              lineHeight: 1.5,
                              color: 'var(--fg)',
                            }}
                          >
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--a)', marginBottom: 3, textTransform: 'uppercase' }}>
                              {activeClips.module === 'LISTENING'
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
                            <strong style={{ color: 'var(--a)' }}>
                              {isBn ? 'কেন ভুল হলো: ' : 'Why wrong: '}
                            </strong>
                            {item.whyWrong}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
