'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Languages,
  Loader2,
  Minimize2,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

type LangCode = 'en' | 'bn';

interface TranslateResponse {
  translatedText: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  alternatives?: string[];
  provider?: string;
}

const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;

export default function FloatingTranslator() {
  const [open, setOpen] = useState(false);
  const [autoDetect, setAutoDetect] = useState(true);
  const [sourceLang, setSourceLang] = useState<LangCode>('en');
  const [targetLang, setTargetLang] = useState<LangCode>('bn');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [detectedLang, setDetectedLang] = useState<LangCode>('en');
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const reqSeqRef = useRef(0);

  const runTranslate = useCallback(
    async (text: string, sl: LangCode | 'auto', tl: LangCode) => {
      const clean = text.trim();
      if (!clean) {
        reqSeqRef.current += 1;
        setOutputText('');
        setAlternatives([]);
        setErrorMsg('');
        setBusy(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      setBusy(true);
      setErrorMsg('');
      try {
        const res = await apiFetch<TranslateResponse>('/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            sourceLang: sl,
            targetLang: tl,
          }),
        });
        if (seq !== reqSeqRef.current) return;
        setOutputText(res.translatedText || '');
        setDetectedLang(res.sourceLang || (BENGALI_CHAR_RE.test(clean) ? 'bn' : 'en'));
        setTargetLang(res.targetLang || tl);
        setAlternatives(Array.isArray(res.alternatives) ? res.alternatives : []);
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        setErrorMsg(err?.message || 'অনুবাদ করা যায়নি, আবার চেষ্টা করুন।');
      } finally {
        if (seq === reqSeqRef.current) {
          setBusy(false);
        }
      }
    },
    [],
  );

  // Auto-detect source direction while typing when Auto mode is enabled
  useEffect(() => {
    if (!open) return;
    const clean = inputText.trim();
    if (!clean) {
      setOutputText('');
      setAlternatives([]);
      setErrorMsg('');
      return;
    }

    let effSl: LangCode = sourceLang;
    let effTl: LangCode = targetLang;
    if (autoDetect) {
      const isBn = BENGALI_CHAR_RE.test(clean);
      effSl = isBn ? 'bn' : 'en';
      effTl = isBn ? 'en' : 'bn';
      setSourceLang(effSl);
      setTargetLang(effTl);
    }

    const timer = window.setTimeout(() => {
      runTranslate(clean, autoDetect ? 'auto' : effSl, effTl);
    }, 360);

    return () => window.clearTimeout(timer);
  }, [inputText, autoDetect, sourceLang, targetLang, open, runTranslate]);

  // Allow any page/selection toolbar to open & translate a highlighted snippet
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
    if (open) {
      const t = window.setTimeout(() => textareaRef.current?.focus(), 140);
      return () => window.clearTimeout(t);
    }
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
      window.setTimeout(() => setCopied(false), 1500);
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
    setInputText('');
    setOutputText('');
    setAlternatives([]);
    setErrorMsg('');
    textareaRef.current?.focus();
  }

  const effectiveSource = autoDetect ? detectedLang : sourceLang;

  return (
    <div className="floating-translator-root" aria-live="polite">
      <AnimatePresence>
        {open && (
          <motion.section
            key="apple-note-translator"
            className="apple-note-card"
            role="dialog"
            aria-label="Quick Bangla and English Translator"
            aria-modal="false"
            initial={{ opacity: 0, scale: 0.14, x: 18, y: 20, borderRadius: 30 }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0, borderRadius: 20 }}
            exit={{ opacity: 0, scale: 0.14, x: 18, y: 20, borderRadius: 30 }}
            transition={{ type: 'spring', stiffness: 430, damping: 32, mass: 0.72 }}
            style={{ transformOrigin: 'bottom right' }}
          >
            {/* Apple Notes Warm Golden Title Bar */}
            <div className="apple-note-header">
              <div className="apple-note-title-wrap">
                <span className="apple-note-badge" aria-hidden="true">
                  <Languages size={14} strokeWidth={2.1} />
                </span>
                <div>
                  <div className="apple-note-title">Quick Note Translator</div>
                  <div className="apple-note-subtitle">
                    {autoDetect ? 'Auto Detect · EN ⇄ বাংলা' : `${sourceLang === 'en' ? 'English' : 'বাংলা'} → ${targetLang === 'bn' ? 'বাংলা' : 'English'}`}
                  </div>
                </div>
              </div>

              <div className="apple-note-hd-actions">
                <button
                  type="button"
                  className={`apple-note-chip ${autoDetect ? 'on' : ''}`}
                  onClick={() => setAutoDetect((v) => !v)}
                  title="Auto detect Bangla or English"
                >
                  <Sparkles size={11} />
                  <span>Auto</span>
                </button>
                <button
                  type="button"
                  className="apple-note-icon-btn"
                  onClick={() => setOpen(false)}
                  title="Shrink to corner"
                  aria-label="Shrink translator"
                >
                  <Minimize2 size={15} strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* Language Direction Bar */}
            <div className="apple-note-langbar">
              <button
                type="button"
                className="apple-note-lang-pill active"
                onClick={() => {
                  const nextSl: LangCode = effectiveSource === 'en' ? 'bn' : 'en';
                  setAutoDetect(false);
                  setSourceLang(nextSl);
                  setTargetLang(nextSl === 'en' ? 'bn' : 'en');
                }}
                title="Click to switch direction"
              >
                {effectiveSource === 'bn' ? 'বাংলা' : 'English'}
              </button>

              <button
                type="button"
                className="apple-note-swap-btn"
                onClick={handleSwapLanguages}
                title="Swap languages"
                aria-label="Swap source and target languages"
              >
                <ArrowLeftRight size={14} strokeWidth={2} />
              </button>

              <button
                type="button"
                className="apple-note-lang-pill active"
                onClick={handleSwapLanguages}
                title="Click to swap target language"
              >
                {(autoDetect ? (effectiveSource === 'bn' ? 'en' : 'bn') : targetLang) === 'bn'
                  ? 'বাংলা'
                  : 'English'}
              </button>
            </div>

            {/* Ruled Note Input Area */}
            <div className="apple-note-body">
              <div className="apple-note-input-box">
                <textarea
                  ref={textareaRef}
                  className="apple-note-textarea"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      runTranslate(inputText, autoDetect ? 'auto' : sourceLang, targetLang);
                    }
                  }}
                  placeholder={
                    effectiveSource === 'bn'
                      ? 'এখানে বাংলা লিখুন বা পেস্ট করুন...'
                      : 'Type or paste English word or sentence...'
                  }
                  rows={3}
                  maxLength={5000}
                />
                <div className="apple-note-box-footer">
                  <span className="apple-note-char">{inputText.length}/5000</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {inputText && (
                      <>
                        <button
                          type="button"
                          className="apple-note-mini-btn"
                          onClick={() => handleSpeak(inputText, effectiveSource)}
                          title="Listen"
                        >
                          <Volume2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="apple-note-mini-btn"
                          onClick={handleClear}
                          title="Clear text"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="apple-note-translate-btn"
                      disabled={!inputText.trim() || busy}
                      onClick={() =>
                        runTranslate(inputText, autoDetect ? 'auto' : sourceLang, targetLang)
                      }
                    >
                      {busy ? <Loader2 size={12} className="spin" /> : null}
                      <span>Translate</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Translated Output Paper */}
              <div className="apple-note-output-box">
                <div className="apple-note-output-top">
                  <span className="apple-note-output-lbl">
                    {targetLang === 'bn' ? 'বাংলা অনুবাদ' : 'English Translation'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {outputText && (
                      <>
                        <button
                          type="button"
                          className="apple-note-mini-btn"
                          onClick={() => handleSpeak(outputText, targetLang)}
                          title="Listen translation"
                        >
                          <Volume2 size={13} />
                        </button>
                        <button
                          type="button"
                          className="apple-note-mini-btn"
                          onClick={handleCopy}
                          title="Copy translation"
                        >
                          {copied ? <Check size={13} color="var(--ok)" /> : <Copy size={13} />}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {errorMsg ? (
                  <div className="apple-note-error">{errorMsg}</div>
                ) : outputText ? (
                  <div className="apple-note-output-text">{outputText}</div>
                ) : (
                  <div className="apple-note-placeholder">
                    {busy ? 'অনুবাদ হচ্ছে...' : 'অনুবাদ এখানে দেখাবে...'}
                  </div>
                )}

                {alternatives.length > 0 && (
                  <div className="apple-note-alts">
                    {alternatives.map((alt) => (
                      <span key={alt} className="apple-note-alt-pill">
                        {alt}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Corner Floating Anchor Icon */}
      <motion.button
        type="button"
        className={`floating-translator-fab ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        transition={{ type: 'spring', stiffness: 460, damping: 28 }}
        title={open ? 'Shrink translator note' : 'Open Bangla ⇄ English Translator'}
        aria-label={open ? 'Shrink translator note' : 'Open Bangla to English Translator'}
        aria-expanded={open}
      >
        <Languages size={20} strokeWidth={2.05} />
        <span className="floating-translator-tag">অ/A</span>
      </motion.button>
    </div>
  );
}
