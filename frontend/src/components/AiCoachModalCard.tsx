'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, Sparkles } from 'lucide-react';
import type { CoachReport } from '@/components/AiCoachCard';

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

export default function AiCoachModalCard({
  attemptId,
  coach,
  loading = false,
  lang,
  missedSummary,
}: AiCoachModalCardProps) {
  const isBn = lang === 'bn';

  return (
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
            {isBn ? 'ভুলের চার্ট, অডিও ক্লিপ ও Band 7+ সমাধান' : 'Mistake Charts, Audio Clips & Band 7+ Fix Plan'}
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
                  ? `৪ পার্টের গ্রাফ, প্রতিটি ভুলের অডিও ক্লিপ ও সংশোধনের উপায় দেখুন${missedSummary ? ` · ${missedSummary}` : ''}`
                  : `See 4-part charts, exact audio clips & how to reach Band 7+${missedSummary ? ` · ${missedSummary}` : ''}`}
          </div>
        </div>
      </div>

      {attemptId && (
        <Link
          href={`/attempts/${attemptId}/mistakes`}
          className="btn btn-primary btn-sm btn-pill"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}
        >
          <span>{isBn ? 'ভুল ও চার্ট দেখুন' : 'View Mistakes & Charts'}</span>
          <ChevronRight size={14} />
        </Link>
      )}
    </div>
  );
}
