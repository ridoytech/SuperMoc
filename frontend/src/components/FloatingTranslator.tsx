'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
}

const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;
const clientCache = new Map<string, TranslateResult>();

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
      `&sl=${sl}&tl=${tl}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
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
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export default function FloatingTranslator() {
  const [open, setOpen] = useState(false);
  const [autoDetect, setAutoDetect] = useState(true);
  const [sourceLang, setSourceLang] = useState<LangCode>('en');
  const [targetLang, setTargetLang] = useState<LangCode>('bn');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const reqSeqRef = useRef(0);

  const runTranslate = useCallback(
    async (rawText: string, sl: LangCode | 'auto', tl: LangCode) => {
      const clean = rawText.trim();
      if (!clean) {
        reqSeqRef.current += 1;
        setOutputText('');
        setAlternatives([]);
        setErrorMsg('');
        setBusy(false);
        return;
      }

      const resolvedSl: LangCode =
        sl === 'auto' ? (BENGALI_CHAR_RE.test(clean) ? 'bn' : 'en') : sl;
      const resolvedTl: LangCode = resolvedSl === tl ? (resolvedSl === 'bn' ? 'en' : 'bn') : tl;
      const cacheKey = `${resolvedSl}:${resolvedTl}:${clean}`;
      const cached = clientCache.get(cacheKey);
      if (cached) {
        setOutputText(cached.translatedText);
        setAlternatives(cached.alternatives);
        setErrorMsg('');
        setBusy(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      setBusy(true);
      setErrorMsg('');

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
        setOutputText(direct.translatedText);
        setAlternatives(direct.alternatives);
        setBusy(false);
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
        setOutputText(normalized.translatedText);
        setAlternatives(normalized.alternatives);
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setErrorMsg(err?.message || 'Could not translate right now.');
      } finally {
        if (seq === reqSeqRef.current) {
          setBusy(false);
        }
      }
    },
    [],
  );

  // Instant 150ms debounced translation while typing
  useEffect(() => {
    if (!open) return;
    const clean = inputText.trim();
    if (!clean) {
      reqSeqRef.current += 1;
      setOutputText('');
      setAlternatives([]);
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
    setErrorMsg('');
    setBusy(false);
    textareaRef.current?.focus();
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
                  sourceLang === 'bn' ? 'বাংলা লিখুন...' : 'Enter text'
                }
                rows={3}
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
