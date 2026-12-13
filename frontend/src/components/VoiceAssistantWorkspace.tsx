'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AudioLines,
  Check,
  ChevronDown,
  Gauge,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Volume2,
  Zap,
} from 'lucide-react';
import { API_BASE, getAuthUser } from '@/lib/api';
import { useToast } from '@/components/UiFeedback';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';

type VoiceMode = 'free' | 'ielts' | 'coach' | 'debate';
type CallPhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'muted';

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  interrupted?: boolean;
}

interface NeuralVoiceOption {
  id: string;
  label: string;
  available: boolean;
}

type DecodedAudioPayload =
  | { kind: 'buffer'; buf: AudioBuffer }
  | { kind: 'browser'; text: string };

interface QueuedAudioChunk {
  text: string;
  promise: Promise<DecodedAudioPayload | null>;
}

const BROWSER_VOICE_OPTION: NeuralVoiceOption = {
  id: 'browser-instant',
  label: 'Fast System Voice (Zero Delay)',
  available: true,
};

const MODE_OPTIONS: Array<{ id: VoiceMode; label: string; desc: string; opener: string }> = [
  {
    id: 'free',
    label: 'Free Talk',
    desc: 'Natural English conversation with live AI voice',
    opener: "Hey! Ready whenever you are. What's on your mind today?",
  },
  {
    id: 'ielts',
    label: 'IELTS Speaking',
    desc: 'Live IELTS examiner asking Part 1–3 follow-ups',
    opener: "Hello! Welcome to your speaking practice. Do you work or are you a student right now?",
  },
  {
    id: 'coach',
    label: 'Grammar Coach',
    desc: 'Gentle live corrections and natural Band 8 phrasing',
    opener: "Hi! Speak freely with me, and I'll gently polish any grammar slips. How was your day?",
  },
  {
    id: 'debate',
    label: 'Topic Debate',
    desc: 'Lively 2-way discussion to sharpen fluency and ideas',
    opener: 'Hi! Quick debate: does remote work make people happier or lonelier?',
  },
];

function splitSpeechClauses(
  buffer: string,
  flushAll: boolean,
  allowEarlyComma = false,
): { ready: string[]; rest: string } {
  const ready: string[] = [];
  let work = buffer;
  let firstChunk = allowEarlyComma;

  while (work.length > 0) {
    const endMatch = work.match(/^([\s\S]*?[.!?])(?:\s+|$)/);
    if (endMatch && endMatch[1].trim().length >= 8) {
      ready.push(endMatch[1].trim());
      work = work.slice(endMatch[0].length);
      firstChunk = false;
      continue;
    }
    if (firstChunk) {
      const pauseMatch = work.match(/^([\s\S]{20,}?[,;:\u2014])\s+/);
      if (pauseMatch && pauseMatch[1].trim().length >= 20) {
        ready.push(pauseMatch[1].trim());
        work = work.slice(pauseMatch[0].length);
        firstChunk = false;
        continue;
      }
    }
    break;
  }

  if (flushAll && work.trim()) {
    ready.push(work.trim());
    work = '';
  }

  return { ready, rest: work };
}

function isLikelyEcho(candidate: string, aiRecentText: string): boolean {
  const candNorm = candidate.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const aiNorm = aiRecentText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!candNorm || !aiNorm) return false;

  if (aiNorm.includes(candNorm)) return true;

  const cWords = candNorm.split(' ').filter((w) => w.length >= 3);
  if (cWords.length === 0) return false;
  const aiWords = new Set(aiNorm.split(' ').filter((w) => w.length >= 3));
  if (aiWords.size === 0) return false;

  let hits = 0;
  for (const w of cWords) {
    if (aiWords.has(w)) hits++;
  }
  return hits / cWords.length >= 0.52;
}

const FILLER_WORD_RE = /^(u+m+|u+h+|h+m+|m+h+m*|a+h+|o+h+|o+|e+r+m*|e+h+|a+m+|m+m+|huh)$/i;

const TRAILING_CONNECTORS = new Set([
  'and', 'or', 'but', 'so', 'because', 'since', 'though', 'although',
  'if', 'when', 'while', 'where', 'which', 'who', 'that', 'to', 'for',
  'of', 'in', 'on', 'at', 'with', 'from', 'as', 'like', 'just', 'well',
  'maybe', 'actually', 'basically', 'the', 'a', 'an', 'my', 'your',
  'his', 'her', 'our', 'their', 'this', 'these', 'those', 'i',
]);

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z']/g, '');
}

function isOnlyFiller(text: string): boolean {
  const words = text.trim().split(/\s+/).map(normalizeToken).filter(Boolean);
  return words.length > 0 && words.every((w) => FILLER_WORD_RE.test(w));
}

function endsWithHesitationOrIncomplete(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/(\.\.\.|[,;:\-\u2014])$/.test(trimmed)) return true;
  const parts = trimmed.split(/\s+/);
  const last = normalizeToken(parts[parts.length - 1] || '');
  return Boolean(last && (FILLER_WORD_RE.test(last) || TRAILING_CONNECTORS.has(last)));
}

function getAdaptiveWaitMs(text: string, fastMode: boolean, hasFinal = false): number {
  if (isOnlyFiller(text)) {
    return fastMode ? 1300 : 1700;
  }
  if (endsWithHesitationOrIncomplete(text)) {
    return fastMode ? 650 : 950;
  }
  if (hasFinal) {
    return fastMode ? 80 : 160;
  }
  return fastMode ? 190 : 340;
}

interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

function PrettyVoiceSelect<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  icon,
}: {
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (val: T) => void;
  ariaLabel: string;
  icon: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeOption = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="vdd-wrap">
      <button
        type="button"
        className={`vdd-trigger ${open ? 'open' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="vdd-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="vdd-label">{activeOption?.label}</span>
        <ChevronDown size={14} className={`vdd-chev ${open ? 'open' : ''}`} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={ariaLabel}
            className="vdd-menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={SPRING_SNAPPY}
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`vdd-item ${selected ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className="vdd-item-text">
                    <span className="vdd-item-title">{opt.label}</span>
                    {opt.hint && <span className="vdd-item-hint">{opt.hint}</span>}
                  </span>
                  <span className="vdd-check" aria-hidden="true">
                    {selected && <Check size={14} strokeWidth={2.5} />}
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function VoiceAssistantWorkspace() {
  const toast = useToast();

  const [mode, setMode] = useState<VoiceMode>('ielts');
  const [callActive, setCallActive] = useState(false);
  const [phase, setPhase] = useState<CallPhase>('idle');
  const [muted, setMuted] = useState(false);
  const [autoInterrupt, setAutoInterrupt] = useState(true);
  const [fastEndpoint, setFastEndpoint] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.04);

  const [neuralVoices, setNeuralVoices] = useState<NeuralVoiceOption[]>([
    { id: 'us-female', label: 'Ava (US Natural Human)', available: true },
    { id: 'uk-female', label: 'Sonia (UK IELTS Examiner)', available: true },
    { id: 'us-male', label: 'Andrew (US Warm Male)', available: true },
    { id: 'uk-male', label: 'Ryan (UK British Male)', available: true },
    BROWSER_VOICE_OPTION,
  ]);
  const [selectedVoiceId, setSelectedVoiceId] = useState('us-female');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [speechErrorNote, setSpeechErrorNote] = useState('');
  const [serverWarming, setServerWarming] = useState(true);

  const [showTextBar, setShowTextBar] = useState(false);
  const [typedDraft, setTypedDraft] = useState('');

  const [turnCount, setTurnCount] = useState(0);
  const [liveUserText, setLiveUserText] = useState('');
  const [liveAiText, setLiveAiText] = useState('');
  const [statusHint, setStatusHint] = useState('Tap Start Live Voice to begin talking');
  const haloDomRef = useRef<HTMLDivElement | null>(null);
  const ringDomRef = useRef<HTMLDivElement | null>(null);
  const orbDomRef = useRef<HTMLDivElement | null>(null);

  const callActiveRef = useRef(false);
  const phaseRef = useRef<CallPhase>('idle');
  const mutedRef = useRef(false);
  const autoInterruptRef = useRef(true);
  const fastEndpointRef = useRef(true);
  const speechRateRef = useRef(1.04);
  const selectedVoiceIdRef = useRef('us-female');
  const modeRef = useRef<VoiceMode>('ielts');
  const userNameRef = useRef('');
  const turnsRef = useRef<ChatTurn[]>([]);
  const speechBlockedRef = useRef(false);
  const speechErrCountRef = useRef(0);

  const recognitionRef = useRef<any>(null);
  const restartingRecRef = useRef(false);
  const draftTranscriptRef = useRef('');
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTranscriptAtRef = useRef(0);
  const lastVocalAtRef = useRef(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const vadCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const vadHotFramesRef = useRef(0);

  const playCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeBrowserResolveRef = useRef<(() => void) | null>(null);
  const audioQueueRef = useRef<QueuedAudioChunk[]>([]);
  const drainingQueueRef = useRef(false);
  const ttsAbortRef = useRef<AbortController | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);
  const ttsStartedAtRef = useRef(0);
  const activeUtteranceTextRef = useRef('');
  const spokenTextRef = useRef('');
  const interruptedPrefixRef = useRef('');
  const streamDoneRef = useRef(true);

  const setPhaseSync = useCallback((next: CallPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    const auth = getAuthUser();
    if (auth?.name) {
      userNameRef.current = auth.name;
    }
    if (typeof window !== 'undefined') {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const ok = Boolean(SR);
      setSpeechSupported(ok);
      if (!ok) {
        speechBlockedRef.current = true;
        setShowTextBar(true);
      }
    }

    // Wake Render backend + load available voices right away
    fetch(`${API_BASE}/api/voice/voices`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        const avail = Array.isArray(list) ? list.filter((v) => v?.available) : [];
        if (avail.length > 0) {
          setNeuralVoices([...avail, BROWSER_VOICE_OPTION]);
          setSelectedVoiceId(avail[0].id);
          selectedVoiceIdRef.current = avail[0].id;
        } else {
          setNeuralVoices([BROWSER_VOICE_OPTION]);
          setSelectedVoiceId(BROWSER_VOICE_OPTION.id);
          selectedVoiceIdRef.current = BROWSER_VOICE_OPTION.id;
        }
      })
      .catch(() => {})
      .finally(() => setServerWarming(false));
  }, []);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    autoInterruptRef.current = autoInterrupt;
  }, [autoInterrupt]);
  useEffect(() => {
    fastEndpointRef.current = fastEndpoint;
  }, [fastEndpoint]);
  useEffect(() => {
    speechRateRef.current = speechRate;
    if (activeSourceRef.current) {
      activeSourceRef.current.playbackRate.value = speechRate;
    }
  }, [speechRate]);
  useEffect(() => {
    selectedVoiceIdRef.current = selectedVoiceId;
  }, [selectedVoiceId]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const ensurePlaybackCtx = useCallback(async () => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!playCtxRef.current || playCtxRef.current.state === 'closed') {
      playCtxRef.current = new AudioCtx();
    }
    if (playCtxRef.current.state === 'suspended') {
      await playCtxRef.current.resume().catch(() => {});
    }
    return playCtxRef.current;
  }, []);

  const stopSpeechOutput = useCallback(() => {
    audioQueueRef.current = [];
    drainingQueueRef.current = false;
    activeUtteranceTextRef.current = '';
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {}
      activeSourceRef.current = null;
    }
    if (activeBrowserResolveRef.current) {
      const resolve = activeBrowserResolveRef.current;
      activeBrowserResolveRef.current = null;
      resolve();
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const startRecognitionLoop = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!callActiveRef.current || mutedRef.current || speechBlockedRef.current) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    if (recognitionRef.current || restartingRecRef.current) return;

    const isMobileDevice =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    restartingRecRef.current = true;
    try {
      const rec = new SR();
      // Android Chrome & iOS Safari drop or stall continuous Web Speech streams; single-utterance + auto-restart is far more reliable on phones.
      rec.continuous = !isMobileDevice;
      rec.interimResults = true;
      rec.lang = 'en-US';
      rec.maxAlternatives = 1;

      rec.onresult = (ev: any) => {
        speechErrCountRef.current = 0;
        if (!callActiveRef.current || mutedRef.current) return;

        let fullCombined = '';
        let lastResultFinal = false;
        for (let i = 0; i < ev.results.length; i++) {
          fullCombined += ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) {
            fullCombined += ' ';
            if (i === ev.results.length - 1) lastResultFinal = true;
          }
        }
        const cleaned = fullCombined.replace(/\s+/g, ' ').trim();
        if (!cleaned) return;

        if (phaseRef.current === 'speaking' || phaseRef.current === 'thinking') {
          if (!autoInterruptRef.current) return;
          const aiContext = `${spokenTextRef.current} ${activeUtteranceTextRef.current} ${liveAiText}`;
          if (isLikelyEcho(cleaned, aiContext) || isOnlyFiller(cleaned)) {
            return;
          }
          if (performance.now() - ttsStartedAtRef.current < 850 && cleaned.split(/\s+/).length <= 2) {
            return;
          }
          triggerBargeInRef.current();
        }

        lastTranscriptAtRef.current = performance.now();
        draftTranscriptRef.current = cleaned;
        setLiveUserText(cleaned);

        if (isOnlyFiller(cleaned) || endsWithHesitationOrIncomplete(cleaned)) {
          setStatusHint('Listening — take your time...');
        }

        const scheduleWait = (delayOverride?: number) => {
          if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
          const targetWaitMs = getAdaptiveWaitMs(
            draftTranscriptRef.current,
            fastEndpointRef.current,
            lastResultFinal,
          );
          const nextDelay = delayOverride ?? targetWaitMs;
          silenceTimerRef.current = setTimeout(() => {
            if (!callActiveRef.current || mutedRef.current) return;
            const textToSend = draftTranscriptRef.current.trim();
            if (!textToSend) return;

            const now = performance.now();
            const validVocalAt =
              lastVocalAtRef.current > lastTranscriptAtRef.current &&
              now - lastTranscriptAtRef.current < 4500
                ? lastVocalAtRef.current
                : 0;
            const lastActivity = Math.max(lastTranscriptAtRef.current, validVocalAt);
            const elapsed = now - lastActivity;

            if (elapsed < targetWaitMs - 60) {
              const remaining = Math.max(120, Math.round(targetWaitMs - elapsed));
              scheduleWait(remaining);
              return;
            }

            if (isOnlyFiller(textToSend)) {
              draftTranscriptRef.current = '';
              lastTranscriptAtRef.current = 0;
              setLiveUserText('');
              setStatusHint('Listening... take your time');
              return;
            }

            if (textToSend.length >= 2) {
              commitSpokenTurnRef.current(textToSend);
            }
          }, nextDelay);
        };

        scheduleWait();
      };

      rec.onerror = (ev: any) => {
        const code = String(ev?.error || '');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          speechBlockedRef.current = true;
          setShowTextBar(true);
          setSpeechErrorNote('Microphone permission is blocked. Allow mic access or type below to talk with the AI.');
          toast.error('Microphone blocked — you can still type below to talk.');
          return;
        }
        if (code === 'network') {
          speechErrCountRef.current += 1;
          if (speechErrCountRef.current >= 2) {
            speechBlockedRef.current = true;
            setShowTextBar(true);
            setSpeechErrorNote(
              'Live voice auto-recognition is blocked in this browser (common in Brave). Use Chrome/Edge for hands-free mic, or type your answer below.',
            );
          }
          return;
        }
        if (code === 'audio-capture') {
          speechErrCountRef.current += 1;
          if (speechErrCountRef.current >= 5) {
            speechBlockedRef.current = true;
            setShowTextBar(true);
            setSpeechErrorNote('Microphone audio capture unavailable. Type your answer below to talk with the AI.');
          }
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        restartingRecRef.current = false;
        // On mobile (continuous=false), if user paused and speech ended before silenceTimer fired, flush the captured draft immediately.
        if (
          isMobileDevice &&
          callActiveRef.current &&
          !mutedRef.current &&
          phaseRef.current === 'listening' &&
          draftTranscriptRef.current.trim().length >= 2 &&
          !isOnlyFiller(draftTranscriptRef.current)
        ) {
          const pending = draftTranscriptRef.current.trim();
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
          commitSpokenTurnRef.current(pending);
        }
        if (
          callActiveRef.current &&
          !mutedRef.current &&
          !speechBlockedRef.current &&
          (phaseRef.current === 'listening' || autoInterruptRef.current)
        ) {
          setTimeout(() => {
            startRecognitionLoop();
          }, isMobileDevice ? 220 : 140);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
    } finally {
      restartingRecRef.current = false;
    }
  }, [liveAiText, toast]);

  const stopRecognition = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    lastTranscriptAtRef.current = 0;
    lastVocalAtRef.current = 0;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    restartingRecRef.current = false;
    if (rec) {
      try {
        rec.onend = null;
        rec.stop();
      } catch {}
    }
  }, []);

  const playBuffer = useCallback(
    (ctx: AudioContext, buf: AudioBuffer) =>
      new Promise<void>((resolve) => {
        if (!callActiveRef.current) {
          resolve();
          return;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = speechRateRef.current;
        src.connect(ctx.destination);
        activeSourceRef.current = src;
        ttsStartedAtRef.current = performance.now();

        src.onended = () => {
          if (activeSourceRef.current === src) {
            activeSourceRef.current = null;
          }
          resolve();
        };
        src.start(0);
      }),
    [],
  );

  const speakWithBrowserTts = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        if (
          !callActiveRef.current ||
          typeof window === 'undefined' ||
          !('speechSynthesis' in window)
        ) {
          resolve();
          return;
        }
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          const voices = window.speechSynthesis.getVoices();
          const preferred =
            voices.find((v) => /en[-_]US/i.test(v.lang) && /aria|jenny|natural|google/i.test(v.name)) ||
            voices.find((v) => /en[-_](US|GB)/i.test(v.lang)) ||
            voices.find((v) => /^en/i.test(v.lang));
          if (preferred) utter.voice = preferred;
          utter.lang = 'en-US';
          utter.rate = speechRateRef.current;

          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (activeBrowserResolveRef.current === finish) {
              activeBrowserResolveRef.current = null;
            }
            resolve();
          };
          activeBrowserResolveRef.current = finish;
          utter.onend = finish;
          utter.onerror = finish;
          ttsStartedAtRef.current = performance.now();
          window.speechSynthesis.speak(utter);

          // Safety timeout in case Chromium pauses speechSynthesis events
          window.setTimeout(finish, Math.max(4000, Math.min(18000, text.length * 110)));
        } catch {
          resolve();
        }
      }),
    [],
  );

  const drainAudioQueue = useCallback(async () => {
    if (drainingQueueRef.current) return;
    drainingQueueRef.current = true;

    try {
      const ctx = await ensurePlaybackCtx();
      while (callActiveRef.current && audioQueueRef.current.length > 0) {
        const nextItem = audioQueueRef.current.shift();
        if (!nextItem) break;

        activeUtteranceTextRef.current = nextItem.text;
        const payload = await nextItem.promise;
        if (!callActiveRef.current || !payload) continue;

        setPhaseSync('speaking');
        setStatusHint('Speaking — speak or tap orb to interrupt');

        if (payload.kind === 'buffer' && ctx) {
          await playBuffer(ctx, payload.buf);
        } else if (payload.kind === 'browser') {
          await speakWithBrowserTts(payload.text);
        }

        spokenTextRef.current = `${spokenTextRef.current} ${nextItem.text}`.trim();
        activeUtteranceTextRef.current = '';
      }
    } finally {
      drainingQueueRef.current = false;
      activeUtteranceTextRef.current = '';
      if (streamDoneRef.current && callActiveRef.current && audioQueueRef.current.length === 0) {
        setPhaseSync(mutedRef.current ? 'muted' : 'listening');
        setStatusHint(
          speechBlockedRef.current
            ? 'Type your reply below — AI will answer in voice'
            : mutedRef.current
              ? 'Microphone muted'
              : 'Listening... speak anytime',
        );
        if (!mutedRef.current && !recognitionRef.current && !speechBlockedRef.current) {
          startRecognitionLoop();
        }
      }
    }
  }, [ensurePlaybackCtx, playBuffer, setPhaseSync, speakWithBrowserTts, startRecognitionLoop]);

  const enqueueClause = useCallback(
    (clause: string) => {
      const clean = clause.trim();
      if (!clean) return;
      if (!ttsAbortRef.current || ttsAbortRef.current.signal.aborted) {
        ttsAbortRef.current = new AbortController();
      }
      const outerSignal = ttsAbortRef.current.signal;

      const promise = (async (): Promise<DecodedAudioPayload | null> => {
        if (outerSignal.aborted) return null;
        if (selectedVoiceIdRef.current === BROWSER_VOICE_OPTION.id) {
          return { kind: 'browser', text: clean };
        }

        const reqCtl = new AbortController();
        const onOuterAbort = () => reqCtl.abort();
        outerSignal.addEventListener('abort', onOuterAbort, { once: true });
        // Edge Neural TTS responds in ~0.8s; 8.5s guard safely triggers browser voice if network stalls
        const timeout = window.setTimeout(() => reqCtl.abort(), 8500);

        try {
          const res = await fetch(`${API_BASE}/api/voice/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: reqCtl.signal,
            body: JSON.stringify({
              text: clean,
              voiceId: selectedVoiceIdRef.current,
            }),
          });
          if (!res.ok) {
            return outerSignal.aborted ? null : { kind: 'browser', text: clean };
          }
          const arrBuf = await res.arrayBuffer();
          const ctx = await ensurePlaybackCtx();
          if (!ctx || outerSignal.aborted) return null;
          const buf = await ctx.decodeAudioData(arrBuf.slice(0));
          return { kind: 'buffer', buf };
        } catch {
          return outerSignal.aborted ? null : { kind: 'browser', text: clean };
        } finally {
          window.clearTimeout(timeout);
          outerSignal.removeEventListener('abort', onOuterAbort);
        }
      })();

      audioQueueRef.current.push({ text: clean, promise });
      drainAudioQueue();
    },
    [drainAudioQueue, ensurePlaybackCtx],
  );

  const triggerBargeIn = useCallback(() => {
    const partialSpoken = `${spokenTextRef.current} ${activeUtteranceTextRef.current ? activeUtteranceTextRef.current.split(/\s+/).slice(0, 6).join(' ') : ''}`.trim();
    if (partialSpoken) {
      interruptedPrefixRef.current = partialSpoken;
    }

    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    streamDoneRef.current = true;
    stopSpeechOutput();

    const lastTurn = turnsRef.current[turnsRef.current.length - 1];
    if (lastTurn?.role === 'assistant') {
      lastTurn.interrupted = true;
    }

    setLiveAiText('');
    vadHotFramesRef.current = 0;

    if (callActiveRef.current) {
      setPhaseSync(mutedRef.current ? 'muted' : 'listening');
      setStatusHint(speechBlockedRef.current ? 'Interrupted — type your reply below' : 'Interrupted — listening to you...');
      if (!mutedRef.current && !recognitionRef.current && !speechBlockedRef.current) {
        startRecognitionLoop();
      }
    }
  }, [setPhaseSync, startRecognitionLoop, stopSpeechOutput]);

  const sendUserMessage = useCallback(
    async (text: string) => {
      const userClean = text.trim();
      if (!userClean) return;

      if (!callActiveRef.current) {
        callActiveRef.current = true;
        setCallActive(true);
        await ensurePlaybackCtx();
      }

      if (phaseRef.current === 'speaking' || phaseRef.current === 'thinking') {
        triggerBargeIn();
      }

      const historySnapshot = turnsRef.current.slice(-12).map((t) => ({
        role: t.role,
        text: t.text,
      }));
      const interruptedSnapshot = interruptedPrefixRef.current;
      interruptedPrefixRef.current = '';

      const userTurn: ChatTurn = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: userClean,
      };
      const aiTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: '',
      };
      turnsRef.current = [...turnsRef.current, userTurn, aiTurn];
      setTurnCount(turnsRef.current.length);

      setLiveUserText('');
      setLiveAiText('');
      spokenTextRef.current = '';
      streamDoneRef.current = false;
      setPhaseSync('thinking');
      setStatusHint(serverWarming ? 'Connecting to voice server...' : 'Thinking...');

      const ctl = new AbortController();
      streamAbortRef.current = ctl;

      let clauseBuffer = '';
      let fullReply = '';
      let firstClauseQueued = false;

      try {
        const res = await fetch(`${API_BASE}/api/voice/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctl.signal,
          body: JSON.stringify({
            mode: modeRef.current,
            userName: userNameRef.current || undefined,
            history: historySnapshot,
            message: userClean,
            interruptedText: interruptedSnapshot || undefined,
          }),
        });

        setServerWarming(false);
        if (!res.ok || !res.body) {
          throw new Error(`Server error (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const frames = sseBuffer.split(/\r?\n\r?\n/);
          sseBuffer = frames.pop() || '';

          for (const frame of frames) {
            let evName = 'message';
            let dataLine = '';
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('event:')) evName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;

            try {
              const payload = JSON.parse(dataLine);
              if (evName === 'delta' && typeof payload.text === 'string') {
                if (!fullReply && callActiveRef.current) {
                  setStatusHint('Preparing voice...');
                }
                fullReply += payload.text;
                clauseBuffer += payload.text;
                aiTurn.text = fullReply;
                setLiveAiText(fullReply);

                const { ready, rest } = splitSpeechClauses(clauseBuffer, false, !firstClauseQueued);
                clauseBuffer = rest;
                for (const cl of ready) {
                  firstClauseQueued = true;
                  enqueueClause(cl);
                }
              } else if (evName === 'error') {
                throw new Error(payload.message || 'Voice AI failed');
              }
            } catch (parseErr: any) {
              if (evName === 'error') throw parseErr;
            }
          }
        }

        streamDoneRef.current = true;
        const { ready } = splitSpeechClauses(clauseBuffer, true);
        for (const cl of ready) {
          enqueueClause(cl);
        }

        if (!fullReply.trim()) {
          turnsRef.current = turnsRef.current.filter((t) => t.id !== aiTurn.id);
          setTurnCount(turnsRef.current.length);
          if (callActiveRef.current) {
            setPhaseSync(mutedRef.current ? 'muted' : 'listening');
            setStatusHint('Listening...');
          }
        } else if (!drainingQueueRef.current && audioQueueRef.current.length === 0 && callActiveRef.current) {
          setPhaseSync(mutedRef.current ? 'muted' : 'listening');
          setStatusHint(speechBlockedRef.current ? 'Type your reply below' : 'Listening... speak anytime');
        }
      } catch (err: any) {
        if (ctl.signal.aborted) return;
        streamDoneRef.current = true;
        turnsRef.current = turnsRef.current.filter((t) => t.id !== aiTurn.id);
        setTurnCount(turnsRef.current.length);
        toast.error(err?.message || 'Voice connection error');
        if (callActiveRef.current) {
          setPhaseSync(mutedRef.current ? 'muted' : 'listening');
          setStatusHint('Connection hiccup — try speaking or typing below');
        } else {
          setPhaseSync('idle');
          setStatusHint('Tap Start Live Voice to begin talking');
        }
      } finally {
        if (streamAbortRef.current === ctl) {
          streamAbortRef.current = null;
        }
      }
    },
    [enqueueClause, ensurePlaybackCtx, serverWarming, setPhaseSync, toast, triggerBargeIn],
  );

  const commitSpokenTurn = useCallback(
    (text: string) => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      draftTranscriptRef.current = '';
      stopRecognition();
      sendUserMessage(text);
    },
    [sendUserMessage, stopRecognition],
  );

  const triggerBargeInRef = useRef(triggerBargeIn);
  triggerBargeInRef.current = triggerBargeIn;
  const commitSpokenTurnRef = useRef(commitSpokenTurn);
  commitSpokenTurnRef.current = commitSpokenTurn;

  const endCall = useCallback(() => {
    callActiveRef.current = false;
    setCallActive(false);
    setMuted(false);
    mutedRef.current = false;
    setLiveUserText('');
    setLiveAiText('');
    draftTranscriptRef.current = '';
    interruptedPrefixRef.current = '';

    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    streamDoneRef.current = true;
    stopSpeechOutput();
    stopRecognition();

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (vadCtxRef.current) {
      vadCtxRef.current.close().catch(() => {});
      vadCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    analyserRef.current = null;
    if (haloDomRef.current) haloDomRef.current.style.transform = '';
    if (ringDomRef.current) ringDomRef.current.style.transform = '';
    if (orbDomRef.current) orbDomRef.current.style.transform = '';
    setPhaseSync('idle');
    setStatusHint('Tap Start Live Voice to begin talking');
  }, [setPhaseSync, stopRecognition, stopSpeechOutput]);

  const endCallRef = useRef(endCall);
  endCallRef.current = endCall;

  useEffect(() => {
    return () => {
      endCallRef.current();
      if (playCtxRef.current) {
        playCtxRef.current.close().catch(() => {});
        playCtxRef.current = null;
      }
    };
  }, []);

  const startMicVadMonitor = useCallback(async () => {
    if (!navigator?.mediaDevices?.getUserMedia) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    micStreamRef.current = stream;

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    vadCtxRef.current = ctx;
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    analyserRef.current = analyser;

    const data = new Uint8Array(analyser.fftSize);
    const tick = () => {
      if (!callActiveRef.current || !analyserRef.current) return;
      analyserRef.current.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      const scaled = mutedRef.current ? 0 : Math.min(1, rms * 5.2);
      if (phaseRef.current === 'listening') {
        if (haloDomRef.current) {
          haloDomRef.current.style.transform = `scale3d(${(1 + scaled * 0.42).toFixed(3)}, ${(1 + scaled * 0.42).toFixed(3)}, 1)`;
        }
        if (ringDomRef.current) {
          ringDomRef.current.style.transform = `scale3d(${(1 + scaled * 0.28).toFixed(3)}, ${(1 + scaled * 0.28).toFixed(3)}, 1)`;
        }
        if (orbDomRef.current) {
          orbDomRef.current.style.transform = `scale3d(${(1 + scaled * 0.08).toFixed(3)}, ${(1 + scaled * 0.08).toFixed(3)}, 1)`;
        }
      }

      if (!mutedRef.current && phaseRef.current === 'listening' && rms > 0.025) {
        lastVocalAtRef.current = performance.now();
      }

      if (
        autoInterruptRef.current &&
        !mutedRef.current &&
        phaseRef.current === 'speaking' &&
        performance.now() - ttsStartedAtRef.current > 900
      ) {
        if (rms > 0.13) {
          vadHotFramesRef.current += 1;
          if (vadHotFramesRef.current >= 12) {
            vadHotFramesRef.current = 0;
            triggerBargeInRef.current();
          }
        } else {
          vadHotFramesRef.current = Math.max(0, vadHotFramesRef.current - 1);
        }
      } else {
        vadHotFramesRef.current = 0;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };
    rafIdRef.current = requestAnimationFrame(tick);
  }, []);

  async function startCall() {
    if (callActiveRef.current) return;
    try {
      callActiveRef.current = true;
      setCallActive(true);
      setMuted(false);
      mutedRef.current = false;
      speechBlockedRef.current = !speechSupported;
      speechErrCountRef.current = 0;
      setSpeechErrorNote('');

      const isMobileDevice =
        typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

      await ensurePlaybackCtx();
      // On mobile browsers, opening getUserMedia alongside SpeechRecognition steals hardware mic focus so SpeechRecognition hears nothing.
      if (!isMobileDevice || !speechSupported) {
        await startMicVadMonitor().catch(() => {});
      }

      const modeInfo = MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0];
      if (turnsRef.current.length === 0) {
        turnsRef.current = [{ id: `a-open-${Date.now()}`, role: 'assistant', text: modeInfo.opener }];
        setTurnCount(1);
        setLiveAiText(modeInfo.opener);
        spokenTextRef.current = '';
        streamDoneRef.current = true;
        enqueueClause(modeInfo.opener);
      } else {
        setPhaseSync('listening');
        setStatusHint(speechBlockedRef.current ? 'Type your reply below' : 'Listening... speak anytime');
      }
      startRecognitionLoop();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to start live microphone');
      endCall();
    }
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    if (next) {
      stopRecognition();
      if (phaseRef.current === 'listening') {
        setPhaseSync('muted');
        setStatusHint('Microphone muted');
      }
    } else if (callActiveRef.current) {
      if (phaseRef.current === 'muted') {
        setPhaseSync('listening');
        setStatusHint('Listening... speak anytime');
      }
      startRecognitionLoop();
    }
  }

  function handleOrbClick() {
    if (!callActive) {
      startCall();
      return;
    }
    if (phase === 'speaking' || phase === 'thinking') {
      triggerBargeIn();
      return;
    }
    if (draftTranscriptRef.current.trim()) {
      commitSpokenTurn(draftTranscriptRef.current.trim());
    } else {
      toggleMute();
    }
  }

  function handleModeSwitch(nextMode: VoiceMode) {
    setMode(nextMode);
    modeRef.current = nextMode;
    if (callActiveRef.current) {
      triggerBargeIn();
      const info = MODE_OPTIONS.find((m) => m.id === nextMode)!;
      toast.info(`Switched to ${info.label}`);
    }
  }

  function handleResetSession() {
    if (callActiveRef.current) {
      triggerBargeIn();
    }
    turnsRef.current = [];
    setTurnCount(0);
    setLiveAiText('');
    setLiveUserText('');
    interruptedPrefixRef.current = '';
    toast.info('Fresh voice session ready');
  }

  function handleSendTyped(e: React.FormEvent) {
    e.preventDefault();
    const clean = typedDraft.trim();
    if (!clean) return;
    setTypedDraft('');
    stopRecognition();
    sendUserMessage(clean);
  }

  const activeModeInfo = useMemo(
    () => MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0],
    [mode],
  );

  return (
    <main className="voice-shell">
      {/* Mode & Controls Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div className="seg scroll-strip" style={{ maxWidth: '100%' }}>
          {MODE_OPTIONS.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={active ? 'on' : ''}
                style={{ whiteSpace: 'nowrap', flex: 'none', position: 'relative', background: 'transparent' }}
                onClick={() => handleModeSwitch(m.id)}
              >
                {active && (
                  <motion.span
                    layoutId="voice-mode-pill"
                    transition={SPRING_SNAPPY}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 8,
                      background: 'var(--surface)',
                      boxShadow: '0 1px 4px rgba(28, 25, 23, 0.1)',
                      zIndex: 0,
                    }}
                    aria-hidden="true"
                  />
                )}
                <span style={{ position: 'relative', zIndex: 1 }}>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm btn-pill ${autoInterrupt ? 'btn-soft' : 'btn-ghost'}`}
            onClick={() => setAutoInterrupt((v) => !v)}
            title="Speak anytime while AI is talking to interrupt immediately"
          >
            <Zap size={13} />
            <span>Barge-in: {autoInterrupt ? 'On' : 'Tap'}</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm btn-pill ${fastEndpoint ? 'btn-soft' : 'btn-ghost'}`}
            onClick={() => setFastEndpoint((v) => !v)}
            title="Natural ~0.7s vs Fast ~0.45s pause wait"
          >
            <span>Pace: {fastEndpoint ? 'Fast' : 'Natural'}</span>
          </button>
        </div>
      </div>

      {/* Pure Voice-First Call Stage */}
      <section className="voice-stage" aria-label="Live Voice Practice Stage">
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={`badge ${callActive ? (phase === 'speaking' ? '' : phase === 'listening' ? 'ok' : 'warn') : 'neutral'}`}>
                {callActive ? (phase === 'speaking' ? 'Speaking' : phase === 'thinking' ? 'Thinking' : phase === 'muted' ? 'Muted' : 'Live Mic') : 'Ready'}
              </span>
              <strong style={{ fontSize: 15 }}>{activeModeInfo.label}</strong>
              {serverWarming && (
                <span className="badge warn" style={{ fontSize: 11 }}>
                  <Loader2 size={11} className="spin" />
                  <span>Warming voice engine...</span>
                </span>
              )}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>{activeModeInfo.desc}</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <PrettyVoiceSelect
              ariaLabel="Voice speed"
              icon={<Gauge size={14} />}
              value={speechRate}
              onChange={(val) => setSpeechRate(Number(val))}
              options={[
                { value: 0.95, label: '0.95x', hint: 'Relaxed pace' },
                { value: 1.04, label: '1.04x (Natural)', hint: 'Balanced human flow' },
                { value: 1.15, label: '1.15x (Fast)', hint: 'Brisk response' },
              ]}
            />
            <PrettyVoiceSelect
              ariaLabel="Voice engine"
              icon={<Volume2 size={14} />}
              value={selectedVoiceId}
              onChange={(val) => setSelectedVoiceId(String(val))}
              options={neuralVoices.map((v) => ({
                value: v.id,
                label: v.label,
              }))}
            />
          </div>
        </div>

        {/* Center Reactive Voice Orb */}
        <div style={{ display: 'grid', justifyItems: 'center', gap: 16, margin: '8px 0' }}>
          <motion.div
            className="voice-orb-wrap"
            role="button"
            tabIndex={0}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={handleOrbClick}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                handleOrbClick();
              }
            }}
            aria-label={callActive ? (phase === 'speaking' ? 'Tap to interrupt AI' : 'Tap to mute or send') : 'Start live voice'}
          >
            <motion.div
              ref={haloDomRef}
              className="voice-orb-halo"
              animate={
                phase === 'listening'
                  ? { opacity: 0.95 }
                  : phase === 'speaking'
                    ? { scale: 1.18, opacity: 0.95 }
                    : { scale: [1, 1.07, 1], opacity: callActive ? 0.85 : [0.35, 0.55, 0.35] }
              }
              transition={
                phase === 'idle' || phase === 'muted'
                  ? { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
                  : { duration: 0.16, ease: 'easeOut' }
              }
            />
            <motion.div
              ref={ringDomRef}
              className="voice-orb-ring"
              animate={
                phase === 'listening'
                  ? { opacity: 0.85 }
                  : phase === 'speaking'
                    ? { scale: [1, 1.18, 1], opacity: [0.6, 0.25, 0.6] }
                    : { scale: [1, 1.05, 1], opacity: 0.25 }
              }
              transition={
                phase === 'listening'
                  ? { duration: 0.15 }
                  : { duration: phase === 'speaking' ? 1.1 : 2.8, repeat: Infinity, ease: 'easeInOut' }
              }
            />
            {(phase === 'listening' || phase === 'speaking') && (
              <motion.div
                className="voice-orb-ring"
                initial={{ scale: 0.92, opacity: 0.5 }}
                animate={{ scale: [0.95, 1.4], opacity: [0.42, 0] }}
                transition={{ duration: phase === 'speaking' ? 1.15 : 1.75, repeat: Infinity, ease: 'easeOut' }}
              />
            )}
            <div ref={orbDomRef} className={`voice-orb ${phase}`}>
              {phase === 'thinking' ? (
                <Loader2 size={42} strokeWidth={2} className="spin" />
              ) : phase === 'speaking' ? (
                <div className="voice-bars" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              ) : phase === 'listening' ? (
                <Mic size={40} strokeWidth={2} />
              ) : phase === 'muted' ? (
                <MicOff size={38} strokeWidth={2} />
              ) : (
                <AudioLines size={42} strokeWidth={2} />
              )}
            </div>
          </motion.div>

          <div style={{ textAlign: 'center', maxWidth: 520, minHeight: 46, display: 'grid', gap: 4 }}>
            <motion.div
              key={statusHint}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_APPLE }}
              style={{ fontSize: 13.5, fontWeight: 600, color: phase === 'speaking' ? 'var(--ad)' : 'var(--fg-2)' }}
            >
              {statusHint}
            </motion.div>
            <AnimatePresence mode="wait">
              {liveUserText ? (
                <motion.div
                  key="user-caption"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_APPLE }}
                  style={{ fontSize: 15, fontWeight: 500, color: 'var(--ok)' }}
                >
                  &ldquo;{liveUserText}&rdquo;
                </motion.div>
              ) : liveAiText && phase !== 'idle' ? (
                <motion.div
                  key="ai-caption"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_APPLE }}
                  style={{ fontSize: 14, color: 'var(--mut)', lineHeight: 1.45 }}
                >
                  {liveAiText}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        {/* Bottom Call Dock */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', width: '100%' }}>
          {!callActive ? (
            <motion.button
              type="button"
              className="btn btn-primary btn-pill"
              style={{ padding: '12px 26px', fontSize: 15 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={startCall}
            >
              <Phone size={17} />
              <span>Start Live Voice</span>
            </motion.button>
          ) : (
            <>
              <button
                type="button"
                className={`btn btn-pill ${muted ? 'btn-danger' : 'btn-ghost'}`}
                onClick={toggleMute}
              >
                {muted ? <MicOff size={16} /> : <Mic size={16} />}
                <span>{muted ? 'Unmute' : 'Mute'}</span>
              </button>

              {(phase === 'speaking' || phase === 'thinking') && (
                <button
                  type="button"
                  className="btn btn-soft btn-pill"
                  onClick={triggerBargeIn}
                >
                  <Zap size={16} />
                  <span>Interrupt &amp; Speak</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn-solid-danger btn-pill"
                onClick={endCall}
              >
                <PhoneOff size={16} />
                <span>End Call</span>
              </button>
            </>
          )}

          <button
            type="button"
            className={`btn btn-sm btn-pill ${showTextBar ? 'btn-soft' : 'btn-ghost'}`}
            onClick={() => setShowTextBar((v) => !v)}
            title="Type message to AI Speaking partner"
          >
            <Keyboard size={14} />
            <span>Type</span>
          </button>

          {turnCount > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-pill"
              onClick={handleResetSession}
            >
              <RotateCcw size={13} />
              <span>New Session</span>
            </button>
          )}
        </div>

        {(showTextBar || speechErrorNote || !speechSupported) && (
          <form
            onSubmit={handleSendTyped}
            style={{
              width: '100%',
              maxWidth: 520,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 4,
            }}
          >
            <input
              type="text"
              className="inp"
              value={typedDraft}
              onChange={(e) => setTypedDraft(e.target.value)}
              placeholder="Type your English response here (AI replies in voice)..."
              style={{ flex: 1, borderRadius: 999, padding: '9px 14px', fontSize: 13.5 }}
            />
            <button
              type="submit"
              className="btn btn-primary btn-pill"
              disabled={!typedDraft.trim() || phase === 'thinking'}
              style={{ padding: '9px 16px' }}
            >
              <Send size={14} />
              <span>Send</span>
            </button>
          </form>
        )}
      </section>

      {(speechErrorNote || !speechSupported) && (
        <div className="card" style={{ padding: 12, background: 'var(--warn-bg)', borderColor: 'var(--warn-bd)', fontSize: 13 }}>
          {speechErrorNote ||
            "Your browser doesn't support hands-free Web Speech recognition. You can use the Type bar above or open this page in Chrome / Edge for hands-free mic."}
        </div>
      )}
    </main>
  );
}
