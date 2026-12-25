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
  Volume2,
  VolumeX,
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
  const [scale, setScale] = useState(1.2);
  const [theme, setTheme] = useState<ReaderTheme>('light');
  const [flipSound, setFlipSound] = useState(true);
  const [flipAnim, setFlipAnim] = useState<{ dir: 'next' | 'prev'; key: number; snapshot: string | null } | null>(null);
  const flipAudioCtxRef = useRef<AudioContext | null>(null);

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

  const stageRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    const auth = getAuthUser();
    const qs = auth?.id ? `?userId=${auth.id}` : '';

    apiFetch<BookDetail>(`/books/${encodeURIComponent(slug)}${qs}`)
      .then((data) => {
        if (cancelled) return;
        setBook(data);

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

  useEffect(() => {
    if (!book?.slug) return;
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
  }, [book?.slug]);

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

        const containerW = Math.max(280, (stageRef.current?.clientWidth || 780) - 16);
        const baseVp = pdfPage.getViewport({ scale: 1 });
        const fitScale = containerW / baseVp.width;
        const effectiveScale = window.innerWidth < 960 ? Math.min(scale, fitScale) : fitScale * (scale / 1.15);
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
      } catch {}
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, page, scale]);

  const playPageFlipSound = useCallback(() => {
    if (!flipSound || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!flipAudioCtxRef.current || flipAudioCtxRef.current.state === 'closed') {
        flipAudioCtxRef.current = new AudioCtx();
      }
      const ctx = flipAudioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const now = ctx.currentTime;
      const dur = 0.21;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        const env = Math.sin(Math.PI * t) * Math.pow(1 - t * 0.4, 1.4);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.08);
      filter.frequency.exponentialRampToValueAtTime(850, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + dur);
    } catch {}
  }, [flipSound]);

  const goToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.min(Math.max(1, targetPage), totalPages || Math.max(1, targetPage));
      setPage((prev) => {
        if (clamped === prev) return prev;
        const dir: 'next' | 'prev' = clamped > prev ? 'next' : 'prev';
        let snapshot: string | null = null;
        try {
          if (canvasRef.current && canvasRef.current.width > 0) {
            snapshot = canvasRef.current.toDataURL('image/jpeg', 0.6);
          }
        } catch {}
        playPageFlipSound();
        setFlipAnim({ dir, key: Date.now(), snapshot });
        return clamped;
      });
    },
    [totalPages, playPageFlipSound],
  );

  useEffect(() => {
    if (!flipAnim) return;
    const t = window.setTimeout(() => setFlipAnim(null), 580);
    return () => window.clearTimeout(t);
  }, [flipAnim]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') goToPage(page + 1);
      if (e.key === 'ArrowLeft') goToPage(page - 1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, goToPage]);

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
    <main className="page reader-page" style={{ maxWidth: '100%', padding: '12px 12px 28px' }}>
      <div className="reader-shell">
        {/* LEFT RAIL: Book info, Page Nav, Zoom, Theme, Bookmarks */}
        <aside className="reader-rail reader-rail-left card">
          <Link href="/books" className="btn btn-soft btn-sm btn-pill" style={{ alignSelf: 'flex-start' }}>
            <ChevronLeft size={15} />
            <span>Books</span>
          </Link>

          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.28, letterSpacing: '-0.015em' }}>
              {book?.title || 'Loading...'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2 }}>{book?.author}</div>
          </div>

          <div style={{ height: 1, background: 'var(--line)' }} />

          {/* Page Navigation */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--mut)', marginBottom: 8 }}>
              Page Navigation
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(pageInput);
                if (n >= 1 && n <= totalPages) goToPage(n);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}
            >
              <input
                className="inp mono"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                style={{ width: 62, height: 34, textAlign: 'center', borderRadius: 10, padding: '0 6px' }}
              />
              <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>of {totalPages || '—'}</span>
            </form>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                className="btn btn-soft btn-sm btn-pill"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                <ChevronLeft size={15} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm btn-pill"
                disabled={!totalPages || page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--line)' }} />

          {/* View Controls */}
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <button
                type="button"
                className="btn btn-soft btn-sm btn-pill"
                onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
                title="Zoom out"
              >
                <ZoomOut size={14} />
              </button>
              <span className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                className="btn btn-soft btn-sm btn-pill"
                onClick={() => setScale((s) => Math.min(2.1, Number((s + 0.15).toFixed(2))))}
                title="Zoom in"
              >
                <ZoomIn size={14} />
              </button>
            </div>

            <button
              type="button"
              className="btn btn-soft btn-sm btn-pill"
              onClick={() => setTheme((t) => (t === 'light' ? 'sepia' : t === 'sepia' ? 'dark' : 'light'))}
              style={{ justifyContent: 'center' }}
            >
              {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
              <span style={{ textTransform: 'capitalize' }}>{theme} Paper</span>
            </button>

            <button
              type="button"
              className="btn btn-soft btn-sm btn-pill"
              onClick={() => setFlipSound((v) => !v)}
              style={{ justifyContent: 'center' }}
            >
              {flipSound ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>{flipSound ? 'Flip Sound: On' : 'Flip Sound: Off'}</span>
            </button>

            <button
              type="button"
              onClick={toggleBookmark}
              className={`btn btn-sm btn-pill ${isBookmarked ? 'btn-primary' : 'btn-soft'}`}
              style={{ justifyContent: 'center' }}
            >
              <Bookmark size={14} fill={isBookmarked ? 'currentColor' : 'none'} />
              <span>{isBookmarked ? 'Bookmarked' : 'Bookmark Page'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDrawer(true)}
              className="btn btn-soft btn-sm btn-pill"
              style={{ justifyContent: 'center' }}
            >
              <ListChecks size={14} />
              <span>All Marks ({marks.length + bookmarks.length})</span>
            </button>
          </div>
        </aside>

        {/* CENTER: Unobstructed Book Stage */}
        <section ref={stageRef} className="reader-stage">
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
              className={flipAnim ? `book-page-turn-${flipAnim.dir}` : undefined}
              style={{
                position: 'relative',
                background: '#fff',
                borderRadius: 14,
                boxShadow: '0 18px 46px rgba(0, 0, 0, 0.28)',
                overflow: 'hidden',
                userSelect: toolMode === 'select' || toolMode === 'highlight' ? 'text' : 'none',
              }}
            >
              {flipAnim && (
                <div
                  key={flipAnim.key}
                  aria-hidden="true"
                  className={`curl-stage curl-${flipAnim.dir}`}
                >
                  {[0, 1, 2, 3, 4, 5].map((stripIdx) => {
                    const isNext = flipAnim.dir === 'next';
                    const order = isNext ? stripIdx : 5 - stripIdx;
                    return (
                      <div
                        key={stripIdx}
                        className={`curl-strip curl-strip-${flipAnim.dir}`}
                        style={{
                          left: `${stripIdx * (100 / 6)}%`,
                          width: `${100 / 6 + 0.4}%`,
                          animationDelay: `${order * 24}ms`,
                          backgroundImage: flipAnim.snapshot ? `url(${flipAnim.snapshot})` : undefined,
                          backgroundSize: '600% 100%',
                          backgroundPosition: `${stripIdx * 20}% 0%`,
                        }}
                      />
                    );
                  })}
                  <div className={`curl-shadow curl-shadow-${flipAnim.dir}`} />
                </div>
              )}
              <canvas
                ref={canvasRef}
                style={{
                  display: 'block',
                  filter: pageFilter,
                  transition: 'filter 0.2s ease',
                }}
              />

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
        </section>

        {/* RIGHT RAIL: Marking Tools (Select, Highlight, Pen, Eraser, Colors) */}
        <aside className="reader-rail reader-rail-right card">
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--mut)' }}>
            Marking Tools
          </div>

          <div className="reader-tool-list">
            {(
              [
                { id: 'select', label: 'Select Text', icon: MousePointer2 },
                { id: 'highlight', label: 'Highlight', icon: Highlighter },
                { id: 'pen', label: 'Freehand Pen', icon: Pen },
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
                  className={`btn btn-sm btn-pill ${on ? 'btn-primary' : 'btn-soft'}`}
                  style={{ justifyContent: 'flex-start', height: 36, padding: '0 14px' }}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div style={{ height: 1, background: 'var(--line)' }} />

          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--mut)', marginBottom: 8 }}>
              Ink Color
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {COLORS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  title={c.label}
                  onClick={() => setActiveColor(c.key)}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: c.hex,
                    border: activeColor === c.key ? '2.5px solid var(--fg)' : '2px solid transparent',
                    transform: activeColor === c.key ? 'scale(1.15)' : 'scale(1)',
                    transition: 'transform 0.15s ease',
                  }}
                />
              ))}
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'var(--mut)', lineHeight: 1.45 }}>
            Tip: Select text for Highlight, Underline, Note, or Bangla translation.
          </div>
        </aside>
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

      {/* Quick Bangla Translation Card */}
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
            background: 'rgba(0,0,0,0.42)',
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
                            goToPage(m.page);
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
                Tap Bookmark Page to save pages here.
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
                          goToPage(b.page);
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
        .reader-shell {
          display: grid;
          grid-template-columns: 186px minmax(0, 1fr) 172px;
          gap: 12px;
          align-items: start;
          width: 100%;
        }
        .reader-rail {
          position: sticky;
          top: 68px;
          padding: 13px 12px;
          border-radius: 18px;
          display: flex;
          flex-direction: column;
          gap: 11px;
          backdrop-filter: blur(18px);
        }
        .reader-tool-list {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .reader-stage {
          display: flex;
          justify-content: center;
          align-items: flex-start;
          min-width: 0;
          overflow-x: auto;
          padding: 2px 4px 18px;
          perspective: 2200px;
        }
        @keyframes bookTurnNext {
          0% {
            transform: rotateY(4deg) scale(0.995);
          }
          100% {
            transform: rotateY(0deg) scale(1);
          }
        }
        @keyframes bookTurnPrev {
          0% {
            transform: rotateY(-4deg) scale(0.995);
          }
          100% {
            transform: rotateY(0deg) scale(1);
          }
        }
        .book-page-turn-next {
          transform-origin: left center;
          animation: bookTurnNext 0.52s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .book-page-turn-prev {
          transform-origin: right center;
          animation: bookTurnPrev 0.52s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .curl-stage {
          position: absolute;
          inset: 0;
          z-index: 25;
          pointer-events: none;
          perspective: 2200px;
          transform-style: preserve-3d;
        }
        .curl-strip {
          position: absolute;
          top: 0;
          bottom: 0;
          background-color: #fbfaf7;
          background-repeat: no-repeat;
          backface-visibility: hidden;
          transform-style: preserve-3d;
          will-change: transform, opacity, filter;
        }
        .curl-strip::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(
            90deg,
            rgba(0, 0, 0, 0.14) 0%,
            rgba(255, 255, 255, 0.28) 38%,
            rgba(0, 0, 0, 0.08) 100%
          );
          pointer-events: none;
        }
        @keyframes curlStripNext {
          0% {
            transform: rotateY(0deg) translateZ(0px) skewY(0deg);
            filter: brightness(1);
            opacity: 1;
          }
          35% {
            transform: rotateY(-38deg) translateZ(26px) skewY(-2.4deg);
            filter: brightness(1.04);
            opacity: 0.98;
          }
          70% {
            transform: rotateY(-82deg) translateZ(18px) skewY(-3.5deg);
            filter: brightness(0.92);
            opacity: 0.72;
          }
          100% {
            transform: rotateY(-122deg) translateZ(0px) skewY(-1deg);
            filter: brightness(0.8);
            opacity: 0;
          }
        }
        @keyframes curlStripPrev {
          0% {
            transform: rotateY(0deg) translateZ(0px) skewY(0deg);
            filter: brightness(1);
            opacity: 1;
          }
          35% {
            transform: rotateY(38deg) translateZ(26px) skewY(2.4deg);
            filter: brightness(1.04);
            opacity: 0.98;
          }
          70% {
            transform: rotateY(82deg) translateZ(18px) skewY(3.5deg);
            filter: brightness(0.92);
            opacity: 0.72;
          }
          100% {
            transform: rotateY(122deg) translateZ(0px) skewY(1deg);
            filter: brightness(0.8);
            opacity: 0;
          }
        }
        .curl-strip-next {
          transform-origin: left center;
          animation: curlStripNext 0.48s cubic-bezier(0.25, 0.85, 0.35, 1) forwards;
        }
        .curl-strip-prev {
          transform-origin: right center;
          animation: curlStripPrev 0.48s cubic-bezier(0.25, 0.85, 0.35, 1) forwards;
        }
        @keyframes curlShadowSweepNext {
          0% {
            opacity: 0.42;
            transform: translateX(0%);
          }
          100% {
            opacity: 0;
            transform: translateX(-100%);
          }
        }
        @keyframes curlShadowSweepPrev {
          0% {
            opacity: 0.42;
            transform: translateX(0%);
          }
          100% {
            opacity: 0;
            transform: translateX(100%);
          }
        }
        .curl-shadow {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .curl-shadow-next {
          background: linear-gradient(90deg, transparent 55%, rgba(0, 0, 0, 0.28) 85%, transparent 100%);
          animation: curlShadowSweepNext 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .curl-shadow-prev {
          background: linear-gradient(270deg, transparent 55%, rgba(0, 0, 0, 0.28) 85%, transparent 100%);
          animation: curlShadowSweepPrev 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @media (max-width: 1120px) {
          .reader-shell {
            grid-template-columns: 1fr;
          }
          .reader-rail {
            position: static;
          }
          .reader-tool-list {
            flex-direction: row;
            flex-wrap: wrap;
          }
        }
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
