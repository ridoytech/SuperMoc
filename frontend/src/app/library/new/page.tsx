'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Play, RefreshCw, Trash2 } from 'lucide-react';
import TestCreatorPanel from '@/components/TestCreatorPanel';
import { apiFetch, fmtTime } from '@/lib/api';
import { useConfirm, useToast } from '@/components/UiFeedback';

export default function LibraryUploadPage() {
  const [tests, setTests] = useState<any[]>([]);
  const toast = useToast();
  const confirmDialog = useConfirm();

  async function loadTests() {
    try {
      const list = await apiFetch<any[]>('/tests');
      setTests(list);
    } catch {}
  }

  useEffect(() => {
    loadTests();
  }, []);

  async function handleDelete(id: number) {
    const ok = await confirmDialog({
      title: 'Delete paper?',
      message: 'This paper will be permanently removed from MySQL.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    await apiFetch(`/tests/${id}`, { method: 'DELETE' });
    toast.success('Paper deleted.');
    loadTests();
  }

  async function handlePublish(id: number) {
    await apiFetch(`/tests/${id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    toast.success('Published paper to shared Library.');
    loadTests();
  }

  return (
    <main className="page">
      <div style={{ marginBottom: 20 }}>
        <h1 className="app-title" style={{ fontSize: 28 }}>
          Shared Paper Library
        </h1>
        <p style={{ margin: '4px 0 0', color: 'var(--mut)', fontSize: 14 }}>
          Upload shared papers and audio into MySQL for module access.
        </p>
      </div>

      <div className="grid-2">
        <TestCreatorPanel defaultOrigin="LIBRARY" onCreated={() => loadTests()} />

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 500 }}>Stored papers ({tests.length})</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={loadTests} title="Refresh">
              <RefreshCw size={14} strokeWidth={1.6} />
            </button>
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {tests.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: '12px 14px',
                  border: '1px solid var(--line)',
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 500, fontSize: 14.5 }}>{t.title}</div>
                  <div className="mono tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                    {t.module} · {t.origin} · {fmtTime(t.durationSec)} · {t._count?.attempts || 0} attempts
                  </div>
                </div>
                <div className="btn-row" style={{ gap: 6 }}>
                  <Link href={`/exam/${t.id}`} className="btn btn-soft btn-sm">
                    <Play size={13} strokeWidth={1.6} />
                    <span>Start</span>
                  </Link>
                  {t.origin === 'CUSTOM' && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => handlePublish(t.id)}>
                      Publish
                    </button>
                  )}
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(t.id)} title="Delete">
                    <Trash2 size={13} strokeWidth={1.6} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
