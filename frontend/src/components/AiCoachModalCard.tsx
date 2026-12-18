'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  PlayCircle,
  MessageSquare,
  RefreshCw,
  X,
  ChevronRight,
} from 'lucide-react';
import type { CoachReport } from '@/components/AiCoachCard';

interface AiCoachModalCardProps {
  coach: CoachReport | null;
  loading?: boolean;
  translating?: boolean;
  error?: string | null;
  lang: 'en' | 'bn';
  onChangeLang: (lang: 'en' | 'bn') => void;
  onRefresh: () => void;
  missedSummary?: string;
}

function severityBadge(severity: string) {
  const s = (severity || '').toLowerCase();
  if (s === 'high') {
    return { bg: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.25)' };
  }
  if (s === 'medium') {
    return { bg: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.25)' };
  }
  return { bg: 'rgba(34, 197, 94, 0.12)', color: '#22c55e', border: 'rgba(34, 197, 94, 0.25)' };
}

export default function AiCoachModalCard({
  coach,
  loading = false,
  translating = false,
  error = null,
  lang,
  onChangeLang,
  onRefresh,
  missedSummary,
}: AiCoachModalCardProps) {
  const [open, setOpen] = useState(false);
  const isBn = lang === 'bn';

  return (
    <>
      {/* Compact Apple-style Card replacing old Explain Missed Answers banner */}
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
              {isBn ? 'কোথায় ভুল হয়েছে ও কীভাবে উন্নতি করবেন দেখুন' : 'See Where You Lost Marks & How to Improve'}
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
                  : 'Analyzing your mistakes & building fix plan...'
                : coach?.headline
                  ? `${coach.headline}${missedSummary ? ` · ${missedSummary}` : ''}`
                  : isBn
                    ? `ভুলের কারণ, সমাধান ও প্রয়োজনীয় ভিডিও লেসন এক ক্লিকে দেখুন${missedSummary ? ` · ${missedSummary}` : ''}`
                    : `AI diagnosis of your mistakes, exact fixes & video lessons${missedSummary ? ` · ${missedSummary}` : ''}`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn btn-primary btn-sm btn-pill"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
        >
          <span>{isBn ? 'ভুল ও সমাধান দেখুন' : 'View Mistakes & Fix Plan'}</span>
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Apple-style Glass Modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(0, 0, 0, 0.52)',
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
              maxWidth: 680,
              maxHeight: '86dvh',
              overflowY: 'auto',
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 24,
              padding: 22,
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.36)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                paddingBottom: 12,
                borderBottom: '1px solid var(--line)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: 'var(--soft)',
                    color: 'var(--a)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Sparkles size={16} />
                </div>
                <div>
                  <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--fg)' }}>
                    {isBn ? 'মক ডায়াগনসিস ও করণীয়' : 'Post-Mock Diagnosis'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--mut)' }}>
                    {translating
                      ? isBn
                        ? 'অনুবাদ হচ্ছে...'
                        : 'Translating...'
                      : isBn
                        ? 'সংক্ষিপ্ত ও কার্যকর গাইড'
                        : 'High-signal summary & next steps'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className="seg" style={{ margin: 0, padding: 3, borderRadius: 999 }}>
                  <button
                    type="button"
                    className={!isBn ? 'on' : ''}
                    disabled={translating}
                    onClick={() => onChangeLang('en')}
                    style={{ padding: '4px 10px', fontSize: 12, borderRadius: 999 }}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    className={isBn ? 'on' : ''}
                    disabled={translating}
                    onClick={() => onChangeLang('bn')}
                    style={{ padding: '4px 10px', fontSize: 12, borderRadius: 999 }}
                  >
                    বাংলা
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="btn btn-ghost btn-sm"
                  title="Refresh diagnosis"
                  style={{ padding: '6px 10px', borderRadius: 999 }}
                >
                  <RefreshCw size={13} className={loading ? 'spin-anim' : ''} />
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 999,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--line)',
                    color: 'var(--fg)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {error && (
              <div
                style={{
                  padding: '10px 12px',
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

            {loading && !coach && (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--mut)', fontSize: 14 }}>
                {isBn ? 'আপনার মক বিশ্লেষণ তৈরি হচ্ছে...' : 'Generating your post-mock diagnosis...'}
              </div>
            )}

            {coach && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: translating ? 0.65 : 1 }}>
                {/* Concise Summary */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--fg)', marginBottom: 4 }}>
                    {coach.headline}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.55 }}>
                    {coach.overallDiagnosis}
                  </div>
                </div>

                {/* Where You Lost Marks (Compact Rows) */}
                {coach.errorBreakdown?.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--mut)',
                      }}
                    >
                      <AlertTriangle size={13} /> {isBn ? 'কোথায় ভুল হচ্ছে' : 'Where You Lost Marks'}
                    </div>
                    <div className="ios-group" style={{ margin: 0 }}>
                      {coach.errorBreakdown.slice(0, 4).map((item, idx) => {
                        const b = severityBadge(item.severity);
                        return (
                          <div key={idx} className="ios-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                              <strong style={{ fontSize: 13.5, color: 'var(--fg)' }}>{item.category}</strong>
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  padding: '2px 7px',
                                  borderRadius: 999,
                                  background: b.bg,
                                  color: b.color,
                                  border: `1px solid ${b.border}`,
                                }}
                              >
                                {item.severity}
                              </span>
                            </div>
                            <div style={{ fontSize: 12.8, color: 'var(--fg-2)', lineHeight: 1.45 }}>{item.detail}</div>
                            {item.example && (
                              <div style={{ fontSize: 12, color: 'var(--mut)' }}>{item.example}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* What To Do (Concise Fixes) */}
                {coach.immediateFixes?.length > 0 && (
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: 14,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--mut)',
                      }}
                    >
                      <CheckCircle2 size={13} /> {isBn ? 'কী করতে হবে' : 'What To Do Next'}
                    </div>
                    <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {coach.immediateFixes.slice(0, 4).map((fix, i) => (
                        <li key={i} style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.45 }}>
                          {fix}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Videos to Watch */}
                {coach.videoTopics?.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--mut)',
                      }}
                    >
                      <PlayCircle size={13} /> {isBn ? 'উন্নতির জন্য ভিডিও' : 'Watch to Improve'}
                    </div>
                    <div className="ios-group" style={{ margin: 0 }}>
                      {coach.videoTopics.slice(0, 3).map((vid, idx) => (
                        <a
                          key={idx}
                          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(vid.searchQuery || vid.title)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ios-row ios-row-btn"
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--fg)' }}>{vid.title}</div>
                            <div style={{ fontSize: 12, color: 'var(--mut)' }}>{vid.why}</div>
                          </div>
                          <PlayCircle size={16} style={{ color: '#ef4444', flexShrink: 0 }} />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Footer Link to Nikolas */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                  <Link
                    href="/nikolas"
                    className="btn btn-ghost btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <MessageSquare size={14} />
                    <span>{isBn ? 'Nikolas-কে জিজ্ঞেস করুন' : 'Ask Nikolas about this mock'}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
