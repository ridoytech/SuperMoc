'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Mic,
  PenLine,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch, fmtTime, getAuthUser, MODULE_CATALOG, ModuleKey } from '@/lib/api';
import TestCreatorPanel from '@/components/TestCreatorPanel';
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

  async function loadModuleTests() {
    setLoading(true);
    try {
      const data = await apiFetch<any[]>(`/tests?module=${currentMod.key}`);
      setTests(data || []);
    } catch {
      setTests([]);
    } finally {
      setLoading(false);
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
              initial={{ opacity: 0, y: 36, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 28, scale: 0.97 }}
              transition={SPRING_SNAPPY}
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
