'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  Loader2,
  Mic,
  PenLine,
  Play,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { apiFetch, fmtTime, getAuthUser, MODULE_CATALOG, ModuleKey } from '@/lib/api';
import TestCreatorPanel from '@/components/TestCreatorPanel';
import TenMinLogo, { TEN_MIN_RED, TEN_MIN_RED_BORDER, TEN_MIN_RED_SOFT } from '@/components/TenMinLogo';
import { useConfirm, useToast } from '@/components/UiFeedback';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';

const MODULE_ICONS: Record<ModuleKey, any> = {
  LISTENING: Headphones,
  READING: BookOpen,
  WRITING: PenLine,
  SPEAKING: Mic,
};

export default function ModuleLibraryPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params?.module || 'listening').toLowerCase();
  const currentMod = MODULE_CATALOG.find((m) => m.slug === slug) || MODULE_CATALOG[0];

  const toast = useToast();
  const confirmDialog = useConfirm();
  const [tests, setTests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'LIBRARY' | 'CUSTOM'>('ALL');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Private 10 Minute School card state (Listening module only)
  const [tenMinStatus, setTenMinStatus] = useState<'NONE' | 'OFFERED' | 'REQUESTED' | 'APPROVED' | 'REJECTED'>('NONE');
  const [tenMinLectures, setTenMinLectures] = useState<any[]>([]);
  const [tenMinExpanded, setTenMinExpanded] = useState(false);
  const [tenMinBusy, setTenMinBusy] = useState(false);
  const [openLectureId, setOpenLectureId] = useState<string | null>(null);

  async function loadModuleTests() {
    setLoading(true);
    const auth = getAuthUser();
    try {
      const data = await apiFetch<any[]>(`/tests?module=${currentMod.key}`);
      // Defensively keep private 10 Minute School papers out of the regular Cambridge list
      const publicTests = (data || []).filter(
        (t) => t.isPublic !== false && !String(t.book?.slug || '').startsWith('10ms-'),
      );
      setTests(publicTests);
    } catch {
      setTests([]);
    } finally {
      setLoading(false);
    }

    if (currentMod.key === 'LISTENING' && auth?.id) {
      try {
        const st = await apiFetch<any>(`/ten-min/status?userId=${auth.id}`);
        const cur = st?.status || 'NONE';
        setTenMinStatus(cur);
        if (cur === 'APPROVED') {
          const mods = await apiFetch<any>(`/ten-min/modules?userId=${auth.id}`);
          const lecs = mods?.lectures || [];
          setTenMinLectures(lecs);
          if (lecs.length > 0 && !openLectureId) {
            setOpenLectureId(lecs[0].id);
          }
        } else {
          setTenMinLectures([]);
        }
      } catch {
        setTenMinStatus('NONE');
        setTenMinLectures([]);
      }
    } else {
      setTenMinStatus('NONE');
      setTenMinLectures([]);
    }
  }

  async function handleRequestTenMin() {
    const auth = getAuthUser();
    if (!auth || tenMinBusy) return;
    setTenMinBusy(true);
    try {
      const res = await apiFetch<any>('/ten-min/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: auth.id }),
      });
      setTenMinStatus(res?.status || 'REQUESTED');
      toast.success('10 Minute School content request sent to Admin!');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to send request.');
    } finally {
      setTenMinBusy(false);
    }
  }

  useEffect(() => {
    if (!getAuthUser()) {
      router.replace('/');
      return;
    }
    loadModuleTests();
  }, [currentMod.key, router]);

  async function handleDeleteCustom(id: number, title: string) {
    if (deletingId !== null) return;
    const ok = await confirmDialog({
      title: 'Delete custom paper?',
      message: `Remove "${title}" from your local library?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(id);
    try {
      await apiFetch(`/tests/${id}`, { method: 'DELETE' });
      toast.success(`Deleted "${title}".`);
      await loadModuleTests();
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  }

  const filtered = tests.filter((t) => {
    if (originFilter !== 'ALL' && t.origin !== originFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hitTitle = String(t.title || '').toLowerCase().includes(q);
      const hitBook = String(t.book?.title || '').toLowerCase().includes(q);
      if (!hitTitle && !hitBook) return false;
    }
    return true;
  });

  const Icon = MODULE_ICONS[currentMod.key];

  return (
    <main className="page">
      {/* Top App Navigation Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <Link
          href="/hub"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            color: 'var(--a)',
            fontSize: 15,
            fontWeight: 500,
          }}
        >
          <ChevronLeft size={20} strokeWidth={2} />
          <span>Modules</span>
        </Link>

        <div className="seg scroll-strip" style={{ maxWidth: '100%' }}>
          {MODULE_CATALOG.map((m) => (
            <Link
              key={m.key}
              href={`/modules/${m.slug}`}
              className={m.key === currentMod.key ? 'on' : ''}
              style={{ whiteSpace: 'nowrap', flex: 'none' }}
            >
              {m.label}
            </Link>
          ))}
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm btn-pill"
          onClick={() => setSheetOpen(true)}
        >
          <Plus size={15} strokeWidth={2.2} />
          <span>Add Custom</span>
        </button>
      </div>

      {/* Large iOS Title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <div className="squircle-icon filled" style={{ width: 42, height: 42, borderRadius: 12 }}>
          <Icon size={20} strokeWidth={2} />
        </div>
        <div>
          <h1 className="app-title" style={{ fontSize: 30 }}>
            {currentMod.label}
          </h1>
          <div style={{ fontSize: 13, color: 'var(--mut)' }}>{currentMod.durationLabel}</div>
        </div>
      </div>

      {/* iOS Search + Filter Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div className="ios-search">
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--mut)',
            }}
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${currentMod.label} papers`}
          />
        </div>

        <div className="seg">
          {(['ALL', 'LIBRARY', 'CUSTOM'] as const).map((org) => {
            const active = originFilter === org;
            return (
              <button
                key={org}
                type="button"
                className={active ? 'on' : ''}
                style={{ position: 'relative', background: 'transparent' }}
                onClick={() => setOriginFilter(org)}
              >
                {active && (
                  <motion.span
                    layoutId="module-origin-pill"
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
                <span style={{ position: 'relative', zIndex: 1 }}>
                  {org === 'ALL' ? `All (${tests.length})` : org === 'LIBRARY' ? 'Library' : 'Custom'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Private 10 Minute School Card (Listening only, visible only after Admin offers/approves) */}
      {currentMod.key === 'LISTENING' &&
        (tenMinStatus === 'OFFERED' || tenMinStatus === 'REQUESTED' || tenMinStatus === 'APPROVED') && (
          <section style={{ marginBottom: 22 }}>
            <div className="section-lbl" style={{ color: TEN_MIN_RED }}>
              10 Minute School · Private Listening
            </div>
            <div
              className="card"
              style={{
                padding: '16px 18px',
                borderRadius: 20,
                border: '1px solid rgba(255, 255, 255, 0.18)',
                background: 'linear-gradient(135deg, #EC2128 0%, #b7151b 100%)',
                color: '#ffffff',
                boxShadow: '0 10px 28px -10px rgba(236, 33, 40, 0.45)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                  <div
                    style={{
                      background: '#ffffff',
                      padding: '8px 11px',
                      borderRadius: 12,
                      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.14)',
                      flex: 'none',
                    }}
                  >
                    <TenMinLogo height={24} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16.5, fontWeight: 700, letterSpacing: '-0.02em', color: '#ffffff' }}>
                        10 Minute School Listening
                      </strong>
                      <span
                        className="badge"
                        style={{
                          background: 'rgba(255, 255, 255, 0.18)',
                          color: '#ffffff',
                          borderColor: 'rgba(255, 255, 255, 0.28)',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      >
                        Private
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'rgba(255, 255, 255, 0.85)', marginTop: 2 }}>
                      {tenMinStatus === 'OFFERED'
                        ? 'Request access to unlock Lecture 2 & Lecture 3 practice sets'
                        : tenMinStatus === 'REQUESTED'
                          ? 'Request sent — waiting for Admin approval'
                          : tenMinLectures
                              .map((l) => {
                                const cnt = (l.categories || []).reduce((s: number, c: any) => s + (c.tests?.length || 0), 0);
                                return `Lecture ${l.number} (${cnt})`;
                              })
                              .join(' · ') || 'Lecture-by-lecture Listening practices'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none', flexWrap: 'wrap' }}>
                  {tenMinStatus === 'OFFERED' && (
                    <button
                      type="button"
                      disabled={tenMinBusy}
                      onClick={handleRequestTenMin}
                      className="btn btn-sm btn-pill"
                      style={{
                        background: '#ffffff',
                        color: TEN_MIN_RED,
                        fontWeight: 700,
                        padding: '9px 16px',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.16)',
                      }}
                    >
                      <Send size={13} />
                      <span>{tenMinBusy ? 'Requesting...' : 'Request 10 Min Contents'}</span>
                    </button>
                  )}
                  {tenMinStatus === 'REQUESTED' && (
                    <span
                      className="badge"
                      style={{
                        background: 'rgba(255, 255, 255, 0.18)',
                        color: '#ffffff',
                        borderColor: 'rgba(255, 255, 255, 0.28)',
                        padding: '6px 12px',
                        fontWeight: 600,
                      }}
                    >
                      <Clock size={13} />
                      <span>Waiting Approval</span>
                    </span>
                  )}
                  {tenMinStatus === 'APPROVED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setTenMinExpanded((v) => !v)}
                        className="btn btn-sm btn-pill"
                        style={{
                          background: '#ffffff',
                          color: TEN_MIN_RED,
                          fontWeight: 700,
                          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.14)',
                        }}
                      >
                        <span>{tenMinExpanded ? 'Hide Lectures' : 'View Lectures'}</span>
                        {tenMinExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                      <Link
                        href="/ten-minute"
                        className="btn btn-sm btn-pill"
                        style={{
                          background: 'rgba(255, 255, 255, 0.16)',
                          color: '#ffffff',
                          border: '1px solid rgba(255, 255, 255, 0.3)',
                          fontWeight: 600,
                        }}
                      >
                        Full Portal
                      </Link>
                    </>
                  )}
                </div>
              </div>

              {/* Expanded lecture-by-lecture practices inside Listening */}
              <AnimatePresence initial={false}>
                {tenMinStatus === 'APPROVED' && tenMinExpanded && tenMinLectures.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22, ease: EASE_APPLE }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div
                      style={{
                        marginTop: 14,
                        paddingTop: 14,
                        borderTop: '1px solid rgba(255, 255, 255, 0.2)',
                        display: 'grid',
                        gap: 12,
                      }}
                    >
                      {/* Lecture switcher tabs */}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {tenMinLectures.map((lec) => {
                          const isOpen = openLectureId === lec.id;
                          const cnt = (lec.categories || []).reduce((s: number, c: any) => s + (c.tests?.length || 0), 0);
                          return (
                            <button
                              key={lec.id}
                              type="button"
                              onClick={() => setOpenLectureId(lec.id)}
                              className="btn btn-sm btn-pill"
                              style={{
                                background: isOpen ? '#ffffff' : 'rgba(255, 255, 255, 0.14)',
                                color: isOpen ? TEN_MIN_RED : '#ffffff',
                                border: `1px solid ${isOpen ? '#ffffff' : 'rgba(255, 255, 255, 0.24)'}`,
                                fontWeight: 700,
                              }}
                            >
                              {lec.title} ({cnt})
                            </button>
                          );
                        })}
                      </div>

                      {tenMinLectures
                        .filter((l) => l.id === (openLectureId || tenMinLectures[0]?.id))
                        .map((lec) => (
                          <div key={lec.id} style={{ display: 'grid', gap: 14 }}>
                            {(lec.categories || []).map((cat: any) => (
                              <div key={cat.id} style={{ display: 'grid', gap: 8 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <strong style={{ fontSize: 14, color: '#ffffff' }}>{cat.label}</strong>
                                  <span
                                    className="badge"
                                    style={{
                                      background: 'rgba(255, 255, 255, 0.18)',
                                      color: '#ffffff',
                                      borderColor: 'rgba(255, 255, 255, 0.28)',
                                      fontSize: 11,
                                    }}
                                  >
                                    {cat.badge}
                                  </span>
                                  <span className="tnum" style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.8)' }}>
                                    {cat.tests?.length || 0} sets
                                  </span>
                                </div>

                                <div
                                  className="ios-group"
                                  style={{
                                    borderColor: 'rgba(255, 255, 255, 0.22)',
                                    background: 'rgba(255, 255, 255, 0.12)',
                                  }}
                                >
                                  {(cat.tests || []).map((t: any) => {
                                    const att = t.latestAttempt;
                                    return (
                                      <div
                                        key={t.id}
                                        className="ios-row"
                                        style={{
                                          justifyContent: 'space-between',
                                          gap: 10,
                                          flexWrap: 'wrap',
                                          borderColor: 'rgba(255, 255, 255, 0.14)',
                                        }}
                                      >
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                            <span style={{ fontWeight: 600, fontSize: 14.5, color: '#ffffff' }}>
                                              {t.title}
                                            </span>
                                            <span
                                              className="badge tnum"
                                              style={{
                                                background: 'rgba(255, 255, 255, 0.18)',
                                                color: '#ffffff',
                                                borderColor: 'rgba(255, 255, 255, 0.25)',
                                                fontSize: 11,
                                              }}
                                            >
                                              {t.questionCount} Qs
                                            </span>
                                            {att && (
                                              <span
                                                className="badge tnum"
                                                style={{
                                                  background: '#ffffff',
                                                  color: TEN_MIN_RED,
                                                  borderColor: '#ffffff',
                                                  fontSize: 11,
                                                  fontWeight: 700,
                                                }}
                                              >
                                                <CheckCircle2 size={11} />
                                                <span>
                                                  {att.rawScore != null && att.totalQuestions
                                                    ? `${att.rawScore}/${att.totalQuestions}`
                                                    : 'Done'}
                                                </span>
                                              </span>
                                            )}
                                          </div>
                                          <div className="tnum" style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.8)', marginTop: 2 }}>
                                            {fmtTime(t.durationSec)} · 1 audio track
                                          </div>
                                        </div>
                                        <Link
                                          href={`/exam/${t.id}`}
                                          className="btn btn-sm btn-pill"
                                          style={{
                                            background: '#ffffff',
                                            color: TEN_MIN_RED,
                                            fontWeight: 700,
                                            flex: 'none',
                                          }}
                                        >
                                          <Play size={12} fill="currentColor" />
                                          <span>Start</span>
                                        </Link>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        )}

      {/* Uploaded Papers List (iOS Inset Grouped) */}
      <div className="section-lbl">Available Papers</div>
      <section className="ios-group" style={{ marginBottom: 22 }}>
        {loading ? (
          <div className="ios-row" style={{ color: 'var(--mut)', fontSize: 14 }}>
            Loading {currentMod.label} papers...
          </div>
        ) : filtered.length === 0 ? (
          <div className="ios-row" style={{ color: 'var(--mut)', fontSize: 14 }}>
            No {currentMod.label} papers match this filter yet. Tap Add Custom below to create one.
          </div>
        ) : (
          filtered.map((t, idx) => {
            const partsCount = Array.isArray(t.partsJson) ? t.partsJson.length : 0;
            return (
              <motion.div
                key={t.id}
                className="ios-row"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: Math.min(idx * 0.03, 0.25), ease: EASE_APPLE }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, fontSize: 15.5 }}>{t.title}</span>
                    {t.origin === 'CUSTOM' && <span className="badge neutral">Custom</span>}
                  </div>
                  <div className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)', marginTop: 2 }}>
                    {t.book?.title ? `${t.book.title} · ` : ''}
                    {partsCount > 0 ? `${partsCount} ${partsCount === 1 ? 'part' : 'parts'} · ` : ''}
                    {fmtTime(t.durationSec)}
                    {t.audioTracks?.length
                      ? ` · ${t.audioTracks.length} audio ${t.audioTracks.length === 1 ? 'track' : 'tracks'}`
                      : ''}
                  </div>
                </div>

                <div className="btn-row" style={{ gap: 8, flex: 'none' }}>
                  {t.origin === 'CUSTOM' && (
                    <button
                      type="button"
                      disabled={deletingId === t.id}
                      className="btn btn-ghost btn-sm btn-pill"
                      title="Delete custom paper"
                      onClick={() => handleDeleteCustom(t.id, t.title)}
                    >
                      {deletingId === t.id ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                    </button>
                  )}
                  <Link href={`/exam/${t.id}`} className="btn btn-primary btn-sm btn-pill">
                    <Play size={12} fill="currentColor" />
                    <span>Start</span>
                  </Link>
                </div>
              </motion.div>
            );
          })
        )}
      </section>

      {/* Add Your Own Custom Row (Opens iOS Modal Sheet) */}
      <div className="section-lbl">Custom Mock</div>
      <div className="ios-group">
        <button
          type="button"
          className="ios-row ios-row-btn"
          onClick={() => setSheetOpen(true)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="squircle-icon" style={{ width: 34, height: 34, borderRadius: 9 }}>
              <Plus size={18} strokeWidth={2.2} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--a)' }}>
                Add your own custom {currentMod.label} paper
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                Upload .md, Cambridge PDF pages, audio tracks, or prompts
              </div>
            </div>
          </div>
          <ChevronRight size={17} style={{ color: '#c7c7cc' }} />
        </button>
      </div>

      {/* Native iOS Sheet Modal for Add Custom */}
      <AnimatePresence>
        {sheetOpen && (
          <motion.div
            className="ios-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSheetOpen(false);
            }}
          >
            <motion.div
              className="ios-sheet"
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
                  margin: '0 auto 14px',
                }}
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 16,
                }}
              >
                <button
                  type="button"
                  style={{ color: 'var(--a)', fontSize: 15, fontWeight: 500 }}
                  onClick={() => setSheetOpen(false)}
                >
                  Cancel
                </button>
                <strong style={{ fontSize: 16, fontWeight: 600 }}>
                  New {currentMod.label} Paper
                </strong>
                <span style={{ width: 48 }} />
              </div>

              <TestCreatorPanel
                defaultOrigin="CUSTOM"
                lockedModule={currentMod.key}
                onCreated={(created) => {
                  setSheetOpen(false);
                  router.push(`/exam/${created.id}`);
                }}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
