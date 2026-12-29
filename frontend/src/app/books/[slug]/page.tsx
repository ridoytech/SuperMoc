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
import { getCustomBook, isCustomBookSlug, updateCustomBookState } from '@/lib/customBooks';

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

function PageCurlOverlay({
  dir,
  snapshotCanvas,
}: {
  dir: 'next' | 'prev';
  snapshotCanvas: HTMLCanvasElement | null;
}) {
  const overlayRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const w = parent.clientWidth || 600;
    const h = parent.clientHeight || 800;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const duration = 380;
    const startTime = performance.now();
    let rafId = 0;

    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const draw = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      const t = easeInOutCubic(rawT);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (rawT >= 1) return;

      // Start Next peel immediately with a visible lift (0.08 -> 1.0)
      const p = dir === 'next' ? 0.08 + t * 0.92 : 1 - t * 0.92;
      const bx = w * (1 - p * 1.45);
      const ry = h * (1 - p * 1.45);

      ctx.save();
      ctx.beginPath();
      if (dir === 'next') {
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        if (ry > 0) {
          ctx.lineTo(w, ry);
          ctx.lineTo(bx, h);
        } else {
          const topX = w + (ry * (w - bx)) / Math.max(1, h - ry);
          ctx.lineTo(Math.max(0, topX), 0);
          ctx.lineTo(bx, h);
        }
        ctx.lineTo(0, h);
      } else {
        ctx.moveTo(w, 0);
        ctx.lineTo(0, 0);
        const lx = w * (1 - p * 1.45);
        const topX = w - Math.max(0, w - lx);
        if (ry > 0) {
          ctx.lineTo(0, ry);
          ctx.lineTo(w - bx, h);
        } else {
          ctx.lineTo(Math.min(w, topX), 0);
          ctx.lineTo(w - bx, h);
        }
        ctx.lineTo(w, h);
      }
      ctx.closePath();
      ctx.clip();

      if (snapshotCanvas && snapshotCanvas.width > 0) {
        ctx.drawImage(snapshotCanvas, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // 2. Compute fold segment endpoints (x1,y1) -> (x2,y2)
      let x1: number, y1: number, x2: number, y2: number;
      if (dir === 'next') {
        x1 = bx;
        y1 = h;
        if (ry >= 0) {
          x2 = w;
          y2 = ry;
        } else {
          x2 = w - (-ry / Math.max(1, h - ry)) * (w - bx);
          y2 = 0;
        }
      } else {
        x1 = w - bx;
        y1 = h;
        if (ry >= 0) {
          x2 = 0;
          y2 = ry;
        } else {
          x2 = (-ry / Math.max(1, h - ry)) * (w - bx);
          y2 = 0;
        }
      }

      // 3. Soft curved drop shadow under lifted corner onto new page
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (dir === 'next' ? 1 : -1) * (-dy / len);
      const ny = (dir === 'next' ? 1 : -1) * (dx / len);
      const flapDepth = Math.min(w * 0.42, len * 0.34) * Math.sin(Math.PI * Math.min(0.95, p + 0.08));

      ctx.save();
      const shadowGrad = ctx.createLinearGradient(
        (x1 + x2) / 2,
        (y1 + y2) / 2,
        (x1 + x2) / 2 + nx * (flapDepth + 36),
        (y1 + y2) / 2 + ny * (flapDepth + 36),
      );
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
      shadowGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.09)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 + nx * (flapDepth + 36), y2 + ny * (flapDepth + 36));
      ctx.lineTo(x1 + nx * (flapDepth + 36), y1 + ny * (flapDepth + 36));
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 4. Curved lifted paper-back flap (smooth quadratic curl edge)
      const cx = (x1 + x2) / 2 - nx * flapDepth * 1.15;
      const cy = (y1 + y2) / 2 - ny * flapDepth * 1.15;

      ctx.save();
      const paperGrad = ctx.createLinearGradient(
        (x1 + x2) / 2,
        (y1 + y2) / 2,
        cx,
        cy,
      );
      paperGrad.addColorStop(0, '#dcd8cf');
      paperGrad.addColorStop(0.28, '#fbfaf6');
      paperGrad.addColorStop(0.7, '#ffffff');
      paperGrad.addColorStop(1, '#ece8df');

      ctx.fillStyle = paperGrad;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetX = dir === 'next' ? -6 : 6;
      ctx.shadowOffsetY = 4;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [dir, snapshotCanvas]);

  return (
    <canvas
      ref={overlayRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 25,
        pointerEvents: 'none',
      }}
    />
  );
}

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
  const [flipAnim, setFlipAnim] = useState<{
    dir: 'next' | 'prev';
    key: number;
    snapshotCanvas: HTMLCanvasElement | null;
  } | null>(null);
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
  const [translation, setTranslation] = useState<{
    word: string;
    bn: string;
    alts?: string[];
  } | null>(null);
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
    if (isCustomBookSlug(slug)) {
      getCustomBook(slug)
        .then((rec) => {
          if (cancelled) return;
          if (!rec) {
            setPdfError('Custom book not found in this browser.');
            setLoadingPdf(false);
            return;
          }
          setBook({
            slug: rec.slug,
            title: rec.title,
            author: rec.author,
            category: rec.category,
            pdfUrl: '',
            lastPage: rec.lastPage || 1,
            totalPages: rec.totalPages || 0,
            bookmarks: Array.isArray(rec.bookmarks) ? rec.bookmarks : [],
            marks: Array.isArray(rec.marks) ? rec.marks : [],
            penStrokes: Array.isArray(rec.penStrokes) ? rec.penStrokes : [],
          });
          setPage(Math.max(1, rec.lastPage || 1));
          setPageInput(String(Math.max(1, rec.lastPage || 1)));
          if (rec.totalPages) setTotalPages(rec.totalPages);
          setBookmarks(Array.isArray(rec.bookmarks) ? rec.bookmarks : []);
          setMarks(Array.isArray(rec.marks) ? rec.marks : []);
          setPenStrokes(Array.isArray(rec.penStrokes) ? rec.penStrokes : []);
          setStateLoaded(true);
        })
        .catch(() => {
          if (!cancelled) {
            setPdfError('Could not load custom book.');
            setLoadingPdf(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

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
        let doc: any;
        if (isCustomBookSlug(book.slug)) {
          const rec = await getCustomBook(book.slug);
          if (!rec) throw new Error('Custom PDF data not found.');
          doc = await pdfjs.getDocument({ data: rec.pdfData.slice(0) }).promise;
        } else {
          const proxyUrl = assetUrl(`/api/books/${encodeURIComponent(book.slug)}/pdf`);
          doc = await pdfjs.getDocument({ url: proxyUrl, withCredentials: false }).promise;
        }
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

    if (isCustomBookSlug(slug)) {
      const timer = setTimeout(() => {
        updateCustomBookState(slug, {
          lastPage: page,
          totalPages,
          bookmarks,
          marks,
          penStrokes,
        }).catch(() => {});
      }, 450);
      return () => clearTimeout(timer);
    }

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
        let snapshotCanvas: HTMLCanvasElement | null = null;
        try {
          const src = canvasRef.current;
          if (src && src.width > 0 && src.height > 0) {
            const copy = document.createElement('canvas');
            copy.width = src.width;
            copy.height = src.height;
            const cctx = copy.getContext('2d');
            if (cctx) {
              cctx.drawImage(src, 0, 0);
              snapshotCanvas = copy;
            }
          }
        } catch {}
        playPageFlipSound();
        setFlipAnim({ dir, key: Date.now(), snapshotCanvas });
        return clamped;
      });
    },
    [totalPages, playPageFlipSound],
  );

  useEffect(() => {
    if (!flipAnim) return;
    const t = window.setTimeout(() => setFlipAnim(null), 410);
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

    setTranslation(null);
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
    setTranslation(null);
    toast.success(kind === 'highlight' ? 'Passage highlighted' : 'Passage underlined');
  }

  async function translateSelection() {
    if (!selPopup) return;
    const phrase = selPopup.text.trim().slice(0, 180);
    if (!phrase) return;
    setTranslating(true);
    try {
      // 1. Instant browser-direct Google Translate (no backend cold start delay)
      try {
        const directUrl =
          `https://translate.googleapis.com/translate_a/single?client=gtx` +
          `&sl=auto&tl=bn&dt=t&dt=bd&q=${encodeURIComponent(phrase)}`;
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 5000);
        const directRes = await fetch(directUrl, { signal: ctrl.signal });
        window.clearTimeout(timer);
        if (directRes.ok) {
          const data = await directRes.json();
          const segments: any[] = Array.isArray(data?.[0]) ? data[0] : [];
          const translatedText = segments
            .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
            .join('')
            .trim();
          const alts: string[] = [];
          if (Array.isArray(data?.[1])) {
            for (const entry of data[1]) {
              const terms = Array.isArray(entry?.[1]) ? entry[1] : [];
              for (const t of terms) {
                if (typeof t === 'string' && t.trim() && t.trim() !== translatedText && !alts.includes(t.trim())) {
                  alts.push(t.trim());
                  if (alts.length >= 4) break;
                }
              }
              if (alts.length >= 4) break;
            }
          }
          if (translatedText) {
            setTranslation({ word: phrase, bn: translatedText, alts });
            return;
          }
        }
      } catch {
        // Fall through to backend API fallback
      }

      // 2. Fallback to backend /api/translate (reads translatedText correctly)
      const res = await apiFetch<any>('/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: phrase, sourceLang: 'auto', targetLang: 'bn' }),
      });
      const bn = String(res?.translatedText || res?.translated || res?.translation || '').trim();
      const alts = Array.isArray(res?.alternatives)
        ? res.alternatives.map((a: any) => String(a || '').trim()).filter(Boolean).slice(0, 4)
        : [];
      setTranslation({
        word: phrase,
        bn: bn || 'No translation found',
        alts,
      });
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
    const nx = pt[0];
    const ny = pt[1];
    const pad = 0.01;
    setMarks((prev) =>
      prev.filter((m) => {
        if (m.page !== page) return true;
        return !m.rects.some(
          (r) =>
            nx >= r.x - pad &&
            nx <= r.x + r.w + pad &&
            ny >= r.y - pad &&
            ny <= r.y + r.h + pad,
        );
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
                <PageCurlOverlay
                  key={flipAnim.key}
                  dir={flipAnim.dir}
                  snapshotCanvas={flipAnim.snapshotCanvas}
                />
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

          {(pageMarks.length > 0 || pageStrokes.length > 0) && (
            <button
              type="button"
              className="btn btn-sm btn-soft btn-pill"
              onClick={() => {
                setMarks((prev) => prev.filter((m) => m.page !== page));
                setPenStrokes((prev) => prev.filter((s) => s.page !== page));
                toast.info(`Cleared all marks on page ${page}`);
              }}
              style={{
                justifyContent: 'flex-start',
                height: 34,
                padding: '0 14px',
                color: '#ef4444',
                borderColor: 'rgba(239,68,68,0.28)',
              }}
            >
              <Trash2 size={14} />
              <span>Clear Page Marks</span>
            </button>
          )}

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

      {/* Floating Text Selection Popover (+ inline Bangla meaning right above) */}
      {selPopup && (
        <div
          style={{
            position: 'fixed',
            top: Math.max(12, selPopup.top),
            left: selPopup.left,
            zIndex: 80,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: 8,
            maxWidth: 'min(360px, calc(100vw - 24px))',
          }}
        >
          {translation && translation.word === selPopup.text.trim().slice(0, 180) && (
            <div
              className="card"
              style={{
                position: 'absolute',
                ...(selPopup.top < 120 ? { top: 'calc(100% + 8px)' } : { bottom: 'calc(100% + 8px)' }),
                left: 0,
                minWidth: 190,
                maxWidth: 'min(340px, calc(100vw - 24px))',
                padding: '10px 12px',
                borderRadius: 14,
                boxShadow: '0 14px 34px rgba(0,0,0,0.34)',
                border: '1px solid var(--a)',
                background: 'var(--panel)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--a)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  বাংলা অর্থ
                </span>
                <button
                  type="button"
                  onClick={() => setTranslation(null)}
                  style={{ color: 'var(--mut)', padding: 2, lineHeight: 1 }}
                  aria-label="Close translation"
                >
                  <X size={13} />
                </button>
              </div>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  lineHeight: 1.4,
                  fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif",
                  color: 'var(--ink)',
                }}
              >
                {translation.bn}
              </div>
              {translation.alts && translation.alts.length > 0 && (
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--mut)',
                    marginTop: 4,
                    lineHeight: 1.45,
                    fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', system-ui, sans-serif",
                  }}
                >
                  {translation.alts.join(' · ')}
                </div>
              )}
            </div>
          )}

          <div
            className="card"
            style={{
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
