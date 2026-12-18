'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Send,
  Trash2,
  Sparkles,
  GraduationCap,
  ChevronLeft,
  Loader2,
} from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';

interface ChatMessage {
  id: number | string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
}

const STARTER_PROMPTS = [
  'Diagnose my weak areas from my mock scores',
  'Build my daily IELTS study routine',
  'Explain my recent wrong answers and patterns',
  'Quiz me on Band 8 academic vocabulary & paraphrasing',
];

export default function NikolasPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<number | null>(null);
  const [userName, setUserName] = useState('Student');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/');
      return;
    }
    setUserId(auth.id);
    setUserName(auth.name || 'Student');

    apiFetch<{ messages: ChatMessage[] }>(`/nikolas/history?userId=${auth.id}`)
      .then((res) => {
        setMessages(res?.messages || []);
      })
      .catch((err: any) => {
        setError(err?.message || 'Could not load chat history.');
      })
      .finally(() => setLoadingHistory(false));
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function sendMessage(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || !userId || sending) return;

    setError(null);
    if (!textOverride) setInput('');
    const optimisticUser: ChatMessage = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
      }>('/nikolas/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, message: text }),
      });

      setMessages((prev) => {
        const withoutTmp = prev.filter((m) => m.id !== optimisticUser.id);
        const uMsg = res?.userMessage || optimisticUser;
        const aMsg = res?.assistantMessage || {
          id: `ai-${Date.now()}`,
          role: 'assistant' as const,
          content: res?.reply || '',
          createdAt: new Date().toISOString(),
        };
        return [...withoutTmp, uMsg, aMsg];
      });
    } catch (err: any) {
      setError(err?.message || 'Professor Nikolas is temporarily unavailable.');
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    if (!userId || clearing) return;
    setClearing(true);
    setError(null);
    try {
      await apiFetch(`/nikolas/history?userId=${userId}`, { method: 'DELETE' });
      setMessages([]);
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
        maxWidth: 920,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        minHeight: 'calc(100dvh - 110px)',
      }}
    >
      {/* Top Header */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 20,
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <Link
            href="/hub"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'var(--surface-2)',
              border: '1px solid var(--line)',
              color: 'var(--fg)',
              textDecoration: 'none',
              flexShrink: 0,
            }}
            aria-label="Back to Dashboard"
          >
            <ChevronLeft size={18} />
          </Link>

          <img
            src="/nikolas-avatar.jpg"
            alt="Professor Nikolas"
            width={48}
            height={48}
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              objectFit: 'cover',
              border: '1px solid var(--soft-bd)',
              flexShrink: 0,
            }}
          />

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>
                Professor Nikolas
              </h1>
              <span
                className="badge"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  background: 'var(--soft)',
                  color: 'var(--a)',
                  borderColor: 'var(--soft-bd)',
                }}
              >
                <GraduationCap size={12} /> English PhD · IELTS Mentor
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--mut)' }}>
              Live-connected to {userName}&apos;s mock scores, mistakes, and daily Vocabulary/Paraphrase progress
            </p>
          </div>
        </div>

        {messages.length > 0 && (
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
        )}
      </div>

      {/* Chat Area */}
      <div
        style={{
          flex: 1,
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 20,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflowY: 'auto',
          minHeight: 380,
          maxHeight: 'calc(100dvh - 300px)',
        }}
      >
        {loadingHistory ? (
          <div style={{ margin: 'auto', color: 'var(--mut)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Loader2 size={16} className="spin" /> Loading conversation with Professor Nikolas...
          </div>
        ) : messages.length === 0 ? (
          <div
            style={{
              margin: 'auto',
              maxWidth: 540,
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              padding: '20px 10px',
            }}
          >
            <img
              src="/nikolas-avatar.jpg"
              alt="Professor Nikolas"
              width={72}
              height={72}
              style={{
                width: 72,
                height: 72,
                borderRadius: 20,
                objectFit: 'cover',
                border: '2px solid var(--soft-bd)',
              }}
            />
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--fg)' }}>
                Hello {userName}, I&apos;m Professor Nikolas.
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--fg-2)', lineHeight: 1.6 }}>
                I can read your SuperMoc database directly — your Listening/Reading/Writing/Speaking scores, missed questions, and daily practice streaks. Ask me anything about your preparation.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 8,
                width: '100%',
                marginTop: 6,
              }}
            >
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  style={{
                    textAlign: 'left',
                    padding: '11px 13px',
                    borderRadius: 14,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--line)',
                    color: 'var(--fg)',
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                  }}
                >
                  <Sparkles size={14} style={{ color: 'var(--a)', marginTop: 2, flexShrink: 0 }} />
                  <span>{prompt}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: isUser ? 'flex-end' : 'flex-start',
                  alignItems: 'flex-end',
                  gap: 10,
                }}
              >
                {!isUser && (
                  <img
                    src="/nikolas-avatar.jpg"
                    alt="Nikolas"
                    width={30}
                    height={30}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 10,
                      objectFit: 'cover',
                      flexShrink: 0,
                      border: '1px solid var(--line)',
                    }}
                  />
                )}
                <div
                  style={{
                    maxWidth: '78%',
                    padding: '11px 15px',
                    borderRadius: isUser ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                    background: isUser ? 'var(--a)' : 'var(--surface-2)',
                    color: isUser ? '#ffffff' : 'var(--fg)',
                    border: isUser ? 'none' : '1px solid var(--line)',
                    fontSize: 14,
                    lineHeight: 1.6,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {m.content}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/nikolas-avatar.jpg"
              alt="Nikolas"
              width={30}
              height={30}
              style={{
                width: 30,
                height: 30,
                borderRadius: 10,
                objectFit: 'cover',
                flexShrink: 0,
                border: '1px solid var(--line)',
              }}
            />
            <div
              style={{
                padding: '10px 14px',
                borderRadius: '18px 18px 18px 4px',
                background: 'var(--surface-2)',
                border: '1px solid var(--line)',
                color: 'var(--mut)',
                fontSize: 13.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Loader2 size={14} className="spin" /> Professor Nikolas is reviewing your records...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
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

      {/* Composer */}
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 18,
          padding: 10,
          display: 'flex',
          alignItems: 'flex-end',
          gap: 10,
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Professor Nikolas about your scores, mistakes, grammar, or study plan..."
          rows={1}
          style={{
            flex: 1,
            resize: 'none',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'var(--fg)',
            fontFamily: 'inherit',
            fontSize: 14.5,
            lineHeight: 1.5,
            padding: '8px 10px',
            maxHeight: 120,
          }}
        />
        <button
          type="button"
          onClick={() => sendMessage()}
          disabled={sending || !input.trim()}
          className="btn btn-primary"
          style={{
            borderRadius: 12,
            padding: '10px 16px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            opacity: sending || !input.trim() ? 0.55 : 1,
            cursor: sending || !input.trim() ? 'default' : 'pointer',
          }}
        >
          <Send size={15} />
          <span>Send</span>
        </button>
      </div>
    </main>
  );
}
