'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronLeft,
  Clock,
  Headphones,
  Loader2,
  Lock,
  Play,
  Send,
} from 'lucide-react';
import { apiFetch, fmtTime, getAuthUser } from '@/lib/api';
import TenMinLogo, {
  TEN_MIN_RED,
  TEN_MIN_RED_BORDER,
  TEN_MIN_RED_SOFT,
} from '@/components/TenMinLogo';
import { EASE_APPLE } from '@/components/MotionPrimitives';
import { useToast } from '@/components/UiFeedback';

function TenMinuteModulesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const [status, setStatus] = useState<'NONE' | 'OFFERED' | 'REQUESTED' | 'APPROVED' | 'REJECTED'>('NONE');
  const [lectures, setLectures] = useState<any[]>([]);
  const [selectedLecture, setSelectedLecture] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [requestBusy, setRequestBusy] = useState(false);

  useEffect(() => {
    const lecParam = searchParams?.get('lecture');
    if (lecParam) setSelectedLecture(lecParam);
  }, [searchParams]);

  async function loadTenMin() {
    const auth = getAuthUser();
    if (!auth) {
      router.replace('/');
      return;
    }
    setLoading(true);
    try {
      const st = await apiFetch<any>(`/ten-min/status?userId=${auth.id}`);
      const cur = st?.status || 'NONE';
      setStatus(cur);
      if (cur === 'APPROVED') {
        const modData = await apiFetch<any>(`/ten-min/modules?userId=${auth.id}`);
        setLectures(modData?.lectures || []);
      }
    } catch {
      setLectures([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTenMin();
  }, []);

  async function handleRequestAccess() {
    const auth = getAuthUser();
    if (!auth || requestBusy) return;
    setRequestBusy(true);
    try {
      const res = await apiFetch<any>('/ten-min/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: auth.id }),
      });
      setStatus(res?.status || 'REQUESTED');
      toast.success('Request sent! Admin approval will unlock all modules.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to request contents');
    } finally {
      setRequestBusy(false);
    }
  }

  const visibleLectures =
    selectedLecture === 'ALL'
      ? lectures
      : lectures.filter((l) => l.id === selectedLecture);

  return (
    <main className="page">
      <div style={{ marginBottom: 14 }}>
        <Link
          href="/hub"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            color: TEN_MIN_RED,
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <ChevronLeft size={20} strokeWidth={2.1} />
          <span>Back to Modules</span>
        </Link>
      </div>

      {/* Branded 10 Minute School Header Banner (#EC2128 Full Red Apple style) */}
      <div
        className="card"
        style={{
          padding: '20px 22px',
          marginBottom: 20,
          borderRadius: 20,
          border: '1px solid rgba(255, 255, 255, 0.18)',
          background: 'linear-gradient(135deg, #EC2128 0%, #b7151b 100%)',
          color: '#ffffff',
          boxShadow: '0 10px 28px -10px rgba(236, 33, 40, 0.45)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div
            style={{
              background: '#ffffff',
              padding: '10px 14px',
              borderRadius: 14,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.14)',
            }}
          >
            <TenMinLogo height={30} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 className="app-title" style={{ fontSize: 25, letterSpacing: '-0.025em', color: '#ffffff' }}>
                10 Minute School Listening Portal
              </h1>
              <span
                className="badge"
                style={{
                  background: 'rgba(255, 255, 255, 0.18)',
                  color: '#ffffff',
                  borderColor: 'rgba(255, 255, 255, 0.28)',
                  fontWeight: 600,
                }}
              >
                Exclusive Content
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'rgba(255, 255, 255, 0.86)' }}>
              Module-by-module Form Completion &amp; Table Completion Listening practices with matched audios
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--mut)' }}>
          <Loader2 size={16} className="spin" color={TEN_MIN_RED} />
          <span>Loading 10 Minute School modules...</span>
        </div>
      ) : status === 'OFFERED' ? (
        <div
          className="card"
          style={{
            padding: '34px 28px',
            textAlign: 'center',
            borderRadius: 22,
            border: '1px solid rgba(236, 33, 40, 0.14)',
            background: '#ffffff',
            boxShadow: '0 4px 18px rgba(28, 25, 23, 0.04)',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              marginBottom: 16,
              padding: '10px 18px',
              borderRadius: 14,
              background: '#fcf8f3',
              border: '1px solid rgba(28, 25, 23, 0.08)',
            }}
          >
            <TenMinLogo height={36} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em' }}>
            Request 10 Minute School Contents
          </h2>
          <p style={{ color: 'var(--mut)', maxWidth: 460, margin: '0 auto 22px', fontSize: 14.5, lineHeight: 1.5 }}>
            Admin has enabled an invitation for your account. Submit your request below to unlock Lecture 2 and Lecture 3 Listening practice modules.
          </p>
          <button
            type="button"
            disabled={requestBusy}
            onClick={handleRequestAccess}
            className="btn btn-pill"
            style={{
              background: 'linear-gradient(180deg, #f32d34 0%, #EC2128 100%)',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: 14.5,
              padding: '11px 24px',
              boxShadow: '0 4px 14px rgba(236, 33, 40, 0.26), inset 0 1px 0 rgba(255,255,255,0.22)',
            }}
          >
            {requestBusy ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
            <span>{requestBusy ? 'Sending Request...' : 'Request 10 Min Contents'}</span>
          </button>
        </div>
      ) : status === 'REQUESTED' ? (
        <div
          className="card"
          style={{
            padding: 28,
            textAlign: 'center',
            border: `1.5px solid ${TEN_MIN_RED_BORDER}`,
          }}
        >
          <div style={{ display: 'inline-block', marginBottom: 14 }}>
            <TenMinLogo height={40} />
          </div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 999,
              background: TEN_MIN_RED_SOFT,
              color: TEN_MIN_RED,
              fontWeight: 600,
              fontSize: 13,
              marginBottom: 12,
            }}
          >
            <Clock size={14} />
            <span>Request Submitted — Pending Admin Approval</span>
          </div>
          <p style={{ color: 'var(--mut)', maxWidth: 460, margin: '0 auto', fontSize: 14 }}>
            Your request is visible in the Admin panel. As soon as Admin approves it, Lecture 2 and Lecture 3 modules will appear here.
          </p>
        </div>
      ) : status !== 'APPROVED' ? (
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          <Lock size={28} color={TEN_MIN_RED} style={{ margin: '0 auto 10px' }} />
          <h2 style={{ margin: '0 0 6px', fontSize: 19 }}>Private Content</h2>
          <p style={{ color: 'var(--mut)', fontSize: 14, margin: 0 }}>
            10 Minute School modules are private and only available after an Admin invitation and approval.
          </p>
        </div>
      ) : (
        <>
          {/* Lecture Module Switcher */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
            {[
              { id: 'ALL', label: 'All Modules' },
              ...lectures.map((l) => ({ id: l.id, label: l.title })),
            ].map((tab) => {
              const active = selectedLecture === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedLecture(tab.id)}
                  className="btn btn-sm btn-pill"
                  style={{
                    background: active ? TEN_MIN_RED : '#ffffff',
                    color: active ? '#ffffff' : '#1c1917',
                    border: `1px solid ${active ? TEN_MIN_RED : TEN_MIN_RED_BORDER}`,
                    fontWeight: 600,
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Module by Module Lecture Sections */}
          <div style={{ display: 'grid', gap: 26 }}>
            {visibleLectures.map((lec) => (
              <section key={lec.id} style={{ display: 'grid', gap: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    paddingBottom: 8,
                    borderBottom: `2px solid ${TEN_MIN_RED}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        background: TEN_MIN_RED,
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: 12,
                        padding: '4px 10px',
                        borderRadius: 999,
                      }}
                    >
                      Module {lec.number}
                    </span>
                    <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{lec.title}</h2>
                  </div>
                  <span style={{ fontSize: 13, color: 'var(--mut)' }}>{lec.subtitle}</span>
                </div>

                {lec.categories.map((cat: any) => (
                  <div key={cat.id} style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--fg)' }}>
                          {cat.label}
                        </h3>
                        <span
                          className="badge"
                          style={{
                            background: TEN_MIN_RED_SOFT,
                            color: TEN_MIN_RED,
                            borderColor: TEN_MIN_RED_BORDER,
                          }}
                        >
                          {cat.badge}
                        </span>
                      </div>
                      <span className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                        {cat.tests.length} practices
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))',
                        gap: 12,
                      }}
                    >
                      {cat.tests.map((t: any, idx: number) => {
                        const att = t.latestAttempt;
                        return (
                          <motion.div
                            key={t.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.2), ease: EASE_APPLE }}
                            className="card"
                            style={{
                              padding: 16,
                              borderRadius: 18,
                              border: '1px solid rgba(255, 255, 255, 0.16)',
                              background: 'linear-gradient(145deg, #EC2128 0%, #b7151b 100%)',
                              color: '#ffffff',
                              boxShadow: '0 8px 22px -10px rgba(236, 33, 40, 0.42)',
                              display: 'grid',
                              gap: 12,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              <div
                                style={{
                                  background: '#ffffff',
                                  padding: '4px 8px',
                                  borderRadius: 8,
                                }}
                              >
                                <TenMinLogo height={18} />
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {att && (
                                  <span
                                    className="badge tnum"
                                    style={{
                                      background: '#ffffff',
                                      color: TEN_MIN_RED,
                                      borderColor: '#ffffff',
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                    }}
                                  >
                                    <CheckCircle2 size={12} />
                                    <span>
                                      {att.rawScore != null && att.totalQuestions
                                        ? `${att.rawScore}/${att.totalQuestions}`
                                        : 'Done'}
                                    </span>
                                  </span>
                                )}
                                <span
                                  className="badge tnum"
                                  style={{
                                    background: 'rgba(255, 255, 255, 0.18)',
                                    color: '#ffffff',
                                    borderColor: 'rgba(255, 255, 255, 0.28)',
                                    fontSize: 11.5,
                                  }}
                                >
                                  {t.questionCount} Qs
                                </span>
                              </div>
                            </div>

                            <div>
                              <div style={{ fontWeight: 700, fontSize: 15.5, color: '#ffffff', lineHeight: 1.35 }}>
                                {t.title}
                              </div>
                              <div
                                className="tnum"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  fontSize: 12.5,
                                  color: 'rgba(255, 255, 255, 0.84)',
                                  marginTop: 5,
                                }}
                              >
                                <Headphones size={13} color="#ffffff" />
                                <span>{fmtTime(t.durationSec)}</span>
                                <span>·</span>
                                <span>{cat.badge}</span>
                              </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                              {att ? (
                                <Link
                                  href={`/attempts/${att.id}`}
                                  style={{ fontSize: 12.5, fontWeight: 600, color: '#ffffff', textDecoration: 'underline' }}
                                >
                                  Last Result →
                                </Link>
                              ) : (
                                <span style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.78)' }}>Ready to practice</span>
                              )}
                              <Link
                                href={`/exam/${t.id}`}
                                className="btn btn-sm btn-pill"
                                style={{
                                  background: '#ffffff',
                                  color: TEN_MIN_RED,
                                  fontWeight: 700,
                                  padding: '7px 14px',
                                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.14)',
                                }}
                              >
                                <Play size={12} fill="currentColor" />
                                <span>Start</span>
                              </Link>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

export default function TenMinuteModulesPage() {
  return (
    <Suspense fallback={<main className="page"><div className="card">Loading 10 Minute School modules...</div></main>}>
      <TenMinuteModulesInner />
    </Suspense>
  );
}
