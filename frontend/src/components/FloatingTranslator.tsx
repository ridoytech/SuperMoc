'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  Check,
  Copy,
  Languages,
  Volume2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

type LangCode = 'en' | 'bn';

interface TranslateResult {
  translatedText: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  alternatives: string[];
  googleSynonyms?: string[];
}

interface WordRelations {
  synonyms: string[];
  antonyms: string[];
}

const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;
const clientCache = new Map<string, TranslateResult>();
const relationsCache = new Map<string, WordRelations>();

function extractLookupEnglishWord(
  input: string,
  translated: string,
  sourceLang: LangCode,
): string | null {
  const candidate = (sourceLang === 'en' ? input : translated).trim();
  if (!candidate || BENGALI_CHAR_RE.test(candidate)) return null;
  if (/[?!.,:;()\n]/.test(candidate)) return null;
  const words = candidate.split(/\s+/).filter(Boolean);
  if (words.length !== 1) return null;
  const clean = words[0].toLowerCase().replace(/^[^a-z]+|[^a-z-]+$/g, '');
  if (!clean || clean.length < 2 || clean.length > 36) return null;
  return clean;
}

function mergeUniqueWords(existing: string[], incoming: unknown[], exclude: string, limit = 4): string[] {
  const out = [...existing];
  const seen = new Set(out.map((w) => w.toLowerCase()));
  seen.add(exclude.toLowerCase());
  for (const item of incoming) {
    const w = String(item || '').trim().toLowerCase();
    if (!w || seen.has(w) || w.includes('(') || w.length > 26) continue;
    seen.add(w);
    out.push(w);
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

async function translateDirectGoogle(
  text: string,
  sl: LangCode | 'auto',
  tl: LangCode,
): Promise<TranslateResult> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 2400);
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx` +
      `&sl=${sl}&tl=${tl}&dt=t&dt=bd&dt=ss&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: any = await res.json();

    const segments: any[] = Array.isArray(data?.[0]) ? data[0] : [];
    const translatedText = segments
      .map((seg) => (Array.isArray(seg) ? String(seg[0] || '') : ''))
      .join('')
      .trim();
    if (!translatedText) throw new Error('Empty translation');

    const alternatives: string[] = [];
    const dictBlocks: any[] = Array.isArray(data?.[1]) ? data[1] : [];
    for (const block of dictBlocks) {
      const terms: any[] = Array.isArray(block?.[1]) ? block[1] : [];
      for (const term of terms) {
        const clean = String(term || '').trim();
        if (
          clean &&
          clean.toLowerCase() !== translatedText.toLowerCase() &&
          !alternatives.includes(clean)
        ) {
          alternatives.push(clean);
          if (alternatives.length >= 4) break;
        }
      }
      if (alternatives.length >= 4) break;
    }

    // Parse Google dt=ss synonyms (d[11]) prioritizing standard unlabelled clusters
    const googleSynonyms: string[] = [];
    const ssBlocks: any[] = Array.isArray(data?.[11]) ? data[11] : [];
    const rankedLists: Array<{ priority: number; words: string[] }> = [];
    for (const posBlock of ssBlocks) {
      const clusters: any[] = Array.isArray(posBlock?.[1]) ? posBlock[1] : [];
      for (const cluster of clusters) {
        const words: string[] = Array.isArray(cluster?.[0]) ? cluster[0] : [];
        const tags: any[] = Array.isArray(cluster?.[2]) ? cluster[2] : [];
        const tagText = tags.flat().join(' ').toLowerCase();
        const isObscure = /rare|archaic|dated|informal|literary|vulgar/.test(tagText);
        rankedLists.push({ priority: isObscure ? 1 : 0, words });
      }
    }
    rankedLists.sort((a, b) => a.priority - b.priority);
    for (const grp of rankedLists) {
      for (const w of grp.words) {
        const clean = String(w || '').trim().toLowerCase();
        if (clean && clean !== text.trim().toLowerCase() && !googleSynonyms.includes(clean)) {
          googleSynonyms.push(clean);
          if (googleSynonyms.length >= 6) break;
        }
      }
      if (googleSynonyms.length >= 6) break;
    }

    const detected: LangCode =
      data?.[2] === 'bn' || data?.[2] === 'en'
        ? data[2]
        : BENGALI_CHAR_RE.test(text)
          ? 'bn'
          : 'en';

    return {
      translatedText,
      sourceLang: detected,
      targetLang: tl,
      alternatives,
      googleSynonyms,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchDirectRelations(word: string): Promise<WordRelations> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 2200);
  try {
    const [dmSynRes, dmAntRes, dictRes] = await Promise.allSettled([
      fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word)}&max=8`, {
        signal: ctl.signal,
      }).then((r) => (r.ok ? r.json() : [])),
      fetch(`https://api.datamuse.com/words?rel_ant=${encodeURIComponent(word)}&max=8`, {
        signal: ctl.signal,
      }).then((r) => (r.ok ? r.json() : [])),
      fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
        signal: ctl.signal,
      }).then((r) => (r.ok ? r.json() : [])),
    ]);

    let syns: string[] = [];
    let ants: string[] = [];

    if (dictRes.status === 'fulfilled' && Array.isArray(dictRes.value)) {
      const dSyns: string[] = [];
      const dAnts: string[] = [];
      for (const entry of dictRes.value) {
        for (const m of entry?.meanings || []) {
          if (Array.isArray(m?.synonyms)) dSyns.push(...m.synonyms);
          if (Array.isArray(m?.antonyms)) dAnts.push(...m.antonyms);
          for (const def of m?.definitions || []) {
            if (Array.isArray(def?.synonyms)) dSyns.push(...def.synonyms);
            if (Array.isArray(def?.antonyms)) dAnts.push(...def.antonyms);
          }
        }
      }
      syns = mergeUniqueWords(syns, dSyns, word, 4);
      ants = mergeUniqueWords(ants, dAnts, word, 4);
    }

    if (dmSynRes.status === 'fulfilled' && Array.isArray(dmSynRes.value)) {
      syns = mergeUniqueWords(syns, dmSynRes.value.map((x: any) => x?.word), word, 4);
    }
    if (dmAntRes.status === 'fulfilled' && Array.isArray(dmAntRes.value)) {
      ants = mergeUniqueWords(ants, dmAntRes.value.map((x: any) => x?.word), word, 4);
    }

    return { synonyms: syns, antonyms: ants };
  } finally {
    window.clearTimeout(timer);
  }
}

export default function FloatingTranslator() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [autoDetect, setAutoDetect] = useState(true);
  const [sourceLang, setSourceLang] = useState<LangCode>('en');
  const [targetLang, setTargetLang] = useState<LangCode>('bn');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [synonyms, setSynonyms] = useState<string[]>([]);
  const [antonyms, setAntonyms] = useState<string[]>([]);
  const [relationsBusy, setRelationsBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const reqSeqRef = useRef(0);

  const loadRelationsForWord = useCallback(
    async (word: string, seedSyns: string[], seq: number) => {
      const cached = relationsCache.get(word);
      if (cached) {
        if (seq === reqSeqRef.current) {
          setSynonyms(cached.synonyms);
          setAntonyms(cached.antonyms);
          setRelationsBusy(false);
        }
        return;
      }

      let curSyns = mergeUniqueWords([], seedSyns, word, 4);
      let curAnts: string[] = [];
      if (seq === reqSeqRef.current) {
        setSynonyms(curSyns);
        setAntonyms([]);
        setRelationsBusy(true);
      }

      try {
        const direct = await fetchDirectRelations(word);
        if (seq !== reqSeqRef.current) return;
        curSyns = mergeUniqueWords(curSyns, direct.synonyms, word, 4);
        curAnts = mergeUniqueWords(curAnts, direct.antonyms, word, 4);
        setSynonyms(curSyns);
        setAntonyms(curAnts);
      } catch {}

      if (curSyns.length < 4 || curAnts.length < 4) {
        try {
          const serverRel = await apiFetch<{ synonyms?: string[]; antonyms?: string[] }>(
            '/translate/relations',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ word }),
            },
          );
          if (seq !== reqSeqRef.current) return;
          if (Array.isArray(serverRel?.synonyms)) {
            curSyns = mergeUniqueWords(curSyns, serverRel.synonyms, word, 4);
          }
          if (Array.isArray(serverRel?.antonyms)) {
            curAnts = mergeUniqueWords(curAnts, serverRel.antonyms, word, 4);
          }
          setSynonyms(curSyns);
          setAntonyms(curAnts);
        } catch {}
      }

      if (curSyns.length > 0 || curAnts.length > 0) {
        if (relationsCache.size >= 300) {
          const oldest = relationsCache.keys().next().value;
          if (oldest) relationsCache.delete(oldest);
        }
        relationsCache.set(word, { synonyms: curSyns, antonyms: curAnts });
      }
      if (seq === reqSeqRef.current) {
        setRelationsBusy(false);
      }
    },
    [],
  );

  const runTranslate = useCallback(
    async (rawText: string, sl: LangCode | 'auto', tl: LangCode) => {
      const clean = rawText.trim();
      if (!clean) {
        reqSeqRef.current += 1;
        setOutputText('');
        setAlternatives([]);
        setSynonyms([]);
        setAntonyms([]);
        setRelationsBusy(false);
        setErrorMsg('');
        setBusy(false);
        return;
      }

      const resolvedSl: LangCode =
        sl === 'auto' ? (BENGALI_CHAR_RE.test(clean) ? 'bn' : 'en') : sl;
      const resolvedTl: LangCode = resolvedSl === tl ? (resolvedSl === 'bn' ? 'en' : 'bn') : tl;
      const cacheKey = `${resolvedSl}:${resolvedTl}:${clean}`;
      const seq = ++reqSeqRef.current;

      const applyFinalResult = (res: TranslateResult) => {
        setOutputText(res.translatedText);
        setAlternatives(res.alternatives);
        setBusy(false);
        const lookupWord = extractLookupEnglishWord(clean, res.translatedText, res.sourceLang);
        if (lookupWord) {
          void loadRelationsForWord(lookupWord, res.googleSynonyms || [], seq);
        } else {
          setSynonyms([]);
          setAntonyms([]);
          setRelationsBusy(false);
        }
      };

      const cached = clientCache.get(cacheKey);
      if (cached) {
        setErrorMsg('');
        applyFinalResult(cached);
        return;
      }

      setBusy(true);
      setErrorMsg('');
      setSynonyms([]);
      setAntonyms([]);

      const remember = (res: TranslateResult) => {
        if (clientCache.size >= 300) {
          const oldest = clientCache.keys().next().value;
          if (oldest) clientCache.delete(oldest);
        }
        clientCache.set(cacheKey, res);
      };

      try {
        const direct = await translateDirectGoogle(clean, sl === 'auto' ? 'auto' : resolvedSl, resolvedTl);
        if (seq !== reqSeqRef.current) return;
        remember(direct);
        applyFinalResult(direct);
        return;
      } catch {
        // Fallback to backend API if browser blocks direct Google Translate endpoint
      }

      try {
        const res = await apiFetch<TranslateResult>('/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            sourceLang: sl,
            targetLang: resolvedTl,
          }),
        });
        if (seq !== reqSeqRef.current) return;
        const normalized: TranslateResult = {
          translatedText: res.translatedText || '',
          sourceLang: res.sourceLang || resolvedSl,
          targetLang: res.targetLang || resolvedTl,
          alternatives: Array.isArray(res.alternatives) ? res.alternatives : [],
        };
        remember(normalized);
        applyFinalResult(normalized);
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setErrorMsg(err?.message || 'Could not translate right now.');
        setBusy(false);
      }
    },
    [loadRelationsForWord],
  );

  // Instant 150ms debounced translation while typing
  useEffect(() => {
    if (!open) return;
    const clean = inputText.trim();
    if (!clean) {
      reqSeqRef.current += 1;
      setOutputText('');
      setAlternatives([]);
      setSynonyms([]);
      setAntonyms([]);
      setRelationsBusy(false);
      setErrorMsg('');
      setBusy(false);
      return;
    }

    let effSl: LangCode = sourceLang;
    let effTl: LangCode = targetLang;
    if (autoDetect) {
      const isBn = BENGALI_CHAR_RE.test(clean);
      effSl = isBn ? 'bn' : 'en';
      effTl = isBn ? 'en' : 'bn';
      if (effSl !== sourceLang) setSourceLang(effSl);
      if (effTl !== targetLang) setTargetLang(effTl);
    }

    const timer = window.setTimeout(() => {
      runTranslate(clean, autoDetect ? 'auto' : effSl, effTl);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [inputText, autoDetect, sourceLang, targetLang, open, runTranslate]);

  useEffect(() => {
    const onExternalTranslate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string }>).detail;
      const snippet = String(detail?.text || '').trim();
      setOpen(true);
      if (snippet) {
        setAutoDetect(true);
        setInputText(snippet);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
    };
    window.addEventListener('supermoc:translate', onExternalTranslate);
    return () => window.removeEventListener('supermoc:translate', onExternalTranslate);
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => textareaRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, [open]);

  function handleSwapLanguages() {
    setAutoDetect(false);
    const nextSl = targetLang;
    const nextTl = sourceLang;
    setSourceLang(nextSl);
    setTargetLang(nextTl);
    if (outputText.trim()) {
      const prevOut = outputText;
      setInputText(prevOut);
      setOutputText(inputText);
    }
  }

  function handleCopy() {
    if (!outputText.trim()) return;
    navigator.clipboard?.writeText(outputText).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  }

  function handleSpeak(text: string, lang: LangCode) {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    } catch {}
  }

  function handleClear() {
    reqSeqRef.current += 1;
    setInputText('');
    setOutputText('');
    setAlternatives([]);
    setSynonyms([]);
    setAntonyms([]);
    setRelationsBusy(false);
    setErrorMsg('');
    setBusy(false);
    textareaRef.current?.focus();
  }

  function handlePickWord(word: string) {
    setAutoDetect(false);
    setSourceLang('en');
    setTargetLang('bn');
    setInputText(word);
  }

  const hasWordRelations = synonyms.length > 0 || antonyms.length > 0 || relationsBusy;

  if (pathname === '/' || pathname === '/login') {
    return null;
  }

  return (
    <div className="floating-translator-root" aria-live="polite">
      <AnimatePresence>
        {open && (
          <motion.section
            key="apple-note-translator"
            className="apple-tr-sheet"
            role="dialog"
            aria-label="Translate"
            aria-modal="false"
            initial={{ opacity: 0, scale: 0.12, x: 16, y: 18, borderRadius: 28 }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0, borderRadius: 22 }}
            exit={{ opacity: 0, scale: 0.12, x: 16, y: 18, borderRadius: 28 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.68 }}
            style={{ transformOrigin: 'bottom right' }}
          >
            {/* Minimal Apple Popover Top Strip */}
            <div className="apple-tr-top">
              <div className="apple-tr-top-left">
                <span className="apple-tr-title">Translate</span>
                <button
                  type="button"
                  className={`apple-tr-auto ${autoDetect ? 'on' : ''}`}
                  onClick={() => setAutoDetect((v) => !v)}
                  title="Auto detect Bangla or English"
                >
                  Auto
                </button>
              </div>
              <button
                type="button"
                className="apple-tr-close"
                onClick={() => setOpen(false)}
                title="Minimize"
                aria-label="Minimize translator"
              >
                <X size={14} strokeWidth={2.2} />
              </button>
            </div>

            {/* Source Input Pane */}
            <div className="apple-tr-pane">
              <div className="apple-tr-pane-head">
                <span className="apple-tr-lang">
                  {sourceLang === 'bn' ? 'বাংলা' : 'English'}
                </span>
                <div className="apple-tr-actions">
                  {inputText && (
                    <>
                      <button
                        type="button"
                        className="apple-tr-icon"
                        onClick={() => handleSpeak(inputText, sourceLang)}
                        title="Speak"
                        aria-label="Speak source text"
                      >
                        <Volume2 size={14} strokeWidth={1.85} />
                      </button>
                      <button
                        type="button"
                        className="apple-tr-icon"
                        onClick={handleClear}
                        title="Clear"
                        aria-label="Clear text"
                      >
                        <X size={13} strokeWidth={2} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <textarea
                ref={textareaRef}
                className="apple-tr-textarea"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    runTranslate(inputText, autoDetect ? 'auto' : sourceLang, targetLang);
                  }
                }}
                placeholder={
                  sourceLang === 'bn' ? 'বাংলা লিখুন...' : 'Enter word or sentence'
                }
                rows={2}
                maxLength={5000}
              />
            </div>

            {/* Hairline Divider + Centered Swap Circle */}
            <div className="apple-tr-divider">
              <button
                type="button"
                className="apple-tr-swap"
                onClick={handleSwapLanguages}
                title="Swap English and Bangla"
                aria-label="Swap languages"
              >
                <ArrowUpDown size={13} strokeWidth={2} />
              </button>
            </div>

            {/* Target Output Pane */}
            <div className="apple-tr-pane apple-tr-pane-out">
              <div className="apple-tr-pane-head">
                <span className="apple-tr-lang accent">
                  {targetLang === 'bn' ? 'বাংলা' : 'English'}
                </span>
                <div className="apple-tr-actions">
                  {busy && <span className="apple-tr-dot-pulse" aria-hidden="true" />}
                  {outputText && (
                    <>
                      <button
                        type="button"
                        className="apple-tr-icon"
                        onClick={() => handleSpeak(outputText, targetLang)}
                        title="Speak translation"
                        aria-label="Speak translation"
                      >
                        <Volume2 size={14} strokeWidth={1.85} />
                      </button>
                      <button
                        type="button"
                        className="apple-tr-icon"
                        onClick={handleCopy}
                        title="Copy"
                        aria-label="Copy translation"
                      >
                        {copied ? (
                          <Check size={14} strokeWidth={2.2} color="#16a34a" />
                        ) : (
                          <Copy size={13.5} strokeWidth={1.85} />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {errorMsg ? (
                <div className="apple-tr-err">{errorMsg}</div>
              ) : outputText ? (
                <div className="apple-tr-out-text">{outputText}</div>
              ) : (
                <div className="apple-tr-placeholder">
                  {busy ? 'Translating...' : 'Translation'}
                </div>
              )}

              {alternatives.length > 0 && (
                <div className="apple-tr-alts">
                  {alternatives.map((alt) => (
                    <span key={alt} className="apple-tr-alt">
                      {alt}
                    </span>
                  ))}
                </div>
              )}

              {hasWordRelations && outputText && (
                <div className="apple-tr-rel-box">
                  <div className="apple-tr-rel-row">
                    <span className="apple-tr-rel-lbl syn">Synonyms</span>
                    <div className="apple-tr-rel-pills">
                      {synonyms.length > 0 ? (
                        synonyms.map((w) => (
                          <button
                            key={w}
                            type="button"
                            className="apple-tr-rel-pill syn"
                            onClick={() => handlePickWord(w)}
                            title={`Look up "${w}"`}
                          >
                            {w}
                          </button>
                        ))
                      ) : (
                        <span className="apple-tr-rel-loading">Loading...</span>
                      )}
                    </div>
                  </div>

                  <div className="apple-tr-rel-row">
                    <span className="apple-tr-rel-lbl ant">Antonyms</span>
                    <div className="apple-tr-rel-pills">
                      {antonyms.length > 0 ? (
                        antonyms.map((w) => (
                          <button
                            key={w}
                            type="button"
                            className="apple-tr-rel-pill ant"
                            onClick={() => handlePickWord(w)}
                            title={`Look up "${w}"`}
                          >
                            {w}
                          </button>
                        ))
                      ) : relationsBusy ? (
                        <span className="apple-tr-rel-loading">Loading...</span>
                      ) : (
                        <span className="apple-tr-rel-loading">—</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Clean Apple Corner Trigger */}
      <motion.button
        type="button"
        className={`floating-translator-fab ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.92 }}
        transition={{ type: 'spring', stiffness: 460, damping: 28 }}
        title={open ? 'Close Translate' : 'Translate (EN ⇄ বাংলা)'}
        aria-label={open ? 'Close Translate' : 'Open Bangla-English Translate'}
        aria-expanded={open}
      >
        <Languages size={19} strokeWidth={1.9} />
      </motion.button>
    </div>
  );
}
