'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookA,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { API_BASE, apiFetch, getAuthUser } from '@/lib/api';
import { useConfirm, useToast } from '@/components/UiFeedback';
import { PracticePieChart, PracticeSeriesPoint } from '@/components/PracticeGrowthChart';
import FileDropInput from '@/components/FileDropInput';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';

export type PracticeKind = 'VOCABULARY' | 'PARAPHRASE';

interface PracticeDeckSummary {
  id: number;
  title: string;
  description?: string | null;
  origin: 'ADMIN' | 'CUSTOM';
  kind: PracticeKind;
  itemCount: number;
  completedCount: number;
}

interface PracticeItemRow {
  id: number;
  deckId: number;
  deckTitle: string;
  deckOrigin: 'ADMIN' | 'CUSTOM';
  serialNumber: number;
  deckSerialNumber: number;
  promptText: string;
  targetText: string;
  banglaMeaning: string;
  synonyms?: string | null;
  antonyms?: string | null;
  exampleNote?: string | null;
  completed: boolean;
  typedWord: string;
  writtenSentence: string;
  clearedDate?: string | null;
}

const SAMPLE_VOCAB_MD = `# My IELTS Daily Vocabulary
## 1. Ameliorate
- Bangla: উন্নত করা / অবস্থার উন্নতি ঘটানো
- Synonyms: improve, enhance, better, upgrade
- Antonyms: worsen, deteriorate, aggravate
- Example: Affordable healthcare can ameliorate living standards.

## 2. Pragmatic
- Bangla: বাস্তববাদী / প্রায়োগিক
- Synonyms: practical, realistic, sensible
- Antonyms: idealistic, impractical
- Example: Cities need pragmatic transit solutions.
`;

const SAMPLE_PARA_MD = `# My Paraphrase Practice Deck
## 1. People often use smartphones for many hours every day.
- Paraphrase: Individuals frequently spend extensive daily hours on mobile devices.
- Bangla: মানুষ প্রতিদিন অনেক ঘণ্টা ধরে স্মার্টফোন ব্যবহার করে।
- Synonyms: frequently, extensive daily hours, mobile devices
- Antonyms: minimal screen time, unplug
- Example: Useful for Technology & Lifestyle essays.

## 2. Fast food can cause serious health issues.
- Paraphrase: Processed convenience meals may trigger severe medical complications.
- Bangla: ফাস্ট ফুড গুরুতর স্বাস্থ্য সমস্যা সৃষ্টি করতে পারে।
- Synonyms: processed convenience meals, trigger, severe complications
- Antonyms: nutritious home-cooked food
`;

function normalizeComparable(val: string) {
  return String(val || '')
    .toLowerCase()
    .replace(/[.,!?;:'"“”‘’()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sentenceUsesWordOrSynonym(sentence: string, targetText: string, synonyms?: string | null) {
  const normalizedSent = normalizeComparable(sentence);
  if (!normalizedSent) return false;

  const candidates = [
    targetText,
    ...String(synonyms || '')
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  ];

  return candidates.some((raw) => {
    const clean = normalizeComparable(raw);
    if (!clean) return false;
    if (normalizedSent.includes(clean)) return true;
    const words = clean.split(' ').filter(Boolean);
    if (words.length !== 1) return false;
    const token = words[0];
    const stem = token.length >= 5 ? token.slice(0, Math.max(4, token.length - 2)) : token;
    const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\s)${escaped}`).test(normalizedSent);
  });
}

export default function PracticeWorkspace({ kind }: { kind: PracticeKind }) {
  const router = useRouter();
  const toast = useToast();
  const confirmDialog = useConfirm();
  const isVocab = kind === 'VOCABULARY';

  const [userId, setUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [decks, setDecks] = useState<PracticeDeckSummary[]>([]);
  const [items, setItems] = useState<PracticeItemRow[]>([]);
  const [series7d, setSeries7d] = useState<PracticeSeriesPoint[]>([]);
  const [dailyTarget, setDailyTarget] = useState(10);
  const [customTargetInput, setCustomTargetInput] = useState('10');
  const [todayCleared, setTodayCleared] = useState(0);
  const [selectedDeckId, setSelectedDeckId] = useState<number | 'all'>('all');
  const [viewMode, setViewMode] = useState<'overview' | 'practice'>('overview');

  // Batch & Item Selection
  const [batchIdx, setBatchIdx] = useState(0);
  const [activeItemIdx, setActiveItemIdx] = useState(0);

  // Practice Inputs
  const typedInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [typedWord, setTypedWord] = useState('');
  const [writtenSentence, setWrittenSentence] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkingSentence, setCheckingSentence] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<Array<{ en: string; bn: string }>>([]);
  const [sentenceFeedback, setSentenceFeedback] = useState<{
    valid: boolean;
    issue: string;
    corrected: string;
  } | null>(null);
  const [savingTarget, setSavingTarget] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState<number | null>(null);
  const [openingPracticeId, setOpeningPracticeId] = useState<number | 'all' | null>(null);

  // Modals (Upload .md & Manual Custom Entry)
  const [showMdModal, setShowMdModal] = useState(false);
  const [mdTitle, setMdTitle] = useState('');
  const [mdDesc, setMdDesc] = useState('');
  const [mdText, setMdText] = useState('');
  const [mdFile, setMdFile] = useState<File | null>(null);
  const [uploadingMd, setUploadingMd] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [targetDeckId, setTargetDeckId] = useState<number | null>(null);
  const [deckMenuOpen, setDeckMenuOpen] = useState(false);
  const deckDropdownRef = useRef<HTMLDivElement | null>(null);
  const serialStripRef = useRef<HTMLDivElement | null>(null);
  const serialDragRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });

  function onSerialPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = serialStripRef.current;
    if (!el || e.pointerType === 'touch') return;
    serialDragRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  }

  function onSerialPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = serialStripRef.current;
    if (!el || !serialDragRef.current.active) return;
    const dx = e.clientX - serialDragRef.current.startX;
    if (Math.abs(dx) > 4) serialDragRef.current.moved = true;
    el.scrollLeft = serialDragRef.current.scrollLeft - dx;
  }

  function onSerialPointerUp() {
    serialDragRef.current.active = false;
  }
  const [manDeckTitle, setManDeckTitle] = useState('');
  const [manPrompt, setManPrompt] = useState('');
  const [manTarget, setManTarget] = useState('');
  const [manBangla, setManBangla] = useState('');
  const [manSynonyms, setManSynonyms] = useState('');
  const [manAntonyms, setManAntonyms] = useState('');
  const [manExample, setManExample] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  async function loadData(uid: number, deckFilter: number | 'all' = selectedDeckId, preserveCursor = false) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ kind, userId: String(uid) });
      if (deckFilter !== 'all') qs.set('deckId', String(deckFilter));
      const res = await apiFetch<{
        dailyTarget: number;
        todayCleared: number;
        decks: PracticeDeckSummary[];
        items: PracticeItemRow[];
        series7d: PracticeSeriesPoint[];
      }>(`/practice/decks?${qs.toString()}`);

      const nextTarget = res.dailyTarget || 10;
      const loadedItems = res.items || [];
      setDecks(res.decks || []);
      setItems(loadedItems);
      setSeries7d(res.series7d || []);
      setDailyTarget(nextTarget);
      setCustomTargetInput(String(nextTarget));
      setTodayCleared(res.todayCleared || 0);

      if (!preserveCursor && loadedItems.length > 0) {
        const firstIncomplete = loadedItems.findIndex((it) => !it.completed);
        const startIdx = firstIncomplete >= 0 ? firstIncomplete : 0;
        const b = Math.floor(startIdx / nextTarget);
        setBatchIdx(b);
        setActiveItemIdx(startIdx % nextTarget);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load practice list');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/login');
      return;
    }
    setUserId(auth.id);
    setViewMode('overview');
    setSelectedDeckId('all');
    loadData(auth.id, 'all', false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, router]);

  // Compute strict serial batches based on dailyTarget (e.g. 1..10, 11..20)
  const totalBatches = Math.max(1, Math.ceil(items.length / Math.max(1, dailyTarget)));
  const safeBatchIdx = Math.min(batchIdx, totalBatches - 1);
  const batchStart = safeBatchIdx * dailyTarget;
  const batchItems = useMemo(
    () => items.slice(batchStart, batchStart + dailyTarget),
    [items, batchStart, dailyTarget],
  );
  const safeActiveIdx = Math.min(activeItemIdx, Math.max(0, batchItems.length - 1));
  const currentItem = batchItems[safeActiveIdx] || null;

  useEffect(() => {
    setSentenceFeedback(null);
    setSuggestions([]);
    if (currentItem) {
      setTypedWord(currentItem.completed ? currentItem.typedWord : '');
      setWrittenSentence(currentItem.completed ? currentItem.writtenSentence : '');
      const raf = requestAnimationFrame(() => {
        typedInputRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setTypedWord('');
      setWrittenSentence('');
    }
  }, [currentItem?.id]);

  const batchClearedCount = batchItems.filter((it) => it.completed).length;
  const batchFullyCleared = batchItems.length > 0 && batchClearedCount === batchItems.length;
  const totalCompleted = items.filter((it) => it.completed).length;

  const isTargetTyped = useMemo(() => {
    if (!currentItem) return false;
    return normalizeComparable(typedWord) === normalizeComparable(currentItem.targetText);
  }, [typedWord, currentItem]);

  const isSentenceReady = useMemo(() => {
    if (!currentItem) return false;
    const words = writtenSentence.trim().split(/\s+/).filter(Boolean);
    if (words.length < 3) return false;
    if (!isVocab) return true;
    return sentenceUsesWordOrSynonym(writtenSentence, currentItem.targetText, currentItem.synonyms);
  }, [writtenSentence, currentItem, isVocab]);

  async function handleChangeDailyTarget(newTarget: number) {
    if (!userId || savingTarget) return;
    const clamped = Math.min(50, Math.max(1, Math.round(newTarget)));
    setSavingTarget(true);
    setDailyTarget(clamped);
    setCustomTargetInput(String(clamped));
    setBatchIdx(0);
    setActiveItemIdx(0);
    try {
      await apiFetch('/practice/target', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, kind, target: clamped }),
      });
      toast.success(`Daily goal updated to ${clamped} ${isVocab ? 'words' : 'paraphrases'} per batch.`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not save target');
    } finally {
      setSavingTarget(false);
    }
  }

  async function handleCheckSentence() {
    if (!currentItem || !userId || checkingSentence || submitting) return;
    setCheckingSentence(true);
    setSentenceFeedback(null);
    try {
      const check = await apiFetch<{ valid: boolean; issue: string; corrected: string }>(
        `/practice/items/${currentItem.id}/check`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, writtenSentence }),
        },
      );
      setSentenceFeedback(check);
      if (check.valid) {
        toast.success('Sentence grammar & usage look correct!');
      } else {
        toast.error(check.issue || 'Please fix the sentence before moving on.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to verify sentence right now.');
    } finally {
      setCheckingSentence(false);
    }
  }

  async function handleSuggestSentences() {
    if (!currentItem || suggesting) return;
    setSuggesting(true);
    try {
      const res = await apiFetch<{ suggestions: Array<{ en: string; bn: string }> }>(
        `/practice/items/${currentItem.id}/suggest`,
        { method: 'POST' },
      );
      setSuggestions(Array.isArray(res?.suggestions) ? res.suggestions : []);
    } catch (err: any) {
      toast.error(err?.message || 'Could not suggest sentences right now.');
    } finally {
      setSuggesting(false);
    }
  }

  async function handleCompleteCurrent(e: React.FormEvent) {
    e.preventDefault();
    if (!currentItem || !userId || submitting) return;
    setSubmitting(true);
    setSentenceFeedback(null);
    const sentenceTrimmed = writtenSentence.trim();
    try {
      let res = await apiFetch<{
        saved?: boolean;
        check?: { valid: boolean; issue: string; corrected: string };
      }>(`/practice/items/${currentItem.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          typedWord,
          writtenSentence: sentenceTrimmed,
        }),
      });

      // Fallback if backend instance hasn't redeployed optional-sentence support yet
      if (res?.saved === false && !sentenceTrimmed) {
        res = await apiFetch<{
          saved?: boolean;
          check?: { valid: boolean; issue: string; corrected: string };
        }>(`/practice/items/${currentItem.id}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            typedWord,
            writtenSentence: `I practiced the word ${currentItem.targetText} today.`,
          }),
        });
      }

      if (res?.saved === false && res?.check) {
        setSentenceFeedback(res.check);
        toast.error(res.check.issue || 'Sentence has a mistake — please fix it before continuing.');
        return;
      }

      setSentenceFeedback({ valid: true, issue: '', corrected: '' });

      const wasCompletedBefore = currentItem.completed;
      const updatedBatchCleared = wasCompletedBefore ? batchClearedCount : batchClearedCount + 1;

      await loadData(userId, selectedDeckId, true);

      if (updatedBatchCleared === batchItems.length) {
        toast.success(`Cleared all ${batchItems.length} in Batch #${batchStart + 1}–${batchStart + batchItems.length}!`);
      } else {
        toast.success(`Cleared #${currentItem.serialNumber} — ${currentItem.promptText}`);
        // Advance serially to next item in batch
        const nextIdx = batchItems.findIndex((it, idx) => idx > safeActiveIdx && !it.completed);
        if (nextIdx >= 0) {
          setActiveItemIdx(nextIdx);
        } else if (safeActiveIdx + 1 < batchItems.length) {
          setActiveItemIdx(safeActiveIdx + 1);
        }
      }
    } catch (err: any) {
      toast.error(err?.message || 'Check your typed word and sentence');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadMarkdown(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || uploadingMd) return;
    if (!mdFile && !mdText.trim()) {
      toast.error('Please choose a .md file or paste Markdown text.');
      return;
    }
    setUploadingMd(true);
    try {
      const fd = new FormData();
      fd.append('userId', String(userId));
      fd.append('kind', kind);
      fd.append(
        'title',
        mdTitle.trim() ||
          mdFile?.name?.replace(/\.md$/i, '') ||
          `My ${isVocab ? 'Vocabulary' : 'Paraphrase'} List`,
      );
      if (mdDesc.trim()) fd.append('description', mdDesc.trim());
      if (mdFile) fd.append('file', mdFile);
      else fd.append('markdownText', mdText);

      const res = await fetch(`${API_BASE}/api/practice/decks/upload-md`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Upload failed');

      toast.success(`Imported ${data.importedCount} ${isVocab ? 'words' : 'paraphrases'} serially!`);
      setShowMdModal(false);
      setMdTitle('');
      setMdDesc('');
      setMdText('');
      setMdFile(null);
      setSelectedDeckId(data.deck?.id || 'all');
      await loadData(userId, data.deck?.id || 'all', false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to parse Markdown file');
    } finally {
      setUploadingMd(false);
    }
  }

  useEffect(() => {
    if (!deckMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (deckDropdownRef.current && !deckDropdownRef.current.contains(e.target as Node)) {
        setDeckMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [deckMenuOpen]);

  function openAddModal(deck?: PracticeDeckSummary) {
    setTargetDeckId(deck ? deck.id : null);
    setManDeckTitle(deck ? deck.title : '');
    setDeckMenuOpen(false);
    setShowAddModal(true);
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || savingManual) return;
    setSavingManual(true);
    try {
      const targetDeck = targetDeckId ? decks.find((d) => d.id === targetDeckId) : null;
      await apiFetch('/practice/decks/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          kind,
          deckId: targetDeckId ?? undefined,
          deckTitle: targetDeckId ? undefined : manDeckTitle.trim() || undefined,
          promptText: manPrompt.trim(),
          targetText: isVocab ? manPrompt.trim() : manTarget.trim(),
          banglaMeaning: manBangla.trim(),
          synonyms: manSynonyms.trim() || undefined,
          antonyms: manAntonyms.trim() || undefined,
          exampleNote: manExample.trim() || undefined,
        }),
      });
      toast.success(
        targetDeck
          ? `Added ${isVocab ? 'word' : 'paraphrase'} to "${targetDeck.title}".`
          : `Added custom ${isVocab ? 'word' : 'paraphrase'} to your serial list.`,
      );
      setShowAddModal(false);
      setTargetDeckId(null);
      setManPrompt('');
      setManTarget('');
      setManBangla('');
      setManSynonyms('');
      setManAntonyms('');
      setManExample('');
      await loadData(userId, selectedDeckId, true);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to add item');
    } finally {
      setSavingManual(false);
    }
  }

  async function handleDeleteDeck(deck: PracticeDeckSummary) {
    if (!userId || deletingDeckId !== null) return;
    const ok = await confirmDialog({
      title: 'Delete custom deck?',
      message: `Remove "${deck.title}" and its ${deck.itemCount} items?`,
      confirmLabel: 'Delete Deck',
      destructive: true,
    });
    if (!ok) return;
    setDeletingDeckId(deck.id);
    try {
      await apiFetch(`/practice/decks/${deck.id}?userId=${userId}`, { method: 'DELETE' });
      toast.success(`Deleted "${deck.title}".`);
      const nextFilter = selectedDeckId === deck.id ? 'all' : selectedDeckId;
      setSelectedDeckId(nextFilter);
      await loadData(userId, nextFilter, false);
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    } finally {
      setDeletingDeckId(null);
    }
  }

  async function openPractice(deckFilter: number | 'all') {
    if (openingPracticeId !== null) return;
    setOpeningPracticeId(deckFilter);
    try {
      setSelectedDeckId(deckFilter);
      if (userId) {
        await loadData(userId, deckFilter, false);
      }
      setViewMode('practice');
    } finally {
      setOpeningPracticeId(null);
    }
  }

  function speakText(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-GB';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  }

  const activeDeckSummary =
    selectedDeckId === 'all'
      ? { title: `All ${isVocab ? 'Vocabulary' : 'Paraphrase'} Decks`, origin: 'ALL' as const }
      : decks.find((d) => d.id === selectedDeckId) || { title: 'Practice Session', origin: 'ADMIN' as const };

  return (
    <main className="page">
      {viewMode === 'overview' ? (
        <>
          {/* CLEAN OVERVIEW VIEW: Deck Cards + Daily Goal + Growth Chart */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 18,
            }}
          >
            <div>
              <h1 className="app-title">{isVocab ? 'Vocabulary Lab' : 'Paraphrase Lab'}</h1>
              <p style={{ margin: '3px 0 0', fontSize: 14, color: 'var(--mut)' }}>
                {isVocab
                  ? 'Pick a deck, set your daily serial goal, then tap Practice to learn and write sentences.'
                  : 'Pick a paraphrase deck, set your daily limit, and tap Practice to master IELTS expressions.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-soft btn-sm btn-pill"
                onClick={() => openAddModal()}
              >
                <Plus size={14} />
                <span>Custom Add</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm btn-pill"
                onClick={() => setShowMdModal(true)}
              >
                <Upload size={14} />
                <span>Upload .md</span>
              </button>
            </div>
          </div>

          {/* Top Analytics & Daily Goal Row (Pie Chart + Daily Limit Controls) */}
          <section className="grid-2" style={{ gap: 16, marginBottom: 22, alignItems: 'stretch' }}>
            <PracticePieChart
              totalItems={items.length}
              completed={totalCompleted}
              todayCleared={todayCleared}
              dailyTarget={dailyTarget}
              series={series7d}
              kind={kind}
            />

            <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Daily Goal &amp; Serial Pace</div>
                <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                  Choose how many {isVocab ? 'words' : 'paraphrases'} to clear per serial batch.
                </div>
              </div>

              <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', color: 'var(--mut)' }}>
                    Cleared Today
                  </div>
                  <div className="tnum" style={{ fontSize: 26, fontWeight: 700, color: 'var(--ad)' }}>
                    {todayCleared} / {dailyTarget}
                  </div>
                </div>
                <div style={{ width: 1, height: 36, background: 'var(--line)' }} />
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', color: 'var(--mut)' }}>
                    Total Mastered
                  </div>
                  <div className="tnum" style={{ fontSize: 26, fontWeight: 700 }}>
                    {totalCompleted} / {items.length}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 10, borderTop: '0.5px solid var(--line)' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--mut)' }}>Daily Limit:</span>
                <div className="seg">
                  {[5, 10, 15, 20].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={savingTarget}
                      className={dailyTarget === n ? 'on' : ''}
                      onClick={() => handleChangeDailyTarget(n)}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleChangeDailyTarget(Number(customTargetInput) || 10);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={customTargetInput}
                    onChange={(e) => setCustomTargetInput(e.target.value)}
                    aria-label="Custom daily limit"
                    style={{
                      width: 58,
                      padding: '6px 8px',
                      fontSize: 13,
                      borderRadius: 10,
                      border: '0.5px solid var(--line)',
                      background: 'var(--surface-2)',
                    }}
                  />
                  <button type="submit" disabled={savingTarget} className="btn btn-soft btn-sm btn-pill">
                    {savingTarget && <Loader2 size={12} className="spin" />}
                    <span>{savingTarget ? 'Saving' : 'Set'}</span>
                  </button>
                </form>
              </div>
            </div>
          </section>

          {/* Practice Deck Cards at the Bottom ("practice card ta sobar sesh e hobe") */}
          {loading ? (
            <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--mut)' }}>
              Loading {isVocab ? 'vocabulary' : 'paraphrase'} decks...
            </div>
          ) : decks.length === 0 ? (
            <div className="card" style={{ padding: 32, textAlign: 'center', display: 'grid', gap: 12, justifyItems: 'center' }}>
              <BookA size={32} style={{ color: 'var(--a)' }} />
              <div style={{ fontSize: 17, fontWeight: 600 }}>No decks available yet</div>
              <p style={{ margin: 0, color: 'var(--mut)', fontSize: 14, maxWidth: 420 }}>
                Upload a .md Markdown file or add custom entries to begin your serial learning batch.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-primary btn-pill" onClick={() => setShowMdModal(true)}>
                  <Upload size={14} />
                  <span>Upload .md File</span>
                </button>
                <button type="button" className="btn btn-soft btn-pill" onClick={() => openAddModal()}>
                  <Plus size={14} />
                  <span>Add Manually</span>
                </button>
              </div>
            </div>
          ) : (
            <section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div className="section-lbl" style={{ marginBottom: 0 }}>
                  {isVocab ? 'Vocabulary Decks' : 'Paraphrase Decks'}
                </div>
                {decks.length > 1 && (
                  <button
                    type="button"
                    disabled={openingPracticeId !== null}
                    className="btn btn-soft btn-sm btn-pill"
                    onClick={() => openPractice('all')}
                  >
                    {openingPracticeId === 'all' ? (
                      <Loader2 size={14} className="spin" />
                    ) : null}
                    <span>{openingPracticeId === 'all' ? 'Loading...' : `Practice All Combined (${items.length})`}</span>
                    {openingPracticeId !== 'all' && <ChevronRight size={14} />}
                  </button>
                )}
              </div>

              <div
                className="module-grid"
                style={decks.length === 1 ? { gridTemplateColumns: '1fr' } : undefined}
              >
                {decks.map((d, idx) => {
                  const pct = d.itemCount > 0 ? Math.round((d.completedCount / d.itemCount) * 100) : 0;
                  const nextSerial = Math.min(d.itemCount, d.completedCount + 1);
                  const nextEnd = Math.min(d.itemCount, nextSerial + dailyTarget - 1);
                  const isOpening = openingPracticeId === d.id;
                  const isDeleting = deletingDeckId === d.id;
                  return (
                    <motion.div
                      key={d.id}
                      className="card"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -2 }}
                      transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.2), ease: EASE_APPLE }}
                      style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}
                    >
                      <div style={{ display: 'grid', gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <span className={`badge ${d.origin === 'ADMIN' ? 'neutral' : ''}`}>
                            {d.origin === 'ADMIN' ? 'Shared Library' : 'My Custom'}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="badge ok tnum">
                              {d.completedCount} / {d.itemCount} cleared
                            </span>
                            {d.origin === 'CUSTOM' && (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Add ${isVocab ? 'word' : 'paraphrase'} to ${d.title}`}
                                  title={`Add ${isVocab ? 'word' : 'paraphrase'} to ${d.title}`}
                                  onClick={() => openAddModal(d)}
                                  style={{
                                    color: 'var(--accent)',
                                    background: 'rgba(234, 88, 12, 0.1)',
                                    borderRadius: 999,
                                    width: 26,
                                    height: 26,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Plus size={15} />
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  aria-label={`Delete ${d.title}`}
                                  onClick={() => handleDeleteDeck(d)}
                                  style={{ color: 'var(--err)', padding: 4, display: 'inline-flex', opacity: isDeleting ? 0.65 : 1 }}
                                >
                                  {isDeleting ? <Loader2 size={15} className="spin" /> : <Trash2 size={15} />}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div>
                          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, letterSpacing: '-0.015em' }}>
                            {d.title}
                          </h2>
                          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--mut)', lineHeight: 1.45 }}>
                            {d.description ||
                              (d.itemCount > 0
                                ? `Serial batch ready: #${nextSerial}–#${nextEnd} (${dailyTarget} / day)`
                                : 'Empty deck — add items to start')}
                          </p>
                        </div>

                        <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.55, ease: EASE_APPLE }}
                            style={{
                              height: '100%',
                              background: pct === 100 ? 'var(--ok)' : 'var(--a)',
                              borderRadius: 999,
                            }}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                        <span className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                          {pct}% mastered
                        </span>
                        <button
                          type="button"
                          disabled={d.itemCount === 0 || openingPracticeId !== null}
                          className="btn btn-primary btn-sm btn-pill"
                          onClick={() => openPractice(d.id)}
                        >
                          {isOpening && <Loader2 size={14} className="spin" />}
                          <span>
                            {isOpening
                              ? 'Loading...'
                              : d.completedCount > 0 && d.completedCount < d.itemCount
                                ? 'Continue Practice'
                                : 'Practice'}
                          </span>
                          {!isOpening && <ChevronRight size={14} />}
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          {/* FOCUSED PRACTICE VIEW: Clean Study Card + Practice Box */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-pill"
                onClick={() => setViewMode('overview')}
              >
                <ChevronLeft size={15} />
                <span>Back to Decks</span>
              </button>
              <div>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {activeDeckSummary.title}
                </h1>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge ok tnum">
                Today: {todayCleared} / {dailyTarget}
              </span>
              <span className="badge tnum">
                Batch {safeBatchIdx + 1}/{totalBatches} (#{batchStart + 1}–{batchStart + batchItems.length})
              </span>
            </div>
          </div>

          {/* Minimal Serial Queue & Batch Strip */}
          {items.length > 0 && (
            <section className="card" style={{ padding: '12px 16px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-pill"
                  disabled={safeBatchIdx <= 0}
                  onClick={() => {
                    setBatchIdx(safeBatchIdx - 1);
                    setActiveItemIdx(0);
                  }}
                >
                  <ChevronLeft size={14} />
                  <span>Prev {dailyTarget}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-pill"
                  disabled={safeBatchIdx >= totalBatches - 1}
                  onClick={() => {
                    setBatchIdx(safeBatchIdx + 1);
                    setActiveItemIdx(0);
                  }}
                >
                  <span>Next {dailyTarget}</span>
                  <ChevronRight size={14} />
                </button>
              </div>

              <div
                ref={serialStripRef}
                className="scroll-strip no-scrollbar"
                onPointerDown={onSerialPointerDown}
                onPointerMove={onSerialPointerMove}
                onPointerUp={onSerialPointerUp}
                onPointerCancel={onSerialPointerUp}
                onPointerLeave={onSerialPointerUp}
                style={{
                  maxWidth: '100%',
                  paddingBottom: 2,
                  cursor: 'grab',
                  userSelect: 'none',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {batchItems.map((it, idx) => {
                  const isActive = idx === safeActiveIdx;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => {
                        if (serialDragRef.current.moved) {
                          serialDragRef.current.moved = false;
                          return;
                        }
                        setActiveItemIdx(idx);
                      }}
                      className={`btn btn-sm btn-pill tnum ${
                        isActive ? 'btn-primary' : it.completed ? 'btn-soft' : 'btn-ghost'
                      }`}
                      style={{
                        flex: 'none',
                        ...(!isActive && it.completed
                          ? { background: 'rgba(36, 138, 61, 0.14)', color: 'var(--ok)' }
                          : {}),
                      }}
                    >
                      {it.completed && <Check size={12} />}
                      <span>#{it.serialNumber}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Main Split Study + Practice Box */}
          {loading ? (
            <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--mut)' }}>
              Loading practice session...
            </div>
          ) : !currentItem ? (
            <div className="card" style={{ padding: 32, textAlign: 'center', display: 'grid', gap: 12, justifyItems: 'center' }}>
              <BookA size={32} style={{ color: 'var(--a)' }} />
              <div style={{ fontSize: 17, fontWeight: 600 }}>No items in this deck yet</div>
              <button type="button" className="btn btn-primary btn-pill" onClick={() => setViewMode('overview')}>
                Back to Decks
              </button>
            </div>
          ) : (
            <motion.section
              key={currentItem.id}
              className="grid-2"
              style={{ gap: 16, alignItems: 'stretch', willChange: 'transform, opacity' }}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.18, ease: EASE_APPLE }}
            >
          {/* LEFT: Study Card (Word/Phrase + Bangla Meaning + Synonyms + Antonyms) */}
          <div className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="badge tnum" style={{ fontWeight: 700 }}>
                  #{currentItem.serialNumber}
                </span>
                <span className={`badge ${currentItem.deckOrigin === 'ADMIN' ? 'neutral' : ''}`}>
                  {currentItem.deckOrigin === 'ADMIN' ? 'Shared Library' : 'My Custom'}
                </span>
              </div>
              {currentItem.completed ? (
                <span className="badge ok">
                  <CheckCircle2 size={12} style={{ marginRight: 4 }} />
                  Cleared
                </span>
              ) : (
                <span className="badge warn">In Progress</span>
              )}
            </div>

            {isVocab ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: '-0.025em' }}>
                    {currentItem.promptText}
                  </h2>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm btn-pill"
                    onClick={() => speakText(currentItem.promptText)}
                    title="Pronounce word"
                  >
                    <Volume2 size={15} />
                    <span>Listen</span>
                  </button>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 4 }}>
                  Deck: {currentItem.deckTitle}
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--mut)', marginBottom: 6 }}>
                    Original Sentence / Phrase
                  </div>
                  <div style={{ fontSize: 16.5, fontWeight: 600, lineHeight: 1.5 }}>
                    {currentItem.promptText}
                  </div>
                </div>
                <div
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background: 'rgba(226, 83, 3, 0.08)',
                    border: '0.5px solid rgba(226, 83, 3, 0.22)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ad)' }}>
                      IELTS Band 8+ Paraphrase
                    </span>
                    <button
                      type="button"
                      onClick={() => speakText(currentItem.targetText)}
                      style={{ color: 'var(--ad)', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600 }}
                    >
                      <Volume2 size={14} /> Listen
                    </button>
                  </div>
                  <div style={{ fontSize: 16.5, fontWeight: 600, color: 'var(--fg)', lineHeight: 1.5 }}>
                    {currentItem.targetText}
                  </div>
                </div>
              </div>
            )}

            {/* Bangla Meaning Box */}
            <div
              style={{
                padding: 14,
                borderRadius: 14,
                background: 'var(--surface-2)',
                border: '0.5px solid var(--line)',
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--mut)', marginBottom: 4 }}>
                Bangla Meaning (বাংলা অর্থ)
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--fg)', lineHeight: 1.5 }}>
                {currentItem.banglaMeaning}
              </div>
            </div>

            {/* Synonyms & Antonyms */}
            <div style={{ display: 'grid', gap: 10 }}>
              {currentItem.synonyms && (
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--mut)', marginBottom: 6 }}>
                    {isVocab ? 'Synonyms' : 'Key Lexical Swaps'}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {currentItem.synonyms
                      .split(/[,;/]+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((chip, idx) => (
                        <span key={idx} className="badge ok" style={{ fontWeight: 500 }}>
                          {chip}
                        </span>
                      ))}
                  </div>
                </div>
              )}

              {currentItem.antonyms && (
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--mut)', marginBottom: 6 }}>
                    Antonyms
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {currentItem.antonyms
                      .split(/[,;/]+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((chip, idx) => (
                        <span key={idx} className="badge warn" style={{ fontWeight: 500 }}>
                          {chip}
                        </span>
                      ))}
                  </div>
                </div>
              )}

              {currentItem.exampleNote && (
                <div style={{ fontSize: 13.5, color: 'var(--mut)', borderTop: '0.5px solid var(--line)', paddingTop: 10, lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--fg)' }}>Note / Example:</strong> {currentItem.exampleNote}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Interactive Practice Box (Type Word/Paraphrase + Write Sentence below) */}
          <form
            onSubmit={handleCompleteCurrent}
            className="card"
            style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, justifyContent: 'space-between' }}
          >
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>Practice Box</div>
                  <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                    Step 1: Type to memorize · Step 2: Write your own sentence (optional)
                  </div>
                </div>
                <Sparkles size={18} style={{ color: 'var(--a)' }} />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label className="field-label" style={{ margin: 0 }}>
                    {isVocab ? `Type the word ("${currentItem.targetText}")` : 'Type the IELTS paraphrase'}
                  </label>
                  {typedWord.trim() && (
                    <span className={`badge ${isTargetTyped ? 'ok' : 'warn'}`}>
                      {isTargetTyped ? 'Matched ✓' : 'Keep typing...'}
                    </span>
                  )}
                </div>
                {isVocab ? (
                  <input
                    ref={(el) => {
                      typedInputRef.current = el;
                    }}
                    className="input"
                    value={typedWord}
                    onChange={(e) => setTypedWord(e.target.value)}
                    placeholder={`Type "${currentItem.targetText}"...`}
                    autoComplete="off"
                    autoFocus
                    required
                  />
                ) : (
                  <textarea
                    ref={(el) => {
                      typedInputRef.current = el;
                    }}
                    className="textarea"
                    rows={2}
                    value={typedWord}
                    onChange={(e) => setTypedWord(e.target.value)}
                    placeholder="Retype the paraphrased sentence above accurately..."
                    autoFocus
                    required
                  />
                )}
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                  <label className="field-label" style={{ margin: 0 }}>
                    {isVocab
                      ? currentItem.synonyms
                        ? `Write your own sentence using "${currentItem.promptText}" or its synonyms`
                        : `Write your own sentence using "${currentItem.promptText}"`
                      : 'Write your own IELTS sentence applying this paraphrase'}
                    {' '}
                    <span style={{ color: 'var(--mut)', fontWeight: 400, marginLeft: 4 }}>(optional)</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {writtenSentence.trim() && (
                      <span
                        className={`badge ${
                          sentenceFeedback
                            ? sentenceFeedback.valid
                              ? 'ok'
                              : 'bad'
                            : isSentenceReady
                              ? 'warn'
                              : 'neutral'
                        }`}
                      >
                        {sentenceFeedback
                          ? sentenceFeedback.valid
                            ? 'Grammar verified ✓'
                            : 'Fix mistake first'
                          : isSentenceReady
                            ? 'Ready to check'
                            : currentItem.synonyms
                              ? 'Min 3 words + word/synonym'
                              : 'Min 3 words + target'}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={suggesting}
                      onClick={handleSuggestSentences}
                      className="btn btn-soft btn-sm btn-pill"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                    >
                      {suggesting ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
                      <span>{suggesting ? 'Thinking...' : 'Suggest'}</span>
                    </button>
                    {isSentenceReady && (
                      <button
                        type="button"
                        disabled={checkingSentence || submitting}
                        onClick={handleCheckSentence}
                        className="btn btn-soft btn-sm btn-pill"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                      >
                        {checkingSentence && <Loader2 size={12} className="spin" />}
                        <span>{checkingSentence ? 'Checking...' : 'Check Grammar'}</span>
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  className="textarea"
                  rows={4}
                  value={writtenSentence}
                  onChange={(e) => {
                    setWrittenSentence(e.target.value);
                    if (sentenceFeedback) setSentenceFeedback(null);
                  }}
                  placeholder={
                    isVocab
                      ? `e.g. Policies can ${currentItem.targetText.toLowerCase()} the impact of rising costs.`
                      : 'Write a new sentence on a similar IELTS topic...'
                  }
                  style={
                    sentenceFeedback && !sentenceFeedback.valid
                      ? { borderColor: 'var(--bad)', background: 'rgba(255, 59, 48, 0.04)' }
                      : sentenceFeedback?.valid
                        ? { borderColor: 'var(--ok)' }
                        : undefined
                  }
                />

                {suggestions.length > 0 && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 12,
                      borderRadius: 14,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--a)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Sparkles size={13} />
                        Suggested Sentences (click Use or adapt your own)
                      </span>
                      <button
                        type="button"
                        onClick={() => setSuggestions([])}
                        style={{ fontSize: 11.5, color: 'var(--mut)' }}
                      >
                        Hide
                      </button>
                    </div>
                    {suggestions.map((s, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'var(--surface)',
                          border: '1px solid var(--line)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.4 }}>{s.en}</div>
                          {s.bn && <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2 }}>{s.bn}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setWrittenSentence(s.en);
                            setSentenceFeedback(null);
                          }}
                          className="btn btn-primary btn-sm btn-pill"
                          style={{ flex: 'none', padding: '4px 11px', fontSize: 12 }}
                        >
                          Use
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {sentenceFeedback && !sentenceFeedback.valid && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 10,
                      padding: '11px 13px',
                      borderRadius: 12,
                      background: 'var(--bad-bg)',
                      border: '1px solid var(--bad-bd)',
                      color: 'var(--bad)',
                      fontSize: 13,
                      lineHeight: 1.5,
                      display: 'grid',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <AlertCircle size={15} style={{ flex: 'none' }} />
                      <span>বাক্যে ভুল পাওয়া গেছে — ঠিক না করে পরের ধাপে যাওয়া যাবে না</span>
                    </div>
                    <div style={{ color: 'var(--fg)' }}>{sentenceFeedback.issue}</div>
                    {sentenceFeedback.corrected && (
                      <div
                        style={{
                          marginTop: 2,
                          padding: '7px 10px',
                          borderRadius: 9,
                          background: 'var(--surface)',
                          border: '0.5px solid var(--line)',
                          color: 'var(--ok)',
                          fontSize: 12.5,
                        }}
                      >
                        <strong>সঠিক উদাহরণ:</strong> {sentenceFeedback.corrected}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              {batchFullyCleared && safeBatchIdx < totalBatches - 1 && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: 'rgba(36, 138, 61, 0.1)',
                    border: '0.5px solid rgba(36, 138, 61, 0.25)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ok)' }}>
                    All {batchItems.length} cleared in this batch!
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm btn-pill"
                    onClick={() => {
                      setBatchIdx(safeBatchIdx + 1);
                      setActiveItemIdx(0);
                    }}
                  >
                    Start Next {dailyTarget} →
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  checkingSentence ||
                  !isTargetTyped ||
                  (writtenSentence.trim().length > 0 &&
                    (!isSentenceReady || (sentenceFeedback !== null && !sentenceFeedback.valid)))
                }
                className="btn btn-primary btn-full"
              >
                {submitting ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
                <span>
                  {submitting
                    ? 'Checking & Saving...'
                    : currentItem.completed
                      ? `Check & Update (#${currentItem.serialNumber})`
                      : `Check & Clear (#${currentItem.serialNumber})`}
                </span>
              </button>
            </div>
          </form>
            </motion.section>
      )}
        </>
      )}

      {/* UPLOAD .MD MODAL */}
      <AnimatePresence>
        {showMdModal && (
          <motion.div
            className="ios-sheet-backdrop"
            style={{ zIndex: 70 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowMdModal(false);
            }}
          >
            <motion.form
              onSubmit={handleUploadMarkdown}
              className="ios-sheet"
              style={{ maxWidth: 620, display: 'grid', gap: 14, background: 'var(--surface)' }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              transition={{ duration: 0.22, ease: EASE_APPLE }}
            >
            <div
              style={{
                width: 38,
                height: 4,
                borderRadius: 999,
                background: 'rgba(60, 60, 67, 0.22)',
                margin: '0 auto 2px',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                  Upload {isVocab ? 'Vocabulary' : 'Paraphrase'} Markdown (.md)
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--mut)' }}>
                  Supports Bangla meanings, synonyms, antonyms &amp; serial import (headings or tables).
                </p>
              </div>
              <button type="button" onClick={() => setShowMdModal(false)} style={{ color: 'var(--mut)' }}>
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="field-label">Deck Title</label>
              <input
                className="input"
                value={mdTitle}
                onChange={(e) => setMdTitle(e.target.value)}
                placeholder={isVocab ? 'e.g. Cambridge 18 Vocab List' : 'e.g. Task 2 Paraphrases'}
              />
            </div>

            <div>
              <label className="field-label">Choose .md File</label>
              <FileDropInput
                file={mdFile}
                accept=".md,text/markdown,text/plain"
                placeholder="Drop a .md / .txt list or click to browse"
                hint="Auto-parses words, Bangla meanings, synonyms & antonyms"
                onFileChange={(f) => {
                  setMdFile(f);
                  if (f && !mdTitle) setMdTitle(f.name.replace(/\.(md|txt)$/i, ''));
                }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label className="field-label" style={{ margin: 0 }}>
                  Or Paste Markdown Content
                </label>
                <button
                  type="button"
                  className="btn btn-soft btn-sm btn-pill"
                  onClick={() => setMdText(isVocab ? SAMPLE_VOCAB_MD : SAMPLE_PARA_MD)}
                >
                  <FileText size={12} />
                  <span>Insert Sample .md</span>
                </button>
              </div>
              <textarea
                className="textarea mono"
                rows={8}
                value={mdText}
                onChange={(e) => setMdText(e.target.value)}
                placeholder={isVocab ? SAMPLE_VOCAB_MD : SAMPLE_PARA_MD}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-pill" onClick={() => setShowMdModal(false)}>
                Cancel
              </button>
              <button type="submit" disabled={uploadingMd} className="btn btn-primary btn-pill">
                {uploadingMd ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                <span>{uploadingMd ? 'Importing...' : 'Import .md List'}</span>
              </button>
            </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MANUAL CUSTOM ADD MODAL */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            className="ios-sheet-backdrop"
            style={{ zIndex: 70 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAddModal(false);
            }}
          >
            <motion.form
              onSubmit={handleManualAdd}
              className="ios-sheet"
              style={{ maxWidth: 540, display: 'grid', gap: 12, background: 'var(--surface)' }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              transition={{ duration: 0.22, ease: EASE_APPLE }}
            >
            <div
              style={{
                width: 38,
                height: 4,
                borderRadius: 999,
                background: 'rgba(60, 60, 67, 0.22)',
                margin: '0 auto 2px',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                {targetDeckId
                  ? `Add to ${decks.find((d) => d.id === targetDeckId)?.title || 'Deck'}`
                  : `Add Custom ${isVocab ? 'Vocabulary Word' : 'Paraphrase'}`}
              </h2>
              <button type="button" onClick={() => setShowAddModal(false)} style={{ color: 'var(--mut)' }}>
                <X size={18} />
              </button>
            </div>

            {decks.some((d) => d.origin === 'CUSTOM') && (() => {
              const customDecks = decks.filter((d) => d.origin === 'CUSTOM');
              const selectedDeck = targetDeckId ? customDecks.find((d) => d.id === targetDeckId) : null;
              return (
                <div ref={deckDropdownRef} style={{ position: 'relative' }}>
                  <label className="field-label">Target Deck</label>
                  <button
                    type="button"
                    className="input"
                    aria-haspopup="listbox"
                    aria-expanded={deckMenuOpen}
                    onClick={() => setDeckMenuOpen((v) => !v)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      cursor: 'pointer',
                      textAlign: 'left',
                      background: 'var(--surface)',
                      borderColor: deckMenuOpen ? 'var(--accent)' : undefined,
                      boxShadow: deckMenuOpen ? '0 0 0 3px rgba(234, 88, 12, 0.14)' : undefined,
                      transition: 'border-color 0.18s ease, box-shadow 0.18s ease',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      {!selectedDeck && (
                        <span
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 999,
                            background: 'rgba(234, 88, 12, 0.12)',
                            color: 'var(--accent)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Plus size={12} />
                        </span>
                      )}
                      <span
                        style={{
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {selectedDeck ? selectedDeck.title : 'Create / Use New Deck'}
                      </span>
                      {selectedDeck && (
                        <span
                          className="tnum"
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: 999,
                            background: 'rgba(234, 88, 12, 0.10)',
                            color: 'var(--accent)',
                            flexShrink: 0,
                          }}
                        >
                          {selectedDeck.itemCount} items
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      size={16}
                      style={{
                        color: deckMenuOpen ? 'var(--accent)' : 'var(--mut)',
                        transform: deckMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s ease, color 0.18s ease',
                        flexShrink: 0,
                      }}
                    />
                  </button>

                  <AnimatePresence>
                    {deckMenuOpen && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: EASE_APPLE }}
                        style={{
                          position: 'absolute',
                          top: 'calc(100% + 6px)',
                          left: 0,
                          right: 0,
                          zIndex: 30,
                          background: 'var(--surface, #ffffff)',
                          border: '1px solid rgba(17, 24, 39, 0.08)',
                          borderRadius: 14,
                          boxShadow: '0 14px 36px rgba(20, 16, 12, 0.14), 0 2px 8px rgba(0, 0, 0, 0.05)',
                          padding: 6,
                          maxHeight: 220,
                          overflowY: 'auto',
                          display: 'grid',
                          gap: 3,
                        }}
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={!targetDeckId}
                          onClick={() => {
                            setTargetDeckId(null);
                            setManDeckTitle('');
                            setDeckMenuOpen(false);
                          }}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '9px 11px',
                            borderRadius: 10,
                            textAlign: 'left',
                            fontSize: 13.5,
                            fontWeight: !targetDeckId ? 600 : 500,
                            color: !targetDeckId ? 'var(--accent)' : 'var(--ink)',
                            background: !targetDeckId ? 'rgba(234, 88, 12, 0.10)' : 'transparent',
                            transition: 'background 0.14s ease',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Plus size={14} style={{ color: 'var(--accent)' }} />
                            <span>Create / Use New Deck</span>
                          </span>
                          {!targetDeckId && <Check size={15} style={{ color: 'var(--accent)' }} />}
                        </button>

                        <div style={{ height: 1, background: 'rgba(17, 24, 39, 0.07)', margin: '2px 6px' }} />

                        {customDecks.map((d) => {
                          const isSelected = targetDeckId === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setTargetDeckId(d.id);
                                setDeckMenuOpen(false);
                              }}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                                padding: '9px 11px',
                                borderRadius: 10,
                                textAlign: 'left',
                                fontSize: 13.5,
                                fontWeight: isSelected ? 600 : 500,
                                color: isSelected ? 'var(--accent)' : 'var(--ink)',
                                background: isSelected ? 'rgba(234, 88, 12, 0.10)' : 'transparent',
                                transition: 'background 0.14s ease',
                                cursor: 'pointer',
                              }}
                            >
                              <span
                                style={{
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {d.title}
                              </span>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                <span
                                  className="tnum"
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    padding: '2px 8px',
                                    borderRadius: 999,
                                    background: isSelected ? 'rgba(234, 88, 12, 0.14)' : 'rgba(17, 24, 39, 0.06)',
                                    color: isSelected ? 'var(--accent)' : 'var(--mut)',
                                  }}
                                >
                                  {d.itemCount} items
                                </span>
                                {isSelected && <Check size={15} style={{ color: 'var(--accent)' }} />}
                              </span>
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })()}

            {!targetDeckId && (
              <div>
                <label className="field-label">Deck Name (optional)</label>
                <input
                  className="input"
                  value={manDeckTitle}
                  onChange={(e) => setManDeckTitle(e.target.value)}
                  placeholder={isVocab ? 'My Custom Vocabulary' : 'My Custom Paraphrase'}
                />
              </div>
            )}

            <div>
              <label className="field-label">
                {isVocab ? 'Word / Expression' : 'Original Phrase / Sentence'}
              </label>
              <input
                className="input"
                value={manPrompt}
                onChange={(e) => setManPrompt(e.target.value)}
                placeholder={isVocab ? 'e.g. Ambiguous' : 'e.g. Many people think cities are too crowded.'}
                required
              />
            </div>

            {!isVocab && (
              <div>
                <label className="field-label">IELTS Paraphrase Target</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={manTarget}
                  onChange={(e) => setManTarget(e.target.value)}
                  placeholder="e.g. Urban centers are widely perceived as overly congested."
                  required
                />

                {suggestions.length > 0 && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 12,
                      borderRadius: 14,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--a)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Sparkles size={13} />
                        Suggested Sentences (click Use or adapt your own)
                      </span>
                      <button
                        type="button"
                        onClick={() => setSuggestions([])}
                        style={{ fontSize: 11.5, color: 'var(--mut)' }}
                      >
                        Hide
                      </button>
                    </div>
                    {suggestions.map((s, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 10,
                          background: 'var(--surface)',
                          border: '1px solid var(--line)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.4 }}>{s.en}</div>
                          {s.bn && <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2 }}>{s.bn}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setWrittenSentence(s.en);
                            setSentenceFeedback(null);
                          }}
                          className="btn btn-primary btn-sm btn-pill"
                          style={{ flex: 'none', padding: '4px 11px', fontSize: 12 }}
                        >
                          Use
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="field-label">Bangla Meaning (বাংলা অর্থ)</label>
              <input
                className="input"
                value={manBangla}
                onChange={(e) => setManBangla(e.target.value)}
                placeholder="বাংলা অর্থ লিখুন..."
                required
              />
            </div>

            <div className="grid-2">
              <div>
                <label className="field-label">{isVocab ? 'Synonyms' : 'Key Lexical Swaps'}</label>
                <input
                  className="input"
                  value={manSynonyms}
                  onChange={(e) => setManSynonyms(e.target.value)}
                  placeholder="comma, separated"
                />
              </div>
              <div>
                <label className="field-label">Antonyms</label>
                <input
                  className="input"
                  value={manAntonyms}
                  onChange={(e) => setManAntonyms(e.target.value)}
                  placeholder="comma, separated"
                />
              </div>
            </div>

            <div>
              <label className="field-label">Example Sentence / Note</label>
              <input
                className="input"
                value={manExample}
                onChange={(e) => setManExample(e.target.value)}
                placeholder="Optional IELTS context note"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" className="btn btn-ghost btn-pill" onClick={() => setShowAddModal(false)}>
                Cancel
              </button>
              <button type="submit" disabled={savingManual} className="btn btn-primary btn-pill">
                {savingManual ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                <span>{savingManual ? 'Saving...' : 'Save Item'}</span>
              </button>
            </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
