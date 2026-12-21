'use client';

import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  Eraser,
  Highlighter,
  Languages,
  MousePointer2,
  Pen,
  Trash2,
  Underline,
} from 'lucide-react';
import {
  applyExamMarks,
  ExamMark,
  extractMarkOffsetsFromRange,
  MarkKind,
  MarkPane,
  unwrapExamMarks,
} from '@/lib/examMarks';

export type MarkToolMode = 'cursor' | 'highlight' | 'underline' | 'pen' | 'eraser';
export type HighlightColor = 'red' | 'blue' | 'green' | 'yellow' | 'orange';

interface SelectionPopover {
  mode: 'selection';
  top: number;
  left: number;
  pane: MarkPane;
  start: number;
  end: number;
  text: string;
}

interface InspectMarkPopover {
  mode: 'existing';
  top: number;
  left: number;
  markIds: string[];
  text: string;
}

type ActivePopover = SelectionPopover | InspectMarkPopover | null;

const HL_COLORS: Array<{ key: HighlightColor; label: string; dot: string }> = [
  { key: 'red', label: 'Red', dot: '#ef4444' },
  { key: 'blue', label: 'Blue', dot: '#3b82f6' },
  { key: 'green', label: 'Green', dot: '#22c55e' },
  { key: 'yellow', label: 'Yellow', dot: '#eab308' },
  { key: 'orange', label: 'Orange', dot: '#f97316' },
];

export const PEN_HEX: Record<HighlightColor, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
  orange: '#f97316',
};

export function useExamMarks(params: {
  testId: string;
  enabled: boolean;
  partIdx: number;
  readingLeft: 'text' | 'pdf';
  viewMode: 'mock' | 'split';
  passageRef: React.RefObject<HTMLDivElement | null>;
  questionsRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { testId, enabled, partIdx, readingLeft, viewMode, passageRef, questionsRef } = params;

  const [marks, setMarks] = useState<ExamMark[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [toolMode, setToolMode] = useState<MarkToolMode>('cursor');
  const [hlColor, setHlColor] = useState<HighlightColor>('red');
  const [popover, setPopover] = useState<ActivePopover>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(`ims_exam_marks_${testId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setMarks(parsed);
      }
    } catch {}
    setLoaded(true);
  }, [testId, enabled]);

  useEffect(() => {
    if (!enabled || !loaded || typeof window === 'undefined') return;
    try {
      localStorage.setItem(`ims_exam_marks_${testId}`, JSON.stringify(marks));
    } catch {}
  }, [testId, marks, loaded, enabled]);

  // Apply and cleanly unwrap marks per part/pane
  useLayoutEffect(() => {
    if (!enabled) return;
    const pEl = passageRef.current;
    const qEl = questionsRef.current;

    if (pEl) {
      applyExamMarks(
        pEl,
        marks.filter((m) => m.partIdx === partIdx && m.pane === 'passage'),
      );
    }
    if (qEl) {
      applyExamMarks(
        qEl,
        marks.filter((m) => m.partIdx === partIdx && m.pane === 'questions'),
      );
    }

    return () => {
      if (pEl) unwrapExamMarks(pEl);
      if (qEl) unwrapExamMarks(qEl);
    };
  }, [enabled, marks, partIdx, readingLeft, viewMode, passageRef, questionsRef]);

  useEffect(() => {
    setPopover(null);
  }, [partIdx, readingLeft, viewMode]);

  useEffect(() => {
    const onExit = () => setToolMode('cursor');
    window.addEventListener('supermoc:exit-pen', onExit);
    return () => window.removeEventListener('supermoc:exit-pen', onExit);
  }, []);

  const addMark = useCallback(
    (pane: MarkPane, kind: MarkKind, start: number, end: number) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      setMarks((prev) => {
        // Avoid exact duplicate mark on the exact same range & kind
        const dup = prev.some(
          (m) =>
            m.partIdx === partIdx &&
            m.pane === pane &&
            m.kind === kind &&
            m.start === start &&
            m.end === end,
        );
        if (dup) return prev;
        return [...prev, { id, partIdx, pane, kind, start, end }];
      });
    },
    [partIdx],
  );

  const removeMarkIds = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    setMarks((prev) => prev.filter((m) => !idSet.has(m.id)));
    setPopover(null);
  }, []);

  const clearPartMarks = useCallback(() => {
    setMarks((prev) => prev.filter((m) => m.partIdx !== partIdx));
    setPopover(null);
  }, [partIdx]);

  // Selection & mark-click listeners scoped to active exam panes
  useEffect(() => {
    if (!enabled) return;

    const getPaneInfo = (node: Node | null): { pane: MarkPane; root: HTMLElement } | null => {
      const pEl = passageRef.current;
      const qEl = questionsRef.current;
      if (pEl && node && pEl.contains(node)) return { pane: 'passage', root: pEl };
      if (qEl && node && qEl.contains(node)) return { pane: 'questions', root: qEl };
      return null;
    };

    const handleSelectionEnd = () => {
      window.setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

        const text = sel.toString().trim();
        if (!text) return;

        const range = sel.getRangeAt(0);
        const info = getPaneInfo(range.commonAncestorContainer);
        if (!info) return;

        const offsets = extractMarkOffsetsFromRange(info.root, range);
        if (!offsets) return;

        if (toolMode === 'highlight') {
          addMark(info.pane, hlColor, offsets.start, offsets.end);
          sel.removeAllRanges();
          setPopover(null);
          return;
        }

        if (toolMode === 'underline') {
          addMark(info.pane, 'underline', offsets.start, offsets.end);
          sel.removeAllRanges();
          setPopover(null);
          return;
        }

        if (toolMode === 'eraser') {
          // Remove any mark overlapping the selected range in this pane
          setMarks((prev) =>
            prev.filter(
              (m) =>
                !(
                  m.partIdx === partIdx &&
                  m.pane === info.pane &&
                  m.end > offsets.start &&
                  m.start < offsets.end
                ),
            ),
          );
          sel.removeAllRanges();
          setPopover(null);
          return;
        }

        const rect = range.getBoundingClientRect();
        if (!rect || (rect.width === 0 && rect.height === 0)) return;
        const left = Math.max(12, Math.min(window.innerWidth - 260, rect.left + rect.width / 2 - 120));
        const top = Math.max(64, rect.top - 48);
        setPopover({
          mode: 'selection',
          top,
          left,
          pane: info.pane,
          start: offsets.start,
          end: offsets.end,
          text,
        });
      }, 15);
    };

    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-exam-popover="true"]')) return;

      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;

      const markEl = target.closest('mark[data-exam-mark="true"]') as HTMLElement | null;
      if (markEl && (passageRef.current?.contains(markEl) || questionsRef.current?.contains(markEl))) {
        const ids = String(markEl.dataset.markIds || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (!ids.length) return;

        if (toolMode === 'eraser') {
          removeMarkIds(ids);
          return;
        }

        const rect = markEl.getBoundingClientRect();
        setPopover({
          mode: 'existing',
          top: Math.max(64, rect.top - 46),
          left: Math.max(12, Math.min(window.innerWidth - 200, rect.left + rect.width / 2 - 80)),
          markIds: ids,
          text: markEl.textContent || '',
        });
        return;
      }

      setPopover(null);
    };

    document.addEventListener('mouseup', handleSelectionEnd);
    document.addEventListener('touchend', handleSelectionEnd);
    document.addEventListener('click', handleDocumentClick);
    return () => {
      document.removeEventListener('mouseup', handleSelectionEnd);
      document.removeEventListener('touchend', handleSelectionEnd);
      document.removeEventListener('click', handleDocumentClick);
    };
  }, [enabled, toolMode, hlColor, partIdx, addMark, removeMarkIds, passageRef, questionsRef]);

  const partMarksCount = marks.filter((m) => m.partIdx === partIdx).length;

  return {
    toolMode,
    setToolMode,
    hlColor,
    setHlColor,
    partMarksCount,
    clearPartMarks,
    popover,
    setPopover,
    addMark,
    removeMarkIds,
  };
}

export function ExamMarkToolbar({
  toolMode,
  setToolMode,
  hlColor,
  setHlColor,
  partMarksCount,
  onClearPart,
}: {
  toolMode: MarkToolMode;
  setToolMode: (m: MarkToolMode) => void;
  hlColor: HighlightColor;
  setHlColor: (c: HighlightColor) => void;
  partMarksCount: number;
  onClearPart: () => void;
}) {
  return (
    <div className="exam-mark-bar" role="toolbar" aria-label="Highlight and Underline Tools">
      <div className="exam-mark-bar-in">
        <div className="exam-mark-tools">
          <div className="seg">
            <button
              type="button"
              className={toolMode === 'cursor' ? 'on' : ''}
              onClick={() => setToolMode('cursor')}
              title="Select text for Highlight / Underline popup"
            >
              <MousePointer2 size={13} strokeWidth={1.8} />
              <span>Select</span>
            </button>
            <button
              type="button"
              className={toolMode === 'highlight' ? 'on' : ''}
              onClick={() => setToolMode('highlight')}
              title="Drag across text to highlight immediately"
            >
              <Highlighter size={13} strokeWidth={1.8} />
              <span>Highlight</span>
            </button>
            <button
              type="button"
              className={toolMode === 'underline' ? 'on' : ''}
              onClick={() => setToolMode('underline')}
              title="Drag across text to underline immediately"
            >
              <Underline size={13} strokeWidth={1.9} />
              <span>Underline</span>
            </button>
            <button
              type="button"
              className={toolMode === 'pen' ? 'on' : ''}
              onClick={() => setToolMode('pen')}
              title="Freehand pen to draw or circle on maps & questions"
            >
              <Pen size={13} strokeWidth={1.9} />
              <span>Pen</span>
            </button>
            <button
              type="button"
              className={toolMode === 'eraser' ? 'on' : ''}
              onClick={() => setToolMode('eraser')}
              title="Click or select marked text to remove"
            >
              <Eraser size={13} strokeWidth={1.8} />
              <span>Eraser</span>
            </button>
          </div>

          <div className="exam-color-dots" aria-label="Highlighter colors">
            {HL_COLORS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`exam-color-dot ${hlColor === c.key ? 'on' : ''}`}
                style={{ background: c.dot }}
                onClick={() => {
                  setHlColor(c.key);
                  if (toolMode === 'cursor' || toolMode === 'eraser') {
                    setToolMode('pen');
                  }
                }}
                title={`${c.label} pen / highlight`}
                aria-label={`${c.label} pen / highlight`}
              />
            ))}
          </div>
        </div>

        <div className="exam-mark-meta">
          <span className="exam-mark-hint">
            {toolMode === 'highlight'
              ? 'Drag text to highlight'
              : toolMode === 'underline'
                ? 'Drag text to underline'
                : toolMode === 'pen'
                  ? 'Draw directly on maps & questions'
                  : toolMode === 'eraser'
                    ? 'Click any mark to erase'
                    : 'Select any text to highlight, underline, or translate'}
          </span>
          {partMarksCount > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClearPart}
              style={{ padding: '4px 9px', fontSize: 12, color: 'var(--bad)' }}
              title="Clear all highlights and underlines in this part"
            >
              <Trash2 size={12} />
              <span>Clear ({partMarksCount})</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ExamMarkFloatingPopover({
  popover,
  onApplyMark,
  onRemoveIds,
  onClose,
}: {
  popover: ActivePopover;
  onApplyMark: (pane: MarkPane, kind: MarkKind, start: number, end: number) => void;
  onRemoveIds: (ids: string[]) => void;
  onClose: () => void;
}) {
  if (!popover) return null;

  if (popover.mode === 'existing') {
    return (
      <div
        data-exam-popover="true"
        className="exam-sel-popover"
        style={{ top: popover.top, left: popover.left }}
      >
        <button
          type="button"
          className="exam-sel-action"
          onClick={() => {
            window.dispatchEvent(
              new CustomEvent('supermoc:translate', { detail: { text: popover.text } }),
            );
            onClose();
          }}
          title="Translate marked text"
        >
          <Languages size={13} />
          <span>Translate</span>
        </button>
        <span className="exam-sel-sep" />
        <button
          type="button"
          className="exam-sel-action danger"
          onClick={() => onRemoveIds(popover.markIds)}
        >
          <Trash2 size={13} />
          <span>Remove</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-exam-popover="true"
      className="exam-sel-popover"
      style={{ top: popover.top, left: popover.left }}
    >
      {HL_COLORS.map((c) => (
        <button
          key={c.key}
          type="button"
          className="exam-sel-color"
          style={{ background: c.dot }}
          title={`Highlight ${c.label}`}
          onClick={() => {
            onApplyMark(popover.pane, c.key, popover.start, popover.end);
            window.getSelection()?.removeAllRanges();
            onClose();
          }}
        />
      ))}
      <span className="exam-sel-sep" />
      <button
        type="button"
        className="exam-sel-action"
        onClick={() => {
          onApplyMark(popover.pane, 'underline', popover.start, popover.end);
          window.getSelection()?.removeAllRanges();
          onClose();
        }}
        title="Underline selection"
      >
        <Underline size={13} strokeWidth={2.2} />
        <span>Underline</span>
      </button>
      <span className="exam-sel-sep" />
      <button
        type="button"
        className="exam-sel-action"
        onClick={() => {
          window.dispatchEvent(
            new CustomEvent('supermoc:translate', { detail: { text: popover.text } }),
          );
          onClose();
        }}
        title="Translate in Quick Note"
      >
        <Languages size={13} />
      </button>
    </div>
  );
}

interface PenStroke {
  id: string;
  color: string;
  points: string;
}

export function ExamPenOverlay({
  enabled,
  toolMode,
  hlColor,
  partIdx,
  testId,
}: {
  enabled: boolean;
  toolMode: MarkToolMode;
  hlColor: HighlightColor;
  partIdx: number;
  testId: string;
}) {
  const [strokesByPart, setStrokesByPart] = useState<Record<number, PenStroke[]>>({});
  const [activeStroke, setActiveStroke] = useState<PenStroke | null>(null);
  const [loaded, setLoaded] = useState(false);

  const storageKey = `ims_exam_pen_${testId}`;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setStrokesByPart(parsed);
      }
    } catch {}
    setLoaded(true);
  }, [enabled, storageKey]);

  useEffect(() => {
    if (!enabled || !loaded || typeof window === 'undefined') return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(strokesByPart));
    } catch {}
  }, [enabled, loaded, storageKey, strokesByPart]);

  // Listen for Clear event from toolbar
  useEffect(() => {
    const onClear = () => {
      setStrokesByPart((prev) => {
        const next = { ...prev };
        delete next[partIdx];
        return next;
      });
    };
    window.addEventListener('supermoc:clear-pen', onClear);
    return () => window.removeEventListener('supermoc:clear-pen', onClear);
  }, [partIdx]);

  // Press Escape to exit Pen mode cleanly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && toolMode === 'pen') {
        window.dispatchEvent(new CustomEvent('supermoc:exit-pen'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toolMode]);

  if (!enabled) return null;

  const strokes = strokesByPart[partIdx] || [];
  const isDrawing = toolMode === 'pen';
  const isErasing = toolMode === 'eraser';

  const eraseStroke = (strokeId: string) => {
    setStrokesByPart((prev) => ({
      ...prev,
      [partIdx]: (prev[partIdx] || []).filter((x) => x.id !== strokeId),
    }));
  };

  const getPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return `${Math.round(e.clientX - rect.left)},${Math.round(e.clientY - rect.top)}`;
  };

  return (
    <>
      <svg
        onPointerDown={(e) => {
          if (!isDrawing) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const pt = getPoint(e);
          setActiveStroke({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            color: PEN_HEX[hlColor] || '#ef4444',
            points: pt,
          });
        }}
        onPointerMove={(e) => {
          if (!isDrawing || !activeStroke) return;
          const pt = getPoint(e);
          setActiveStroke((prev) => (prev ? { ...prev, points: `${prev.points} ${pt}` } : null));
        }}
        onPointerUp={() => {
          if (!activeStroke) return;
          setStrokesByPart((prev) => ({
            ...prev,
            [partIdx]: [...(prev[partIdx] || []), activeStroke],
          }));
          setActiveStroke(null);
        }}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          zIndex: isDrawing ? 18 : isErasing ? 20 : 18,
          pointerEvents: isDrawing ? 'auto' : 'none',
          cursor: isDrawing ? 'crosshair' : isErasing ? 'cell' : 'default',
          touchAction: isDrawing ? 'none' : 'auto',
        }}
        aria-hidden="true"
      >
        {strokes.map((s) => (
          <g key={s.id}>
            <polyline
              points={s.points}
              fill="none"
              stroke={s.color}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ pointerEvents: 'none' }}
            />
            {isErasing && (
              <polyline
                points={s.points}
                fill="none"
                stroke="transparent"
                strokeWidth={26}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  eraseStroke(s.id);
                }}
                onPointerEnter={(e) => {
                  if (e.buttons === 1) eraseStroke(s.id);
                }}
              />
            )}
          </g>
        ))}
        {activeStroke && (
          <polyline
            points={activeStroke.points}
            fill="none"
            stroke={activeStroke.color}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {isErasing && strokes.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 72,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 90,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 12px',
            borderRadius: 999,
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
          }}
        >
          <Eraser size={14} style={{ color: 'var(--a)' }} />
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--fg)' }}>Click or drag over ink to erase</span>
          <button
            type="button"
            className="btn btn-primary btn-sm btn-pill"
            onClick={() =>
              setStrokesByPart((prev) => {
                const next = { ...prev };
                delete next[partIdx];
                return next;
              })
            }
            style={{ padding: '4px 12px', fontSize: 12 }}
          >
            Clear All Ink
          </button>
        </div>
      )}

      {isDrawing && (
        <div
          style={{
            position: 'fixed',
            bottom: 72,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 90,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 12px',
            borderRadius: 999,
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: PEN_HEX[hlColor] || '#ef4444',
              display: 'inline-block',
            }}
          />
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--fg)' }}>Pen Active</span>
          {strokes.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-pill"
              onClick={() =>
                setStrokesByPart((prev) => {
                  const next = { ...prev };
                  delete next[partIdx];
                  return next;
                })
              }
              style={{ padding: '4px 10px', fontSize: 12 }}
            >
              Clear Ink
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm btn-pill"
            onClick={() => window.dispatchEvent(new CustomEvent('supermoc:exit-pen'))}
            style={{ padding: '4px 12px', fontSize: 12 }}
          >
            Done
          </button>
        </div>
      )}
    </>
  );
}
