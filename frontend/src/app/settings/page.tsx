'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, ChevronRight, Cpu, Database, Loader2, LogOut, Palette, Sliders } from 'lucide-react';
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
import { getStudioTheme, setStudioTheme, STUDIO_THEMES, StudioThemeId } from '@/lib/theme';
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
    allowManualAnswerOverride: false,
  });
  const [theme, setTheme] = useState<StudioThemeId>('orange');
  const [status, setStatus] = useState<any>(null);

  useEffect(() => {
    const auth = getAuthUser();
    setUser(auth);
    setNameInput(auth?.name || '');
    setPrefs(getStudioPreferences());
    setTheme(getStudioTheme());
    apiFetch('/traffic/status')
      .then((d) => setStatus(d))
      .catch(() => {});
  }, []);

  function handleSelectTheme(id: StudioThemeId) {
    setTheme(id);
    setStudioTheme(id);
    const label = STUDIO_THEMES.find((t) => t.id === id)?.name || id;
    toast.success(`Theme switched to ${label}.`);
  }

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
    router.push('/login');
  }

  return (
    <main className="page" style={{ maxWidth: 820 }}>
      <h1 className="app-title" style={{ marginBottom: 4 }}>
        Settings
      </h1>
      <p style={{ margin: '0 0 22px', color: 'var(--mut)', fontSize: 14 }}>
        Manage your profile, practice defaults, and studio connection status.
      </p>

      {/* Appearance & Color Theme */}
      <div className="section-lbl">Appearance &amp; Theme</div>
      <section className="ios-group" style={{ marginBottom: 22, padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <div className="squircle-icon filled" style={{ width: 34, height: 34, borderRadius: 9 }}>
            <Palette size={16} strokeWidth={2} />
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>Studio Color Theme</div>
            <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
              Switch the entire app background, cards, and accent shader instantly
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: 10,
          }}
        >
          {STUDIO_THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTheme(t.id)}
                style={{
                  textAlign: 'left',
                  padding: 12,
                  borderRadius: 14,
                  background: t.surfacePreview,
                  color: t.isDark ? '#f5f5f7' : '#1c1917',
                  border: active
                    ? `2px solid ${t.accentPreview}`
                    : `1px solid ${t.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(28,25,23,0.10)'}`,
                  boxShadow: active
                    ? `0 6px 18px -8px ${t.accentPreview}`
                    : '0 1px 4px rgba(0,0,0,0.04)',
                  display: 'grid',
                  gap: 10,
                  transition: 'transform 0.14s ease, border-color 0.14s ease',
                }}
              >
                <div
                  style={{
                    height: 34,
                    borderRadius: 9,
                    background: t.bgPreview,
                    border: `1px solid ${t.isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)'}`,
                    padding: 6,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 999,
                        background: t.accentPreview,
                        display: 'inline-block',
                      }}
                    />
                    <span
                      style={{
                        width: 24,
                        height: 7,
                        borderRadius: 999,
                        background: t.surfacePreview,
                        display: 'inline-block',
                      }}
                    />
                  </div>
                  {active && (
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 999,
                        background: t.accentPreview,
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <Check size={11} strokeWidth={2.6} />
                    </span>
                  )}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5, lineHeight: 1.25 }}>{t.name}</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: t.isDark ? '#a1a1aa' : '#6e6e73',
                      marginTop: 2,
                    }}
                  >
                    {t.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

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
          <Link href="/login" className="ios-row ios-row-btn">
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

        <div className="ios-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="squircle-icon" style={{ width: 34, height: 34, borderRadius: 9 }}>
              <Check size={16} strokeWidth={2.1} />
            </div>
            <div>
              <div style={{ fontWeight: 500, fontSize: 15 }}>Allow manual answer correction</div>
              <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                Show &ldquo;Mark correct / Mark wrong&rdquo; buttons on result pages after submitting a test
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.allowManualAnswerOverride}
            className={`ios-switch ${prefs.allowManualAnswerOverride ? 'on' : ''}`}
            onClick={() => togglePref('allowManualAnswerOverride')}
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
