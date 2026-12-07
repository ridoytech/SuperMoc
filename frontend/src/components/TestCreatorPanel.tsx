'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AudioLines,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  Headphones,
  Image as ImageIcon,
  Loader2,
  Mic,
  PenLine,
  Play,
  Upload,
  X,
} from 'lucide-react';
import { API_BASE, ModuleKey } from '@/lib/api';
import { getAudioDuration, pickAudioForTest } from '@/lib/blankUtils';
import { detectVisualPromptsInMarkdown } from '@/lib/passageFormatter';
import { useConfirm, useToast } from '@/components/UiFeedback';
import {
  extractPdfPageLines,
  loadPdfDocument,
  localScanPdf,
  parsePageNums,
  rangeStr,
  renderPdfPageDataUrl,
} from '@/lib/pdfBrowser';

interface TestCreatorPanelProps {
  defaultOrigin: 'LIBRARY' | 'CUSTOM';
  lockedModule?: ModuleKey;
  onCreated?: (createdTest: any) => void;
}

const MODULE_OPTIONS: Array<{ key: ModuleKey; label: string; icon: any }> = [
  { key: 'LISTENING', label: 'Listening', icon: Headphones },
  { key: 'READING', label: 'Reading', icon: BookOpen },
  { key: 'WRITING', label: 'Writing', icon: PenLine },
  { key: 'SPEAKING', label: 'Speaking', icon: Mic },
];

export default function TestCreatorPanel({
  defaultOrigin,
  lockedModule,
  onCreated,
}: TestCreatorPanelProps) {
  const toast = useToast();
  const confirmDialog = useConfirm();
  const router = useRouter();
  const [module, setModule] = useState<ModuleKey>(lockedModule || 'LISTENING');
  const [sourceTab, setSourceTab] = useState<'md' | 'pdf' | 'manual'>('md');
  const [testNumber, setTestNumber] = useState(1);
  const [bookTitle, setBookTitle] = useState('');
  const [testTitle, setTestTitle] = useState('');
  const [saveToLibrary, setSaveToLibrary] = useState(defaultOrigin === 'LIBRARY');
  const [reviewTime, setReviewTime] = useState(true);

  // Markdown / Text state
  const [savedBooks, setSavedBooks] = useState<
    Array<{
      id: number;
      title: string;
      sourceFile?: string | null;
      sourceKind?: string;
      tests?: Array<{ id: number; testNumber: number; module: string; title: string }>;
    }>
  >([]);
  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [loadingBookMd, setLoadingBookMd] = useState(false);
  const [savedBookMdText, setSavedBookMdText] = useState('');
  const [savedBookMeta, setSavedBookMeta] = useState<{ fileName: string; byteLength: number } | null>(null);
  const [mdFile, setMdFile] = useState<File | null>(null);
  const [mdFileText, setMdFileText] = useState('');
  const [mdPaste, setMdPaste] = useState('');

  // PDF state
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [pdfInfo, setPdfInfo] = useState('');
  const [partPages, setPartPages] = useState<string[]>(['', '', '', '']);
  const [keyPages, setKeyPages] = useState('');
  const [scriptPages, setScriptPages] = useState('');

  // Audio + Writing
  const [allAudios, setAllAudios] = useState<File[]>([]);
  const [visualFiles, setVisualFiles] = useState<File[]>([]);
  const [visualPart, setVisualPart] = useState<number>(1);
  const [task1Prompt, setTask1Prompt] = useState('');
  const [task2Prompt, setTask2Prompt] = useState('');

  // Speaking direct form
  const [part1Heading, setPart1Heading] = useState('Work, Study & Home');
  const [part1QuestionsText, setPart1QuestionsText] = useState('');
  const [part2Topic, setPart2Topic] = useState('');
  const [part2BulletsText, setPart2BulletsText] = useState('');
  const [part3QuestionsText, setPart3QuestionsText] = useState('');

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (lockedModule) setModule(lockedModule);
  }, [lockedModule]);

  useEffect(() => {
    if (module === 'WRITING' || module === 'SPEAKING') {
      setSourceTab('manual');
    } else if (sourceTab === 'manual') {
      setSourceTab('md');
    }
  }, [module]);

  const selectedAudios = pickAudioForTest(allAudios, testNumber);
  const origin: 'LIBRARY' | 'CUSTOM' = saveToLibrary ? 'LIBRARY' : 'CUSTOM';
  const activeMdContent = mdFile ? mdFileText : selectedBookId ? savedBookMdText : mdPaste;
  const detectedVisuals =
    sourceTab === 'md' ? detectVisualPromptsInMarkdown(activeMdContent, module, testNumber) : [];
  const missingVisualAlert = detectedVisuals.length > 0 && visualFiles.length === 0;

  async function refreshSavedBooks() {
    try {
      const res = await fetch(`${API_BASE}/api/tests/books`);
      if (!res.ok) return;
      const rows = await res.json();
      if (Array.isArray(rows)) {
        setSavedBooks(rows.filter((b: any) => b?.sourceFile && b?.sourceKind === 'MARKDOWN'));
      }
    } catch {}
  }

  useEffect(() => {
    refreshSavedBooks();
  }, []);

  async function handleSelectSavedBook(bookIdStr: string) {
    setError('');
    if (!bookIdStr) {
      setSelectedBookId(null);
      setSavedBookMdText('');
      setSavedBookMeta(null);
      return;
    }
    const id = Number(bookIdStr);
    setSelectedBookId(id);
    setMdFile(null);
    setMdFileText('');
    setLoadingBookMd(true);
    try {
      const res = await fetch(`${API_BASE}/api/tests/books/${id}/markdown`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Unable to load saved Markdown.');

      const md = String(data.mdText || '');
      setSavedBookMdText(md);
      setSavedBookMeta({
        fileName: data.fileName || 'book.md',
        byteLength: Number(data.byteLength || md.length),
      });
      if (data.bookTitle) setBookTitle(data.bookTitle);

      const usedForMod = new Set<number>(
        (Array.isArray(data.existingTests) ? data.existingTests : [])
          .filter((t: any) => t.module === module)
          .map((t: any) => Number(t.testNumber)),
      );
      const nextNum = [1, 2, 3, 4].find((n) => !usedForMod.has(n)) ?? testNumber;
      setTestNumber(nextNum);

      const found = detectVisualPromptsInMarkdown(md, module, nextNum);
      if (found.length > 0 && visualFiles.length === 0) {
        const partList = found.map((v) => v.partLabel).join(', ');
        toast.error(`${partList} has a map/diagram/flowchart prompt — please attach the image below!`);
      }
    } catch (e: any) {
      setSelectedBookId(null);
      setSavedBookMdText('');
      setSavedBookMeta(null);
      toast.error(e?.message || 'Failed to load saved book.');
    } finally {
      setLoadingBookMd(false);
    }
  }

  useEffect(() => {
    if (detectedVisuals.length > 0) {
      setVisualPart(detectedVisuals[0].partNumber);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMdContent, module, testNumber]);

  async function handlePdfSelect(f: File | null) {
    setPdfFile(f);
    setPdfDoc(null);
    setPdfInfo('');
    setError('');
    if (!f) return;
    try {
      setStatus('Scanning PDF pages...');
      const doc = await loadPdfDocument(f);
      setPdfDoc(doc);
      setPdfInfo(`${f.name} · ${doc.numPages} pages`);
      const loc = await localScanPdf(doc);
      const code =
        module === 'LISTENING' ? 'L' : module === 'READING' ? 'R' : module === 'WRITING' ? 'W' : 'S';
      const maxP = module === 'LISTENING' ? 4 : module === 'READING' ? 3 : module === 'SPEAKING' ? 3 : 2;
      const nextParts: string[] = ['', '', '', ''];
      for (let i = 0; i < maxP; i++) {
        nextParts[i] = rangeStr(
          loc.pages.filter((x) => x.t === testNumber && x.k === code && x.s === i + 1).map((x) => x.p),
        );
      }
      setPartPages(nextParts);
      setKeyPages(rangeStr(loc.pages.filter((x) => x.t === testNumber && x.k === 'K' + code).map((x) => x.p)));
      setScriptPages(rangeStr(loc.pages.filter((x) => x.t === testNumber && x.k === 'S').map((x) => x.p)));
      setStatus(
        loc.text
          ? 'PDF page ranges detected automatically.'
          : 'Scanned PDF detected — enter page ranges manually.',
      );
    } catch (e: any) {
      setError(e?.message || 'Unable to read PDF file.');
    }
  }

  async function handleSubmit() {
    setError('');
    setBusy(true);
    try {
      if (module === 'SPEAKING' && sourceTab === 'manual') {
        const p1 = part1QuestionsText.split('\n').map((s) => s.trim()).filter(Boolean);
        const bullets = part2BulletsText.split('\n').map((s) => s.trim()).filter(Boolean);
        const p3 = part3QuestionsText.split('\n').map((s) => s.trim()).filter(Boolean);
        if (!part2Topic.trim() && p1.length === 0 && p3.length === 0) {
          throw new Error('Enter at least a Part 2 cue card topic or interview questions.');
        }
        setStatus('Saving Speaking paper...');
        const res = await fetch(`${API_BASE}/api/tests/speaking`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bookTitle: bookTitle || 'Custom Speaking',
            testTitle,
            testNumber,
            origin,
            part1Heading,
            part1Questions: p1,
            part2Topic: part2Topic || 'Describe an important topic.',
            part2Bullets: bullets,
            part3Questions: p3,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Save failed');
        if (onCreated) onCreated(data);
        else router.push(`/exam/${data.id}`);
        return;
      }

      if (module === 'WRITING' && sourceTab === 'manual') {
        if (!task1Prompt.trim() && !task2Prompt.trim()) {
          throw new Error('Enter Task 1 or Task 2 prompts, or switch to Markdown / PDF import.');
        }
        setStatus('Saving Writing paper...');
        const fd = new FormData();
        fd.append('bookTitle', bookTitle || 'Custom Writing');
        fd.append('testTitle', testTitle);
        fd.append('testNumber', String(testNumber));
        fd.append('origin', origin);
        fd.append('task1Prompt', task1Prompt);
        fd.append('task2Prompt', task2Prompt);
        visualFiles.forEach((vf) => fd.append('visualFiles', vf));

        const res = await fetch(`${API_BASE}/api/tests/writing`, { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Save failed');
        if (onCreated) onCreated(data);
        else router.push(`/exam/${data.id}`);
        return;
      }

      if (sourceTab === 'md') {
        if (!mdFile && !selectedBookId && !mdPaste.trim()) {
          throw new Error('Select a saved book, upload a .md/.txt file, or paste Markdown content.');
        }
        if (detectedVisuals.length > 0 && visualFiles.length === 0) {
          const partSummary = detectedVisuals.map((v) => `${v.partLabel} (${v.hint})`).join('; ');
          const msg = `Image missing for ${detectedVisuals.map((v) => v.partLabel).join(', ')}! This test references a map/diagram/flowchart (${partSummary}). Please upload the image first — otherwise those questions will remain incomplete.`;
          toast.error(msg);
          setBusy(false);
          const proceedWithoutImg = await confirmDialog({
            title: `Map / Image Required in ${detectedVisuals.map((v) => v.partLabel).join(', ')}`,
            message: `${partSummary} — Attach the map, diagram, or flowchart image so students can answer those questions completely.`,
            confirmLabel: 'Upload Image First',
            cancelLabel: 'Save Anyway',
            destructive: true,
          });
          if (proceedWithoutImg) {
            setError(msg);
            return;
          }
          setBusy(true);
        }
      }

      if (module === 'LISTENING' && selectedAudios.length === 0) {
        throw new Error('Select one or more audio tracks for Listening.');
      }

      const durations = await Promise.all(selectedAudios.map((f) => getAudioDuration(f)));

      if (sourceTab === 'md') {
        setStatus('Parsing structure and saving to MySQL...');
        const fd = new FormData();
        if (mdFile) fd.append('mdFile', mdFile);
        else if (selectedBookId) fd.append('sourceBookId', String(selectedBookId));
        else fd.append('mdText', mdPaste);
        fd.append('bookTitle', bookTitle);
        fd.append('testTitle', testTitle);
        fd.append('testNumber', String(testNumber));
        fd.append('module', module);
        fd.append('origin', origin);
        fd.append('reviewSec', reviewTime ? '120' : '0');
        fd.append('audioDurations', JSON.stringify(durations));
        fd.append(
          'visualParts',
          JSON.stringify(
            visualFiles.map((_, idx) =>
              detectedVisuals[idx]?.partNumber || visualPart || idx + 1,
            ),
          ),
        );
        selectedAudios.forEach((f) => fd.append('audioFiles', f));
        visualFiles.forEach((f) => fd.append('visualFiles', f));

        const res = await fetch(`${API_BASE}/api/tests/prepare-markdown`, { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Preparation failed');
        refreshSavedBooks();
        if (onCreated) onCreated(data);
        else router.push(`/exam/${data.id}`);
        return;
      }

      // PDF Mode
      if (!pdfDoc) throw new Error('Select a PDF file first.');
      const maxP = module === 'LISTENING' ? 4 : module === 'READING' ? 3 : module === 'SPEAKING' ? 3 : 2;
      const partInputs: Array<{ part: number; text: string; images: string[] }> = [];
      setStatus('Rendering PDF pages and extracting questions...');
      for (let i = 0; i < maxP; i++) {
        const nums = parsePageNums(partPages[i], pdfDoc.numPages);
        if (!nums.length) continue;
        const texts: string[] = [];
        const images: string[] = [];
        for (const p of nums) {
          const lns = await extractPdfPageLines(pdfDoc, p);
          if (lns.all.length) texts.push(`--- PAGE ${p} ---\n${lns.all.join('\n')}`);
          images.push(await renderPdfPageDataUrl(pdfDoc, p, 960, 0.72));
        }
        partInputs.push({ part: i + 1, text: texts.join('\n\n'), images });
      }
      if (!partInputs.length) {
        throw new Error('Enter page numbers for at least one Part or Passage.');
      }

      const keyNums = parsePageNums(keyPages, pdfDoc.numPages);
      const keyTexts: string[] = [];
      const keyImgs: string[] = [];
      for (const p of keyNums) {
        const lns = await extractPdfPageLines(pdfDoc, p);
        if (lns.cols.length) keyTexts.push(lns.cols.join('\n'));
        keyImgs.push(await renderPdfPageDataUrl(pdfDoc, p, 1300, 0.85));
      }

      const scriptNums = parsePageNums(scriptPages, pdfDoc.numPages);
      const scriptTexts: string[] = [];
      for (const p of scriptNums) {
        const lns = await extractPdfPageLines(pdfDoc, p);
        if (lns.all.length) scriptTexts.push(lns.all.join('\n'));
      }

      const fd = new FormData();
      fd.append('bookTitle', bookTitle);
      fd.append('testTitle', testTitle);
      fd.append('testNumber', String(testNumber));
      fd.append('module', module);
      fd.append('origin', origin);
      fd.append('reviewSec', reviewTime ? '120' : '0');
      fd.append('partInputs', JSON.stringify(partInputs));
      fd.append('keyText', keyTexts.join('\n'));
      fd.append('keyImages', JSON.stringify(keyImgs));
      fd.append('audioscriptText', scriptTexts.join('\n'));
      fd.append('audioDurations', JSON.stringify(durations));
      selectedAudios.forEach((f) => fd.append('audioFiles', f));

      const res = await fetch(`${API_BASE}/api/tests/prepare-pdf`, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'PDF preparation failed');
      if (onCreated) onCreated(data);
      else router.push(`/exam/${data.id}`);
    } catch (e: any) {
      setError(e?.message || 'Something went wrong.');
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  return (
    <div className="card">
      {!lockedModule && (
        <div className="field">
          <div className="field-lbl">
            <span>Module</span>
          </div>
          <div className="seg" style={{ flexWrap: 'wrap' }}>
            {MODULE_OPTIONS.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.key}
                  type="button"
                  className={module === m.key ? 'on' : ''}
                  onClick={() => setModule(m.key)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <Icon size={14} strokeWidth={1.6} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid-2" style={{ gap: 12 }}>
        <label className="field">
          <span className="field-lbl">
            <span>Book or collection name</span>
          </span>
          <input
            className="inp"
            value={bookTitle}
            onChange={(e) => setBookTitle(e.target.value)}
            placeholder="e.g. Cambridge IELTS 17"
          />
        </label>
        <label className="field">
          <span className="field-lbl">
            <span>Test number</span>
          </span>
          <select className="inp" value={testNumber} onChange={(e) => setTestNumber(+e.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                Test {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="field">
        <span className="field-lbl">
          <span>Custom paper title (optional)</span>
        </span>
        <input
          className="inp"
          value={testTitle}
          onChange={(e) => setTestTitle(e.target.value)}
          placeholder="Leave blank to auto-name from book & test number"
        />
      </label>

      {/* Input Format Switcher */}
      <div className="field">
        <div className="field-lbl">
          <span>Source format</span>
        </div>
        <div className="seg">
          {(module === 'WRITING' || module === 'SPEAKING') && (
            <button
              type="button"
              className={sourceTab === 'manual' ? 'on' : ''}
              onClick={() => setSourceTab('manual')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <PenLine size={14} strokeWidth={1.6} />
              <span>Direct Entry</span>
            </button>
          )}
          <button
            type="button"
            className={sourceTab === 'md' ? 'on' : ''}
            onClick={() => setSourceTab('md')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FileText size={14} strokeWidth={1.6} />
            <span>Markdown (.md)</span>
          </button>
          <button
            type="button"
            className={sourceTab === 'pdf' ? 'on' : ''}
            onClick={() => setSourceTab('pdf')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FileUp size={14} strokeWidth={1.6} />
            <span>PDF Book</span>
          </button>
        </div>
      </div>

      {sourceTab === 'manual' && module === 'WRITING' && (
        <div>
          <label className="field">
            <span className="field-lbl">
              <span>Task 1 prompt (20 mins · 150+ words)</span>
            </span>
            <textarea
              className="inp"
              value={task1Prompt}
              onChange={(e) => setTask1Prompt(e.target.value)}
              placeholder="The chart below shows..."
            />
          </label>
          <label className={`drop ${visualFiles.length > 0 ? 'has-file' : ''}`}>
            <div className="file-drop-ico">
              <ImageIcon size={18} strokeWidth={1.7} />
            </div>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ fontWeight: 600, display: 'block' }}>Task 1 visual / chart image (optional)</strong>
              <small style={{ display: 'block', color: visualFiles.length ? 'var(--ok)' : 'var(--mut)' }}>
                {visualFiles.length ? visualFiles.map((f) => f.name).join(', ') : 'PNG or JPG file'}
              </small>
            </span>
            <span className="file-drop-pill">{visualFiles.length ? 'Change' : 'Browse'}</span>
            <input type="file" accept="image/*" onChange={(e) => setVisualFiles([...(e.target.files || [])])} />
          </label>
          <label className="field">
            <span className="field-lbl">
              <span>Task 2 essay prompt (40 mins · 250+ words)</span>
            </span>
            <textarea
              className="inp"
              value={task2Prompt}
              onChange={(e) => setTask2Prompt(e.target.value)}
              placeholder="Some people believe that..."
            />
          </label>
        </div>
      )}

      {sourceTab === 'manual' && module === 'SPEAKING' && (
        <div>
          <div className="grid-2" style={{ gap: 12 }}>
            <label className="field">
              <span className="field-lbl">
                <span>Part 1 topic heading</span>
              </span>
              <input
                className="inp"
                value={part1Heading}
                onChange={(e) => setPart1Heading(e.target.value)}
                placeholder="e.g. Hometown & Daily Routine"
              />
            </label>
            <label className="field">
              <span className="field-lbl">
                <span>Part 2 cue card topic</span>
              </span>
              <input
                className="inp"
                value={part2Topic}
                onChange={(e) => setPart2Topic(e.target.value)}
                placeholder="Describe a person who inspired you..."
              />
            </label>
          </div>
          <label className="field">
            <span className="field-lbl">
              <span>Part 1 interview questions (one per line)</span>
            </span>
            <textarea
              className="inp"
              style={{ minHeight: 90 }}
              value={part1QuestionsText}
              onChange={(e) => setPart1QuestionsText(e.target.value)}
              placeholder="Do you work or study?&#10;What do you like about your neighbourhood?"
            />
          </label>
          <label className="field">
            <span className="field-lbl">
              <span>Part 2 cue card prompts (one per line)</span>
            </span>
            <textarea
              className="inp"
              style={{ minHeight: 90 }}
              value={part2BulletsText}
              onChange={(e) => setPart2BulletsText(e.target.value)}
              placeholder="who this person is&#10;how you first met them&#10;what they achieved"
            />
          </label>
          <label className="field">
            <span className="field-lbl">
              <span>Part 3 discussion questions (one per line)</span>
            </span>
            <textarea
              className="inp"
              style={{ minHeight: 90 }}
              value={part3QuestionsText}
              onChange={(e) => setPart3QuestionsText(e.target.value)}
              placeholder="What qualities make someone a good role model today?"
            />
          </label>
        </div>
      )}

      {sourceTab === 'md' && (
        <div>
          {savedBooks.length > 0 && (
            <div className="field">
              <div className="field-lbl">
                <span>Reuse Previously Uploaded Book (.md)</span>
                {loadingBookMd && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ad)', fontSize: 12 }}>
                    <Loader2 size={12} className="spin" /> Loading book...
                  </span>
                )}
              </div>
              <select
                className="inp"
                value={selectedBookId ?? ''}
                disabled={loadingBookMd}
                onChange={(e) => handleSelectSavedBook(e.target.value)}
              >
                <option value="">— Upload a new .md file or paste text below —</option>
                {savedBooks.map((b) => {
                  const addedForMod = (b.tests || [])
                    .filter((t) => t.module === module)
                    .map((t) => `Test ${t.testNumber}`)
                    .join(', ');
                  const cleanFile =
                    String(b.sourceFile || '')
                      .split('/')
                      .pop()
                      ?.replace(/^\d+-[a-z0-9]+-/, '') || 'book.md';
                  return (
                    <option key={b.id} value={b.id}>
                      {b.title} · {cleanFile}
                      {addedForMod ? ` (Added: ${addedForMod})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {selectedBookId && savedBookMeta ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--ok-bg)',
                border: '1px solid var(--ok-bd)',
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <CheckCircle2 size={18} style={{ color: 'var(--ok)', flex: 'none' }} />
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: 13.5,
                      color: 'var(--fg)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    Using saved .md: {savedBookMeta.fileName}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--mut)' }}>
                    {(savedBookMeta.byteLength / 1024).toFixed(0)} KB loaded from library — just pick Test number and save!
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-pill"
                onClick={() => handleSelectSavedBook('')}
                title="Upload a different .md file"
              >
                <X size={13} />
                <span>Clear</span>
              </button>
            </div>
          ) : (
            <>
              <label className={`drop ${mdFile ? 'has-file' : ''}`}>
                <div className="file-drop-ico">
                  <FileText size={18} strokeWidth={1.7} />
                </div>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ fontWeight: 600, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {mdFile ? mdFile.name : 'Choose a Markdown (.md / .txt) file'}
                  </strong>
                  <small style={{ display: 'block', color: mdFile ? 'var(--ok)' : 'var(--mut)' }}>
                    {mdFile ? `${(mdFile.size / 1024).toFixed(1)} KB · Ready to parse` : 'Click or drag file here — fast extraction from book transcripts'}
                  </small>
                </span>
                <span className="file-drop-pill">{mdFile ? 'Change' : 'Browse'}</span>
                <input
                  type="file"
                  accept=".md,.markdown,.txt"
                  onChange={async (e) => {
                    const f = e.target.files?.[0] || null;
                    setMdFile(f);
                    setSelectedBookId(null);
                    setSavedBookMdText('');
                    setSavedBookMeta(null);
                    setError('');
                    if (f) {
                      const text = await f.text().catch(() => '');
                      setMdFileText(text);
                      const found = detectVisualPromptsInMarkdown(text, module, testNumber);
                      if (found.length > 0 && visualFiles.length === 0) {
                        const partList = found.map((v) => v.partLabel).join(', ');
                        toast.error(`${partList} has a map/diagram/flowchart prompt — please attach the image below!`);
                      }
                    } else {
                      setMdFileText('');
                    }
                  }}
                />
              </label>
              <label className="field">
                <span className="field-lbl">
                  <span>Or paste Markdown text directly</span>
                </span>
                <textarea
                  className="inp"
                  value={mdPaste}
                  onChange={(e) => setMdPaste(e.target.value)}
                  placeholder="# Test 1&#10;## PART 1: Questions 1-10&#10;..."
                />
              </label>
            </>
          )}
          {missingVisualAlert && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(217, 54, 43, 0.08)',
                color: '#B42318',
                border: '1px solid rgba(217, 54, 43, 0.3)',
                marginBottom: 12,
                fontSize: 13.5,
                lineHeight: 1.45,
              }}
            >
              <AlertCircle size={17} style={{ flex: 'none', marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 700, marginBottom: 2 }}>
                  Map / Diagram Image Required ({detectedVisuals.map((v) => v.partLabel).join(', ')})
                </div>
                <div>
                  This test references visual questions ({detectedVisuals.map((v) => `${v.partLabel}: ${v.hint}`).join(' · ')}). Please add the image below — otherwise those questions won&apos;t be complete.
                </div>
              </div>
            </div>
          )}
          {(module === 'LISTENING' || module === 'READING') && (
            <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
              <label
                className={`drop ${visualFiles.length > 0 ? 'has-file' : ''}`}
                style={
                  missingVisualAlert
                    ? { borderColor: '#D9362B', background: 'rgba(217, 54, 43, 0.04)', marginBottom: 0 }
                    : { marginBottom: 0 }
                }
              >
                <div
                  className="file-drop-ico"
                  style={missingVisualAlert ? { background: 'rgba(217, 54, 43, 0.1)', color: '#D9362B' } : undefined}
                >
                  <ImageIcon size={18} strokeWidth={1.7} />
                </div>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ fontWeight: 600, display: 'block' }}>
                    {missingVisualAlert
                      ? `Upload required map/diagram/flowchart image (${detectedVisuals.map((v) => v.partLabel).join(', ')})`
                      : 'Map, diagram or flowchart images (optional)'}
                  </strong>
                  <small style={{ display: 'block', color: visualFiles.length ? 'var(--ok)' : 'var(--mut)' }}>
                    {visualFiles.length ? visualFiles.map((f) => f.name).join(', ') : 'Attach PNG or JPG for map/diagram/flowchart parts'}
                  </small>
                </span>
                <span className="file-drop-pill">{visualFiles.length ? 'Change' : 'Browse'}</span>
                <input type="file" accept="image/*" multiple onChange={(e) => setVisualFiles([...(e.target.files || [])])} />
              </label>

              {(missingVisualAlert || visualFiles.length > 0) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13 }}>
                  <span style={{ color: 'var(--mut)', fontWeight: 500 }}>Attach uploaded image to:</span>
                  <select
                    className="inp"
                    style={{ width: 'auto', padding: '5px 10px', fontSize: 13 }}
                    value={visualPart}
                    onChange={(e) => setVisualPart(Number(e.target.value))}
                  >
                    {Array.from({ length: module === 'LISTENING' ? 4 : 3 }).map((_, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {module === 'READING' ? `Passage ${idx + 1}` : `Part ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {sourceTab === 'pdf' && (
        <div>
          <label className={`drop ${pdfFile ? 'has-file' : ''}`}>
            <div className="file-drop-ico">
              <FileUp size={18} strokeWidth={1.7} />
            </div>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ fontWeight: 600, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {pdfInfo || 'Choose Cambridge / book PDF'}
              </strong>
              <small style={{ display: 'block', color: pdfFile ? 'var(--ok)' : 'var(--mut)' }}>
                Detects test sections automatically when text layer exists
              </small>
            </span>
            <span className="file-drop-pill">{pdfFile ? 'Change' : 'Browse'}</span>
            <input type="file" accept=".pdf,application/pdf" onChange={(e) => handlePdfSelect(e.target.files?.[0] || null)} />
          </label>
          {pdfDoc && (
            <div className="grid-2" style={{ gap: 10, marginBottom: 14 }}>
              {Array.from({ length: module === 'LISTENING' ? 4 : module === 'READING' ? 3 : module === 'SPEAKING' ? 3 : 2 }).map(
                (_, i) => (
                  <label key={i} className="field" style={{ marginBottom: 0 }}>
                    <span className="field-lbl">
                      <span>{module === 'READING' ? `Passage ${i + 1}` : `Part ${i + 1}`} pages</span>
                    </span>
                    <input
                      className="inp mono"
                      value={partPages[i]}
                      onChange={(e) => {
                        const next = [...partPages];
                        next[i] = e.target.value;
                        setPartPages(next);
                      }}
                      placeholder="e.g. 10-11"
                    />
                  </label>
                ),
              )}
              {(module === 'LISTENING' || module === 'READING') && (
                <label className="field" style={{ marginBottom: 0 }}>
                  <span className="field-lbl">
                    <span>Answer key pages</span>
                  </span>
                  <input className="inp mono" value={keyPages} onChange={(e) => setKeyPages(e.target.value)} />
                </label>
              )}
              {module === 'LISTENING' && (
                <label className="field" style={{ marginBottom: 0 }}>
                  <span className="field-lbl">
                    <span>Audioscript pages</span>
                  </span>
                  <input className="inp mono" value={scriptPages} onChange={(e) => setScriptPages(e.target.value)} />
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {module === 'LISTENING' && (
        <>
          <label className={`drop ${selectedAudios.length > 0 ? 'has-file' : ''}`}>
            <div className="file-drop-ico">
              <AudioLines size={18} strokeWidth={1.7} />
            </div>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ fontWeight: 600, display: 'block' }}>
                {selectedAudios.length
                  ? `${selectedAudios.length} audio file(s) ready (${selectedAudios.map((f) => f.name).join(', ')})`
                  : 'Select Listening audio tracks (Parts 1–4 or full test folder)'}
              </strong>
              <small style={{ display: 'block', color: selectedAudios.length ? 'var(--ok)' : 'var(--mut)' }}>
                Tracks matching Test {testNumber} are picked automatically
              </small>
            </span>
            <span className="file-drop-pill">{selectedAudios.length ? 'Change' : 'Browse'}</span>
            <input type="file" accept="audio/*" multiple onChange={(e) => setAllAudios([...(e.target.files || [])])} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: 13.5, color: 'var(--fg-2)' }}>
            <input type="checkbox" checked={reviewTime} onChange={(e) => setReviewTime(e.target.checked)} />
            Add official 2-minute answer transfer review timer after audio ends
          </label>
        </>
      )}

      {defaultOrigin === 'CUSTOM' && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontSize: 13.5, color: 'var(--fg-2)' }}>
          <input type="checkbox" checked={saveToLibrary} onChange={(e) => setSaveToLibrary(e.target.checked)} />
          Publish to shared module library as well
        </label>
      )}

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--bad-bg)',
            color: 'var(--bad)',
            border: '1px solid var(--bad-bd)',
            marginBottom: 12,
            fontSize: 13.5,
          }}
        >
          <AlertCircle size={16} strokeWidth={1.6} style={{ flex: 'none' }} />
          <span>{error}</span>
        </div>
      )}

      {status && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--soft)',
            color: 'var(--ad)',
            border: '1px solid var(--soft-bd)',
            marginBottom: 12,
            fontSize: 13.5,
          }}
        >
          <Loader2 size={16} strokeWidth={1.6} className="spin" />
          <span>{status}</span>
        </div>
      )}

      <button type="button" className="btn btn-primary btn-full" disabled={busy} onClick={handleSubmit}>
        {busy ? (
          <>
            <Loader2 size={16} strokeWidth={1.8} className="spin" />
            <span>Preparing mock paper...</span>
          </>
        ) : defaultOrigin === 'LIBRARY' ? (
          <>
            <Upload size={16} strokeWidth={1.6} />
            <span>Save to Library</span>
          </>
        ) : (
          <>
            <Play size={15} strokeWidth={1.6} />
            <span>Create &amp; Start Mock Test</span>
          </>
        )}
      </button>
    </div>
  );
}
