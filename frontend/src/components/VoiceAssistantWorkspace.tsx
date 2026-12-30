'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Gauge,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { API_BASE, getAuthUser } from '@/lib/api';
import { useToast } from '@/components/UiFeedback';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';
import VoiceParticleSphere from '@/components/VoiceParticleSphere';

type VoiceMode = 'free' | 'ielts' | 'coach' | 'debate' | 'vocab';
type PaceMode = 'patient' | 'natural' | 'fast';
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

interface CoachFeedback {
  kind: 'fix' | 'clean';
  original?: string;
  corrected?: string;
  tip: string;
}

interface BandEstimate {
  score: string;
  breakdown: string;
  tip: string;
}

interface VocabQuizFeedback {
  word: string;
  bangla: string;
  status: 'asked' | 'correct' | 'retry';
  tip: string;
}

interface VocabDeckSummary {
  id: number;
  title: string;
  itemCount: number;
}

interface VocabItemRaw {
  id: number;
  deckId: number;
  targetText: string;
  banglaMeaning: string;
  synonyms?: string | null;
  exampleNote?: string | null;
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

const IELTS_CUE_CARDS = [
  {
    topic: 'A memorable place you visited',
    prompt: 'Describe a memorable place you visited recently. Say where it is, who you went with, what you did there, and why you remember it.',
  },
  {
    topic: 'A skill you want to learn',
    prompt: 'Describe a practical skill you would like to learn. Say what it is, how you would learn it, how long it might take, and why it matters to you.',
  },
  {
    topic: 'A person who inspired you',
    prompt: 'Describe someone who has inspired you. Say who they are, how you know them, what they did, and why they influenced you.',
  },
  {
    topic: 'A piece of technology you rely on',
    prompt: 'Describe a piece of technology you use every day. Say what it is, when you got it, how you use it, and how life would be without it.',
  },
];

const DEBATE_MOTIONS = [
  'Remote work is better than working in an office.',
  'AI will replace most teachers within ten years.',
  'Social media does more harm than good for young people.',
  'University degrees are no longer necessary for a great career.',
  'Cities should ban private cars from downtown areas.',
];

const MODE_OPTIONS: Array<{
  id: VoiceMode;
  label: string;
  badge: string;
  desc: string;
  opener: string;
  accent: string;
}> = [
  {
    id: 'free',
    label: 'Free Talk',
    badge: 'Casual Friend',
    desc: 'Relaxed everyday chat — no corrections, no exam stress',
    opener: "Hey! Good to talk with you. Talk about anything you like — how's your day going?",
    accent: '#0284c7',
  },
  {
    id: 'ielts',
    label: 'IELTS Speaking',
    badge: 'Examiner Mode',
    desc: 'Real Part 1, Part 2 Cue Card & Part 3 interview + Band score',
    opener: "Hello! Welcome to your IELTS Speaking test. First, do you work or are you a student right now?",
    accent: '#e25303',
  },
  {
    id: 'coach',
    label: 'Grammar Coach',
    badge: 'Band 8 Upgrade',
    desc: 'Speaks back naturally and shows live grammar fix cards below',
    opener: "Hi! Speak freely and take your time. After each sentence, I'll show a crisp Band 8 upgrade right below.",
    accent: '#15803d',
  },
  {
    id: 'debate',
    label: 'Topic Debate',
    badge: '2-Way Clash',
    desc: 'Takes the opposite stance and pushes you to defend your ideas',
    opener: "Ready to debate? I'll take the opposite side of the motion above. Give me your strongest opening argument!",
    accent: '#be123c',
  },
  {
    id: 'vocab',
    label: 'Vocab Quiz',
    badge: 'পড়া ধরা',
    desc: 'AI quizzes your vocabulary decks live — answer by speaking!',
    opener: "Ready for your vocabulary quiz? Say 'Start' or answer the first word I ask!",
    accent: '#9333ea',
  },
];

const PACE_OPTIONS: Array<{ value: PaceMode; label: string; hint: string }> = [
  { value: 'natural', label: 'Gemini Live (Smart)', hint: 'Fast replies · merges if you keep talking' },
  { value: 'patient', label: 'Patient (IELTS)', hint: 'Extra pause time for uh/um' },
  { value: 'fast', label: 'Instant', hint: 'Snappiest replies with short wait' },
];

const FILLER_WORD_RE =
  /^(u+m+|u+h+|a+h+|a+a+|u+u+|h+m+|m+h+m*|m+m+|o+h+|o+|e+r+m*|e+r+|e+h+|h+u+h+|uh-?huh|mm-?hmm)$/i;

const FILLER_PHRASES = [
  'you know',
  'i mean',
  'let me think',
  'how do i say',
  'what is the word',
  'one second',
  'just a second',
  'wait a second',
  'let me see',
];

const TRAILING_CONNECTORS = new Set([
  'and', 'or', 'but', 'so', 'because', 'since', 'though', 'although',
  'if', 'when', 'while', 'where', 'which', 'who', 'whom', 'whose',
  'that', 'to', 'for', 'of', 'in', 'on', 'at', 'with', 'from', 'by',
  'as', 'like', 'just', 'well', 'maybe', 'actually', 'basically',
  'really', 'very', 'then', 'also', 'even', 'still', 'about',
  'the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their',
  'this', 'these', 'those', 'i', 'we', 'they', 'he', 'she', 'it',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
  'had', 'do', 'does', 'did', 'will', 'would', 'can', 'could',
  'should', 'must', 'might', 'may', 'want', 'need', 'think',
]);

const BARGE_IN_TRIGGER_RE = /^(wait|stop|hold on|sorry|actually|excuse me|no|hey|pause|listen|okay|ok|but|hang on)\b/i;

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z'-]/g, '');
}

function isOnlyFiller(text: string): boolean {
  const lowered = text.toLowerCase().replace(/[.,!?;:\u2014]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!lowered) return true;
  if (FILLER_PHRASES.some((p) => lowered === p)) return true;
  const words = lowered.split(/\s+/).map(normalizeToken).filter(Boolean);
  return words.length > 0 && words.every((w) => FILLER_WORD_RE.test(w) || w === 'well' || w === 'like' || w === 'so');
}

function endsWithHesitationOrIncomplete(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/(\.\.\.|[,;:\-\u2014])$/.test(trimmed)) return true;
  const lower = trimmed.toLowerCase();
  if (FILLER_PHRASES.some((p) => lower.endsWith(p))) return true;
  const parts = trimmed.split(/\s+/);
  const last = normalizeToken(parts[parts.length - 1] || '');
  return Boolean(last && (FILLER_WORD_RE.test(last) || TRAILING_CONNECTORS.has(last)));
}

function hasCompleteEndingPunct(text: string): boolean {
  const trimmed = text.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return wordCount >= 4 && /[.?!]$/.test(trimmed) && !endsWithHesitationOrIncomplete(trimmed.slice(0, -1));
}

function getAdaptiveWaitMs(text: string, pace: PaceMode, hasFinal = false): number {
  const table =
    pace === 'patient'
      ? { filler: 3400, incomplete: 2300, mid: 1450, complete: 950, finalMid: 1150 }
      : pace === 'natural'
        ? { filler: 2600, incomplete: 1650, mid: 820, complete: 550, finalMid: 650 }
        : { filler: 1800, incomplete: 1050, mid: 440, complete: 300, finalMid: 360 };

  if (isOnlyFiller(text)) return table.filler;
  if (endsWithHesitationOrIncomplete(text)) return table.incomplete;
  if (hasCompleteEndingPunct(text)) return table.complete;
  return hasFinal ? table.finalMid : table.mid;
}

function splitSpeechClauses(
  buffer: string,
  flushAll: boolean,
  allowEarlyComma = false,
): { ready: string[]; rest: string } {
  const ready: string[] = [];
  let work = buffer;
  let firstChunk = allowEarlyComma;

  while (work.length > 0) {
    const endMatch = work.match(/^([\s\S]*?[.!?।])(?:\s+|$)/);
    if (endMatch && endMatch[1].trim().length >= 6) {
      ready.push(endMatch[1].trim());
      work = work.slice(endMatch[0].length);
      firstChunk = false;
      continue;
    }
    if (firstChunk) {
      const pauseMatch = work.match(/^([\s\S]{14,}?[,;:\u2014])\s+/);
      if (pauseMatch && pauseMatch[1].trim().length >= 14) {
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

function stripHiddenTagsForSpeech(raw: string): string {
  const idx = raw.indexOf('[[');
  const head = idx >= 0 ? raw.slice(0, idx) : raw;
  return head.replace(/\s+\[$/, '').trimEnd();
}

function parseHiddenMetadata(raw: string): {
  spokenText: string;
  coachFeedback?: CoachFeedback;
  bandEstimate?: BandEstimate;
  vocabFeedback?: VocabQuizFeedback;
} {
  let coachFeedback: CoachFeedback | undefined;
  let bandEstimate: BandEstimate | undefined;
  let vocabFeedback: VocabQuizFeedback | undefined;

  const fixMatch = raw.match(/\[\[FIX\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]\]/i);
  if (fixMatch) {
    coachFeedback = {
      kind: 'fix',
      original: fixMatch[1].trim(),
      corrected: fixMatch[2].trim(),
      tip: fixMatch[3].trim(),
    };
  } else {
    const cleanMatch = raw.match(/\[\[CLEAN\|([^\]]+)\]\]/i);
    if (cleanMatch) {
      coachFeedback = {
        kind: 'clean',
        tip: cleanMatch[1].trim(),
      };
    }
  }

  const bandMatch = raw.match(/\[\[BAND\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]\]/i);
  if (bandMatch) {
    bandEstimate = {
      score: bandMatch[1].trim(),
      breakdown: bandMatch[2].trim(),
      tip: bandMatch[3].trim(),
    };
  }

  const vocabMatch = raw.match(/\[\[VOCAB\|([^|\]]+)\|([^|\]]+)\|([^|\]]+)\|([^\]]+)\]\]/i);
  if (vocabMatch) {
    const rawSt = vocabMatch[3].trim().toLowerCase();
    const rawTip = vocabMatch[4].trim();
    const st =
      rawSt === 'correct'
        ? 'correct'
        : rawSt === 'retry' || rawSt === 'incorrect' || rawSt === 'wrong'
          ? 'retry'
          : 'asked';
    const cleanTip = rawTip.includes('|') ? rawTip.split('|').pop()!.trim() : rawTip;
    vocabFeedback = {
      word: vocabMatch[1].trim(),
      bangla: vocabMatch[2].trim(),
      status: st,
      tip: cleanTip,
    };
  }

  const spokenText = raw
    .replace(/\[\[(?:FIX|CLEAN|BAND|VOCAB)[^\]]*\]\]/gi, '')
    .replace(/\[\[.*$/s, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { spokenText, coachFeedback, bandEstimate, vocabFeedback };
}

function isLikelyEcho(candidate: string, aiRecentText: string): boolean {
  const candNorm = candidate.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const aiNorm = aiRecentText.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!candNorm || !aiNorm) return false;

  if (aiNorm.includes(candNorm) && candNorm.split(' ').length >= 2) return true;

  const cWords = candNorm.split(' ').filter((w) => w.length >= 3);
  if (cWords.length === 0) return false;
  const aiWords = new Set(aiNorm.split(' ').filter((w) => w.length >= 3));
  if (aiWords.size === 0) return false;

  let hits = 0;
  for (const w of cWords) {
    if (aiWords.has(w)) hits++;
  }
  return hits / cWords.length >= 0.56;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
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
    <div ref={rootRef} className={`vdd-wrap ${open ? 'open' : ''}`}>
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
  const [paceMode, setPaceMode] = useState<PaceMode>('natural');
  const [callActive, setCallActive] = useState(false);
  const [phase, setPhase] = useState<CallPhase>('idle');
  const [muted, setMuted] = useState(false);
  const [autoInterrupt, setAutoInterrupt] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.0);

  // Mode-specific interactive state
  const [ieltsPart, setIeltsPart] = useState<1 | 2 | 3>(1);
  const [cueIdx, setCueIdx] = useState(0);
  const [cuePhase, setCuePhase] = useState<'idle' | 'prep' | 'talk'>('idle');
  const [cueSecLeft, setCueSecLeft] = useState(60);
  const [bandEstimate, setBandEstimate] = useState<BandEstimate | null>(null);
  const [coachFeedback, setCoachFeedback] = useState<CoachFeedback | null>(null);
  const [debateIdx, setDebateIdx] = useState(0);
  const [userStance, setUserStance] = useState<'for' | 'against'>('for');

  const [neuralVoices, setNeuralVoices] = useState<NeuralVoiceOption[]>([
    { id: 'us-female', label: 'Ava (US Natural Human)', available: true },
    { id: 'uk-female', label: 'Sonia (UK IELTS Examiner)', available: true },
    { id: 'us-male', label: 'Andrew (US Warm Male)', available: true },
    { id: 'uk-male', label: 'Ryan (UK British Male)', available: true },
    { id: 'bn-female', label: 'Nabanita (BD Bangla Natural)', available: true },
    { id: 'bn-male', label: 'Pradeep (BD Bangla Male)', available: true },
    BROWSER_VOICE_OPTION,
  ]);
  const [selectedVoiceId, setSelectedVoiceId] = useState('us-female');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [speechErrorNote, setSpeechErrorNote] = useState('');
  const [serverWarming, setServerWarming] = useState(true);
  const [vocabDecks, setVocabDecks] = useState<VocabDeckSummary[]>([]);
  const [vocabItems, setVocabItems] = useState<VocabItemRaw[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<number | 'ALL'>('ALL');
  const [vocabFrom, setVocabFrom] = useState<number>(1);
  const [vocabTo, setVocabTo] = useState<number>(25);
  const [vocabDirection, setVocabDirection] = useState<'mixed' | 'en_to_bn' | 'bn_to_en'>('en_to_bn');
  const vocabDirectionRef = useRef<'mixed' | 'en_to_bn' | 'bn_to_en'>('en_to_bn');
  const [micLangOverride, setMicLangOverride] = useState<'auto' | 'bn-BD' | 'en-US'>('auto');
  const micLangOverrideRef = useRef<'auto' | 'bn-BD' | 'en-US'>('auto');
  const [activeRecLang, setActiveRecLang] = useState<'bn-BD' | 'en-US'>('bn-BD');
  const activeRecLangRef = useRef<'bn-BD' | 'en-US'>('bn-BD');
  const [vocabCard, setVocabCard] = useState<VocabQuizFeedback | null>(null);
  const [vocabScore, setVocabScore] = useState<{ correct: number; total: number }>({ correct: 0, total: 0 });

  const [showTextBar, setShowTextBar] = useState(false);
  const [typedDraft, setTypedDraft] = useState('');

  const [turnCount, setTurnCount] = useState(0);
  const [liveUserText, setLiveUserText] = useState('');
  const [liveAiText, setLiveAiText] = useState('');
  const [statusHint, setStatusHint] = useState('Tap Start Live Voice to begin talking');
  const [hasDraftPending, setHasDraftPending] = useState(false);

  const callActiveRef = useRef(false);
  const phaseRef = useRef<CallPhase>('idle');
  const mutedRef = useRef(false);
  const autoInterruptRef = useRef(true);
  const paceModeRef = useRef<PaceMode>('natural');
  const speechRateRef = useRef(1.0);
  const selectedVoiceIdRef = useRef('us-female');
  const modeRef = useRef<VoiceMode>('ielts');
  const modeContextRef = useRef<{
    ieltsPart: 1 | 2 | 3;
    cueCard: string;
    debateMotion: string;
    userStance: 'for' | 'against';
    vocabDeckTitle?: string;
    vocabDirection?: 'mixed' | 'en_to_bn' | 'bn_to_en';
    vocabWords?: Array<{ word: string; bangla: string; synonyms?: string; pos?: string }>;
  }>({
    ieltsPart: 1,
    cueCard: IELTS_CUE_CARDS[0].prompt,
    debateMotion: DEBATE_MOTIONS[0],
    userStance: 'for',
  });
  const userNameRef = useRef('');
  const turnsRef = useRef<ChatTurn[]>([]);
  const speechBlockedRef = useRef(false);
  const speechErrCountRef = useRef(0);

  const recognitionRef = useRef<any>(null);
  const restartingRecRef = useRef(false);
  const resultCursorRef = useRef(0);
  const lastEvResultsLenRef = useRef(0);
  const mobileAccumulatedRef = useRef('');
  const draftTranscriptRef = useRef('');
  const lastCommittedUserRef = useRef<{ text: string; at: number } | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTranscriptAtRef = useRef(0);
  const lastVocalAtRef = useRef(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const vadCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const vadHotFramesRef = useRef(0);
  const ambientRmsRef = useRef(0.015);

  const playCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeBrowserResolveRef = useRef<(() => void) | null>(null);
  const audioQueueRef = useRef<QueuedAudioChunk[]>([]);
  const drainingQueueRef = useRef(false);
  const ttsAbortRef = useRef<AbortController | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);
  const ttsStartedAtRef = useRef(0);
  const lastTtsEndedAtRef = useRef(0);
  const activeUtteranceTextRef = useRef('');
  const spokenTextRef = useRef('');
  const liveAiTextRef = useRef('');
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
    if (auth?.id) {
      fetch(`${API_BASE}/api/practice/decks?kind=VOCABULARY&userId=${auth.id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const decks: VocabDeckSummary[] = Array.isArray(data?.decks) ? data.decks : [];
          const items: VocabItemRaw[] = Array.isArray(data?.items) ? data.items : [];
          setVocabDecks(decks);
          setVocabItems(items);
          const nonEmpty = decks.filter((d) => d.itemCount > 0);
          if (nonEmpty.length > 0) {
            const newest = nonEmpty[nonEmpty.length - 1];
            setSelectedDeckId(newest.id);
            setVocabFrom(1);
            setVocabTo(newest.itemCount);
          }
        })
        .catch(() => {});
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

  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { autoInterruptRef.current = autoInterrupt; }, [autoInterrupt]);
  useEffect(() => { paceModeRef.current = paceMode; }, [paceMode]);
  useEffect(() => {
    speechRateRef.current = speechRate;
    if (activeSourceRef.current) {
      activeSourceRef.current.playbackRate.value = speechRate;
    }
  }, [speechRate]);
  useEffect(() => { selectedVoiceIdRef.current = selectedVoiceId; }, [selectedVoiceId]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { vocabDirectionRef.current = vocabDirection; }, [vocabDirection]);
  useEffect(() => { micLangOverrideRef.current = micLangOverride; }, [micLangOverride]);
  useEffect(() => { liveAiTextRef.current = liveAiText; }, [liveAiText]);
  useEffect(() => {
    const byDeck =
      selectedDeckId === 'ALL'
        ? vocabItems
        : vocabItems.filter((it) => it.deckId === selectedDeckId);
    const lo = Math.max(1, Math.min(vocabFrom || 1, Math.max(1, byDeck.length)));
    const hi = Math.max(lo, Math.min(vocabTo || byDeck.length || 25, byDeck.length));
    const ranged = byDeck.slice(lo - 1, hi);
    const shuffled = [...ranged].sort(() => Math.random() - 0.5).slice(0, 25);
    const deckObj = vocabDecks.find((d) => d.id === selectedDeckId);
    modeContextRef.current = {
      ieltsPart,
      cueCard: IELTS_CUE_CARDS[cueIdx].prompt,
      debateMotion: DEBATE_MOTIONS[debateIdx],
      userStance,
      vocabDeckTitle: `${selectedDeckId === 'ALL' ? 'All Vocabulary Decks' : deckObj?.title || 'Vocabulary Deck'} (#${lo}–#${hi})`,
      vocabDirection,
      vocabWords: shuffled.map((w) => ({
        word: w.targetText,
        bangla: w.banglaMeaning,
        synonyms: w.synonyms || undefined,
        pos: w.exampleNote || undefined,
      })),
    };
  }, [ieltsPart, cueIdx, debateIdx, userStance, selectedDeckId, vocabFrom, vocabTo, vocabDirection, vocabItems, vocabDecks]);

  // IELTS Part 2 Cue Card countdown timer
  useEffect(() => {
    if (mode !== 'ielts' || ieltsPart !== 2 || cuePhase === 'idle') return;
    const id = window.setInterval(() => {
      setCueSecLeft((prev) => {
        if (prev <= 1) {
          if (cuePhase === 'prep') {
            setCuePhase('talk');
            toast.info('Prep time over — start speaking for 2 minutes!');
            return 120;
          }
          setCuePhase('idle');
          toast.success('2-minute Part 2 talk complete!');
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, ieltsPart, cuePhase, toast]);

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

  const resolveTargetRecLang = useCallback((): 'bn-BD' | 'en-US' => {
    if (micLangOverrideRef.current === 'bn-BD' || micLangOverrideRef.current === 'en-US') {
      return micLangOverrideRef.current;
    }
    if (selectedVoiceIdRef.current.startsWith('bn-')) return 'bn-BD';
    if (modeRef.current === 'vocab') {
      if (vocabDirectionRef.current === 'en_to_bn') return 'bn-BD';
      if (vocabDirectionRef.current === 'bn_to_en') return 'en-US';
      // Mixed mode: detect what language the AI's last question expects as an answer!
      const q = (liveAiTextRef.current || '').toLowerCase();
      if (/(which word|what word|english word|কোন শব্দ|ইংরেজি)/.test(q)) return 'en-US';
      if (/(what does|mean\??|meaning|মানে|অর্থ)/.test(q)) return 'bn-BD';
      return 'bn-BD';
    }
    return 'en-US';
  }, []);

  const scheduleDraftCommit = useCallback((delayOverride?: number, hasFinal = false) => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    const isVocabMode = modeRef.current === 'vocab';
    const targetWaitMs = isVocabMode
      ? hasFinal
        ? 380
        : 760
      : getAdaptiveWaitMs(draftTranscriptRef.current, paceModeRef.current, hasFinal);
    const nextDelay = delayOverride ?? targetWaitMs;
    silenceTimerRef.current = setTimeout(() => {
      if (!callActiveRef.current || mutedRef.current) return;
      const textToSend = draftTranscriptRef.current.trim();
      if (!textToSend) {
        setHasDraftPending(false);
        return;
      }

      const now = performance.now();
      const validVocalAt =
        lastVocalAtRef.current > lastTranscriptAtRef.current &&
        now - lastTranscriptAtRef.current < 1600
          ? lastVocalAtRef.current
          : 0;
      const lastActivity = Math.max(lastTranscriptAtRef.current, validVocalAt);
      const elapsed = now - lastActivity;

      if (elapsed < targetWaitMs - 70) {
        const remaining = Math.max(120, Math.round(targetWaitMs - elapsed));
        scheduleDraftCommit(remaining, hasFinal);
        return;
      }

      if (isOnlyFiller(textToSend)) {
        draftTranscriptRef.current = '';
        mobileAccumulatedRef.current = '';
        lastTranscriptAtRef.current = 0;
        setHasDraftPending(false);
        setLiveUserText('');
        setStatusHint('Listening — take your time, speak whenever ready');
        return;
      }

      if (textToSend.length >= 2) {
        commitSpokenTurnRef.current(textToSend);
      }
    }, nextDelay);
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
      rec.continuous = !isMobileDevice;
      rec.interimResults = true;
      const targetLang = resolveTargetRecLang();
      rec.lang = targetLang;
      activeRecLangRef.current = targetLang;
      setActiveRecLang(targetLang);
      rec.maxAlternatives = 3;

      rec.onresult = (ev: any) => {
        speechErrCountRef.current = 0;
        if (!callActiveRef.current || mutedRef.current) return;

        lastEvResultsLenRef.current = ev.results.length;
        const startIdx = isMobileDevice ? 0 : Math.min(resultCursorRef.current, ev.results.length);

        let sessionChunk = '';
        let lastResultFinal = false;
        for (let i = startIdx; i < ev.results.length; i++) {
          sessionChunk += ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) {
            sessionChunk += ' ';
            if (i === ev.results.length - 1) lastResultFinal = true;
          }
        }
        sessionChunk = sessionChunk.replace(/\s+/g, ' ').trim();
        const combined = isMobileDevice
          ? `${mobileAccumulatedRef.current} ${sessionChunk}`.replace(/\s+/g, ' ').trim()
          : sessionChunk;

        if (!combined) return;

        // Ignore speaker echo in Vocab Quiz / Bangla recognition while AI is speaking or thinking
        if (phaseRef.current === 'speaking' || phaseRef.current === 'thinking') {
          if (rec.lang === 'bn-BD' || modeRef.current === 'vocab') {
            resultCursorRef.current = ev.results.length;
            return;
          }
          if (!autoInterruptRef.current) {
            resultCursorRef.current = ev.results.length;
            return;
          }
          const aiContext = `${spokenTextRef.current} ${activeUtteranceTextRef.current} ${liveAiTextRef.current}`;
          if (isLikelyEcho(sessionChunk, aiContext) || isOnlyFiller(sessionChunk)) {
            return;
          }

          const words = sessionChunk.split(/\s+/).filter(Boolean);
          const msSinceTts = performance.now() - ttsStartedAtRef.current;
          const isExplicitInterrupt = BARGE_IN_TRIGGER_RE.test(sessionChunk);

          // If AI is STILL thinking and hasn't spoken a word yet, seamlessly extend the user's sentence!
          if (
            phaseRef.current === 'thinking' &&
            !spokenTextRef.current &&
            !activeUtteranceTextRef.current &&
            lastCommittedUserRef.current &&
            performance.now() - lastCommittedUserRef.current.at < 8000
          ) {
            const merged = `${lastCommittedUserRef.current.text} ${sessionChunk}`.replace(/\s+/g, ' ').trim();
            lastCommittedUserRef.current = null;
            // Remove the premature user+assistant turns so we re-send the full combined thought
            if (turnsRef.current.length >= 2) {
              turnsRef.current = turnsRef.current.slice(0, -2);
              setTurnCount(turnsRef.current.length);
            }
            triggerBargeInRef.current(true);
            lastTranscriptAtRef.current = performance.now();
            draftTranscriptRef.current = merged;
            setHasDraftPending(true);
            setLiveUserText(merged);
            setStatusHint('Got it — keep going, I am listening...');
            scheduleDraftCommit(undefined, lastResultFinal);
            return;
          }

          // While AI is speaking: cut in swiftly on explicit barge-in words or 2+ real words
          if (phaseRef.current === 'speaking') {
            if (msSinceTts < 220 && !isExplicitInterrupt) return;
            if (words.length < 2 && !isExplicitInterrupt) return;
          }

          triggerBargeInRef.current(true);
          lastTranscriptAtRef.current = performance.now();
          draftTranscriptRef.current = sessionChunk;
          setHasDraftPending(true);
          setLiveUserText(sessionChunk);
          setStatusHint('Interrupted — go ahead, listening to you...');
          scheduleDraftCommit(undefined, lastResultFinal);
          return;
        }

        // Ignore lingering speaker echo tail right after TTS finishes (shorter window in Vocab Quiz so fast replies never drop!)
        const echoTailMs = modeRef.current === 'vocab' ? 160 : 480;
        if (performance.now() - lastTtsEndedAtRef.current < echoTailMs) {
          resultCursorRef.current = ev.results.length;
          return;
        }

        lastTranscriptAtRef.current = performance.now();
        draftTranscriptRef.current = combined;
        setHasDraftPending(!isOnlyFiller(combined) && combined.length >= 2);
        setLiveUserText(combined);

        if (isOnlyFiller(combined)) {
          setStatusHint('Take your time...');
        } else if (endsWithHesitationOrIncomplete(combined)) {
          setStatusHint('Listening — keep going...');
        } else {
          setStatusHint(
            paceModeRef.current === 'patient'
              ? 'Listening patiently...'
              : 'Listening...',
          );
        }

        scheduleDraftCommit(undefined, lastResultFinal);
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
        resultCursorRef.current = 0;
        lastEvResultsLenRef.current = 0;

        // On mobile (continuous=false), preserve draft across automatic restarts so "uh/um" pauses never cut off the learner!
        if (isMobileDevice && callActiveRef.current && !mutedRef.current && phaseRef.current === 'listening') {
          if (draftTranscriptRef.current.trim()) {
            mobileAccumulatedRef.current = draftTranscriptRef.current.trim();
            scheduleDraftCommit(undefined, true);
          }
        }

        if (
          callActiveRef.current &&
          !mutedRef.current &&
          !speechBlockedRef.current &&
          (phaseRef.current === 'listening' || autoInterruptRef.current)
        ) {
          setTimeout(() => {
            startRecognitionLoop();
          }, isMobileDevice ? 180 : 120);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
    } finally {
      restartingRecRef.current = false;
    }
  }, [resolveTargetRecLang, scheduleDraftCommit, toast]);

  const stopRecognition = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    lastTranscriptAtRef.current = 0;
    lastVocalAtRef.current = 0;
    resultCursorRef.current = 0;
    lastEvResultsLenRef.current = 0;
    mobileAccumulatedRef.current = '';
    setHasDraftPending(false);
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
        setStatusHint(autoInterruptRef.current ? 'Speaking — just talk anytime to interrupt' : 'Speaking — tap orb to interrupt');

        // Guarantee mic stays live while speaking for Gemini-Live barge-in
        if (autoInterruptRef.current && !mutedRef.current && !recognitionRef.current && !speechBlockedRef.current) {
          startRecognitionLoop();
        }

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
      lastTtsEndedAtRef.current = performance.now();
      if (streamDoneRef.current && callActiveRef.current && audioQueueRef.current.length === 0) {
        setPhaseSync(mutedRef.current ? 'muted' : 'listening');
        setStatusHint(
          speechBlockedRef.current
            ? 'Type your reply below — AI will answer in voice'
            : mutedRef.current
              ? 'Microphone muted'
              : 'Listening — speak anytime',
        );
        if (!mutedRef.current && !recognitionRef.current && !speechBlockedRef.current) {
          startRecognitionLoop();
        }
      }
    }
  }, [ensurePlaybackCtx, playBuffer, setPhaseSync, speakWithBrowserTts, startRecognitionLoop]);

  const enqueueClause = useCallback(
    (clause: string) => {
      const clean = stripHiddenTagsForSpeech(clause).trim();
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
        const timeout = window.setTimeout(() => reqCtl.abort(), 12000);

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

  const triggerBargeIn = useCallback(
    (preserveDraft = false) => {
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
      liveAiTextRef.current = '';
      vadHotFramesRef.current = 0;

      if (!preserveDraft) {
        draftTranscriptRef.current = '';
        mobileAccumulatedRef.current = '';
        setHasDraftPending(false);
        setLiveUserText('');
      }

      if (callActiveRef.current) {
        setPhaseSync(mutedRef.current ? 'muted' : 'listening');
        setStatusHint(
          speechBlockedRef.current
            ? 'Interrupted — type your reply below'
            : 'Interrupted — go ahead, listening to you...',
        );
        if (!mutedRef.current && !recognitionRef.current && !speechBlockedRef.current) {
          startRecognitionLoop();
        }
      }
    },
    [setPhaseSync, startRecognitionLoop, stopSpeechOutput],
  );

  const sendUserMessage = useCallback(
    async (text: string, opts?: { wantsFeedback?: boolean }) => {
      const userClean = text.trim();
      if (!userClean) return;

      if (!callActiveRef.current) {
        callActiveRef.current = true;
        setCallActive(true);
        await ensurePlaybackCtx();
      }

      if (phaseRef.current === 'speaking' || phaseRef.current === 'thinking') {
        triggerBargeIn(false);
      }

      const historySnapshot = turnsRef.current.slice(-10).map((t) => ({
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

      lastCommittedUserRef.current = { text: userClean, at: performance.now() };
      setLiveUserText('');
      setHasDraftPending(false);
      setLiveAiText('');
      liveAiTextRef.current = '';
      spokenTextRef.current = '';
      streamDoneRef.current = false;
      setPhaseSync('thinking');
      setStatusHint(serverWarming ? 'Connecting to voice engine...' : 'Thinking...');

      const ctl = new AbortController();
      streamAbortRef.current = ctl;

      let clauseBuffer = '';
      let rawReply = '';
      let prevSpokenLen = 0;
      let firstClauseQueued = false;

      try {
        const res = await fetch(`${API_BASE}/api/voice/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctl.signal,
          body: JSON.stringify({
            mode: modeRef.current,
            modeContext: {
              ...modeContextRef.current,
              wantsFeedback: Boolean(opts?.wantsFeedback),
              language: selectedVoiceIdRef.current.startsWith('bn-') ? 'bn' : 'en',
            },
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
                rawReply += payload.text;

                const cleanSpokenSoFar = stripHiddenTagsForSpeech(rawReply);
                if (cleanSpokenSoFar.length > prevSpokenLen) {
                  const newSlice = cleanSpokenSoFar.slice(prevSpokenLen);
                  prevSpokenLen = cleanSpokenSoFar.length;
                  if (!firstClauseQueued && callActiveRef.current) {
                    setStatusHint('Preparing voice...');
                  }
                  clauseBuffer += newSlice;
                  aiTurn.text = cleanSpokenSoFar;
                  setLiveAiText(cleanSpokenSoFar);
                  liveAiTextRef.current = cleanSpokenSoFar;

                  const { ready, rest } = splitSpeechClauses(clauseBuffer, false, !firstClauseQueued);
                  clauseBuffer = rest;
                  for (const cl of ready) {
                    firstClauseQueued = true;
                    enqueueClause(cl);
                  }
                }
              } else if (evName === 'error') {
                throw new Error(payload.message || 'Voice AI failed');
              }
            } catch (parseErr: any) {
              if (evName === 'error') throw parseErr;
            }
          }
        }

        const parsedMeta = parseHiddenMetadata(rawReply);
        aiTurn.text = parsedMeta.spokenText;
        setLiveAiText(parsedMeta.spokenText);
        liveAiTextRef.current = parsedMeta.spokenText;

        if (parsedMeta.coachFeedback) {
          setCoachFeedback(parsedMeta.coachFeedback);
        }
        if (parsedMeta.bandEstimate) {
          setBandEstimate(parsedMeta.bandEstimate);
        }
        if (parsedMeta.vocabFeedback) {
          setVocabCard(parsedMeta.vocabFeedback);
          if (parsedMeta.vocabFeedback.status === 'correct') {
            setVocabScore((prev) => ({ correct: prev.correct + 1, total: prev.total + 1 }));
          } else if (parsedMeta.vocabFeedback.status === 'retry') {
            setVocabScore((prev) => ({ correct: prev.correct, total: prev.total + 1 }));
          }
        }

        streamDoneRef.current = true;
        const { ready } = splitSpeechClauses(clauseBuffer, true);
        for (const cl of ready) {
          enqueueClause(cl);
        }

        if (!parsedMeta.spokenText.trim()) {
          turnsRef.current = turnsRef.current.filter((t) => t.id !== aiTurn.id);
          setTurnCount(turnsRef.current.length);
          if (callActiveRef.current) {
            setPhaseSync(mutedRef.current ? 'muted' : 'listening');
            setStatusHint('Listening — speak anytime');
          }
        } else if (!drainingQueueRef.current && audioQueueRef.current.length === 0 && callActiveRef.current) {
          setPhaseSync(mutedRef.current ? 'muted' : 'listening');
          setStatusHint(speechBlockedRef.current ? 'Type your reply below' : 'Listening — speak anytime');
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

  // Automatically restart SpeechRecognition with the right language (bn-BD vs en-US)
  // whenever the user changes Vocab Quiz direction, Mic toggle, voice, or AI question changes!
  useEffect(() => {
    if (!callActive || muted || speechBlockedRef.current) return;
    if (phase !== 'listening') return;
    const desired = resolveTargetRecLang();
    if (activeRecLangRef.current === desired && recognitionRef.current) return;
    stopRecognition();
    const timer = window.setTimeout(() => {
      if (callActiveRef.current && !mutedRef.current && phaseRef.current === 'listening') {
        startRecognitionLoop();
      }
    }, 90);
    return () => window.clearTimeout(timer);
  }, [callActive, muted, phase, vocabDirection, micLangOverride, selectedVoiceId, mode, liveAiText, resolveTargetRecLang, startRecognitionLoop, stopRecognition]);

  const commitSpokenTurn = useCallback(
    (text: string) => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      draftTranscriptRef.current = '';
      mobileAccumulatedRef.current = '';
      setHasDraftPending(false);

      const isMobileDevice =
        typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

      if (isMobileDevice) {
        stopRecognition();
      } else {
        // Keep desktop SpeechRecognition hot for instant Gemini-Live barge-in!
        resultCursorRef.current = lastEvResultsLenRef.current;
        lastTranscriptAtRef.current = 0;
        lastVocalAtRef.current = 0;
      }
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
    liveAiTextRef.current = '';
    setHasDraftPending(false);
    draftTranscriptRef.current = '';
    mobileAccumulatedRef.current = '';
    lastCommittedUserRef.current = null;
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

      // Track quiet room ambient floor slowly
      if (rms < ambientRmsRef.current * 1.8) {
        ambientRmsRef.current = ambientRmsRef.current * 0.96 + rms * 0.04;
      }

      if (!mutedRef.current && phaseRef.current === 'listening' && rms > Math.max(0.048, ambientRmsRef.current * 2.6)) {
        lastVocalAtRef.current = performance.now();
      }

      // Snappy Gemini-Live RMS backup barge-in (only when clearly above ambient noise floor)
      if (
        autoInterruptRef.current &&
        !mutedRef.current &&
        phaseRef.current === 'speaking' &&
        performance.now() - ttsStartedAtRef.current > 280
      ) {
        if (rms > Math.max(0.088, ambientRmsRef.current * 3.4)) {
          vadHotFramesRef.current += 1;
          if (vadHotFramesRef.current >= 7) {
            vadHotFramesRef.current = 0;
            triggerBargeInRef.current(true);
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

  const speakOpener = useCallback(
    (openerText: string) => {
      turnsRef.current = [{ id: `a-open-${Date.now()}`, role: 'assistant', text: openerText }];
      setTurnCount(1);
      setLiveAiText(openerText);
      liveAiTextRef.current = openerText;
      spokenTextRef.current = '';
      streamDoneRef.current = true;
      enqueueClause(openerText);
    },
    [enqueueClause],
  );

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
      if (!isMobileDevice || !speechSupported) {
        await startMicVadMonitor().catch(() => {});
      }

      const modeInfo = MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0];
      if (turnsRef.current.length === 0) {
        if (mode === 'vocab') {
          const prompt = selectedVoiceIdRef.current.startsWith('bn-')
            ? 'আমার সিলেক্ট করা ভোকাবুলারি ডেক থেকে প্রথম শব্দটি ধরে কুইজ শুরু করো।'
            : 'Start quizzing me on my selected vocabulary deck now. Ask the first word!';
          sendUserMessage(prompt);
        } else {
          speakOpener(modeInfo.opener);
        }
      } else {
        setPhaseSync('listening');
        setStatusHint(speechBlockedRef.current ? 'Type your reply below' : 'Listening — speak anytime');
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
        setStatusHint('Listening — speak anytime');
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
      triggerBargeIn(false);
      return;
    }
    if (draftTranscriptRef.current.trim() && !isOnlyFiller(draftTranscriptRef.current)) {
      commitSpokenTurn(draftTranscriptRef.current.trim());
    } else {
      toggleMute();
    }
  }

  function handleModeSwitch(nextMode: VoiceMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    modeRef.current = nextMode;
    turnsRef.current = [];
    setTurnCount(0);
    setCoachFeedback(null);
    setBandEstimate(null);
    setVocabCard(null);
    setVocabScore({ correct: 0, total: 0 });
    setCuePhase('idle');
    setCueSecLeft(60);
    interruptedPrefixRef.current = '';
    lastCommittedUserRef.current = null;

    if (callActiveRef.current) {
      triggerBargeIn(false);
      if (nextMode === 'vocab') {
        const prompt = selectedVoiceIdRef.current.startsWith('bn-')
          ? 'আমার সিলেক্ট করা ভোকাবুলারি ডেক থেকে প্রথম শব্দটি ধরে কুইজ শুরু করো।'
          : 'Start quizzing me on my selected vocabulary deck now. Ask the first word!';
        sendUserMessage(prompt);
        toast.info('Switched to Vocab Quiz');
      } else {
        const info = MODE_OPTIONS.find((m) => m.id === nextMode)!;
        speakOpener(info.opener);
        toast.info(`Switched to ${info.label}`);
      }
    }
  }

  function handleResetSession() {
    if (callActiveRef.current) {
      triggerBargeIn(false);
    }
    turnsRef.current = [];
    setTurnCount(0);
    setCoachFeedback(null);
    setBandEstimate(null);
    setVocabCard(null);
    setVocabScore({ correct: 0, total: 0 });
    setCuePhase('idle');
    setCueSecLeft(60);
    setLiveAiText('');
    liveAiTextRef.current = '';
    setLiveUserText('');
    interruptedPrefixRef.current = '';
    lastCommittedUserRef.current = null;
    if (callActiveRef.current) {
      const info = MODE_OPTIONS.find((m) => m.id === mode)!;
      speakOpener(info.opener);
    } else {
      toast.info('Fresh voice session ready');
    }
  }

  function handleIeltsPart(part: 1 | 2 | 3) {
    setIeltsPart(part);
    modeContextRef.current.ieltsPart = part;
    setCuePhase('idle');
    setCueSecLeft(60);
    if (callActiveRef.current) {
      if (part === 2) {
        const card = IELTS_CUE_CARDS[cueIdx];
        speakOpener(`Let's move to Part 2. Here is your cue card: ${card.topic}. Tap Start 1-Min Prep or speak whenever you are ready.`);
      } else if (part === 3) {
        sendUserMessage("Let's move to IELTS Speaking Part 3 now. Ask me an analytical question.");
      } else {
        sendUserMessage("Let's practice IELTS Speaking Part 1 with a fresh personal question.");
      }
    }
  }

  function handleGetBandScore() {
    if (turnsRef.current.filter((t) => t.role === 'user').length === 0) {
      toast.info('Answer at least 1 question first to get a Band estimate.');
      return;
    }
    sendUserMessage('Please give me my current IELTS Speaking Band estimate and one tip based on my answers.', {
      wantsFeedback: true,
    });
  }

  function handleNewDebateMotion(nextIdx?: number) {
    const idx = nextIdx ?? (debateIdx + 1) % DEBATE_MOTIONS.length;
    setDebateIdx(idx);
    modeContextRef.current.debateMotion = DEBATE_MOTIONS[idx];
    if (callActiveRef.current) {
      const opp = userStance === 'for' ? 'AGAINST' : 'FOR';
      speakOpener(`New debate motion: ${DEBATE_MOTIONS[idx]} I'll argue ${opp}. Hit me with your first point!`);
    }
  }

  function handleSendTyped(e: React.FormEvent) {
    e.preventDefault();
    const clean = typedDraft.trim();
    if (!clean) return;
    setTypedDraft('');
    sendUserMessage(clean);
  }

  const activeModeInfo = useMemo(
    () => MODE_OPTIONS.find((m) => m.id === mode) || MODE_OPTIONS[0],
    [mode],
  );
  const currentCueCard = IELTS_CUE_CARDS[cueIdx];
  const currentMotion = DEBATE_MOTIONS[debateIdx];

  return (
    <main className="voice-shell">
      {/* Mode & Controls Header */}
      <div className="voice-topbar">
        <div className="seg scroll-strip" style={{ maxWidth: '100%' }}>
          {MODE_OPTIONS.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={active ? 'on' : ''}
                style={{
                  whiteSpace: 'nowrap',
                  flex: 'none',
                  position: 'relative',
                  background: 'transparent',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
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
                <span
                  aria-hidden="true"
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: m.accent,
                    opacity: active ? 1 : 0.45,
                  }}
                />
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
            title="Speak anytime while AI is talking to interrupt immediately (like Gemini Live)"
          >
            <Zap size={13} />
            <span>Barge-in: {autoInterrupt ? 'On' : 'Tap'}</span>
          </button>

          <PrettyVoiceSelect
            ariaLabel="Listening patience"
            icon={<Clock size={14} />}
            value={paceMode}
            onChange={(val) => setPaceMode(val as PaceMode)}
            options={PACE_OPTIONS}
          />
        </div>
      </div>

      {/* Mode-Themed Live Call Stage */}
      <section className="voice-stage" data-voice-mode={mode} aria-label="Live Voice Practice Stage">
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={`badge ${callActive ? (phase === 'speaking' ? '' : phase === 'listening' ? 'ok' : 'warn') : 'neutral'}`}>
                {callActive ? (phase === 'speaking' ? 'Speaking' : phase === 'thinking' ? 'Thinking' : phase === 'muted' ? 'Muted' : 'Live Mic') : 'Ready'}
              </span>
              <strong style={{ fontSize: 15 }}>{activeModeInfo.label}</strong>
              <span
                className="voice-mode-tag"
                style={{
                  background: 'var(--mode-soft)',
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                <span className="voice-mode-dot" />
                {activeModeInfo.badge}
              </span>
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
                { value: 0.92, label: '0.92x (Slow)', hint: 'Easy to follow' },
                { value: 1.0, label: '1.0x (Natural)', hint: 'Real human pace' },
                { value: 1.12, label: '1.12x (Fast)', hint: 'Brisk reply' },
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

        {/* DISTINCT MODE-SPECIFIC INTERACTIVE PANEL */}
        <AnimatePresence mode="wait">
          {mode === 'ielts' && (
            <motion.div
              key="panel-ielts"
              className="voice-mode-panel"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_APPLE }}
            >
              <div className="voice-mode-row">
                <div className="voice-chip-row">
                  {([1, 2, 3] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      className={`voice-chip ${ieltsPart === pt ? 'on' : ''}`}
                      onClick={() => handleIeltsPart(pt)}
                    >
                      Part {pt} {pt === 1 ? '· Intro' : pt === 2 ? '· Cue Card' : '· Discussion'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="voice-chip"
                  onClick={handleGetBandScore}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}
                >
                  <Award size={13} />
                  <span>Get Band Score</span>
                </button>
              </div>

              {ieltsPart === 2 && (
                <div
                  style={{
                    borderTop: '1px solid var(--mode-border)',
                    paddingTop: 8,
                    display: 'grid',
                    gap: 6,
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{currentCueCard.topic}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {cuePhase === 'idle' ? (
                        <button
                          type="button"
                          className="voice-chip on"
                          onClick={() => {
                            setCueSecLeft(60);
                            setCuePhase('prep');
                          }}
                        >
                          Start 1-Min Prep
                        </button>
                      ) : (
                        <span className="badge ok tnum">
                          <Clock size={12} />
                          {cuePhase === 'prep' ? 'Prep' : 'Speak'} · {formatTimer(cueSecLeft)}
                        </span>
                      )}
                      <button
                        type="button"
                        className="voice-chip"
                        onClick={() => {
                          setCueIdx((i) => (i + 1) % IELTS_CUE_CARDS.length);
                          setCuePhase('idle');
                          setCueSecLeft(60);
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <RefreshCw size={11} />
                        Next Card
                      </button>
                    </div>
                  </div>
                  <div style={{ color: 'var(--fg-2)', lineHeight: 1.4 }}>{currentCueCard.prompt}</div>
                </div>
              )}
            </motion.div>
          )}

          {mode === 'coach' && (
            <motion.div
              key="panel-coach"
              className="voice-mode-panel"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_APPLE }}
            >
              <div className="voice-mode-row">
                <span className="voice-mode-tag">
                  <Sparkles size={13} />
                  Live Grammar &amp; Band 8 Upgrade
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>Automatic after every sentence you say</span>
              </div>
              {coachFeedback ? (
                coachFeedback.kind === 'fix' ? (
                  <div style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                    <div>
                      <span style={{ color: 'var(--mut)', fontWeight: 500 }}>You said: </span>
                      <span className="voice-fix-old">{coachFeedback.original}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <div>
                        <span style={{ color: 'var(--mut)', fontWeight: 500 }}>Band 8: </span>
                        <span className="voice-fix-new">{coachFeedback.corrected}</span>
                      </div>
                      {coachFeedback.corrected && (
                        <button
                          type="button"
                          className="voice-chip"
                          onClick={() => enqueueClause(coachFeedback.corrected!)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Volume2 size={12} />
                          Hear
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--mut)' }}>Tip: {coachFeedback.tip}</div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#15803d', fontSize: 13, fontWeight: 600 }}>
                    <CheckCircle2 size={15} />
                    <span>{coachFeedback.tip}</span>
                  </div>
                )
              ) : (
                <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                  Speak naturally — your mistake fix and a Band 8 upgraded sentence will appear right here automatically.
                </div>
              )}
            </motion.div>
          )}

          {mode === 'debate' && (
            <motion.div
              key="panel-debate"
              className="voice-mode-panel"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_APPLE }}
            >
              <div className="voice-mode-row">
                <span className="voice-mode-tag">
                  <Flame size={13} />
                  Debate Motion · You: {userStance.toUpperCase()} · AI: {userStance === 'for' ? 'AGAINST' : 'FOR'}
                </span>
                <button
                  type="button"
                  className="voice-chip"
                  onClick={() => handleNewDebateMotion()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <RefreshCw size={11} />
                  New Motion
                </button>
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--fg)' }}>&ldquo;{currentMotion}&rdquo;</div>
              <div className="voice-chip-row">
                <button
                  type="button"
                  className={`voice-chip ${userStance === 'for' ? 'on' : ''}`}
                  onClick={() => setUserStance('for')}
                >
                  I Agree (For)
                </button>
                <button
                  type="button"
                  className={`voice-chip ${userStance === 'against' ? 'on' : ''}`}
                  onClick={() => setUserStance('against')}
                >
                  I Disagree (Against)
                </button>
              </div>
            </motion.div>
          )}

          {mode === 'vocab' && (
            <motion.div
              key="panel-vocab"
              className="voice-mode-panel"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_APPLE }}
            >
              <div className="voice-mode-row">
                <span className="voice-mode-tag">
                  <BookOpenCheck size={13} />
                  Live Vocab Quiz (পড়া ধরা) · Score: {vocabScore.correct}/{vocabScore.total}
                </span>
                <button
                  type="button"
                  className="voice-chip on"
                  onClick={() => {
                    const prompt = selectedVoiceIdRef.current.startsWith('bn-')
                      ? 'আমাকে এই ভোকাবুলারি ডেক থেকে নতুন একটি শব্দ ধরো।'
                      : 'Ask me the next vocabulary word from my deck!';
                    if (!callActiveRef.current) {
                      toast.info('Tap Start Live Voice below to begin!');
                    } else {
                      sendUserMessage(prompt);
                    }
                  }}
                >
                  Ask Next Word
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  className="inp"
                  value={String(selectedDeckId)}
                  onChange={(e) => {
                    const v = e.target.value;
                    const nextId = v === 'ALL' ? 'ALL' : Number(v);
                    setSelectedDeckId(nextId);
                    const totalInDeck =
                      nextId === 'ALL'
                        ? vocabItems.length
                        : vocabItems.filter((it) => it.deckId === nextId).length;
                    setVocabFrom(1);
                    setVocabTo(Math.max(1, totalInDeck));
                  }}
                  style={{ height: 32, fontSize: 12.5, width: 'auto', minWidth: 190, borderRadius: 999, padding: '0 12px' }}
                >
                  <option value="ALL">All Vocabulary Decks ({vocabItems.length})</option>
                  {vocabDecks.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.title} ({d.itemCount})
                    </option>
                  ))}
                </select>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--mut)' }}>
                  <span>From #</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, selectedDeckId === 'ALL' ? vocabItems.length : vocabItems.filter((it) => it.deckId === selectedDeckId).length)}
                    className="inp mono"
                    value={vocabFrom}
                    onChange={(e) => setVocabFrom(Math.max(1, Number(e.target.value) || 1))}
                    style={{ width: 56, height: 30, fontSize: 12, textAlign: 'center', borderRadius: 999, padding: '0 6px' }}
                  />
                  <span>To #</span>
                  <input
                    type="number"
                    min={vocabFrom}
                    max={Math.max(1, selectedDeckId === 'ALL' ? vocabItems.length : vocabItems.filter((it) => it.deckId === selectedDeckId).length)}
                    className="inp mono"
                    value={vocabTo}
                    onChange={(e) => setVocabTo(Math.max(vocabFrom, Number(e.target.value) || vocabFrom))}
                    style={{ width: 56, height: 30, fontSize: 12, textAlign: 'center', borderRadius: 999, padding: '0 6px' }}
                  />
                </div>

                <div className="voice-chip-row">
                  {(
                    [
                      { id: 'mixed', label: 'Mixed' },
                      { id: 'en_to_bn', label: 'Word → Meaning' },
                      { id: 'bn_to_en', label: 'Bangla → Word' },
                    ] as const
                  ).map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      className={`voice-chip ${vocabDirection === dir.id ? 'on' : ''}`}
                      onClick={() => setVocabDirection(dir.id)}
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>

                <div className="voice-chip-row" style={{ marginLeft: 'auto' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--mut)', marginRight: 2 }}>Mic:</span>
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'bn-BD', label: 'বাংলা' },
                      { id: 'en-US', label: 'EN' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`voice-chip ${micLangOverride === m.id ? 'on' : ''}`}
                      onClick={() => setMicLangOverride(m.id)}
                      title={`Speech recognition language: ${m.label}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center 3D Fibonacci Particle Dot Sphere */}
        <div style={{ display: 'grid', justifyItems: 'center', gap: 10, margin: '2px 0' }}>
          <VoiceParticleSphere
            mode={mode}
            phase={phase}
            analyserRef={analyserRef}
            mutedRef={mutedRef}
            onActivate={handleOrbClick}
            ariaLabel={callActive ? (phase === 'speaking' ? 'Tap to interrupt AI' : 'Tap to send or mute') : 'Start live voice'}
          />

          <div style={{ textAlign: 'center', maxWidth: 540, minHeight: 46, display: 'grid', gap: 4 }}>
            <motion.div
              key={statusHint}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_APPLE }}
              style={{ fontSize: 13.5, fontWeight: 600, color: phase === 'speaking' ? 'var(--mode-accent)' : 'var(--fg-2)' }}
            >
              {statusHint}
              {callActive && !muted && phase === 'listening' && (
                <span
                  style={{
                    marginLeft: 8,
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: activeRecLang === 'bn-BD' ? 'rgba(226, 83, 3, 0.16)' : 'rgba(59, 130, 246, 0.16)',
                    color: activeRecLang === 'bn-BD' ? '#fb923c' : '#60a5fa',
                  }}
                >
                  {activeRecLang === 'bn-BD' ? 'বাংলা Mic' : 'EN Mic'}
                </span>
              )}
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

          {mode === 'ielts' && bandEstimate && (
            <div className="voice-card-inline">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className="voice-mode-tag">
                  <Award size={13} />
                  Estimated Band {bandEstimate.score}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--mut)' }}>{bandEstimate.breakdown}</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--fg-2)' }}>Tip: {bandEstimate.tip}</div>
            </div>
          )}
        </div>

        {/* Bottom Call Dock */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', width: '100%' }}>
          {!callActive ? (
            <motion.button
              type="button"
              className="btn btn-primary btn-pill"
              style={{ padding: '12px 26px', fontSize: 15, background: 'var(--mode-accent)', borderColor: 'var(--mode-accent)' }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={startCall}
            >
              <Phone size={17} />
              <span>Start {activeModeInfo.label}</span>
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

              {phase === 'listening' && hasDraftPending && (
                <button
                  type="button"
                  className="btn btn-primary btn-pill"
                  style={{ background: '#15803d', borderColor: '#15803d' }}
                  onClick={() => {
                    if (draftTranscriptRef.current.trim()) {
                      commitSpokenTurn(draftTranscriptRef.current.trim());
                    }
                  }}
                >
                  <Send size={15} />
                  <span>Done Speaking</span>
                </button>
              )}

              {(phase === 'speaking' || phase === 'thinking') && (
                <button
                  type="button"
                  className="btn btn-soft btn-pill"
                  onClick={() => triggerBargeIn(false)}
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
              placeholder={
                selectedVoiceId.startsWith('bn-')
                  ? 'বাংলায় বা ইংরেজিতে লিখুন (AI বাংলা ভয়েসে উত্তর দেবে)...'
                  : 'Type your English response here (AI replies in voice)...'
              }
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
