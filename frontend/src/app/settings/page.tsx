'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ChevronRight, Cpu, Database, Loader2, LogOut, Sliders } from 'lucide-react';
import {
  apiFetch,
  AuthUser,
  clearAuthUser,
  getAuthUser,
  getStudioPreferences,
  setAuthUser,
  setStudioPreferences,
  StudioPreferences,
} from '@/lib/api';
import { useToast } from '@/components/UiFeedback';

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [prefs, setPrefs] = useState<StudioPreferences>({
    defaultReviewTime: true,
    autoSwitchListening: true,
  });
  const [status, setStatus] = useState<any>(null);

  useEffect(() => {
    const auth = getAuthUser();
    setUser(auth);
    setNameInput(auth?.name || '');
    setPrefs(getStudioPreferences());
    apiFetch('/traffic/status')
      .then((d) => setStatus(d))
      .catch(() => {});
  }, []);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSavingName(true);
    try {
      const updated = await apiFetch<AuthUser>('/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, name: nameInput.trim() }),
      });
      setAuthUser(updated);
      setUser(updated);
      toast.success('Profile updated.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update name.');
    } finally {
      setSavingName(false);
    }
  }

  function togglePref(key: keyof StudioPreferences) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setStudioPreferences(next);
    toast.info('Preference saved.');
  }

  function handleSignOut() {
    clearAuthUser();
    router.push('/');
  }

  return (
    <main className="page" style={{ maxWidth: 820 }}>
      <h1 className="app-title" style={{ marginBottom: 4 }}>
        Settings
      </h1>
      <p style={{ margin: '0 0 22px', color: 'var(--mut)', fontSize: 14 }}>
        Manage your profile, practice defaults, and studio connection status.
      </p>

      {/* Account Section */}
      <div className="section-lbl">Account</div>
      <section className="ios-group" style={{ marginBottom: 22 }}>
        {user ? (
          <form onSubmit={handleSaveName}>
            <div className="ios-field-row">
              <label htmlFor="set-name">Name</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  id="set-name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your full name"
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm btn-pill"
                  disabled={savingName || !nameInput.trim() || nameInput.trim() === user.name}
                >
                  {savingName ? (
                    <>
                      <Loader2 size={13} className="spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    'Save'
                  )}
                </button>
              </div>
            </div>
            <div className="ios-field-row">
              <label>Phone</label>
              <div className="mono" style={{ fontSize: 14.5, color: 'var(--mut)' }}>
                {user.phone}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="ios-row ios-row-btn"
              style={{ color: 'var(--bad)', fontWeight: 500, fontSize: 14.5 }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <LogOut size={15} />
                <span>Sign out of this profile</span>
              </span>
              <ChevronRight size={16} style={{ color: '#c7c7cc' }} />
            </button>
          </form>
        ) : (
          <Link href="/" className="ios-row ios-row-btn">
            <span style={{ fontWeight: 500, color: 'var(--a)' }}>Sign in or create a profile</span>
            <ChevronRight size={16} style={{ color: '#c7c7cc' }} />
          </Link>
        )}
      </section>

      {/* Exam Preferences */}
      <div className="section-lbl">Exam Defaults</div>
      <section className="ios-group" style={{ marginBottom: 22 }}>
        <div className="ios-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="squircle-icon" style={{ width: 34, height: 34, borderRadius: 9 }}>
              <Sliders size={16} strokeWidth={1.9} />
            </div>
            <div>
              <div style={{ fontWeight: 500, fontSize: 15 }}>Listening 2-minute review time</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                Append official 2:00 answer transfer time after final audio track
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.defaultReviewTime}
            className={`ios-switch ${prefs.defaultReviewTime ? 'on' : ''}`}
            onClick={() => togglePref('defaultReviewTime')}
          >
            <span className="ios-switch-knob" />
          </button>
        </div>

        <div className="ios-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="squircle-icon" style={{ width: 34, height: 34, borderRadius: 9 }}>
              <CheckCircle2 size={16} strokeWidth={1.9} />
            </div>
            <div>
              <div style={{ fontWeight: 500, fontSize: 15 }}>Auto-switch Listening parts</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                Advance to Part 2–4 questions automatically when the next audio track starts
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.autoSwitchListening}
            className={`ios-switch ${prefs.autoSwitchListening ? 'on' : ''}`}
            onClick={() => togglePref('autoSwitchListening')}
          >
            <span className="ios-switch-knob" />
          </button>
        </div>
      </section>

      {/* Connection Status (Non-admin system info) */}
      <div className="section-lbl">Studio Status</div>
      <section className="ios-group">
        <div className="ios-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Database size={17} style={{ color: 'var(--mut)' }} />
            <div>
              <div style={{ fontWeight: 500, fontSize: 14.5 }}>Local Mock Database</div>
              <div className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                {status ? `${status.totalTests} papers across ${status.totalBooks} books` : 'Checking connection...'}
              </div>
            </div>
          </div>
          <span className={`badge ${status ? 'ok' : 'neutral'}`}>
            {status ? 'Connected' : 'Pending'}
          </span>
        </div>

        <div className="ios-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Cpu size={17} style={{ color: 'var(--mut)' }} />
            <div>
              <div style={{ fontWeight: 500, fontSize: 14.5 }}>AI Evaluation &amp; Extraction</div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--mut)' }}>
                {status?.primaryModel || 'Configured via backend'}
              </div>
            </div>
          </div>
          <span className={`badge ${status?.aiConfigured ? 'ok' : 'warn'}`}>
            {status?.aiConfigured ? 'Ready' : 'Not configured'}
          </span>
        </div>
      </section>
    </main>
  );
}
