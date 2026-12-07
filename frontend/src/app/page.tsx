'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, Loader2 } from 'lucide-react';
import { apiFetch, AuthUser, clearAuthUser, getAuthUser, setAuthUser } from '@/lib/api';
import WelcomeDeskVector from '@/components/WelcomeDeskVector';

export default function WelcomePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [existingUser, setExistingUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setExistingUser(getAuthUser());
  }, []);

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
      router.push('/hub');
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please check your details.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="welcome-wrap">
      <div className="welcome-sheet">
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
        {existingUser && (
          <div className="ios-group" style={{ marginBottom: 18 }}>
            <Link href="/hub" className="ios-row ios-row-btn">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="avatar-dot" style={{ width: 34, height: 34, fontSize: 13 }}>
                  {existingUser.name[0]?.toUpperCase()}
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>Continue as {existingUser.name}</div>
                  <div className="mono" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                    {existingUser.phone}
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
          </div>
        )}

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
                placeholder="Tariq Hasan"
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

          {error && (
            <div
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
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={15} className="spin" />
                <span>Opening Studio...</span>
              </>
            ) : (
              'Continue'
            )}
          </button>

          <p style={{ margin: '12px 0 0', fontSize: 12.5, color: 'var(--mut)', textAlign: 'center' }}>
            New phone numbers automatically create a local profile.
          </p>
        </form>
      </div>
    </main>
  );
}
