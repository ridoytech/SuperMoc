'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  CalendarClock,
  BookOpen,
  Repeat,
  PlayCircle,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';

export interface CoachErrorItem {
  category: string;
  severity: 'high' | 'medium' | 'low' | string;
  detail: string;
  example?: string;
}

export interface CoachRoutineItem {
  slot: string;
  task: string;
  target: string;
}

export interface CoachVideoTopic {
  title: string;
  why: string;
  searchQuery: string;
}

export interface CoachReport {
  headline: string;
  overallDiagnosis: string;
  errorBreakdown: CoachErrorItem[];
  immediateFixes: string[];
  dailyRoutine: CoachRoutineItem[];
  vocabFocus: string[];
  paraphraseFocus: string[];
  videoTopics: CoachVideoTopic[];
  nextMockStep: string;
}

interface AiCoachCardProps {
  title?: string;
  subtitle?: string;
  coach: CoachReport | null;
  loading?: boolean;
  error?: string | null;
  updatedAt?: string | null;
  onGenerate: (force?: boolean) => void;
  compact?: boolean;
  lang?: 'en' | 'bn';
  onChangeLang?: (lang: 'en' | 'bn') => void;
  translating?: boolean;
}

function severityStyle(severity: string): { bg: string; color: string; border: string } {
  const s = (severity || '').toLowerCase();
  if (s === 'high') {
    return {
      bg: 'rgba(239, 68, 68, 0.12)',
      color: '#ef4444',
      border: 'rgba(239, 68, 68, 0.28)',
    };
  }
  if (s === 'medium') {
    return {
      bg: 'rgba(245, 158, 11, 0.12)',
      color: '#f59e0b',
      border: 'rgba(245, 158, 11, 0.28)',
    };
  }
  return {
    bg: 'rgba(34, 197, 94, 0.12)',
    color: '#22c55e',
    border: 'rgba(34, 197, 94, 0.28)',
  };
}

export default function AiCoachCard({
  title,
  subtitle,
  coach,
  loading = false,
  error = null,
  updatedAt = null,
  onGenerate,
  compact = false,
  lang = 'en',
  onChangeLang,
  translating = false,
}: AiCoachCardProps) {
  const [expanded, setExpanded] = useState(!compact);
  const isBn = lang === 'bn';
  const displayTitle = title || (isBn ? 'AI ব্যান্ড কোচ ও স্টাডি রোডম্যাপ' : 'AI Band Coach & Study Roadmap');
  const displaySubtitle =
    subtitle ||
    (isBn
      ? 'আপনার ভুলের প্যাটার্ন, দৈনিক রুটিন এবং টার্গেটেড লেসন বিশ্লেষণ'
      : 'Diagnoses exact mistake patterns, daily routine, and targeted lessons');

  return (
    <section
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: 22,
        padding: 22,
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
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
            <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.015em' }}>
              {displayTitle}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
              {updatedAt
                ? `${displaySubtitle} · Updated ${new Date(updatedAt).toLocaleDateString()}`
                : displaySubtitle}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {onChangeLang && (
            <div
              className="seg"
              role="group"
              aria-label="Coach language"
              style={{ margin: 0, padding: 3, borderRadius: 999 }}
            >
              <button
                type="button"
                className={!isBn ? 'on' : ''}
                disabled={loading || translating}
                onClick={() => onChangeLang('en')}
                style={{ padding: '5px 11px', fontSize: 12, borderRadius: 999 }}
              >
                {translating && !isBn ? '...' : 'EN'}
              </button>
              <button
                type="button"
                className={isBn ? 'on' : ''}
                disabled={loading || translating}
                onClick={() => onChangeLang('bn')}
                style={{ padding: '5px 11px', fontSize: 12, borderRadius: 999 }}
              >
                {translating && isBn ? 'অনুবাদ...' : 'বাংলা'}
              </button>
            </div>
          )}

          <Link
            href="/nikolas"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 12px',
              borderRadius: 999,
              background: 'var(--surface-2)',
              border: '1px solid var(--line)',
              color: 'var(--fg)',
              fontSize: 12.5,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            <MessageSquare size={14} />
            Ask Nikolas
          </Link>

          <button
            type="button"
            onClick={() => onGenerate(Boolean(coach))}
            disabled={loading || translating}
            className="btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 999,
              fontSize: 12.5,
              fontWeight: 600,
              opacity: loading || translating ? 0.7 : 1,
              cursor: loading ? 'wait' : 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin-anim' : ''} />
            {loading
              ? isBn
                ? 'বিশ্লেষণ চলছে...'
                : 'Analyzing...'
              : coach
                ? isBn
                  ? 'নতুন প্ল্যান তৈরি করুন'
                  : 'Refresh Plan'
                : isBn
                  ? 'বাংলায় বিশ্লেষণ করুন'
                  : 'Analyze & Build Plan'}
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: '#ef4444',
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {!coach && !loading && !error && (
        <div
          style={{
            padding: '16px 18px',
            borderRadius: 16,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            color: 'var(--fg-2)',
            fontSize: 13.5,
            lineHeight: 1.6,
          }}
        >
          Tap <strong>Analyze &amp; Build Plan</strong> to inspect your real answers, mistake categories (grammar, spelling, paraphrasing, distractors, inference), daily routine, and targeted study lessons.
        </div>
      )}

      {loading && !coach && (
        <div
          style={{
            padding: 18,
            borderRadius: 14,
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            color: 'var(--mut)',
            fontSize: 13.5,
          }}
        >
          Analyzing your scores, wrong answers, and study history...
        </div>
      )}

      {coach && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Headline & Overall Diagnosis */}
          <div
            style={{
              padding: 16,
              borderRadius: 14,
              background: 'var(--surface-2)',
              border: '1px solid var(--line)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>{coach.headline}</div>
            <div style={{ fontSize: 13.5, color: 'var(--fg-2)', lineHeight: 1.6 }}>
              {coach.overallDiagnosis}
            </div>
          </div>

          {compact && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              style={{
                alignSelf: 'flex-start',
                background: 'transparent',
                border: '1px solid var(--line)',
                color: 'var(--fg-2)',
                borderRadius: 999,
                padding: '6px 12px',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {expanded ? 'Hide Full Roadmap' : 'Show Full Roadmap, Routine & Videos'}
            </button>
          )}

          {expanded && (
            <>
              {/* Error Breakdown */}
              {coach.errorBreakdown?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12.5,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--mut)',
                    }}
                  >
                    <AlertTriangle size={14} /> {isBn ? 'ভুলের বিস্তারিত বিশ্লেষণ (Mistake Breakdown)' : 'Exact Mistake Breakdown'}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {coach.errorBreakdown.map((item, idx) => {
                      const badge = severityStyle(item.severity);
                      return (
                        <div
                          key={idx}
                          style={{
                            padding: 14,
                            borderRadius: 14,
                            background: 'var(--surface-2)',
                            border: '1px solid var(--line)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--fg)' }}>
                              {item.category}
                            </span>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: badge.bg,
                                color: badge.color,
                                border: `1px solid ${badge.border}`,
                              }}
                            >
                              {item.severity}
                            </span>
                          </div>
                          <div style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.5 }}>{item.detail}</div>
                          {item.example && (
                            <div
                              style={{
                                fontSize: 12,
                                color: 'var(--mut)',
                                background: 'var(--surface)',
                                border: '1px solid var(--line)',
                                borderRadius: 8,
                                padding: '6px 8px',
                              }}
                            >
                              {item.example}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Immediate Fixes & Daily Routine */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: 12,
                }}
              >
                {coach.immediateFixes?.length > 0 && (
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--mut)',
                      }}
                    >
                      <CheckCircle2 size={14} /> {isBn ? 'তাৎক্ষণিক সমাধান (Immediate Fixes)' : 'Immediate Fixes'}
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {coach.immediateFixes.map((fix, i) => (
                        <li key={i} style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.5 }}>
                          {fix}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {coach.dailyRoutine?.length > 0 && (
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--mut)',
                      }}
                    >
                      <CalendarClock size={14} /> {isBn ? 'দৈনিক স্টাডি রুটিন (Daily Routine)' : 'Daily Study Routine'}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {coach.dailyRoutine.map((r, i) => (
                        <div
                          key={i}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 10,
                            background: 'var(--surface)',
                            border: '1px solid var(--line)',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12.5, fontWeight: 700, color: 'var(--fg)' }}>
                            <span>{r.slot}</span>
                            <span style={{ color: 'var(--a)' }}>{r.target}</span>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--fg-2)', marginTop: 2 }}>{r.task}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Vocab & Paraphrase Focus */}
              {(coach.vocabFocus?.length > 0 || coach.paraphraseFocus?.length > 0) && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: 12,
                  }}
                >
                  {coach.vocabFocus?.length > 0 && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--line)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--mut)' }}>
                          <BookOpen size={14} /> {isBn ? 'ভোকাবুলারি ফোকাস' : 'Vocabulary Focus'}
                        </span>
                        <Link href="/vocabulary" style={{ fontSize: 12, color: 'var(--a)', textDecoration: 'none', fontWeight: 600 }}>
                          Open Lab →
                        </Link>
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {coach.vocabFocus.map((v, i) => (
                          <li key={i} style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.45 }}>
                            {v}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {coach.paraphraseFocus?.length > 0 && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--line)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--mut)' }}>
                          <Repeat size={14} /> {isBn ? 'প্যারাফ্রেজ ড্রিলস' : 'Paraphrase Drills'}
                        </span>
                        <Link href="/paraphrase" style={{ fontSize: 12, color: 'var(--a)', textDecoration: 'none', fontWeight: 600 }}>
                          Open Drills →
                        </Link>
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {coach.paraphraseFocus.map((p, i) => (
                          <li key={i} style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.45 }}>
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Video Topics */}
              {coach.videoTopics?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12.5,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--mut)',
                    }}
                  >
                    <PlayCircle size={14} /> {isBn ? 'প্রয়োজনীয় ভিডিও লেসন (Video Topics)' : 'Recommended Video Lessons'}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {coach.videoTopics.map((vid, idx) => (
                      <a
                        key={idx}
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(vid.searchQuery || vid.title)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          background: 'var(--surface-2)',
                          border: '1px solid var(--line)',
                          textDecoration: 'none',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg)' }}>{vid.title}</span>
                          <PlayCircle size={14} style={{ color: '#ef4444', flexShrink: 0 }} />
                        </div>
                        <span style={{ fontSize: 12, color: 'var(--mut)', lineHeight: 1.45 }}>{vid.why}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Next Mock Step */}
              {coach.nextMockStep && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'var(--soft)',
                    border: '1px solid var(--soft-bd)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    color: 'var(--fg)',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <ArrowRight size={16} style={{ color: 'var(--a)', flexShrink: 0 }} />
                  <span>{isBn ? 'পরবর্তী মকের টার্গেট:' : 'Next Mock Target:'} {coach.nextMockStep}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
