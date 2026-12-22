'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookMarked, Bookmark, BookOpen, Highlighter, Loader2, Search } from 'lucide-react';
import { apiFetch, getAuthUser } from '@/lib/api';
import { EASE_APPLE } from '@/components/MotionPrimitives';

interface BookItem {
  slug: string;
  title: string;
  author: string;
  category: string;
  coverColor: string;
  accentBg: string;
  description: string;
  pdfUrl: string;
  sizeLabel: string;
  lastPage: number;
  totalPages: number;
  bookmarksCount: number;
  marksCount: number;
}

export default function BooksLibraryPage() {
  const [books, setBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const auth = getAuthUser();
    const qs = auth?.id ? `?userId=${auth.id}` : '';
    apiFetch<BookItem[]>(`/books${qs}`)
      .then((res) => setBooks(Array.isArray(res) ? res : []))
      .catch(() => setBooks([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = books.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.category.toLowerCase().includes(q)
    );
  });

  return (
    <main className="page">
      <div
        className="card"
        style={{
          padding: '22px 24px',
          marginBottom: 22,
          borderRadius: 22,
          background: 'radial-gradient(circle at 0% 0%, rgba(var(--a-rgb), 0.14), transparent 55%), var(--surface)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: 'var(--a-soft)',
              color: 'var(--a)',
              display: 'grid',
              placeItems: 'center',
              flex: 'none',
            }}
          >
            <BookMarked size={22} strokeWidth={1.9} />
          </div>
          <div>
            <h1 className="app-title" style={{ fontSize: 25, margin: 0, letterSpacing: '-0.025em' }}>
              Books Library
            </h1>
            <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--mut)' }}>
              Read, highlight passages, draw notes, translate &amp; bookmark your progress across devices
            </p>
          </div>
        </div>

        <div style={{ position: 'relative', minWidth: 230, flex: '0 1 280px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--mut)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="inp"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search books or authors..."
            style={{ paddingLeft: 35, borderRadius: 999, height: 38 }}
          />
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--mut)' }}>
          <Loader2 size={18} className="spin" />
          <span>Loading your library...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--mut)' }}>
          No books matched &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
            gap: 18,
          }}
        >
          {filtered.map((book, idx) => {
            const pct =
              book.totalPages > 0
                ? Math.min(100, Math.round((book.lastPage / book.totalPages) * 100))
                : 0;
            const started = book.lastPage > 1 || book.totalPages > 0;
            return (
              <motion.div
                key={book.slug}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.04, ease: EASE_APPLE }}
                className="card"
                style={{
                  padding: 18,
                  borderRadius: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    {/* Apple Books style mini cover */}
                    <div
                      style={{
                        width: 72,
                        height: 102,
                        borderRadius: 10,
                        background: book.accentBg,
                        color: '#fff',
                        padding: '10px 8px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxShadow: '0 8px 18px rgba(0, 0, 0, 0.22), inset 4px 0 0 rgba(255, 255, 255, 0.22)',
                        flex: 'none',
                      }}
                    >
                      <span style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.85 }}>
                        PDF
                      </span>
                      <div style={{ fontSize: 11, fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                        {book.title}
                      </div>
                      <span style={{ fontSize: 9, opacity: 0.85 }}>{book.sizeLabel}</span>
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <span className="badge neutral" style={{ fontSize: 11, marginBottom: 6 }}>
                        {book.category}
                      </span>
                      <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, lineHeight: 1.25 }}>
                        {book.title}
                      </h2>
                      <div style={{ fontSize: 13, color: 'var(--mut)', marginTop: 3 }}>{book.author}</div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', fontSize: 12, color: 'var(--mut)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Bookmark size={13} />
                          {book.bookmarksCount} saved
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Highlighter size={13} />
                          {book.marksCount} marks
                        </span>
                      </div>
                    </div>
                  </div>

                  <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--mut)', lineHeight: 1.5 }}>
                    {book.description}
                  </p>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', marginBottom: 6 }}>
                    <span>{started ? `Page ${book.lastPage}${book.totalPages ? ` of ${book.totalPages}` : ''}` : 'Not started yet'}</span>
                    {book.totalPages > 0 && <span className="mono">{pct}%</span>}
                  </div>
                  <div style={{ height: 5, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden', marginBottom: 12 }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: book.coverColor,
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>

                  <Link
                    href={`/books/${book.slug}`}
                    className="btn btn-primary btn-full btn-sm"
                    style={{ borderRadius: 12, height: 38, fontWeight: 600 }}
                  >
                    <BookOpen size={15} />
                    <span>{started && book.lastPage > 1 ? `Continue · Page ${book.lastPage}` : 'Read & Mark'}</span>
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </main>
  );
}
