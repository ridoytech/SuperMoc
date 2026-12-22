'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookMarked, Bookmark, BookOpen, Highlighter, Loader2, Search } from 'lucide-react';
import { apiFetch, assetUrl, getAuthUser } from '@/lib/api';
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
  coverImageUrl?: string;
  sizeLabel: string;
  lastPage: number;
  totalPages: number;
  bookmarksCount: number;
  marksCount: number;
}

function RealBookCover({ book }: { book: BookItem }) {
  const [coverSrc, setCoverSrc] = useState<string | null>(book.coverImageUrl || null);

  useEffect(() => {
    if (book.coverImageUrl) {
      setCoverSrc(book.coverImageUrl);
      return;
    }
    let cancelled = false;
    const cacheKey = `supermoc_book_cover_v1_${book.slug}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        setCoverSrc(cached);
        return;
      }
    } catch {}

    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
        const proxyUrl = assetUrl(`/api/books/${encodeURIComponent(book.slug)}/pdf`);
        const doc = await pdfjs.getDocument({ url: proxyUrl, withCredentials: false }).promise;
        if (cancelled) return;
        const page = await doc.getPage(1);
        if (cancelled) return;
        const baseVp = page.getViewport({ scale: 1 });
        const targetW = 320;
        const vp = page.getViewport({ scale: targetW / baseVp.width });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        if (cancelled) return;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        setCoverSrc(dataUrl);
        try {
          localStorage.setItem(cacheKey, dataUrl);
        } catch {}
        try {
          doc.destroy?.();
        } catch {}
      } catch {
        // Fallback to styled cover if PDF thumbnail fails
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [book.slug, book.coverImageUrl]);

  return (
    <div
      style={{
        position: 'relative',
        width: 108,
        height: 152,
        borderRadius: 12,
        overflow: 'hidden',
        flex: 'none',
        background: coverSrc ? '#ffffff' : book.accentBg,
        boxShadow:
          '0 10px 22px rgba(0, 0, 0, 0.28), 0 2px 6px rgba(0, 0, 0, 0.14), inset 0 0 0 1px rgba(255, 255, 255, 0.12)',
      }}
    >
      {coverSrc ? (
        <img
          src={coverSrc}
          alt={`${book.title} cover`}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'top center',
            display: 'block',
          }}
        />
      ) : (
        <div
          style={{
            width: '100%',
            height: '100%',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            color: '#ffffff',
          }}
        >
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.8 }}>
            {book.category}
          </span>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>{book.title}</div>
            <div style={{ fontSize: 12, opacity: 0.85, marginTop: 4 }}>{book.author}</div>
          </div>
        </div>
      )}

      {/* Subtle Apple Books spine crease highlight */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: 0,
          width: 10,
          background: 'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.18) 45%, rgba(0,0,0,0) 100%)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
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
          padding: '20px 24px',
          marginBottom: 24,
          borderRadius: 22,
          background: 'radial-gradient(circle at 0% 0%, rgba(var(--a-rgb), 0.12), transparent 55%), var(--surface)',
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
              width: 44,
              height: 44,
              borderRadius: 13,
              background: 'var(--a-soft)',
              color: 'var(--a)',
              display: 'grid',
              placeItems: 'center',
              flex: 'none',
            }}
          >
            <BookMarked size={21} strokeWidth={1.9} />
          </div>
          <div>
            <h1 className="app-title" style={{ fontSize: 24, margin: 0, letterSpacing: '-0.03em' }}>
              Books Library
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--mut)' }}>
              Apple Books-style reader with highlights, notes, Bangla translation &amp; bookmarks
            </p>
          </div>
        </div>

        <div style={{ position: 'relative', minWidth: 220, flex: '0 1 280px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 13,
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
            style={{ paddingLeft: 36, borderRadius: 999, height: 38 }}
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
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: 16,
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
                  padding: 16,
                  borderRadius: 20,
                  display: 'flex',
                  gap: 16,
                  alignItems: 'stretch',
                }}
              >
                <Link href={`/books/${book.slug}`} style={{ display: 'block', flex: 'none' }}>
                  <RealBookCover book={book} />
                </Link>

                <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                      <span className="badge neutral" style={{ fontSize: 10.5, padding: '2px 8px' }}>
                        {book.category}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--mut)' }}>{book.sizeLabel}</span>
                    </div>

                    <h2 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.015em', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {book.title}
                    </h2>
                    <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>{book.author}</div>

                    <div style={{ display: 'flex', gap: 12, marginTop: 7, fontSize: 11.5, color: 'var(--mut)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Bookmark size={12} />
                        {book.bookmarksCount}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Highlighter size={12} />
                        {book.marksCount} marks
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--mut)', marginBottom: 5 }}>
                      <span>{started ? `Page ${book.lastPage}${book.totalPages ? ` / ${book.totalPages}` : ''}` : 'Not started'}</span>
                      {book.totalPages > 0 && <span className="mono">{pct}%</span>}
                    </div>
                    <div style={{ height: 4, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden', marginBottom: 10 }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: 'var(--a)',
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>

                    <Link
                      href={`/books/${book.slug}`}
                      className="btn btn-primary btn-full btn-sm"
                      style={{ borderRadius: 999, height: 34, fontWeight: 600 }}
                    >
                      <BookOpen size={14} />
                      <span>{started && book.lastPage > 1 ? `Continue · P.${book.lastPage}` : 'Read Book'}</span>
                    </Link>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </main>
  );
}
