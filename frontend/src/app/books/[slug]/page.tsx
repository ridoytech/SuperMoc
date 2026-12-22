'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Highlighter,
  Languages,
  ListChecks,
  Loader2,
  Moon,
  MousePointer2,
  Pen,
  Sun,
  Trash2,
  Underline,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiFetch, assetUrl, getAuthUser } from '@/lib/api';
import { useToast } from '@/components/UiFeedback';

type ReaderTheme = 'light' | 'sepia' | 'dark';
type ToolMode = 'select' | 'highlight' | 'pen' | 'eraser';
type MarkColor = 'yellow' | 'green' | 'blue' | 'red' | 'orange';

interface BookMarkRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextHighlightMark {
  id: string;
  page: number;
  kind: 'highlight' | 'underline';
  color: MarkColor;
  text: string;
  note?: string;
  rects: BookMarkRect[];
  createdAt: string;
}

interface PageBookmark {
  id: string;
  page: number;
  label: string;
  createdAt: string;
}

interface PenStroke {
  id: string;
  page: number;
  color: MarkColor;
  width: number;
  points: Array<[number, number]>;
}

interface BookDetail {
  slug: string;
  title: string;
  author: string;
  category: string;
  pdfUrl: string;
  lastPage: number;
  totalPages: number;
  bookmarks: PageBookmark[];
  marks: TextHighlightMark[];
  penStrokes: PenStroke[];
}

const COLORS: Array<{ key: MarkColor; label: string; hex: string; fill: string }> = [
  { key: 'yellow', label: 'Yellow', hex: '#eab308', fill: 'rgba(250, 204, 21, 0.38)' },
  { key: 'green', label: 'Green', hex: '#22c55e', fill: 'rgba(74, 222, 128, 0.34)' },
  { key: 'blue', label: 'Blue', hex: '#3b82f6', fill: 'rgba(96, 165, 250, 0.34)' },
  { key: 'red', label: 'Red', hex: '#ef4444', fill: 'rgba(248, 113, 113, 0.34)' },
  { key: 'orange', label: 'Orange', hex: '#f97316', fill: 'rgba(251, 146, 60, 0.36)' },
];

const COLOR_MAP = Object.fromEntries(COLORS.map((c) => [c.key, c])) as Record<
  MarkColor,
  (typeof COLORS)[number]
>;

export default function BookReaderPage() {
  const params = useParams();
  const slug = String(params?.slug || '');
  const toast = useToast();

  const [book, setBook] = useState<BookDetail | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [theme, setTheme] = useState<ReaderTheme>('light');

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeColor, setActiveColor] = useState<MarkColor>('yellow');
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'marks' | 'bookmarks'>('marks');

  const [bookmarks, setBookmarks] = useState<PageBookmark[]>([]);
  const [marks, setMarks] = useState<TextHighlightMark[]>([]);
  const [penStrokes, setPenStrokes] = useState<PenStroke[]>([]);
  const [stateLoaded, setStateLoaded] = useState(false);

  const [selPopup, setSelPopup] = useState<{
    top: number;
    left: number;
    text: string;
    rects: BookMarkRect[];
  } | null>(null);
  const [translation, setTranslation] = useState<{ word: string; bn: string } | null>(null);
  const [translating, setTranslating] = useState(false);

  const pageBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const renderTaskRef = useRef<any>(null);
  const drawingRef = useRef<{ id: string; points: Array<[number, number]> } | null>(null);
  const erasingRef = useRef(false);
  const [liveStroke, setLiveStroke] = useState<Array<[number, number]> | null>(null);

  const localKey = useMemo(() => {
    const auth = getAuthUser();
    return `supermoc_book_${auth?.id || 'guest'}_${slug}`;
  }, [slug]);

  // 1. Load book metadata + saved user state
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    const auth = getAuthUser();
    const qs = auth?.id ? `?userId=${auth.id}` : '';

    apiFetch<BookDetail>(`/books/${encodeURIComponent(slug)}${qs}`)
      .then((data) => {
        if (cancelled) return;
        setBook(data);

        // Merge with localStorage if newer/present
        let mergedLast = data.lastPage || 1;
        let mergedBookmarks = Array.isArray(data.bookmarks) ? data.bookmarks : [];
        let mergedMarks = Array.isArray(data.marks) ? data.marks : [];
        let mergedPen = Array.isArray(data.penStrokes) ? data.penStrokes : [];

        try {
          const raw = localStorage.getItem(localKey);
          if (raw) {
            const loc = JSON.parse(raw);
            if (!auth?.id || (loc?.updatedAt && mergedBookmarks.length === 0 && mergedMarks.length === 0 && mergedPen.length === 0)) {
              if (loc.lastPage) mergedLast = loc.lastPage;
              if (Array.isArray(loc.bookmarks)) mergedBookmarks = loc.bookmarks;
              if (Array.isArray(loc.marks)) mergedMarks = loc.marks;
              if (Array.isArray(loc.penStrokes)) mergedPen = loc.penStrokes;
            }
          }
        } catch {}

        setPage(Math.max(1, mergedLast));
        setPageInput(String(Math.max(1, mergedLast)));
        if (data.totalPages) setTotalPages(data.totalPages);
        setBookmarks(mergedBookmarks);
        setMarks(mergedMarks);
        setPenStrokes(mergedPen);
        setStateLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setPdfError(err?.message || 'Could not load book');
          setLoadingPdf(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, localKey]);

  // 2. Load PDF document via pdfjs-dist
  useEffect(() => {
    if (!book?.pdfUrl) return;
    let cancelled = false;
    setLoadingPdf(true);
    setPdfError(null);

    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
        const proxyUrl = assetUrl(`/api/books/${encodeURIComponent(book.slug)}/pdf`);
        const doc = await pdfjs.getDocument({ url: proxyUrl, withCredentials: false }).promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setPage((p) => Math.min(Math.max(1, p), doc.numPages));
        setLoadingPdf(false);
      } catch (err: any) {
        if (!cancelled) {
          setPdfError(err?.message || 'Failed to load PDF file.');
          setLoadingPdf(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [book?.pdfUrl]);

  // 3. Auto-save state (localStorage + debounced DB sync)
  useEffect(() => {
    if (!stateLoaded || !slug) return;
    const payload = {
      lastPage: page,
      totalPages,
      bookmarks,
      marks,
      penStrokes,
      updatedAt: Date.now(),
    };
    try {
      localStorage.setItem(localKey, JSON.stringify(payload));
    } catch {}

    const auth = getAuthUser();
    if (!auth?.id) return;

    const timer = setTimeout(() => {
      apiFetch(`/books/${encodeURIComponent(slug)}/state`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: auth.id,
          lastPage: page,
          totalPages,
          bookmarks,
          marks,
          penStrokes,
        }),
      }).catch(() => {});
    }, 850);

    return () => clearTimeout(timer);
  }, [stateLoaded, slug, localKey, page, totalPages, bookmarks, marks, penStrokes]);

  // 4. Render current PDF page + selectable text layer
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || !textLayerRef.current || !pageBoxRef.current) return;
    let cancelled = false;
    setSelPopup(null);
    setPageInput(String(page));

    (async () => {
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
        }
        const pdfPage = await pdfDoc.getPage(page);
        if (cancelled) return;

        // Fit nicely on mobile/narrow viewports
        const containerW = Math.max(300, (pageBoxRef.current?.parentElement?.clientWidth || 820) - 32);
        const baseVp = pdfPage.getViewport({ scale: 1 });
        const responsiveScale = Math.min(scale, (containerW / baseVp.width) * (scale > 1.25 ? scale / 1.25 : 1));
        const effectiveScale = window.innerWidth < 760 ? Math.min(scale, containerW / baseVp.width) : responsiveScale;
        const viewport = pdfPage.getViewport({ scale: effectiveScale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const canvas = canvasRef.current!;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        pageBoxRef.current!.style.width = `${viewport.width}px`;
        pageBoxRef.current!.style.height = `${viewport.height}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const task = pdfPage.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;

        // Render selectable text layer
        const tlDiv = textLayerRef.current!;
        tlDiv.innerHTML = '';
        tlDiv.style.width = `${viewport.width}px`;
        tlDiv.style.height = `${viewport.height}px`;
        tlDiv.style.setProperty('--scale-factor', String(viewport.scale));

        const pdfjs = await import('pdfjs-dist');
        const textContent = await pdfPage.getTextContent();
        if (cancelled) return;

        const TextLayerCtor = (pdfjs as any).TextLayer;
        if (TextLayerCtor) {
          const tl = new TextLayerCtor({
            textContentSource: textContent,
            container: tlDiv,
            viewport,
          });
          await tl.render();
        }
      } catch (e: any) {
        if (e?.name !== 'RenderingCancelledException') {
          // ignore cancelled renders
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, page, scale]);

  // Keyboard navigation
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') setPage((p) => Math.min(totalPages || p, p + 1));
      if (e.key === 'ArrowLeft') setPage((p) => Math.max(1, p - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [totalPages]);

  // Handle text selection inside PDF text layer
  const handleTextMouseUp = useCallback(() => {
    if (toolMode === 'pen' || toolMode === 'eraser') return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !pageBoxRef.current || !textLayerRef.current) {
      setSelPopup(null);
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (!text) {
      setSelPopup(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (!textLayerRef.current.contains(range.commonAncestorContainer)) {
      setSelPopup(null);
      return;
    }

    const boxRect = pageBoxRef.current.getBoundingClientRect();
    const clientRects = Array.from(range.getClientRects()).filter((r) => r.width > 2 && r.height > 2);
    if (!clientRects.length || !boxRect.width || !boxRect.height) return;

    const rects: BookMarkRect[] = clientRects.map((r) => ({
      x: Math.max(0, (r.left - boxRect.left) / boxRect.width),
      y: Math.max(0, (r.top - boxRect.top) / boxRect.height),
      w: Math.min(1, r.width / boxRect.width),
      h: Math.min(1, r.height / boxRect.height),
    }));

    const first = clientRects[0];
    const popupTop = Math.max(12, first.top - 52);
    const popupLeft = Math.min(window.innerWidth - 260, Math.max(12, first.left));

    // If user is in direct Highlight mode, apply immediately!
    if (toolMode === 'highlight') {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      setMarks((prev) => [
        ...prev,
        {
          id,
          page,
          kind: 'highlight',
          color: activeColor,
          text: text.slice(0, 320),
          rects,
          createdAt: new Date().toISOString(),
        },
      ]);
      sel.removeAllRanges();
      setSelPopup(null);
      return;
    }

    setSelPopup({ top: popupTop, left: popupLeft, text, rects });
  }, [toolMode, page, activeColor]);

  function applySelectionMark(kind: 'highlight' | 'underline', color: MarkColor, withNote = false) {
    if (!selPopup) return;
    let note: string | undefined;
    if (withNote) {
      const entered = window.prompt('Add a short study note for this passage:');
      if (entered === null) return;
      note = entered.trim() || undefined;
    }
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    setMarks((prev) => [
      ...prev,
      {
        id,
        page,
        kind,
        color,
        text: selPopup.text.slice(0, 320),
        note,
        rects: selPopup.rects,
        createdAt: new Date().toISOString(),
      },
    ]);
    window.getSelection()?.removeAllRanges();
    setSelPopup(null);
    toast.success(kind === 'highlight' ? 'Passage highlighted' : 'Passage underlined');
  }

  async function translateSelection() {
    if (!selPopup) return;
    const phrase = selPopup.text.slice(0, 140);
    setTranslating(true);
    try {
      const res = await apiFetch<any>('/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: phrase, target: 'bn' }),
      });
      setTranslation({ word: phrase, bn: res?.translated || res?.translation || 'No translation found' });
    } catch {
      toast.error('Translation failed');
    } finally {
      setTranslating(false);
    }
  }

  // Pen & Eraser handlers in normalized 0..1 page coordinates
  function getNormPoint(e: React.PointerEvent<SVGSVGElement>): [number, number] | null {
    const el = svgRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
  }

  function eraseAtPoint(pt: [number, number]) {
    const threshold = 0.028;
    setPenStrokes((prev) =>
      prev.filter((s) => {
        if (s.page !== page) return true;
        return !s.points.some(([px, py]) => Math.hypot(px - pt[0], py - pt[1]) < threshold);
      }),
    );
  }

  function onSvgPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (toolMode !== 'pen' && toolMode !== 'eraser') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    if (!pt) return;
    if (toolMode === 'eraser') {
      erasingRef.current = true;
      eraseAtPoint(pt);
      return;
    }
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    drawingRef.current = { id, points: [pt] };
    setLiveStroke([pt]);
  }

  function onSvgPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (toolMode === 'eraser' && erasingRef.current) {
      const pt = getNormPoint(e);
      if (pt) eraseAtPoint(pt);
      return;
    }
    if (toolMode === 'pen' && drawingRef.current) {
      const pt = getNormPoint(e);
      if (!pt) return;
      drawingRef.current.points.push(pt);
      setLiveStroke([...drawingRef.current.points]);
    }
  }

  function onSvgPointerUp() {
    erasingRef.current = false;
    if (drawingRef.current && drawingRef.current.points.length >= 2) {
      const finished = drawingRef.current;
      setPenStrokes((prev) => [
        ...prev,
        { id: finished.id, page, color: activeColor, width: 2.5, points: finished.points },
      ]);
    }
    drawingRef.current = null;
    setLiveStroke(null);
  }

  const isBookmarked = bookmarks.some((b) => b.page === page);

  function toggleBookmark() {
    if (isBookmarked) {
      setBookmarks((prev) => prev.filter((b) => b.page !== page));
      toast.info(`Removed bookmark on page ${page}`);
    } else {
      const id = `${Date.now().toString(36)}`;
      setBookmarks((prev) => [
        ...prev,
        { id, page, label: `Page ${page}`, createdAt: new Date().toISOString() },
      ]);
      toast.success(`Bookmarked page ${page}`);
    }
  }

  const pageMarks = marks.filter((m) => m.page === page);
  const pageStrokes = penStrokes.filter((s) => s.page === page);

  const pageFilter =
    theme === 'dark'
      ? 'invert(0.91) hue-rotate(180deg) contrast(0.95)'
      : theme === 'sepia'
        ? 'sepia(0.32) contrast(0.98) brightness(0.97)'
        : 'none';

  return (
    <main className="page" style={{ maxWidth: 1180 }}>
      {/* Top Reader Toolbar */}
      <div
        className="card"
        style={{
          padding: '10px 14px',
          marginBottom: 14,
          borderRadius: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          position: 'sticky',
          top: 66,
          zIndex: 30,
          backdropFilter: 'blur(16px)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <Link href="/books" className="btn btn-ghost btn-sm btn-pill" style={{ padding: '5px 10px' }}>
            <ChevronLeft size={16} />
            <span>Books</span>
          </Link>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>
              {book?.title || 'Loading book...'}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--mut)' }}>{book?.author}</div>
          </div>
        </div>

        {/* Marking Tools */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: 'var(--surface-2)', padding: 3, borderRadius: 999, gap: 2 }}>
            {(
              [
                { id: 'select', label: 'Select', icon: MousePointer2 },
                { id: 'highlight', label: 'Highlight', icon: Highlighter },
                { id: 'pen', label: 'Pen', icon: Pen },
                { id: 'eraser', label: 'Eraser', icon: Eraser },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const on = toolMode === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setToolMode(t.id)}
                  className={`btn btn-sm btn-pill ${on ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 4px' }}>
            {COLORS.map((c) => (
              <button
                key={c.key}
                type="button"
                title={c.label}
                onClick={() => setActiveColor(c.key)}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: c.hex,
                  border: activeColor === c.key ? '2px solid var(--fg)' : '2px solid transparent',
                  transform: activeColor === c.key ? 'scale(1.15)' : 'scale(1)',
                  transition: 'transform 0.15s ease',
                }}
              />
            ))}
          </div>
        </div>

        {/* Zoom, Theme, Bookmark & Marks Drawer */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-pill"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
            title="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="mono" style={{ fontSize: 12, minWidth: 40, textAlign: 'center' }}>
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-pill"
            onClick={() => setScale((s) => Math.min(2.1, Number((s + 0.15).toFixed(2))))}
            title="Zoom in"
          >
            <ZoomIn size={14} />
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm btn-pill"
            onClick={() =>
              setTheme((t) => (t === 'light' ? 'sepia' : t === 'sepia' ? 'dark' : 'light'))
            }
            title={`Reading theme: ${theme}`}
          >
            {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
            <span style={{ textTransform: 'capitalize', fontSize: 12 }}>{theme}</span>
          </button>

          <button
            type="button"
            onClick={toggleBookmark}
            className={`btn btn-sm btn-pill ${isBookmarked ? 'btn-primary' : 'btn-soft'}`}
            title="Bookmark this page"
          >
            <Bookmark size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={() => setShowDrawer((v) => !v)}
            className={`btn btn-sm btn-pill ${showDrawer ? 'btn-primary' : 'btn-soft'}`}
          >
            <ListChecks size={14} />
            <span>Marks ({marks.length + bookmarks.length})</span>
          </button>
        </div>
      </div>

      {/* Main PDF Page Stage */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
        {loadingPdf ? (
          <div className="card" style={{ padding: 48, display: 'flex', alignItems: 'center', gap: 12, color: 'var(--mut)' }}>
            <Loader2 size={20} className="spin" />
            <span>Opening book PDF...</span>
          </div>
        ) : pdfError ? (
          <div className="card" style={{ padding: 36, color: '#ef4444' }}>
            {pdfError}
          </div>
        ) : (
          <div
            ref={pageBoxRef}
            onMouseUp={handleTextMouseUp}
            style={{
              position: 'relative',
              background: '#fff',
              borderRadius: 12,
              boxShadow: '0 14px 40px rgba(0, 0, 0, 0.24)',
              overflow: 'hidden',
              userSelect: toolMode === 'select' || toolMode === 'highlight' ? 'text' : 'none',
            }}
          >
            <canvas
              ref={canvasRef}
              style={{
                display: 'block',
                filter: pageFilter,
                transition: 'filter 0.2s ease',
              }}
            />

            {/* Saved Text Highlights & Underlines */}
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2 }}>
              {pageMarks.map((m) =>
                m.rects.map((r, ri) => (
                  <div
                    key={`${m.id}-${ri}`}
                    style={{
                      position: 'absolute',
                      left: `${r.x * 100}%`,
                      top: `${r.y * 100}%`,
                      width: `${r.w * 100}%`,
                      height: `${r.h * 100}%`,
                      background: m.kind === 'highlight' ? COLOR_MAP[m.color]?.fill : 'transparent',
                      borderBottom: m.kind === 'underline' ? `2.5px solid ${COLOR_MAP[m.color]?.hex}` : 'none',
                      borderRadius: 2,
                    }}
                  />
                )),
              )}
            </div>

            {/* Selectable PDF Text Layer */}
            <div
              ref={textLayerRef}
              className="pdf-text-layer"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 3,
                pointerEvents: toolMode === 'select' || toolMode === 'highlight' ? 'auto' : 'none',
              }}
            />

            {/* Freehand Pen / Eraser SVG Overlay */}
            <svg
              ref={svgRef}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              onPointerDown={onSvgPointerDown}
              onPointerMove={onSvgPointerMove}
              onPointerUp={onSvgPointerUp}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                zIndex: 4,
                touchAction: toolMode === 'pen' || toolMode === 'eraser' ? 'none' : 'auto',
                pointerEvents: toolMode === 'pen' || toolMode === 'eraser' ? 'auto' : 'none',
                cursor: toolMode === 'pen' ? 'crosshair' : toolMode === 'eraser' ? 'cell' : 'default',
              }}
            >
              {pageStrokes.map((s) => (
                <polyline
                  key={s.id}
                  fill="none"
                  stroke={COLOR_MAP[s.color]?.hex || '#ef4444'}
                  strokeWidth={0.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={s.points.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')}
                />
              ))}
              {liveStroke && (
                <polyline
                  fill="none"
                  stroke={COLOR_MAP[activeColor]?.hex || '#ef4444'}
                  strokeWidth={0.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={liveStroke.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')}
                />
              )}
            </svg>
          </div>
        )}

        {/* Bottom Page Navigator */}
        {totalPages > 0 && (
          <div
            className="card"
            style={{
              padding: '8px 14px',
              borderRadius: 999,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 20,
            }}
          >
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-pill"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} />
              <span>Prev</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(pageInput);
                if (n >= 1 && n <= totalPages) setPage(n);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}
            >
              <span>Page</span>
              <input
                className="inp mono"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                style={{ width: 54, height: 30, textAlign: 'center', padding: '0 6px', borderRadius: 8 }}
              />
              <span style={{ color: 'var(--mut)' }}>of {totalPages}</span>
            </form>

            <button
              type="button"
              className="btn btn-ghost btn-sm btn-pill"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Floating Text Selection Popover */}
      {selPopup && (
        <div
          className="card"
          style={{
            position: 'fixed',
            top: selPopup.top,
            left: selPopup.left,
            zIndex: 80,
            padding: '6px 8px',
            borderRadius: 999,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            boxShadow: '0 12px 30px rgba(0,0,0,0.28)',
          }}
        >
          <button
            type="button"
            className="btn btn-sm btn-soft btn-pill"
            onClick={() => applySelectionMark('highlight', activeColor, false)}
            title="Highlight"
          >
            <Highlighter size={13} />
            <span>Highlight</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-soft btn-pill"
            onClick={() => applySelectionMark('underline', activeColor, false)}
            title="Underline"
          >
            <Underline size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-soft btn-pill"
            onClick={() => applySelectionMark('highlight', activeColor, true)}
            title="Highlight + Note"
          >
            <span>+ Note</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary btn-pill"
            onClick={translateSelection}
            disabled={translating}
            title="Translate to Bangla"
          >
            <Languages size={13} />
            <span>{translating ? '...' : 'Bangla'}</span>
          </button>
        </div>
      )}

      {/* Quick Bangla Translation Toast Card */}
      {translation && (
        <div
          className="card"
          style={{
            position: 'fixed',
            bottom: 84,
            right: 20,
            zIndex: 85,
            maxWidth: 340,
            padding: '12px 14px',
            borderRadius: 16,
            boxShadow: '0 14px 34px rgba(0,0,0,0.28)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ fontSize: 12.5, color: 'var(--a)' }}>Bangla Meaning</strong>
            <button type="button" onClick={() => setTranslation(null)} style={{ color: 'var(--mut)' }}>
              <X size={14} />
            </button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--mut)', marginBottom: 4 }}>{translation.word}</div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>{translation.bn}</div>
        </div>
      )}

      {/* Saved Marks & Bookmarks Drawer */}
      {showDrawer && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
          onClick={() => setShowDrawer(false)}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 'min(380px, 92vw)',
              height: '100%',
              borderRadius: '20px 0 0 20px',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 17 }}>Marks &amp; Bookmarks</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowDrawer(false)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm btn-pill ${drawerTab === 'marks' ? 'btn-primary' : 'btn-soft'}`}
                onClick={() => setDrawerTab('marks')}
              >
                Highlights ({marks.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm btn-pill ${drawerTab === 'bookmarks' ? 'btn-primary' : 'btn-soft'}`}
                onClick={() => setDrawerTab('bookmarks')}
              >
                Bookmarks ({bookmarks.length})
              </button>
            </div>

            {drawerTab === 'marks' ? (
              marks.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--mut)', padding: '20px 0' }}>
                  Select any text on a page to highlight, underline, or attach a study note.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {marks.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--line)',
                        borderLeft: `4px solid ${COLOR_MAP[m.color]?.hex || '#eab308'}`,
                        background: 'var(--surface-2)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <button
                          type="button"
                          onClick={() => {
                            setPage(m.page);
                            setShowDrawer(false);
                          }}
                          style={{ fontSize: 12, fontWeight: 700, color: 'var(--a)' }}
                        >
                          Page {m.page} · {m.kind === 'underline' ? 'Underline' : 'Highlight'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMarks((prev) => prev.filter((x) => x.id !== m.id))}
                          style={{ color: 'var(--mut)' }}
                          title="Delete mark"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      <div style={{ fontSize: 13, lineHeight: 1.45 }}>&ldquo;{m.text}&rdquo;</div>
                      {m.note && (
                        <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 6, fontStyle: 'italic' }}>
                          Note: {m.note}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : bookmarks.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--mut)', padding: '20px 0' }}>
                Tap the Bookmark icon on any page to save it here.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {bookmarks
                  .slice()
                  .sort((a, b) => a.page - b.page)
                  .map((b) => (
                    <div
                      key={b.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: '1px solid var(--line)',
                        background: 'var(--surface-2)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPage(b.page);
                          setShowDrawer(false);
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13.5 }}
                      >
                        <Bookmark size={14} color="var(--a)" fill="var(--a)" />
                        <span>{b.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBookmarks((prev) => prev.filter((x) => x.id !== b.id))}
                        style={{ color: 'var(--mut)' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      <style jsx global>{`
        .pdf-text-layer {
          overflow: hidden;
          opacity: 0.25;
          line-height: 1;
        }
        .pdf-text-layer span,
        .pdf-text-layer br {
          color: transparent;
          position: absolute;
          white-space: pre;
          cursor: text;
          transform-origin: 0% 0%;
        }
        .pdf-text-layer ::selection {
          background: rgba(59, 130, 246, 0.42);
        }
      `}</style>
    </main>
  );
}
