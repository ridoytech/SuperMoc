'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Send,
  Trash2,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import MarkdownMessage from '@/components/MarkdownMessage';
import NikolasLogo from '@/components/NikolasLogo';

interface ChatMessage {
  id: number | string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
}

const STARTER_PROMPTS = [
  'Diagnose my weak areas from my mock scores',
  'আমার ভুলগুলো বাংলায় বুঝিয়ে বলো এবং ডেইলি রুটিন দাও',
  'Build my daily IELTS study routine',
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
      setError(err?.message || 'Nikolas is temporarily unavailable.');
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
        maxWidth: 820,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 'calc(100dvh - 80px)',
        paddingBottom: 24,
        fontFamily: "'Hind Siliguri', 'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Minimal New Chat action only when conversation exists */}
      {messages.length > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginBottom: 12,
          }}
        >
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

      {/* ChatGPT-style Open Conversation Flow (Page-level scroll, zero inner scroller) */}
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
              maxWidth: 560,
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
                Ask me in English or Bangla — I can inspect your mock scores, diagnose your exact mistakes, build a daily routine, or quiz you on Band 8+ vocabulary.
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
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                  }}
                >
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
                      fontFamily: "'Hind Siliguri', 'Inter', sans-serif",
                    }}
                  >
                    {m.content}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 14,
                }}
              >
                <div style={{ marginTop: 2 }}>
                  <NikolasLogo size={32} rounded={10} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <MarkdownMessage content={m.content} />
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <NikolasLogo size={32} rounded={10} />
            <div
              style={{
                color: 'var(--mut)',
                fontSize: 14,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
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

      {/* Sticky ChatGPT-style Composer */}
      <div
        style={{
          position: 'sticky',
          bottom: 14,
          zIndex: 20,
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 20,
          padding: '10px 12px',
          display: 'flex',
          alignItems: 'flex-end',
          gap: 10,
          boxShadow: '0 8px 28px rgba(0, 0, 0, 0.18)',
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Nikolas anything (English or বাংলা)..."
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
            padding: '8px 10px',
            maxHeight: 140,
          }}
        />
        <button
          type="button"
          onClick={() => sendMessage()}
          disabled={sending || !input.trim()}
          className="btn btn-primary"
          style={{
            borderRadius: 14,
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
