'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { BookMarked, Bookmark, BookOpen, Highlighter, Loader2, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { apiFetch, assetUrl, getAuthUser } from '@/lib/api';
import { EASE_APPLE } from '@/components/MotionPrimitives';
import { useConfirm, useToast } from '@/components/UiFeedback';
import {
  addCustomBook,
  deleteCustomBook,
  getCustomBook,
  isCustomBookSlug,
  listCustomBooks,
} from '@/lib/customBooks';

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
  isCustom?: boolean;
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
        let doc: any;
        if (book.isCustom || isCustomBookSlug(book.slug)) {
          const rec = await getCustomBook(book.slug);
          if (!rec || cancelled) return;
          doc = await pdfjs.getDocument({ data: rec.pdfData.slice(0) }).promise;
        } else {
          const proxyUrl = assetUrl(`/api/books/${encodeURIComponent(book.slug)}/pdf`);
          doc = await pdfjs.getDocument({ url: proxyUrl, withCredentials: false }).promise;
        }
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
        width: '100%',
        height: 210,
        borderRadius: 12,
        overflow: 'hidden',
        background: coverSrc ? '#ffffff' : book.accentBg,
        boxShadow:
          '0 10px 22px rgba(0, 0, 0, 0.24), 0 2px 6px rgba(0, 0, 0, 0.14), inset 0 0 0 1px rgba(255, 255, 255, 0.12)',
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
  const toast = useToast();
  const confirmDialog = useConfirm();
  const [books, setBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [savingBook, setSavingBook] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newCategory, setNewCategory] = useState('IELTS / Custom');
  const [newPdfFile, setNewPdfFile] = useState<File | null>(null);
  const [newCoverUrl, setNewCoverUrl] = useState<string>('');

  async function loadAllBooks() {
    const auth = getAuthUser();
    const qs = auth?.id ? `?userId=${auth.id}` : '';
    try {
      const [remote, locals] = await Promise.all([
        apiFetch<BookItem[]>(`/books${qs}`).catch(() => []),
        listCustomBooks(),
      ]);
      const mappedLocals: BookItem[] = locals.map((c) => ({
        slug: c.slug,
        title: c.title,
        author: c.author,
        category: c.category,
        coverColor: c.coverColor,
        accentBg: c.accentBg,
        description: c.description,
        pdfUrl: '',
        coverImageUrl: c.coverImageUrl,
        sizeLabel: c.sizeLabel,
        lastPage: c.lastPage || 1,
        totalPages: c.totalPages || 0,
        bookmarksCount: Array.isArray(c.bookmarks) ? c.bookmarks.length : 0,
        marksCount:
          (Array.isArray(c.marks) ? c.marks.length : 0) +
          (Array.isArray(c.penStrokes) ? c.penStrokes.length : 0),
        isCustom: true,
      }));
      setBooks([...mappedLocals, ...(Array.isArray(remote) ? remote : [])]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAllBooks();
  }, []);

  function handleCoverPick(file: File | null) {
    if (!file) {
      setNewCoverUrl('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setNewCoverUrl(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAddBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newPdfFile) {
      toast.error('Please select a PDF book file.');
      return;
    }
    const title = newTitle.trim() || newPdfFile.name.replace(/\.pdf$/i, '');
    setSavingBook(true);
    try {
      await addCustomBook({
        title,
        author: newAuthor,
        category: newCategory,
        coverImageUrl: newCoverUrl || undefined,
        file: newPdfFile,
      });
      toast.success(`Added "${title}" to your Books Library.`);
      setAddOpen(false);
      setNewTitle('');
      setNewAuthor('');
      setNewCategory('IELTS / Custom');
      setNewPdfFile(null);
      setNewCoverUrl('');
      await loadAllBooks();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save custom book.');
    } finally {
      setSavingBook(false);
    }
  }

  async function handleDeleteCustom(book: BookItem) {
    const ok = await confirmDialog({
      title: 'Delete custom book?',
      message: `Remove "${book.title}" and its highlights from this browser?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    await deleteCustomBook(book.slug);
    try {
      localStorage.removeItem(`supermoc_book_cover_v1_${book.slug}`);
    } catch {}
    toast.success(`Deleted "${book.title}".`);
    await loadAllBooks();
  }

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

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '0 1 auto' }}>
          <div style={{ position: 'relative', minWidth: 200, flex: '1 1 220px' }}>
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
          <button
            type="button"
            className="btn btn-primary btn-sm btn-pill"
            onClick={() => setAddOpen(true)}
            style={{ height: 38, padding: '0 16px', flexShrink: 0 }}
          >
            <Plus size={15} strokeWidth={2.3} />
            <span>Add Book</span>
          </button>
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
            gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))',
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
                  padding: 12,
                  borderRadius: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div>
                  <Link href={`/books/${book.slug}`} style={{ display: 'block', marginBottom: 10 }}>
                    <RealBookCover book={book} />
                  </Link>

                  <h2
                    style={{
                      margin: 0,
                      fontSize: 14.5,
                      fontWeight: 700,
                      lineHeight: 1.25,
                      letterSpacing: '-0.015em',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {book.title}
                  </h2>
                  <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {book.author}
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--mut)', marginBottom: 5 }}>
                    <span>{started ? `P.${book.lastPage}${book.totalPages ? `/${book.totalPages}` : ''}` : book.sizeLabel}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <Bookmark size={11} />
                        {book.bookmarksCount}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <Highlighter size={11} />
                        {book.marksCount}
                      </span>
                    </span>
                  </div>
                  <div style={{ height: 3.5, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden', marginBottom: 9 }}>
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

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Link
                      href={`/books/${book.slug}`}
                      className="btn btn-primary btn-full btn-sm"
                      style={{ borderRadius: 999, height: 33, fontSize: 12.5, fontWeight: 600 }}
                    >
                      <BookOpen size={13} />
                      <span>{started && book.lastPage > 1 ? `Continue · P.${book.lastPage}` : 'Read Book'}</span>
                    </Link>
                    {book.isCustom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustom(book)}
                        title="Delete custom book"
                        aria-label={`Delete ${book.title}`}
                        className="btn btn-ghost btn-sm"
                        style={{ width: 33, height: 33, padding: 0, borderRadius: 999, flexShrink: 0, color: 'var(--bad)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Custom Book"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(0, 0, 0, 0.55)',
            backdropFilter: 'blur(6px)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
          onClick={() => !savingBook && setAddOpen(false)}
        >
          <form
            className="card"
            onSubmit={handleAddBookSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              padding: 22,
              borderRadius: 22,
              display: 'grid',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Add Custom Book</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--mut)' }}>
                  Saved locally in your browser with full highlights, pen &amp; bookmarks.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setAddOpen(false)}
                style={{ width: 32, height: 32, padding: 0, borderRadius: 999 }}
              >
                <X size={16} />
              </button>
            </div>

            <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 600 }}>
              <span>Book Title *</span>
              <input
                className="inp"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Cambridge Vocabulary for IELTS"
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 600 }}>
                <span>Author</span>
                <input
                  className="inp"
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 600 }}>
                <span>Category</span>
                <input
                  className="inp"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="IELTS / Reading"
                />
              </label>
            </div>

            <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 600 }}>
              <span>PDF File *</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                required
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setNewPdfFile(f);
                  if (f && !newTitle.trim()) {
                    setNewTitle(f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
                  }
                }}
                className="inp"
                style={{ padding: 9 }}
              />
            </label>

            <label style={{ display: 'grid', gap: 5, fontSize: 13, fontWeight: 600 }}>
              <span>Cover Image (optional)</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleCoverPick(e.target.files?.[0] || null)}
                className="inp"
                style={{ padding: 9 }}
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-ghost btn-pill"
                disabled={savingBook}
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-pill" disabled={savingBook}>
                {savingBook ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                <span>{savingBook ? 'Saving...' : 'Save Book'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
