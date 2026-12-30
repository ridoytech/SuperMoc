'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  Columns2,
  FileText,
  Loader2,
  Pause,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import { apiFetch, assetUrl, fmtTime, getAuthUser, getStudentName, trackTraffic } from '@/lib/api';
import { countWords } from '@/lib/blankUtils';
import { extractPassageBlocks } from '@/lib/passageFormatter';
import QuestionRenderer, { collectPartQuestions, getPartQuestionRange } from '@/components/QuestionRenderer';
import SpeakingRunner from '@/components/SpeakingRunner';
import TenMinLogo, { TEN_MIN_RED, TEN_MIN_RED_BORDER, TEN_MIN_RED_SOFT } from '@/components/TenMinLogo';
import {
  ExamMarkFloatingPopover,
  ExamMarkToolbar,
  ExamPenOverlay,
  useExamMarks,
} from '@/components/ExamMarkTools';

export default function ExamPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [test, setTest] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const [started, setStarted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [partIdx, setPartIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [viewMode, setViewMode] = useState<'mock' | 'split'>('mock');
  const [readingLeft, setReadingLeft] = useState<'text' | 'pdf'>('text');
  const [mobilePane, setMobilePane] = useState<'left' | 'right'>('left');

  // Audio + Timer state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioElapsed, setAudioElapsed] = useState(0);
  const [inReview, setInReview] = useState(false);
  const [remainingSec, setRemainingSec] = useState(3600);
  const [autoSwitch, setAutoSwitch] = useState(true);
  const [volume, setVolume] = useState(1);
  const startMsRef = useRef<number>(0);
  const passageRef = useRef<HTMLDivElement | null>(null);
  const questionsRef = useRef<HTMLDivElement | null>(null);

  const draftLoadedRef = useRef(false);

  const marksEnabled = Boolean(
    started && (test?.module === 'LISTENING' || test?.module === 'READING'),
  );
  const markTools = useExamMarks({
    testId: String(id || ''),
    enabled: marksEnabled,
    partIdx,
    readingLeft,
    viewMode,
    passageRef,
    questionsRef,
  });

  useEffect(() => {
    const authUser = getAuthUser();
    const qs = authUser?.id ? `?userId=${authUser.id}` : '';
    apiFetch(`/tests/${id}${qs}`)
      .then((d) => {
        setTest(d);
        setRemainingSec(d.durationSec || 3600);
        if (
          d.module === 'READING' &&
          !d.partsJson?.[0]?.passage_paragraphs?.length &&
          !String(d.sourceText || '').trim()
        ) {
          setReadingLeft('pdf');
        }
        if (typeof window !== 'undefined') {
          try {
            const savedRaw = localStorage.getItem(`ims_exam_draft_${id}`);
            if (savedRaw) {
              const saved = JSON.parse(savedRaw);
              if (saved?.answers && typeof saved.answers === 'object') setAnswers(saved.answers);
              if (Array.isArray(saved?.flagged)) setFlagged(new Set(saved.flagged.map(Number)));
              if (typeof saved?.partIdx === 'number') setPartIdx(saved.partIdx);
            }
          } catch {}
          draftLoadedRef.current = true;
        }
      })
      .catch((e) => setErr(e?.message || 'Unable to load test'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!draftLoadedRef.current || typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        `ims_exam_draft_${id}`,
        JSON.stringify({ answers, flagged: [...flagged], partIdx }),
      );
    } catch {}
  }, [id, answers, flagged, partIdx]);

  const parts: any[] = useMemo(() => (Array.isArray(test?.partsJson) ? test.partsJson : []), [test]);
  const assets: any[] = useMemo(() => (Array.isArray(test?.assets) ? test.assets : []), [test]);

  const tracks = useMemo(() => {
    const raw: any[] = Array.isArray(test?.audioTracks) ? test.audioTracks : [];
    let cum = 0;
    return raw.map((t) => {
      const dur = Number(t.durationSec || 0);
      const item = { ...t, startOffset: cum, endOffset: cum + dur };
      cum += dur;
      return item;
    });
  }, [test]);

  const audioTotalSec = useMemo(
    () => Math.ceil(tracks.reduce((s, t) => s + Number(t.durationSec || 0), 0)),
    [tracks],
  );

  // Unified Audio + Countdown loop
  useEffect(() => {
    if (!started || !test) return;
    let lastMs = Date.now();
    let reviewLeft = test.reviewSec ?? 120;
    let nonAudioLeft = test.durationSec || 3600;

    const timer = setInterval(() => {
      const now = Date.now();
      const dt = (now - lastMs) / 1000;
      lastMs = now;

      if (test.module === 'LISTENING' && tracks.length > 0) {
        if (!inReview) {
          const a = audioRef.current;
          const tr = tracks[currentTrack];
          const elap = tr ? tr.startOffset + (a?.currentTime || 0) : 0;
          setAudioElapsed(elap);
          const rem = Math.max(0, (test.durationSec || audioTotalSec + reviewLeft) - Math.floor(elap));
          setRemainingSec(rem);
        } else {
          reviewLeft = Math.max(0, reviewLeft - dt);
          setRemainingSec(Math.ceil(reviewLeft));
          if (reviewLeft <= 0) handleFinalSubmit();
        }
      } else {
        nonAudioLeft = Math.max(0, nonAudioLeft - dt);
        setRemainingSec(Math.ceil(nonAudioLeft));
        if (nonAudioLeft <= 0) handleFinalSubmit();
      }
    }, 300);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, test, currentTrack, inReview, tracks.length]);

  function playTrack(idx: number, seekOffset = 0) {
    const a = audioRef.current;
    if (!a) return;
    if (idx >= tracks.length) {
      setInReview(true);
      setIsPlaying(false);
      return;
    }
    setInReview(false);
    setCurrentTrack(idx);
    a.src = assetUrl(tracks[idx].fileUrl);
    a.volume = volume;

    const go = () => {
      if (seekOffset > 0 && Number.isFinite(a.duration)) {
        a.currentTime = Math.min(seekOffset, Math.max(0, a.duration - 0.5));
      }
      a.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    };

    if (seekOffset > 0) {
      a.onloadedmetadata = () => {
        a.onloadedmetadata = null;
        go();
      };
    } else {
      go();
    }

    if (tracks.length === 4 && autoSwitch && idx < 4) {
      setPartIdx(idx);
    }

    a.onended = () => playTrack(idx + 1, 0);
  }

  function handleStartExam() {
    startMsRef.current = Date.now();
    setStarted(true);
    trackTraffic('EXAM_START', `/exam/${id}`);
    if (test?.module === 'LISTENING' && tracks.length > 0) {
      setTimeout(() => playTrack(0, 0), 50);
    }
  }

  function togglePlayPause() {
    const a = audioRef.current;
    if (!a || inReview) return;
    if (a.paused) {
      a.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      a.pause();
      setIsPlaying(false);
    }
  }

  function handleSeekBar(e: React.MouseEvent<HTMLDivElement>) {
    if (!tracks.length || !audioTotalSec) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * audioTotalSec;
    const idx = tracks.findIndex((t) => targetSec >= t.startOffset && targetSec < t.endOffset);
    const tIdx = idx >= 0 ? idx : tracks.length - 1;
    playTrack(tIdx, Math.max(0, targetSec - tracks[tIdx].startOffset));
  }

  function setAnswer(n: number, val: string) {
    setAnswers((prev) => ({ ...prev, [String(n)]: val }));
  }

  function toggleFlag(n: number) {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  }

  async function handleFinalSubmit() {
    if (submitting || !test) return;
    setSubmitting(true);
    audioRef.current?.pause();
    const timeSpentSec = Math.round((Date.now() - (startMsRef.current || Date.now())) / 1000);
    const authUser = getAuthUser();
    try {
      const attempt = await apiFetch('/attempts/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mockTestId: test.id,
          userId: authUser?.id,
          studentName: authUser?.name || getStudentName(),
          answers,
          flagged: [...flagged],
          timeSpentSec,
        }),
      });
      if (typeof window !== 'undefined') {
        localStorage.removeItem(`ims_exam_draft_${id}`);
      }
      const fromParam =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('from') : null;
      const safeFrom =
        fromParam && fromParam.startsWith('/') && !fromParam.startsWith('//') ? fromParam : null;
      router.push(
        safeFrom
          ? `/attempts/${attempt.id}?from=${encodeURIComponent(safeFrom)}`
          : `/attempts/${attempt.id}`,
      );
    } catch (e: any) {
      setErr(e?.message || 'Submission failed');
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="page">
        <div className="card" style={{ color: 'var(--mut)' }}>Loading mock paper...</div>
      </main>
    );
  }
  if (err && !test) {
    return (
      <main className="page">
        <div className="card" style={{ color: 'var(--bad)' }}>{err}</div>
      </main>
    );
  }
  if (!test) return null;

  const moduleSlug = String(test.module || 'LISTENING').toLowerCase();
  const isTenMin = Boolean(test?.book?.slug?.startsWith('10ms-'));
  const backHref = isTenMin ? '/ten-minute' : `/modules/${moduleSlug}`;
  const totalParts =
    parts.length > 0
      ? parts.length
      : test.module === 'LISTENING'
        ? 4
        : test.module === 'READING' || test.module === 'SPEAKING'
          ? 3
          : 2;

  if (!started) {
    const startPart = parts[0] || {};
    const startNums = collectPartQuestions(startPart, getPartQuestionRange(test.module, 0, startPart)).nums;
    return (
      <main className="page" style={{ maxWidth: 560 }}>
        <div style={{ marginBottom: 14 }}>
          <Link
            href={backHref}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
              color: isTenMin ? TEN_MIN_RED : 'var(--a)',
              fontSize: 15,
              fontWeight: 500,
            }}
          >
            <ChevronLeft size={20} strokeWidth={2} />
            <span>{isTenMin ? '10 Minute School Modules' : moduleSlug[0].toUpperCase() + moduleSlug.slice(1)}</span>
          </Link>
        </div>

        <div
          className="card"
          style={{
            padding: 28,
            borderColor: isTenMin ? TEN_MIN_RED_BORDER : undefined,
            borderTop: isTenMin ? `4px solid ${TEN_MIN_RED}` : undefined,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <span
              className="badge"
              style={
                isTenMin
                  ? { background: TEN_MIN_RED_SOFT, color: TEN_MIN_RED, borderColor: TEN_MIN_RED_BORDER }
                  : undefined
              }
            >
              {isTenMin ? '10 Minute School · Listening' : test.module[0] + test.module.slice(1).toLowerCase()}
            </span>
            {isTenMin && <TenMinLogo height={24} />}
          </div>
          <h1 className="app-title" style={{ margin: '0 0 8px', fontSize: 26 }}>
            {test.title}
          </h1>
          <p style={{ color: 'var(--mut)', margin: '0 0 22px', fontSize: 14.5 }}>
            {isTenMin
              ? `${startNums.length || 10} questions · ${tracks.length} audio track · Duration ${fmtTime(test.durationSec)}`
              : test.module === 'LISTENING'
                ? `${tracks.length} audio ${tracks.length === 1 ? 'track' : 'tracks'} · Duration ${fmtTime(test.durationSec)} (including review time)`
                : test.module === 'READING'
                  ? '3 passages · Up to 40 questions · Duration 60:00'
                  : test.module === 'SPEAKING'
                    ? '3 speaking parts (Interview, Cue Card, Discussion) · Target 15:00'
                    : 'Task 1 & Task 2 academic writing · Duration 60:00'}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-full"
            style={isTenMin ? { background: TEN_MIN_RED, borderColor: TEN_MIN_RED } : undefined}
            onClick={handleStartExam}
          >
            <Play size={15} fill="currentColor" />
            <span>{isTenMin ? 'Start Practice' : 'Start Mock Test'}</span>
          </button>
        </div>
      </main>
    );
  }

  const activePartData = parts.find((p) => +p.part === partIdx + 1) || parts[partIdx] || {};
  const [rangeStart, defaultRangeEnd] = getPartQuestionRange(test.module, partIdx, activePartData);
  const { nums: partQNums, maxRangeEnd } = collectPartQuestions(activePartData, [rangeStart, defaultRangeEnd]);
  const rangeEnd = partQNums.length > 0 ? Math.max(defaultRangeEnd, maxRangeEnd) : defaultRangeEnd;
  const partAssets = assets.filter((a) => +a.partNumber === partIdx + 1);

  const isListeningVisualSplit = test.module === 'LISTENING' && partAssets.length > 0;
  const hasSplitPane =
    test.module === 'SPEAKING' ||
    test.module === 'WRITING' ||
    test.module === 'READING' ||
    isListeningVisualSplit ||
    viewMode === 'split';
  const leftPaneLabel =
    test.module === 'READING'
      ? `Passage ${partIdx + 1}`
      : test.module === 'LISTENING'
        ? `Map / Visual`
        : test.module === 'WRITING'
          ? `Task ${partIdx + 1} Prompt`
          : test.module === 'SPEAKING'
            ? 'Cue Card'
            : 'Reference';
  const rightPaneLabel =
    test.module === 'WRITING'
      ? 'Write Essay'
      : test.module === 'SPEAKING'
        ? 'Transcript'
        : 'Questions';

  return (
    <div className="exam-shell" data-mark-tool={marksEnabled ? markTools.toolMode : undefined}>
      <audio ref={audioRef} />

      <div className="exam-sticky-head">
        <header className="topbar">
          <div className="exam-topbar-brand">
            {isTenMin ? (
              <span
                style={{
                  background: '#ffffff',
                  padding: '4px 8px',
                  borderRadius: 8,
                  display: 'inline-flex',
                  alignItems: 'center',
                  flex: 'none',
                }}
              >
                <TenMinLogo height={18} />
              </span>
            ) : (
              <span className="badge">{test.module}</span>
            )}
            <strong className="exam-topbar-title">{test.title}</strong>
          </div>

          <div className={`exam-topbar-center ${test.module === 'LISTENING' && tracks.length > 0 ? 'has-audio' : ''}`}>
            {test.module === 'LISTENING' && tracks.length > 0 && (
              <div className="audio-console">
                <button type="button" className="play-btn" onClick={togglePlayPause} title={isPlaying ? 'Pause' : 'Play'}>
                  {inReview ? (
                    <Check size={15} strokeWidth={1.8} />
                  ) : isPlaying ? (
                    <Pause size={15} strokeWidth={1.8} />
                  ) : (
                    <Play size={15} strokeWidth={1.8} />
                  )}
                </button>
                <div style={{ flex: 1, minWidth: 110 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11.5, fontWeight: 500, marginBottom: 4, whiteSpace: 'nowrap' }}>
                    <span>{inReview ? 'Review time' : `Track ${currentTrack + 1}/${tracks.length}`}</span>
                    <span className="mono tnum">
                      {fmtTime(audioElapsed)} / {fmtTime(audioTotalSec)}
                    </span>
                  </div>
                  <div className="ac-track-bar" onClick={handleSeekBar}>
                    <div
                      className="ac-fill"
                      style={{ width: `${audioTotalSec ? Math.min(100, (audioElapsed / audioTotalSec) * 100) : 0}%` }}
                    />
                    {tracks.slice(1).map((t, idx) => (
                      <div
                        key={idx}
                        className="ac-marker"
                        style={{ left: `${audioTotalSec ? (t.startOffset / audioTotalSec) * 100 : 0}%` }}
                      />
                    ))}
                  </div>
                </div>
                <Volume2 size={14} strokeWidth={1.6} style={{ color: 'var(--mut)', flex: 'none' }} />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  style={{ width: 46 }}
                  onChange={(e) => {
                    const v = +e.target.value;
                    setVolume(v);
                    if (audioRef.current) audioRef.current.volume = v;
                  }}
                />
              </div>
            )}

            <div className={`timer-pill ${remainingSec <= 120 ? 'danger' : remainingSec <= 300 ? 'warn' : ''}`}>
              <div style={{ fontSize: 10, fontWeight: 500, color: 'var(--mut)', lineHeight: 1.1 }}>
                {inReview ? 'Review time' : 'Time left'}
              </div>
              <div className="timer-val">{fmtTime(remainingSec)}</div>
            </div>
          </div>

          <div className="exam-topbar-actions">
            {(test.module === 'LISTENING' || test.module === 'READING') && assets.length > 0 && (
              <div className={`seg ${test.module === 'READING' ? 'desktop-only-reading-seg' : ''}`}>
                <button
                  type="button"
                  className={viewMode === 'mock' ? 'on' : ''}
                  onClick={() => setViewMode('mock')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <FileText size={13} strokeWidth={1.6} />
                  <span>Mock</span>
                </button>
                <button
                  type="button"
                  className={viewMode === 'split' ? 'on' : ''}
                  onClick={() => setViewMode('split')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Columns2 size={13} strokeWidth={1.6} />
                  <span>Split</span>
                </button>
              </div>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => router.push(backHref)}>
              <X size={14} strokeWidth={1.6} />
              <span>Exit</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={isTenMin ? { background: TEN_MIN_RED, borderColor: TEN_MIN_RED } : undefined}
              onClick={() => setConfirmOpen(true)}
            >
              <Check size={14} strokeWidth={1.7} />
              <span>Submit</span>
            </button>
          </div>
        </header>

        {marksEnabled && (
          <ExamMarkToolbar
            toolMode={markTools.toolMode}
            setToolMode={markTools.setToolMode}
            hlColor={markTools.hlColor}
            setHlColor={markTools.setHlColor}
            partMarksCount={markTools.partMarksCount}
            onClearPart={() => {
              markTools.clearPartMarks();
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('supermoc:clear-pen'));
              }
            }}
          />
        )}

        {hasSplitPane && (
          <div className="mobile-pane-bar">
            <div className="seg" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              <button
                type="button"
                className={mobilePane === 'left' ? 'on' : ''}
                onClick={() => {
                  setMobilePane('left');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                {leftPaneLabel}
              </button>
              <button
                type="button"
                className={mobilePane === 'right' ? 'on' : ''}
                onClick={() => {
                  setMobilePane('right');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                {rightPaneLabel}
              </button>
            </div>
          </div>
        )}
      </div>

      <main className="exam-main">
        {test.module === 'SPEAKING' ? (
          <SpeakingRunner
            partIdx={partIdx}
            partData={activePartData}
            answers={answers}
            mobilePane={mobilePane}
            onChangeText={(k, txt) => setAnswers((prev) => ({ ...prev, [k]: txt }))}
          />
        ) : test.module === 'WRITING' ? (
          <div className="exam-split">
            <div className={`pane pane-sticky ${mobilePane === 'right' ? 'mobile-hidden-pane' : ''}`}>
              <div className="pane-hd">
                <strong style={{ fontWeight: 500 }}>Writing Task {partIdx + 1}</strong>
                <span className="badge warn mono tnum">
                  {partIdx === 0 ? '20 mins · Min 150 words' : '40 mins · Min 250 words'}
                </span>
              </div>
              <div className="q-instr">{activePartData.instruction || `Write at least ${partIdx === 0 ? 150 : 250} words.`}</div>
              <p style={{ fontSize: 16, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                {activePartData.prompt || 'No prompt provided.'}
              </p>
              {activePartData.visualDescription && (
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--line)', fontSize: 14 }}>
                  {activePartData.visualDescription}
                </div>
              )}
              {partAssets.map((a, idx) => (
                <img
                  key={idx}
                  src={assetUrl(a.fileUrl)}
                  alt="Task visual"
                  style={{ width: '100%', borderRadius: 12, border: '1px solid var(--line)', marginTop: 12 }}
                />
              ))}
            </div>

            <div className={`pane ${mobilePane === 'left' ? 'mobile-hidden-pane' : ''}`}>
              <div className="pane-hd">
                <strong style={{ fontWeight: 500 }}>Your response (Task {partIdx + 1})</strong>
                {(() => {
                  const keyName = partIdx === 0 ? 'task1' : 'task2';
                  const wc = countWords(answers[keyName] || '');
                  const minW = partIdx === 0 ? 150 : 250;
                  return (
                    <span className={`badge mono tnum ${wc >= minW ? 'ok' : 'warn'}`}>
                      Word count: {wc} / {minW}+
                    </span>
                  );
                })()}
              </div>
              <textarea
                className="writing-editor"
                value={answers[partIdx === 0 ? 'task1' : 'task2'] || ''}
                onChange={(e) => {
                  const keyName = partIdx === 0 ? 'task1' : 'task2';
                  setAnswers((prev) => ({ ...prev, [keyName]: e.target.value }));
                }}
                placeholder={`Begin writing your Task ${partIdx + 1} response here...`}
              />
            </div>
          </div>
        ) : test.module === 'READING' || isListeningVisualSplit || viewMode === 'split' ? (
          <div className="exam-split">
            <div className={`pane pane-sticky ${mobilePane === 'right' ? 'mobile-hidden-pane' : ''}`}>
              <div className="pane-hd">
                <strong style={{ fontWeight: 500 }}>
                  {test.module === 'READING'
                    ? `Reading Passage ${partIdx + 1}`
                    : `Part ${partIdx + 1} Map / Visual`}
                </strong>
                {test.module === 'READING' && partAssets.length > 0 && (
                  <div className="seg">
                    <button type="button" className={readingLeft === 'text' ? 'on' : ''} onClick={() => setReadingLeft('text')}>
                      Text
                    </button>
                    <button type="button" className={readingLeft === 'pdf' ? 'on' : ''} onClick={() => setReadingLeft('pdf')}>
                      PDF Pages
                    </button>
                  </div>
                )}
              </div>
              {(test.module === 'LISTENING' || readingLeft === 'pdf') && partAssets.length > 0 ? (
                partAssets.map((a, idx) => (
                  <div key={idx} style={{ marginBottom: idx < partAssets.length - 1 ? 14 : 0 }}>
                    {a.caption && (
                      <div style={{ marginBottom: 8 }}>
                        <span className="badge neutral" style={{ fontSize: 11.5 }}>{a.caption}</span>
                      </div>
                    )}
                    <img
                      src={assetUrl(a.fileUrl)}
                      alt={a.caption || `Part ${partIdx + 1} Map`}
                      style={{
                        width: '100%',
                        maxHeight: 'calc(100vh - 280px)',
                        background: '#ffffff',
                        borderRadius: 10,
                        border: '1px solid var(--line)',
                        objectFit: 'contain',
                        display: 'block',
                      }}
                    />
                  </div>
                ))
              ) : (
                <div
                  key={`mark-passage-${partIdx}-${readingLeft}`}
                  ref={passageRef}
                  data-mark-pane="passage"
                  className="passage-prose"
                >
                  {activePartData.passage_title && <h3>{activePartData.passage_title}</h3>}
                  {Array.isArray(activePartData.passage_paragraphs) && activePartData.passage_paragraphs.length > 0 ? (
                    activePartData.passage_paragraphs.map((p: any, idx: number) =>
                      p?.isHeading ? (
                        <h4 key={idx}>{p.text}</h4>
                      ) : (
                        <p key={idx}>
                          {p.label && (
                            <span className="badge mono" style={{ marginRight: 8 }}>
                              {p.label}
                            </span>
                          )}
                          {p.text || p}
                        </p>
                      ),
                    )
                  ) : (
                    (() => {
                      const blocks = extractPassageBlocks(test.sourceText || '', partIdx, activePartData);
                      if (!blocks.length) {
                        return (
                          <p style={{ color: 'var(--mut)', fontSize: 14 }}>
                            No separate text found for {`Passage ${partIdx + 1}`}.
                          </p>
                        );
                      }
                      return blocks.map((blk, bi) => {
                        if (blk.type === 'heading') {
                          return (
                            <h3 key={bi} style={{ fontSize: 18, marginTop: bi === 0 ? 0 : 18 }}>
                              {blk.text}
                            </h3>
                          );
                        }
                        if (blk.type === 'subheading') {
                          return <h4 key={bi}>{blk.text}</h4>;
                        }
                        if (blk.type === 'bullets') {
                          return (
                            <ul key={bi}>
                              {blk.items.map((item, ii) => (
                                <li key={ii}>{item}</li>
                              ))}
                            </ul>
                          );
                        }
                        return (
                          <p key={bi}>
                            {blk.label && (
                              <span className="badge mono" style={{ marginRight: 8 }}>
                                {blk.label}
                              </span>
                            )}
                            {blk.text}
                          </p>
                        );
                      });
                    })()
                  )}
                </div>
              )}
            </div>

            <div className={`pane ${mobilePane === 'left' ? 'mobile-hidden-pane' : ''}`}>
              <div key={`mark-q-${partIdx}-${viewMode}`} ref={questionsRef} data-mark-pane="questions">
                <QuestionRenderer
                  module={test.module}
                  partIdx={partIdx}
                  partData={activePartData}
                  assets={assets}
                  answers={answers}
                  flagged={flagged}
                  onAnswer={setAnswer}
                  onToggleFlag={toggleFlag}
                  hideInlineAssets={isListeningVisualSplit}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="exam-single">
            <div key={`mark-q-single-${partIdx}-${viewMode}`} ref={questionsRef} data-mark-pane="questions">
              <QuestionRenderer
                module={test.module}
                partIdx={partIdx}
                partData={activePartData}
                assets={assets}
                answers={answers}
                flagged={flagged}
                onAnswer={setAnswer}
                onToggleFlag={toggleFlag}
              />
            </div>
          </div>
        )}
      </main>

      {marksEnabled && (
        <ExamMarkFloatingPopover
          popover={markTools.popover}
          onApplyMark={markTools.addMark}
          onRemoveIds={markTools.removeMarkIds}
          onClose={() => markTools.setPopover(null)}
        />
      )}

      <footer className="bottom-dock">
        <div className="scroll-strip exam-dock-parts" style={{ gap: 6, maxWidth: '100%' }}>
          {Array.from({ length: totalParts }).map((_, i) => (
            <button
              key={i}
              type="button"
              style={{ flex: 'none' }}
              className={`btn btn-sm ${partIdx === i ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setPartIdx(i);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              {test.module === 'LISTENING' || test.module === 'SPEAKING'
                ? `Part ${i + 1}`
                : test.module === 'READING'
                  ? `Passage ${i + 1}`
                  : `Task ${i + 1}`}
            </button>
          ))}
        </div>

        {(test.module === 'LISTENING' || test.module === 'READING') && (
          <div className="scroll-strip exam-dock-qs" style={{ gap: 5, maxWidth: '100%' }}>
            {Array.from({ length: rangeEnd - rangeStart + 1 }, (_, k) => rangeStart + k).map((n) => {
              const isDone = !!String(answers[String(n)] || '').trim();
              const isFlag = flagged.has(n);
              return (
                <button
                  key={n}
                  type="button"
                  style={{ flex: 'none' }}
                  className={`qn ${isDone ? 'done' : ''} ${isFlag ? 'flagged' : ''}`}
                  onClick={() => {
                    if (hasSplitPane && mobilePane !== 'right') {
                      setMobilePane('right');
                    }
                    requestAnimationFrame(() => {
                      const el = document.querySelector<HTMLElement>(`[data-q-anchor="${n}"]`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    });
                  }}
                >
                  {n}
                </button>
              );
            })}
          </div>
        )}

        <div className="btn-row exam-dock-arrows" style={{ gap: 6, flex: 'none' }}>
          {test.module === 'LISTENING' && tracks.length === 4 && (
            <label style={{ fontSize: 12, color: 'var(--fg-2)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={autoSwitch} onChange={(e) => setAutoSwitch(e.target.checked)} />
              Auto-switch
            </label>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={partIdx === 0}
            onClick={() => {
              setPartIdx((p) => p - 1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <ArrowLeft size={13} strokeWidth={1.6} />
            <span>Prev</span>
          </button>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={partIdx >= totalParts - 1}
            onClick={() => {
              setPartIdx((p) => p + 1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span>Next</span>
            <ArrowRight size={13} strokeWidth={1.6} />
          </button>
        </div>
      </footer>

      {confirmOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(31, 27, 22, 0.45)',
            display: 'grid',
            placeItems: 'center',
            padding: 18,
          }}
        >
          <div className="card" style={{ maxWidth: 420, width: '100%' }}>
            <h3 style={{ marginTop: 0, fontWeight: 500, fontSize: 19 }}>Submit mock test?</h3>
            <p style={{ color: 'var(--fg-2)', fontSize: 14 }}>
              {test.module === 'WRITING'
                ? 'Your Task 1 and Task 2 essays will be scored and saved with examiner feedback.'
                : test.module === 'SPEAKING'
                  ? 'Your Speaking notes and transcripts will be evaluated for fluency, vocabulary, and grammar.'
                  : 'Your answers will be checked against the answer key and saved to your history.'}
            </p>
            <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
              <button type="button" className="btn btn-ghost" disabled={submitting} onClick={() => setConfirmOpen(false)}>
                Keep reviewing
              </button>
              <button type="button" className="btn btn-primary" disabled={submitting} onClick={handleFinalSubmit}>
                {submitting ? (
                  <>
                    <Loader2 size={15} className="spin" />
                    <span>Evaluating...</span>
                  </>
                ) : (
                  'Confirm & Submit'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      <ExamPenOverlay
        enabled={marksEnabled}
        toolMode={markTools.toolMode}
        hlColor={markTools.hlColor}
        partIdx={partIdx}
        testId={String(id || '')}
      />
    </div>
  );
}
