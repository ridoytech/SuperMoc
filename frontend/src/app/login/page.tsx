'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Script from 'next/script';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { apiFetch, AuthUser, clearAuthUser, getAuthUser, setAuthUser } from '@/lib/api';
import WelcomeDeskVector from '@/components/WelcomeDeskVector';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

export default function LoginPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [existingUser, setExistingUser] = useState<AuthUser | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setExistingUser(getAuthUser());
    if (typeof window !== 'undefined') {
      const qPhone = new URLSearchParams(window.location.search).get('phone');
      if (qPhone) setPhone(qPhone);
    }
  }, []);

  async function handleGoogleCredential(credential: string) {
    setError('');
    setGoogleBusy(true);
    try {
      const user = await apiFetch<AuthUser>('/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      });
      setAuthUser(user);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleBusy(false);
    }
  }

  function initGoogleButton() {
    if (!GOOGLE_CLIENT_ID || !googleBtnRef.current) return;
    const g = (window as any)?.google?.accounts?.id;
    if (!g) return;
    g.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (resp: { credential?: string }) => {
        if (resp?.credential) void handleGoogleCredential(resp.credential);
      },
    });
    googleBtnRef.current.innerHTML = '';
    g.renderButton(googleBtnRef.current, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      width: Math.min(360, googleBtnRef.current.offsetWidth || 340),
      text: 'continue_with',
    });
  }

  useEffect(() => {
    initGoogleButton();
  }, [existingUser]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await apiFetch<AuthUser>('/auth/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          password,
        }),
      });
      setAuthUser(user);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please check your details.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="welcome-wrap">
      {GOOGLE_CLIENT_ID && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onLoad={initGoogleButton}
        />
      )}
      <motion.div
        className="welcome-sheet"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: EASE_APPLE }}
      >
        <div style={{ marginBottom: 12 }}>
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              fontSize: 13.5,
              fontWeight: 600,
              color: 'var(--a)',
            }}
          >
            <ChevronLeft size={16} strokeWidth={2.2} />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Compact Apple App Header + Vector Preview */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <WelcomeDeskVector />
          <h1 className="app-title" style={{ fontSize: 30 }}>
            SuperMoc
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14.5, color: 'var(--mut)' }}>
            Listening, Reading, Writing &amp; Speaking
          </p>
        </div>

        {/* Quick Continue Row if Signed In */}
        <AnimatePresence>
          {existingUser && (
            <motion.div
              className="ios-group"
              style={{ marginBottom: 18 }}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={SPRING_SNAPPY}
            >
              <Link href="/dashboard" className="ios-row ios-row-btn">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="avatar-dot" style={{ width: 34, height: 34, fontSize: 13 }}>
                    {existingUser.name[0]?.toUpperCase()}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>Continue as {existingUser.name}</div>
                    <div className="mono" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                      {existingUser.phone || existingUser.email || 'Signed in'}
                    </div>
                  </div>
                </div>
                <ChevronRight size={18} style={{ color: 'var(--mut)' }} />
              </Link>
              <button
                type="button"
                className="ios-row ios-row-btn"
                style={{ color: 'var(--a)', fontSize: 14, fontWeight: 500, justifyContent: 'center' }}
                onClick={() => {
                  clearAuthUser();
                  setExistingUser(null);
                }}
              >
                Use another account
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* iOS Inset Grouped Sign-In Form */}
        <form onSubmit={handleSubmit}>
          <div className="section-lbl">{existingUser ? 'Switch or create account' : 'Sign in'}</div>
          <div className="ios-group" style={{ marginBottom: 16 }}>
            <div className="ios-field-row">
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Irfan Hasan"
                autoComplete="name"
              />
            </div>
            <div className="ios-field-row">
              <label htmlFor="auth-phone">Phone</label>
              <input
                id="auth-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                autoComplete="tel"
              />
            </div>
            <div className="ios-field-row">
              <label htmlFor="auth-pass">Password</label>
              <input
                id="auth-pass"
                type="password"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Required"
                autoComplete="current-password"
              />
            </div>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                style={{
                  marginBottom: 14,
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: 'var(--bad-bg)',
                  color: 'var(--bad)',
                  fontSize: 13.5,
                  textAlign: 'center',
                }}
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={busy}
            whileHover={{ scale: busy ? 1 : 1.012 }}
            whileTap={{ scale: busy ? 1 : 0.982 }}
            transition={SPRING_SNAPPY}
          >
            {busy ? (
              <>
                <Loader2 size={15} className="spin" />
                <span>Opening Studio...</span>
              </>
            ) : (
              'Continue'
            )}
          </motion.button>

          <p style={{ margin: '12px 0 0', fontSize: 12.5, color: 'var(--mut)', textAlign: 'center' }}>
            New phone numbers automatically create a local profile.
          </p>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              margin: '16px 0 14px',
              color: 'var(--mut)',
              fontSize: 12,
            }}
          >
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
            <span>or</span>
            <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          </div>

          {GOOGLE_CLIENT_ID ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              <div ref={googleBtnRef} style={{ width: '100%', display: 'flex', justifyContent: 'center', minHeight: 42 }} />
              {googleBusy && (
                <div style={{ fontSize: 12.5, color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Loader2 size={13} className="spin" />
                  <span>Signing in with Google...</span>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-soft btn-full"
              onClick={() =>
                setError('Add NEXT_PUBLIC_GOOGLE_CLIENT_ID in Vercel & GOOGLE_CLIENT_ID in Render to enable Google Sign-In.')
              }
              style={{ gap: 10 }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
              </svg>
              <span>Continue with Google</span>
            </button>
          )}
        </form>
      </motion.div>
    </main>
  );
}
