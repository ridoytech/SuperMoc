'use client';

import React from 'react';
import { normalizeBlankPlaceholders } from '@/lib/blankUtils';

interface InlineTextProps {
  text: string;
  rangeHint?: [number, number] | null;
  answers: Record<string, string>;
  onAnswer: (n: number, value: string) => void;
  onRegisterRendered?: (n: number) => void;
}

export default function InlineText({
  text,
  rangeHint,
  answers,
  onAnswer,
  onRegisterRendered,
}: InlineTextProps) {
  const normalized = normalizeBlankPlaceholders(text, rangeHint || null, null);
  const chunks = normalized.split(/(\{\{\d{1,2}\}\})/g);
  let labelHandled = false;

  return (
    <>
      {chunks.map((ch, idx) => {
        const m = ch.match(/^\{\{(\d{1,2})\}\}$/);
        if (m) {
          labelHandled = true;
          const qn = +m[1];
          onRegisterRendered?.(qn);
          const val = String(answers[String(qn)] ?? '');
          return (
            <span key={idx} className="blank-wrap">
              <span className={`q-badge ${val.trim() ? 'answered' : ''}`}>{qn}</span>
              <input
                type="text"
                data-q={qn}
                data-q-anchor={qn}
                className={`blank-inp ${val.trim() ? 'has-val' : ''}`}
                value={val}
                placeholder="________"
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => onAnswer(qn, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const next = document.querySelector<HTMLInputElement>(`input[data-q="${qn + 1}"]`);
                    next?.focus();
                  }
                }}
              />
            </span>
          );
        }

        if (!ch) return null;
        if (!labelHandled) {
          labelHandled = true;
          const colonIdx = ch.indexOf(':');
          if (colonIdx > 0 && colonIdx <= 42) {
            return (
              <React.Fragment key={idx}>
                <span className="note-lbl">{ch.slice(0, colonIdx + 1)}</span>
                {ch.slice(colonIdx + 1)}
              </React.Fragment>
            );
          }
        }
        return <React.Fragment key={idx}>{ch}</React.Fragment>;
      })}
    </>
  );
}
