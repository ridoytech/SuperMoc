'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CalendarPlus,
  CheckCircle2,
  FileDown,
  ImagePlus,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import MarkdownMessage from '@/components/MarkdownMessage';
import NikolasLogo from '@/components/NikolasLogo';

interface RoutineTaskItem {
  label: string;
  category?: string;
  target?: string;
  durationMin?: number;
}

interface ChatMessage {
  id: number | string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
  previewImageUrl?: string;
  routineAdded?: { count: number } | null;
}

const STARTER_PROMPTS = [
  'Diagnose my weak areas from my mock scores',
  'আমার জন্য ৬ ঘণ্টার IELTS রুটিন টেবিল বানিয়ে দাও',
  'Build my daily IELTS study routine & add it to Routine',
  'Quiz me on Band 8 academic vocabulary & paraphrasing',
];

function extractRoutineMeta(raw: string): {
  cleanContent: string;
  tasks: RoutineTaskItem[];
  hasTable: boolean;
} {
  const str = String(raw || '');
  let tasks: RoutineTaskItem[] = [];
  const m = /\[\[ROUTINE_TASKS\|(\[[\s\S]*?\])\]\]/.exec(str);
  if (m) {
    try {
      const parsed = JSON.parse(m[1]);
      if (Array.isArray(parsed)) {
        tasks = parsed.filter((t: any) => t && typeof t.label === 'string' && t.label.trim());
      }
    } catch {}
  }
  const cleanContent = str.replace(/\[\[ROUTINE_TASKS\|[\s\S]*?\]\]/g, '').trim();
  const hasTable = /\|.+\|\s*\n\s*\|?\s*:?-{2,}:?\s*\|/.test(cleanContent);
  return { cleanContent, tasks, hasTable };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function markdownToPrintableHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  const inline = (txt: string) =>
    escapeHtml(txt)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (/^#{1,4}\s+/.test(trimmed)) {
      const txt = trimmed.replace(/^#{1,4}\s+/, '');
      out.push(`<h2>${inline(txt)}</h2>`);
      i++;
      continue;
    }
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(lines[i + 1].trim())
    ) {
      const splitRow = (line: string) =>
        line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const headers = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('#')) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      out.push(
        `<table><thead><tr>${headers.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${headers.map((_, ci) => `<td>${inline(r[ci] ?? '')}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
      );
      continue;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(`<li>${inline(lines[i].trim().replace(/^[-*•]\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }
    out.push(`<p>${inline(trimmed)}</p>`);
    i++;
  }
  return out.join('\n');
}

function downloadRoutinePdf(content: string, studentName: string) {
  const htmlBody = markdownToPrintableHtml(content);
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return;
  win.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SuperMoc — Study Routine</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'Hind Siliguri', 'Inter', system-ui, sans-serif; color: #1c1917; padding: 36px 40px; line-height: 1.55; }
    .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e25303; padding-bottom: 12px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 700; color: #e25303; }
    .meta { font-size: 12.5px; color: #6f6258; }
    h2 { font-size: 17px; margin: 18px 0 8px; color: #1c1917; }
    p { margin: 6px 0; font-size: 14px; }
    ul { margin: 6px 0 12px 20px; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13.5px; }
    th { background: #fcf8f3; color: #1c1917; text-align: left; padding: 9px 11px; border: 1px solid #e5dad0; font-weight: 700; }
    td { padding: 8px 11px; border: 1px solid #e5dad0; vertical-align: top; }
    @media print { body { padding: 16px; } }
  </style>
</head>
<body>
  <div class="head">
    <div class="brand">SuperMoc · IELTS Study Plan</div>
    <div class="meta">${escapeHtml(studentName)} · ${new Date().toLocaleDateString('en-GB')}</div>
  </div>
  ${htmlBody}
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 350); };</script>
</body>
</html>`);
  win.document.close();
}

export default function NikolasPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<number | null>(null);
  const [userName, setUserName] = useState('Student');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [applyingMsgId, setApplyingMsgId] = useState<string | number | null>(null);
  const [appliedMsgIds, setAppliedMsgIds] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const counseledAttemptRef = useRef<string | null>(null);

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/login');
      return;
    }
    setUserId(auth.id);
    setUserName(auth.name || 'Student');

    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const attemptIdParam = params?.get('attemptId');

    apiFetch<{ messages: ChatMessage[] }>(`/nikolas/history?userId=${auth.id}`)
      .then((res) => {
        setMessages(res?.messages || []);
        if (attemptIdParam && counseledAttemptRef.current !== attemptIdParam) {
          counseledAttemptRef.current = attemptIdParam;
          setSending(true);
          apiFetch<{ userMessage?: ChatMessage; assistantMessage?: ChatMessage }>('/nikolas/counsel-attempt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: auth.id, attemptId: Number(attemptIdParam) }),
          })
            .then((cRes) => {
              if (cRes?.userMessage && cRes?.assistantMessage) {
                setMessages((prev) => [...prev, cRes.userMessage!, cRes.assistantMessage!]);
              }
              router.replace('/nikolas');
            })
            .catch((e: any) => {
              setError(e?.message || 'Could not analyze attempt with Nikolas.');
            })
            .finally(() => setSending(false));
        }
      })
      .catch((err: any) => {
        setError(err?.message || 'Could not load chat history.');
      })
      .finally(() => setLoadingHistory(false));
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  function handlePickImage(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Image size must be under 6 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAttachedImage(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) {
          handlePickImage(f);
          break;
        }
      }
    }
  }

  async function sendMessage(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    const imgToSend = textOverride ? null : attachedImage;
    if ((!text && !imgToSend) || !userId || sending) return;

    setError(null);
    if (!textOverride) {
      setInput('');
      setAttachedImage(null);
    }

    const optimisticUser: ChatMessage = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text || 'Analyze this image.',
      previewImageUrl: imgToSend || undefined,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        routineAdded?: { count: number } | null;
      }>('/nikolas/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          message: text,
          imageDataUrl: imgToSend || undefined,
        }),
      });

      setMessages((prev) => {
        const withoutTmp = prev.filter((m) => m.id !== optimisticUser.id);
        const uMsg: ChatMessage = {
          ...(res?.userMessage || optimisticUser),
          previewImageUrl: imgToSend || undefined,
        };
        const aMsg: ChatMessage = {
          ...(res?.assistantMessage || {
            id: `ai-${Date.now()}`,
            role: 'assistant' as const,
            content: res?.reply || '',
            createdAt: new Date().toISOString(),
          }),
          routineAdded: res?.routineAdded || null,
        };
        return [...withoutTmp, uMsg, aMsg];
      });
    } catch (err: any) {
      setError(err?.message || 'Nikolas is temporarily unavailable.');
    } finally {
      setSending(false);
    }
  }

  async function handleApplyRoutine(msgId: string | number, tasks: RoutineTaskItem[]) {
    if (!userId || applyingMsgId !== null || tasks.length === 0) return;
    setApplyingMsgId(msgId);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; count: number }>('/nikolas/apply-routine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, tasks }),
      });
      setAppliedMsgIds((prev) => ({ ...prev, [String(msgId)]: res?.count || tasks.length }));
    } catch (err: any) {
      setError(err?.message || 'Could not add routine tasks.');
    } finally {
      setApplyingMsgId(null);
    }
  }

  async function handleClear() {
    if (!userId || clearing) return;
    setClearing(true);
    setError(null);
    try {
      await apiFetch(`/nikolas/history?userId=${userId}`, { method: 'DELETE' });
      setMessages([]);
      setAppliedMsgIds({});
    } catch (err: any) {
      setError(err?.message || 'Could not clear history.');
    } finally {
      setClearing(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  return (
    <main
      className="page"
      style={{
        maxWidth: 840,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 'calc(100dvh - 80px)',
        paddingBottom: 24,
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {messages.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <button
            type="button"
            onClick={handleClear}
            disabled={clearing}
            className="btn btn-ghost btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Trash2 size={14} />
            <span>{clearing ? 'Clearing...' : 'New Chat'}</span>
          </button>
        </div>
      )}

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 22,
          paddingBottom: 24,
        }}
      >
        {loadingHistory ? (
          <div style={{ margin: '60px auto', color: 'var(--mut)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Loader2 size={16} className="spin" /> Loading conversation with Nikolas...
          </div>
        ) : messages.length === 0 ? (
          <div
            style={{
              margin: '32px auto',
              maxWidth: 580,
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 14,
              padding: '12px 6px',
            }}
          >
            <NikolasLogo size={64} rounded={18} />
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>
                Hello {userName}, I&apos;m Nikolas.
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--fg-2)', lineHeight: 1.65 }}>
                Ask anything in English or Bangla — upload question images, generate routine tables as PDF, or add routines directly to your Daily Routine automatically.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: 10,
                width: '100%',
                marginTop: 8,
              }}
            >
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    color: 'var(--fg)',
                    fontSize: 13.5,
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    fontFamily: "'Hind Siliguri', 'Inter', sans-serif",
                  }}
                >
                  <Sparkles size={14} style={{ color: 'var(--a)', marginTop: 3, flexShrink: 0 }} />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            if (isUser) {
              return (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div
                    style={{
                      maxWidth: '78%',
                      padding: '11px 16px',
                      borderRadius: '20px 20px 6px 20px',
                      background: 'var(--a)',
                      color: '#ffffff',
                      fontSize: 15,
                      lineHeight: 1.6,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      display: 'grid',
                      gap: 8,
                      fontFamily: "'Hind Siliguri', 'Inter', sans-serif",
                    }}
                  >
                    {m.previewImageUrl && (
                      <img
                        src={m.previewImageUrl}
                        alt="Uploaded question"
                        style={{
                          maxWidth: '100%',
                          maxHeight: 240,
                          borderRadius: 12,
                          objectFit: 'contain',
                          background: 'rgba(0,0,0,0.18)',
                        }}
                      />
                    )}
                    <span>{m.content}</span>
                  </div>
                </div>
              );
            }

            const { cleanContent, tasks, hasTable } = extractRoutineMeta(m.content);
            const appliedCount = appliedMsgIds[String(m.id)] ?? m.routineAdded?.count ?? null;

            return (
              <div key={m.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{ marginTop: 2 }}>
                  <NikolasLogo size={32} rounded={10} />
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 10 }}>
                  <MarkdownMessage content={cleanContent} />

                  {(hasTable || tasks.length > 0 || appliedCount !== null) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      {(hasTable || tasks.length > 0) && (
                        <button
                          type="button"
                          onClick={() => downloadRoutinePdf(cleanContent, userName)}
                          className="btn btn-ghost btn-sm btn-pill"
                          style={{ height: 32, padding: '0 13px', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                          <FileDown size={14} />
                          <span>Download PDF</span>
                        </button>
                      )}

                      {tasks.length > 0 && appliedCount === null && (
                        <button
                          type="button"
                          disabled={applyingMsgId === m.id}
                          onClick={() => handleApplyRoutine(m.id, tasks)}
                          className="btn btn-soft btn-sm btn-pill"
                          style={{ height: 32, padding: '0 14px', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                          {applyingMsgId === m.id ? <Loader2 size={14} className="spin" /> : <CalendarPlus size={14} />}
                          <span>Add to Routine ({tasks.length})</span>
                        </button>
                      )}

                      {appliedCount !== null && (
                        <Link
                          href="/routine"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '5px 13px',
                            borderRadius: 999,
                            background: 'rgba(34, 197, 94, 0.14)',
                            border: '1px solid rgba(34, 197, 94, 0.35)',
                            color: '#22c55e',
                            fontSize: 12.5,
                            fontWeight: 700,
                          }}
                        >
                          <CheckCircle2 size={14} />
                          <span>Added {appliedCount} tasks · Open Routine →</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <NikolasLogo size={32} rounded={10} />
            <div style={{ color: 'var(--mut)', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Loader2 size={15} className="spin" /> Nikolas is thinking...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          style={{
            marginBottom: 10,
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

      {/* Sticky Composer with Image Upload */}
      <div
        style={{
          position: 'sticky',
          bottom: 14,
          zIndex: 20,
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 20,
          padding: '10px 12px',
          display: 'grid',
          gap: 8,
          boxShadow: '0 8px 28px rgba(0, 0, 0, 0.18)',
        }}
      >
        {attachedImage && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 6px' }}>
            <div style={{ position: 'relative', display: 'inline-block' }}>
              <img
                src={attachedImage}
                alt="Attachment preview"
                style={{ width: 64, height: 64, borderRadius: 12, objectFit: 'cover', border: '1px solid var(--line)' }}
              />
              <button
                type="button"
                aria-label="Remove image"
                onClick={() => setAttachedImage(null)}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  border: 'none',
                  background: '#ef4444',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={12} />
              </button>
            </div>
            <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>
              Image attached — ask anything about it!
            </span>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              handlePickImage(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Upload image"
            aria-label="Upload image"
            className="btn btn-ghost btn-sm"
            style={{
              width: 38,
              height: 38,
              padding: 0,
              borderRadius: 12,
              flexShrink: 0,
              display: 'grid',
              placeItems: 'center',
              color: attachedImage ? 'var(--a)' : 'var(--mut)',
            }}
          >
            <ImagePlus size={18} />
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder="Ask Nikolas anything or attach an image (English / বাংলা)..."
            rows={1}
            style={{
              flex: 1,
              resize: 'none',
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--fg)',
              fontFamily: "'Hind Siliguri', 'Inter', sans-serif",
              fontSize: 15,
              lineHeight: 1.55,
              padding: '8px 6px',
              maxHeight: 140,
            }}
          />

          <button
            type="button"
            onClick={() => sendMessage()}
            disabled={sending || (!input.trim() && !attachedImage)}
            className="btn btn-primary"
            style={{
              borderRadius: 14,
              padding: '10px 16px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              opacity: sending || (!input.trim() && !attachedImage) ? 0.55 : 1,
              cursor: sending || (!input.trim() && !attachedImage) ? 'default' : 'pointer',
            }}
          >
            <Send size={15} />
            <span>Send</span>
          </button>
        </div>
      </div>
    </main>
  );
}
