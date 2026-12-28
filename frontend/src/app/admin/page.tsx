'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Activity,
  BookA,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Cpu,
  Database,
  Edit3,
  FileText,
  FolderOpen,
  Headphones,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mic,
  PenLine,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  adminFetch,
  AdminSession,
  API_BASE,
  apiFetch,
  clearAdminSession,
  fmtTime,
  getAdminSession,
  ModuleKey,
  setAdminSession,
} from '@/lib/api';
import TestCreatorPanel from '@/components/TestCreatorPanel';
import { AttemptsBarChart, ModuleDonutChart, TrafficAreaChart } from '@/components/AdminCharts';
import { SPRING_SNAPPY } from '@/components/MotionPrimitives';
import { useConfirm, useToast } from '@/components/UiFeedback';
import FileDropInput from '@/components/FileDropInput';
import AttemptReportModal from '@/components/AttemptReportModal';
import BrandLogo from '@/components/BrandLogo';
import TenMinLogo, { TEN_MIN_RED, TEN_MIN_RED_BORDER, TEN_MIN_RED_SOFT } from '@/components/TenMinLogo';

const MODULE_ICONS: Record<ModuleKey, any> = {
  LISTENING: Headphones,
  READING: BookOpen,
  WRITING: PenLine,
  SPEAKING: Mic,
};

type AdminSection = 'overview' | 'upload' | 'papers' | 'books' | 'practice' | 'users' | 'traffic' | 'admins';

export default function AdminPortalPage() {
  const toast = useToast();
  const confirmDialog = useConfirm();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Admin Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Admin Dashboard state
  const [section, setSection] = useState<AdminSection>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [tests, setTests] = useState<any[]>([]);
  const [books, setBooks] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [trafficData, setTrafficData] = useState<{ events: any[]; topPaths: any[] }>({
    events: [],
    topPaths: [],
  });
  const [admins, setAdmins] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Papers Filter
  const [modFilter, setModFilter] = useState<'ALL' | ModuleKey>('ALL');
  const [search, setSearch] = useState('');

  // Edit Sheet Modal State
  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTestNumber, setEditTestNumber] = useState(1);
  const [editOrigin, setEditOrigin] = useState<'LIBRARY' | 'CUSTOM'>('LIBRARY');
  const [editDurationSec, setEditDurationSec] = useState(1800);
  const [editReviewSec, setEditReviewSec] = useState(120);
  const [editKeyText, setEditKeyText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Create Admin / Change Password state
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminUser, setNewAdminUser] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [curPass, setCurPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [adminSecMsg, setAdminSecMsg] = useState('');
  const [adminSecErr, setAdminSecErr] = useState('');

  // Admin Vocab & Paraphrase Management state
  const [practiceKind, setPracticeKind] = useState<'VOCABULARY' | 'PARAPHRASE'>('VOCABULARY');
  const [practiceDecks, setPracticeDecks] = useState<any[]>([]);
  const [practiceCompletions, setPracticeCompletions] = useState(0);
  const [pMdTitle, setPMdTitle] = useState('');
  const [pMdText, setPMdText] = useState('');
  const [pMdFile, setPMdFile] = useState<File | null>(null);
  const [pUploadingMd, setPUploadingMd] = useState(false);
  const [pManDeckTitle, setPManDeckTitle] = useState('');
  const [pManPrompt, setPManPrompt] = useState('');
  const [pManTarget, setPManTarget] = useState('');
  const [pManBangla, setPManBangla] = useState('');
  const [pManSyn, setPManSyn] = useState('');
  const [pManAnt, setPManAnt] = useState('');
  const [pManExample, setPManExample] = useState('');
  const [pSavingManual, setPSavingManual] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [changingPass, setChangingPass] = useState(false);
  const [reportAttemptId, setReportAttemptId] = useState<number | null>(null);

  async function loadDashboardData() {
    setLoading(true);
    try {
      const results = await Promise.allSettled([
        adminFetch('/admin/overview'),
        adminFetch<any[]>('/admin/tests').catch(() => apiFetch<any[]>('/tests')),
        apiFetch<any[]>('/tests/books'),
        adminFetch<any[]>('/admin/users'),
        adminFetch<any[]>('/admin/attempts'),
        adminFetch<{ events: any[]; topPaths: any[] }>('/admin/traffic'),
        adminFetch<any[]>('/admin/admins'),
        adminFetch<{ decks: any[]; totalCompletions: number }>('/admin/practice/decks'),
      ]);
      const val = <T,>(idx: number, fallback: T): T =>
        results[idx]?.status === 'fulfilled' ? (results[idx] as PromiseFulfilledResult<T>).value : fallback;

      setOverview(val(0, null));
      setTests(val(1, []) || []);
      setBooks(val(2, []) || []);
      setUsers(val(3, []) || []);
      setAttempts(val(4, []) || []);
      setTrafficData(val(5, { events: [], topPaths: [] }) || { events: [], topPaths: [] });
      setAdmins(val(6, []) || []);
      const pData = val<{ decks: any[]; totalCompletions: number } | null>(7, null);
      setPracticeDecks(pData?.decks || []);
      setPracticeCompletions(pData?.totalCompletions || 0);

      if (!getAdminSession()) setSession(null);
    } catch {
      if (!getAdminSession()) setSession(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = getAdminSession();
    if (!saved) {
      setAuthChecked(true);
      return;
    }
    adminFetch('/admin/me')
      .then((me) => {
        const nextSess = { token: saved.token, admin: me };
        setAdminSession(nextSess);
        setSession(nextSess);
        setAuthChecked(true);
        loadDashboardData();
      })
      .catch(() => {
        clearAdminSession();
        setSession(null);
        setAuthChecked(true);
      });
  }, []);

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const res = await apiFetch<AdminSession>('/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });
      setAdminSession(res);
      setSession(res);
      setLoginPassword('');
      toast.success(`Welcome back, ${res.admin.name}.`);
      loadDashboardData();
    } catch (err: any) {
      setLoginError(err?.message || 'Invalid admin credentials.');
      toast.error(err?.message || 'Invalid admin credentials.');
    } finally {
      setLoginBusy(false);
    }
  }

  function handleAdminLogout() {
    clearAdminSession();
    setSession(null);
    toast.info('Signed out of Admin Console.');
  }

  async function openEditModal(testId: number) {
    setEditError('');
    setEditOpen(true);
    setEditingId(testId);
    try {
      const full = await adminFetch(`/admin/tests/${testId}`);
      setEditTitle(full.title || '');
      setEditTestNumber(full.testNumber || 1);
      setEditOrigin(full.origin === 'CUSTOM' ? 'CUSTOM' : 'LIBRARY');
      setEditDurationSec(full.durationSec || 1800);
      setEditReviewSec(full.reviewSec || 0);
      const ans = full.answerKeyJson?.answers || {};
      const lines = Object.entries(ans)
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([k, v]) => `${k} ${v}`)
        .join('\n');
      setEditKeyText(lines);
    } catch (e: any) {
      setEditError(e?.message || 'Unable to load paper details');
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setSavingEdit(true);
    setEditError('');
    try {
      await adminFetch(`/admin/tests/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          testNumber: editTestNumber,
          origin: editOrigin,
          durationSec: editDurationSec,
          reviewSec: editReviewSec,
          manualKeyText: editKeyText.trim() || undefined,
        }),
      });
      setEditOpen(false);
      toast.success('Paper details saved to MySQL.');
      loadDashboardData();
    } catch (err: any) {
      setEditError(err?.message || 'Update failed');
      toast.error(err?.message || 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteTest(id: number, title: string) {
    const ok = await confirmDialog({
      title: 'Delete mock paper?',
      message: `"${title}" and its saved audio/assets will be permanently deleted from MySQL.`,
      confirmLabel: 'Delete Paper',
      destructive: true,
    });
    if (!ok) return;
    setBusyActionId(`del-test-${id}`);
    try {
      await apiFetch(`/tests/${id}`, { method: 'DELETE' });
      toast.success(`Deleted "${title}".`);
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete paper');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handlePublish(id: number) {
    setBusyActionId(`pub-${id}`);
    try {
      await apiFetch(`/tests/${id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      toast.success('Published paper to shared Library.');
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Publish failed');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleDeleteBook(id: number, title: string) {
    const ok = await confirmDialog({
      title: 'Delete book collection?',
      message: `Remove "${title}" and all linked mock papers from MySQL?`,
      confirmLabel: 'Delete Book',
      destructive: true,
    });
    if (!ok) return;
    setBusyActionId(`del-book-${id}`);
    try {
      await adminFetch(`/admin/books/${id}?cascade=true`, { method: 'DELETE' });
      toast.success(`Deleted book "${title}".`);
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete book');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleTenMinAction(
    userId: number,
    name: string,
    action: 'offer' | 'approve' | 'reject' | 'revoke',
  ) {
    setBusyActionId(`tenmin-${action}-${userId}`);
    try {
      await adminFetch(`/admin/users/${userId}/ten-min/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const msgMap = {
        offer: `Sent 10 Min Contents card to "${name}".`,
        approve: `Approved 10 Minute School modules for "${name}".`,
        reject: `Declined 10 Min Contents request from "${name}".`,
        revoke: `Reset 10 Min Contents access for "${name}".`,
      };
      toast.success(msgMap[action]);
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Action failed');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleToggleRoutine(userId: number, name: string, nextEnabled: boolean) {
    setBusyActionId(`routine-${userId}`);
    try {
      await adminFetch(`/admin/users/${userId}/routine/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      toast.success(
        nextEnabled
          ? `Daily Routine & Study Clock enabled for "${name}".`
          : `Daily Routine & Study Clock removed from "${name}".`,
      );
      await loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Routine toggle failed');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleDeleteUser(id: number, name: string) {
    const ok = await confirmDialog({
      title: 'Delete student account?',
      message: `Remove "${name}" (#${id}) from MySQL? This cannot be undone.`,
      confirmLabel: 'Delete User',
      destructive: true,
    });
    if (!ok) return;
    setBusyActionId(`del-user-${id}`);
    try {
      await adminFetch(`/admin/users/${id}`, { method: 'DELETE' });
      toast.success(`Deleted user "${name}".`);
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete user');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleAdminUploadPracticeMd(e: React.FormEvent) {
    e.preventDefault();
    if (!pMdFile && !pMdText.trim()) {
      toast.error('Please attach a .md file or paste Markdown content.');
      return;
    }
    setPUploadingMd(true);
    try {
      const sess = getAdminSession();
      const fd = new FormData();
      fd.append('kind', practiceKind);
      fd.append(
        'title',
        pMdTitle.trim() ||
          pMdFile?.name?.replace(/\.md$/i, '') ||
          `Shared ${practiceKind === 'VOCABULARY' ? 'Vocabulary' : 'Paraphrase'} Deck`,
      );
      if (pMdFile) fd.append('file', pMdFile);
      else fd.append('markdownText', pMdText);

      const res = await fetch(`${API_BASE}/api/admin/practice/decks/upload-md`, {
        method: 'POST',
        headers: sess?.token ? { Authorization: `Bearer ${sess.token}` } : undefined,
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Upload failed');

      toast.success(`Published shared deck with ${data.importedCount} items.`);
      setPMdTitle('');
      setPMdText('');
      setPMdFile(null);
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Markdown import failed');
    } finally {
      setPUploadingMd(false);
    }
  }

  async function handleAdminAddPracticeItem(e: React.FormEvent) {
    e.preventDefault();
    setPSavingManual(true);
    try {
      await adminFetch('/admin/practice/decks/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: practiceKind,
          deckTitle: pManDeckTitle.trim() || undefined,
          promptText: pManPrompt.trim(),
          targetText: practiceKind === 'VOCABULARY' ? pManPrompt.trim() : pManTarget.trim(),
          banglaMeaning: pManBangla.trim(),
          synonyms: pManSyn.trim() || undefined,
          antonyms: pManAnt.trim() || undefined,
          exampleNote: pManExample.trim() || undefined,
        }),
      });
      toast.success(`Added shared ${practiceKind.toLowerCase()} item.`);
      setPManPrompt('');
      setPManTarget('');
      setPManBangla('');
      setPManSyn('');
      setPManAnt('');
      setPManExample('');
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add item');
    } finally {
      setPSavingManual(false);
    }
  }

  async function handleAdminDeletePracticeDeck(id: number, title: string) {
    const ok = await confirmDialog({
      title: 'Delete practice deck?',
      message: `Remove "${title}" and all its items from MySQL?`,
      confirmLabel: 'Delete Deck',
      destructive: true,
    });
    if (!ok) return;
    setBusyActionId(`del-deck-${id}`);
    try {
      await adminFetch(`/admin/practice/decks/${id}`, { method: 'DELETE' });
      toast.success(`Deleted deck "${title}".`);
      loadDashboardData();
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setAdminSecMsg('');
    setAdminSecErr('');
    setCreatingAdmin(true);
    try {
      await adminFetch('/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newAdminName.trim(),
          username: newAdminUser.trim(),
          password: newAdminPass,
        }),
      });
      setNewAdminName('');
      setNewAdminUser('');
      setNewAdminPass('');
      toast.success('New admin account created.');
      loadDashboardData();
    } catch (err: any) {
      setAdminSecErr(err?.message || 'Unable to create admin');
      toast.error(err?.message || 'Unable to create admin');
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setAdminSecMsg('');
    setAdminSecErr('');
    setChangingPass(true);
    try {
      await adminFetch('/admin/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: curPass, newPassword: nextPass }),
      });
      setCurPass('');
      setNextPass('');
      toast.success('Admin password updated.');
    } catch (err: any) {
      setAdminSecErr(err?.message || 'Password update failed');
      toast.error(err?.message || 'Password update failed');
    } finally {
      setChangingPass(false);
    }
  }

  if (!authChecked) {
    return (
      <main className="welcome-wrap">
        <div className="card" style={{ color: 'var(--mut)' }}>
          Checking admin session...
        </div>
      </main>
    );
  }

  // SEPARATE ADMIN LOGIN GATE (Strict `admins` table auth)
  if (!session) {
    return (
      <main className="welcome-wrap">
        <div className="welcome-sheet">
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <BrandLogo
              size={64}
              radius={18}
              style={{ margin: '0 auto 14px', boxShadow: '0 10px 24px rgba(226, 83, 3, 0.24)' }}
            />
            <h1 className="app-title" style={{ fontSize: 28 }}>
              Admin Console
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--mut)' }}>
              Sign in with your administrator credentials
            </p>
          </div>

          <form onSubmit={handleAdminLogin}>
            <div className="section-lbl">Administrator Sign In</div>
            <div className="ios-group" style={{ marginBottom: 16 }}>
              <div className="ios-field-row">
                <label htmlFor="adm-user">Username</label>
                <input
                  id="adm-user"
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="admin"
                  autoComplete="username"
                />
              </div>
              <div className="ios-field-row">
                <label htmlFor="adm-pass">Password</label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter admin password"
                  autoComplete="current-password"
                />
              </div>
            </div>

            {loginError && (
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
                {loginError}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-full" disabled={loginBusy}>
              {loginBusy ? (
                <>
                  <Loader2 size={15} className="spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                'Sign in to Admin Panel'
              )}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <Link href="/dashboard" style={{ fontSize: 13.5, color: 'var(--mut)' }}>
              Return to Student App
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const filteredTests = tests.filter((t) => {
    if (modFilter !== 'ALL' && t.module !== modFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (
        !String(t.title || '').toLowerCase().includes(q) &&
        !String(t.book?.title || '').toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const navConsole: Array<{ id: AdminSection; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'upload', label: 'Add Mock', icon: Plus },
    { id: 'papers', label: 'Papers & Keys', icon: BookOpen },
    { id: 'books', label: 'Books', icon: FolderOpen },
    { id: 'practice', label: 'Vocab & Paraphrase', icon: BookA },
  ];
  const navMonitor: Array<{ id: AdminSection; label: string; icon: any }> = [
    { id: 'users', label: 'Users List', icon: Users },
    { id: 'traffic', label: 'Traffic & Visits', icon: Activity },
    { id: 'admins', label: 'Admin Accounts', icon: KeyRound },
  ];

  const pendingTenMinUsers = users.filter((u) => u.tenMinStatus === 'REQUESTED');
  const sectionTitle =
    [...navConsole, ...navMonitor].find((n) => n.id === section)?.label || 'Overview';

  const moduleStats = overview?.moduleStats || [
    { module: 'LISTENING', papers: overview?.byModule?.LISTENING || 0, attempts: 0, avgBand: null },
    { module: 'READING', papers: overview?.byModule?.READING || 0, attempts: 0, avgBand: null },
    { module: 'WRITING', papers: overview?.byModule?.WRITING || 0, attempts: 0, avgBand: null },
    { module: 'SPEAKING', papers: overview?.byModule?.SPEAKING || 0, attempts: 0, avgBand: null },
  ];

  const series7d = overview?.traffic?.trafficSeries7d || [];
  const series24h = overview?.traffic?.trafficHourly24h || [];

  return (
    <>
      {/* Dedicated Standalone Admin Left Sidebar */}
      <aside className="ios-sidebar" aria-label="Admin Navigation">
        <div className="sidebar-header">
          <button
            type="button"
            onClick={() => setSection('overview')}
            className="brand"
            style={{ padding: 0, textAlign: 'left' }}
          >
            <BrandLogo size={34} radius={10} />
            <div>
              <h1>SuperMoc</h1>
              <small>Admin Console</small>
            </div>
          </button>
        </div>

        <div className="sidebar-nav">
          {[
            { title: 'Mock Studio', items: navConsole },
            { title: 'Analytics & Users', items: navMonitor },
          ].map((group) => (
            <div key={group.title}>
              <div className="sidebar-group-lbl">{group.title}</div>
              <div className="sidebar-list">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className={`sidebar-item ${active ? 'on' : ''}`}
                      style={{ width: '100%', textAlign: 'left' }}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-sidebar-active-pill"
                          className="sidebar-active-pill"
                          transition={SPRING_SNAPPY}
                          aria-hidden="true"
                        />
                      )}
                      <Icon size={17} strokeWidth={1.9} style={{ position: 'relative', zIndex: 1 }} />
                      <span style={{ position: 'relative', zIndex: 1, flex: 1 }}>{item.label}</span>
                      {item.id === 'users' && pendingTenMinUsers.length > 0 && (
                        <span
                          className="tnum"
                          style={{
                            position: 'relative',
                            zIndex: 1,
                            background: TEN_MIN_RED,
                            color: '#fff',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '1px 7px',
                            lineHeight: 1.5,
                          }}
                        >
                          {pendingTenMinUsers.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="sidebar-user">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="avatar-dot">{session.admin.name[0]?.toUpperCase() || 'A'}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {session.admin.name}
              </div>
              <div className="mono" style={{ fontSize: 11.5, color: 'var(--mut)' }}>
                @{session.admin.username}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAdminLogout}
            title="Sign out of Admin"
            style={{ color: 'var(--mut)', padding: 6, borderRadius: 8, display: 'inline-flex' }}
          >
            <LogOut size={15} strokeWidth={1.8} />
          </button>
        </div>
      </aside>

      {/* Dedicated Admin Top Window Toolbar */}
      <div className="ios-topbar">
        <div className="ios-topbar-in">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 600, fontSize: 15 }}>{sectionTitle}</span>
            <span className="badge ok" style={{ fontSize: 11.5 }}>
              MySQL Live
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm btn-pill" disabled={loading} onClick={loadDashboardData}>
              <RefreshCw size={13} strokeWidth={1.9} className={loading ? 'spin' : ''} />
              <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <button type="button" className="btn btn-primary btn-sm btn-pill" onClick={() => setSection('upload')}>
              <Plus size={14} strokeWidth={2} />
              <span>Add Mock</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Compact Header */}
      <header className="mobile-nav">
        <div className="brand" style={{ padding: 0, gap: 8 }}>
          <BrandLogo size={28} radius={8} />
          <h1 style={{ fontSize: 15.5 }}>Admin</h1>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-pill"
            disabled={loading}
            onClick={loadDashboardData}
            title="Refresh"
            style={{ padding: '6px 9px' }}
          >
            <RefreshCw size={14} strokeWidth={1.9} className={loading ? 'spin' : ''} />
          </button>
          <button type="button" className="btn btn-primary btn-sm btn-pill" onClick={() => setSection('upload')}>
            <Plus size={13} strokeWidth={2.2} />
            <span>Mock</span>
          </button>
          <button
            type="button"
            onClick={handleAdminLogout}
            title="Sign out of Admin"
            style={{ color: 'var(--mut)', display: 'grid', placeItems: 'center', width: 28, height: 28 }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <nav className="admin-mobile-tabs" aria-label="Admin sections">
        {[...navConsole, ...navMonitor].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`btn btn-sm btn-pill ${active ? 'btn-primary' : 'btn-ghost'}`}
              style={{ flex: 'none' }}
            >
              <Icon size={13} strokeWidth={1.9} />
              <span>{item.label}</span>
              {item.id === 'users' && pendingTenMinUsers.length > 0 && (
                <span
                  className="tnum"
                  style={{
                    background: TEN_MIN_RED,
                    color: '#fff',
                    borderRadius: 999,
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '0 6px',
                  }}
                >
                  {pendingTenMinUsers.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <main className="page">
        {/* OVERVIEW ANALYTICS COMMAND DASHBOARD */}
        {section === 'overview' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
              <div>
                <h1 className="app-title">Dashboard Overview</h1>
                <p style={{ margin: '3px 0 0', fontSize: 14, color: 'var(--mut)' }}>
                  Real-time mock studio metrics, traffic trends, module coverage, and user activity.
                </p>
              </div>
              <div className="btn-row">
                <button type="button" className="btn btn-soft btn-sm btn-pill" onClick={() => setSection('traffic')}>
                  <Activity size={14} />
                  <span>Traffic Report</span>
                </button>
                <button type="button" className="btn btn-primary btn-sm btn-pill" onClick={() => setSection('upload')}>
                  <Plus size={14} />
                  <span>Upload Mock</span>
                </button>
              </div>
            </div>

            {/* 4 Rich Admin KPI Cards */}
            <section className="stats-4" style={{ marginBottom: 18 }}>
              <div className="stat-card">
                <small>Mock Papers</small>
                <strong className="tnum">{loading ? '—' : overview?.counts?.totalTests ?? tests.length}</strong>
                <div className="kpi-sub tnum">
                  {overview?.counts?.libraryTests ?? 0} Library · {overview?.counts?.customTests ?? 0} Custom
                </div>
              </div>
              <div className="stat-card">
                <small>Registered Users</small>
                <strong className="tnum">{loading ? '—' : overview?.counts?.totalUsers ?? users.length}</strong>
                <div className="kpi-sub tnum">
                  {overview?.traffic?.uniqueVisitors24h ?? 0} active in last 24h
                </div>
              </div>
              <div className="stat-card">
                <small>Traffic Hits (24h)</small>
                <strong className="tnum">{loading ? '—' : overview?.traffic?.events24h ?? 0}</strong>
                <div className="kpi-sub tnum">
                  {overview?.traffic?.examStarts24h ?? 0} exam starts · {overview?.traffic?.pageViews24h ?? 0} views
                </div>
              </div>
              <div className="stat-card">
                <small>Completed Attempts</small>
                <strong className="tnum">{loading ? '—' : overview?.counts?.totalAttempts ?? attempts.length}</strong>
                <div className="kpi-sub tnum">
                  {overview?.health?.keyCoveragePct ?? 100}% L/R key coverage
                </div>
              </div>
            </section>

            {/* Primary Charts Row: Traffic Trend + Module Coverage Donut */}
            <section className="grid-2 split-wide" style={{ marginBottom: 16 }}>
              <TrafficAreaChart series24h={series24h} series7d={series7d} />
              <ModuleDonutChart stats={moduleStats} />
            </section>

            {/* Secondary Analytics Row: Top Mock Papers Table + Skill Activity Bar Chart */}
            <section className="grid-2 split-wide" style={{ marginBottom: 18 }}>
              <div className="ios-group">
                <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '0.5px solid var(--line)' }}>
                  <div>
                    <div style={{ fontSize: 15.5, fontWeight: 600 }}>Most Attempted Papers</div>
                    <div style={{ fontSize: 12, color: 'var(--mut)' }}>Usage, answer key status &amp; band average</div>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm btn-pill" onClick={() => setSection('papers')}>
                    Manage all
                  </button>
                </div>
                <table className="admin-table responsive-cards">
                  <thead>
                    <tr>
                      <th>Paper</th>
                      <th>Tries</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview?.topTests || []).map((t: any) => (
                      <tr key={t.id}>
                        <td data-label="Paper">
                          <div>
                            <div style={{ fontWeight: 500 }}>{t.title}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--mut)', marginTop: 2 }}>{t.module}</div>
                          </div>
                        </td>
                        <td data-label="Tries" className="tnum" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {t.attempts}
                        </td>
                        <td data-label="Status" style={{ whiteSpace: 'nowrap' }}>
                          {t.module === 'LISTENING' || t.module === 'READING' ? (
                            <span className={`badge ${t.hasKey ? 'ok' : 'warn'}`}>
                              {t.hasKey ? 'Key ready' : 'No key'}
                            </span>
                          ) : (
                            <span className="badge neutral">AI Graded</span>
                          )}
                        </td>
                        <td data-label="Action" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button type="button" className="btn btn-soft btn-sm btn-pill" onClick={() => openEditModal(t.id)}>
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'grid', gap: 16 }}>
                <AttemptsBarChart stats={moduleStats} />

                <div className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 10 }}>Infrastructure &amp; Assets</div>
                  <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Database size={14} /> Books &amp; Audio
                      </span>
                      <span className="tnum" style={{ fontWeight: 600 }}>
                        {overview?.counts?.totalBooks ?? books.length} books · {overview?.health?.totalAudioTracks ?? 0} audio · {overview?.health?.totalAssets ?? 0} visuals
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <span style={{ color: 'var(--mut)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Cpu size={14} /> OpenRouter AI
                      </span>
                      <span className={`badge ${overview?.ai?.configured ? 'ok' : 'warn'}`}>
                        {overview?.ai?.configured ? 'API Key Ready' : 'Key Missing'}
                      </span>
                    </div>
                    {overview?.ai?.textModels?.[0] && (
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--mut)', wordBreak: 'break-all' }}>
                        Model: {overview.ai.textModels[0]}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Bottom Operational Row: Live Traffic Table + Registered Students */}
            <section className="grid-2" style={{ gap: 16 }}>
              <div className="ios-group">
                <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '0.5px solid var(--line)' }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>Live Traffic Feed</div>
                  <button type="button" className="btn btn-ghost btn-sm btn-pill" onClick={() => setSection('traffic')}>
                    Full log
                  </button>
                </div>
                <table className="admin-table responsive-cards">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Route</th>
                      <th>User</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trafficData.events.slice(0, 6).map((ev) => (
                      <tr key={ev.id}>
                        <td data-label="Event">
                          <span className={`badge ${ev.eventType === 'EXAM_START' ? 'ok' : ev.eventType.startsWith('USER_') ? '' : 'neutral'}`}>
                            {ev.eventType}
                          </span>
                        </td>
                        <td data-label="Route" className="mono" style={{ fontSize: 12 }}>{ev.path}</td>
                        <td data-label="User">{ev.studentName || 'Guest'}</td>
                        <td data-label="Time" className="tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                          {new Date(ev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                      </tr>
                    ))}
                    {trafficData.events.length === 0 && (
                      <tr>
                        <td colSpan={4} className="card-empty" style={{ color: 'var(--mut)' }}>No traffic events recorded yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="ios-group">
                <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '0.5px solid var(--line)' }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>Latest Students</div>
                  <button type="button" className="btn btn-ghost btn-sm btn-pill" onClick={() => setSection('users')}>
                    All ({users.length})
                  </button>
                </div>
                <table className="admin-table responsive-cards">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Attempts</th>
                      <th>Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.slice(0, 6).map((u) => (
                      <tr key={u.id}>
                        <td data-label="Name" style={{ fontWeight: 600 }}>{u.name}</td>
                        <td data-label="Phone" className="mono" style={{ fontSize: 12.5 }}>{u.phone}</td>
                        <td data-label="Attempts" className="tnum">{u._count?.attempts || 0}</td>
                        <td data-label="Joined" className="tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={4} className="card-empty" style={{ color: 'var(--mut)' }}>No registered students yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* ADD MOCK (ALL 4 MODULES) */}
        {section === 'upload' && (
          <div className="grid-2" style={{ gridTemplateColumns: '1.35fr 0.85fr', gap: 18 }}>
            <div>
              <div className="section-lbl">Add New Mock Test (Listening / Reading / Writing / Speaking)</div>
              <TestCreatorPanel
                defaultOrigin="LIBRARY"
                onCreated={(created) => {
                  toast.success(`Saved "${created.title}" (${created.module}) to Library.`);
                  loadDashboardData();
                }}
              />
            </div>

            <div>
              <div className="section-lbl">Recently Added in Library</div>
              <div className="ios-group">
                {tests.slice(0, 8).map((t) => {
                  const Icon = MODULE_ICONS[t.module as ModuleKey] || Headphones;
                  return (
                    <div key={t.id} className="ios-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <div className="squircle-icon" style={{ width: 32, height: 32, borderRadius: 8, flex: 'none' }}>
                          <Icon size={15} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {t.title}
                          </div>
                          <div className="tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                            {t.module} · {fmtTime(t.durationSec)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-pill"
                        onClick={() => openEditModal(t.id)}
                      >
                        <Edit3 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* PAPERS & KEYS DATA TABLE */}
        {section === 'papers' && (
          <section>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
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
                  placeholder="Search test title or book..."
                />
              </div>

              <div className="seg" style={{ flexWrap: 'wrap' }}>
                {(['ALL', 'LISTENING', 'READING', 'WRITING', 'SPEAKING'] as const).map((m) => (
                  <button key={m} type="button" className={modFilter === m ? 'on' : ''} onClick={() => setModFilter(m)}>
                    {m === 'ALL' ? 'All' : m[0] + m.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="ios-group">
              <table className="admin-table responsive-cards">
                <thead>
                  <tr>
                    <th>Paper Title</th>
                    <th>Module</th>
                    <th>Origin</th>
                    <th>Duration</th>
                    <th>Key</th>
                    <th>Attempts</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTests.map((t) => (
                    <tr key={t.id}>
                      <td data-label="Paper">
                        <div>
                          <div style={{ fontWeight: 600 }}>{t.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2 }}>
                            {t.book?.title || 'Standalone'}
                          </div>
                        </div>
                      </td>
                      <td data-label="Module">
                        <span className="badge neutral">{t.module}</span>
                      </td>
                      <td data-label="Origin">
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <span className={`badge ${t.origin === 'LIBRARY' ? '' : 'neutral'}`}>{t.origin}</span>
                          {t.isPublic === false && (
                            <span
                              className="badge"
                              style={{
                                background: TEN_MIN_RED_SOFT,
                                color: TEN_MIN_RED,
                                borderColor: TEN_MIN_RED_BORDER,
                              }}
                            >
                              10MS Private
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Duration" className="tnum" style={{ whiteSpace: 'nowrap' }}>
                        {fmtTime(t.durationSec)}
                      </td>
                      <td data-label="Key">
                        {t.module === 'LISTENING' || t.module === 'READING' ? (
                          <span className={`badge ${t.hasAnswerKey ? 'ok' : 'warn'}`}>
                            {t.hasAnswerKey ? 'Key ready' : 'No key'}
                          </span>
                        ) : (
                          <span className="badge neutral">AI</span>
                        )}
                      </td>
                      <td data-label="Attempts" className="tnum">
                        {t._count?.attempts || 0}
                      </td>
                      <td data-label="Actions" style={{ textAlign: 'right' }}>
                        <div className="admin-actions-row">
                          {t.origin === 'CUSTOM' && (
                            <button
                              type="button"
                              className="btn btn-soft btn-sm btn-pill"
                              disabled={busyActionId === `pub-${t.id}`}
                              onClick={() => handlePublish(t.id)}
                            >
                              {busyActionId === `pub-${t.id}` && <Loader2 size={12} className="spin" />}
                              <span>{busyActionId === `pub-${t.id}` ? 'Publishing...' : 'Publish'}</span>
                            </button>
                          )}
                          <button type="button" className="btn btn-ghost btn-sm btn-pill" onClick={() => openEditModal(t.id)}>
                            <Edit3 size={13} />
                            <span>Edit / Key</span>
                          </button>
                          <Link href={`/exam/${t.id}`} className="btn btn-primary btn-sm btn-pill" aria-label={`Start ${t.title}`}>
                            <Play size={12} fill="currentColor" />
                          </Link>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm btn-pill"
                            aria-label={`Delete ${t.title}`}
                            disabled={busyActionId === `del-test-${t.id}`}
                            onClick={() => handleDeleteTest(t.id, t.title)}
                          >
                            {busyActionId === `del-test-${t.id}` ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredTests.length === 0 && (
                    <tr>
                      <td colSpan={7} className="card-empty" style={{ color: 'var(--mut)' }}>
                        No papers match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* BOOKS */}
        {section === 'books' && (
          <section style={{ display: 'grid', gap: 14 }}>
            {books.length === 0 ? (
              <div className="card" style={{ color: 'var(--mut)' }}>
                No book collections created yet.
              </div>
            ) : (
              books.map((b) => (
                <div key={b.id} className="ios-group">
                  <div className="ios-row" style={{ background: 'var(--surface-2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div className="squircle-icon filled" style={{ width: 36, height: 36, borderRadius: 10 }}>
                        <FolderOpen size={17} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 15.5 }}>{b.title}</div>
                        <div className="tnum" style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                          {b.sourceKind} · {b.tests?.length || 0} papers
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm btn-pill"
                      disabled={busyActionId === `del-book-${b.id}`}
                      onClick={() => handleDeleteBook(b.id, b.title)}
                    >
                      {busyActionId === `del-book-${b.id}` ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                      <span>{busyActionId === `del-book-${b.id}` ? 'Deleting...' : 'Delete Book'}</span>
                    </button>
                  </div>
                  {(b.tests || []).map((t: any) => (
                    <div key={t.id} className="ios-row">
                      <div>
                        <span style={{ fontWeight: 500, fontSize: 14.5 }}>{t.title}</span>
                        <span className="badge neutral" style={{ marginLeft: 8 }}>
                          {t.module}
                        </span>
                      </div>
                      <button type="button" className="btn btn-ghost btn-sm btn-pill" onClick={() => openEditModal(t.id)}>
                        Edit / Key
                      </button>
                    </div>
                  ))}
                </div>
              ))
            )}
          </section>
        )}

        {/* VOCAB & PARAPHRASE ADMIN MANAGEMENT */}
        {section === 'practice' && (
          <section style={{ display: 'grid', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div className="seg">
                <button
                  type="button"
                  className={practiceKind === 'VOCABULARY' ? 'on' : ''}
                  onClick={() => setPracticeKind('VOCABULARY')}
                >
                  Vocabulary Decks
                </button>
                <button
                  type="button"
                  className={practiceKind === 'PARAPHRASE' ? 'on' : ''}
                  onClick={() => setPracticeKind('PARAPHRASE')}
                >
                  Paraphrase Decks
                </button>
              </div>
              <span className="badge ok tnum">{practiceCompletions} total student clears</span>
            </div>

            <div className="grid-2" style={{ gap: 16 }}>
              <form onSubmit={handleAdminUploadPracticeMd} className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>
                      Upload Shared {practiceKind === 'VOCABULARY' ? 'Vocabulary' : 'Paraphrase'} (.md)
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                      Published directly for all students in serial order
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm btn-pill"
                    onClick={() =>
                      setPMdText(
                        practiceKind === 'VOCABULARY'
                          ? `## 1. Ephemeral\n- Bangla: ক্ষণস্থায়ী / স্বল্পকাল স্থায়ী\n- Synonyms: short-lived, temporary, fleeting\n- Antonyms: permanent, lasting\n- Example: Social media trends are often ephemeral.`
                          : `## 1. Education helps reduce poverty.\n- Paraphrase: Equitable access to schooling serves as a catalyst for poverty alleviation.\n- Bangla: শিক্ষা দারিদ্র্য কমাতে সহায়তা করে।\n- Synonyms: equitable access, catalyst, alleviation\n- Antonyms: economic stagnation`,
                      )
                    }
                  >
                    <FileText size={12} />
                    <span>Sample .md</span>
                  </button>
                </div>

                <div>
                  <label className="field-label">Shared Deck Title</label>
                  <input
                    className="input"
                    value={pMdTitle}
                    onChange={(e) => setPMdTitle(e.target.value)}
                    placeholder={practiceKind === 'VOCABULARY' ? 'e.g. Band 8 Academic Verbs' : 'e.g. Task 2 Opinion Swaps'}
                  />
                </div>

                <div>
                  <label className="field-label">Attach .md File</label>
                  <FileDropInput
                    compact
                    file={pMdFile}
                    accept=".md,text/markdown,text/plain"
                    placeholder="Drop shared .md / .txt deck or click to browse"
                    hint="Imports serially for all students"
                    onFileChange={(f) => {
                      setPMdFile(f);
                      if (f && !pMdTitle) setPMdTitle(f.name.replace(/\.(md|txt)$/i, ''));
                    }}
                  />
                </div>

                <div>
                  <label className="field-label">Or Paste Markdown List</label>
                  <textarea
                    className="textarea mono"
                    rows={6}
                    value={pMdText}
                    onChange={(e) => setPMdText(e.target.value)}
                    placeholder="## 1. Word&#10;- Bangla: বাংলা অর্থ&#10;- Synonyms: ..."
                  />
                </div>

                <button type="submit" disabled={pUploadingMd} className="btn btn-primary btn-full">
                  {pUploadingMd ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                  <span>{pUploadingMd ? 'Importing...' : 'Publish Shared .md Deck'}</span>
                </button>
              </form>

              <form onSubmit={handleAdminAddPracticeItem} className="card" style={{ padding: 20, display: 'grid', gap: 11 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>
                    Add Single {practiceKind === 'VOCABULARY' ? 'Word' : 'Paraphrase'} Entry
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                    Appends serially to a shared Admin bank
                  </div>
                </div>

                <div>
                  <label className="field-label">Deck Name (optional)</label>
                  <input
                    className="input"
                    value={pManDeckTitle}
                    onChange={(e) => setPManDeckTitle(e.target.value)}
                    placeholder={practiceKind === 'VOCABULARY' ? 'Admin Vocabulary Bank' : 'Admin Paraphrase Bank'}
                  />
                </div>

                <div>
                  <label className="field-label">
                    {practiceKind === 'VOCABULARY' ? 'Word / Phrase' : 'Original Phrase / Sentence'}
                  </label>
                  <input
                    className="input"
                    value={pManPrompt}
                    onChange={(e) => setPManPrompt(e.target.value)}
                    required
                  />
                </div>

                {practiceKind === 'PARAPHRASE' && (
                  <div>
                    <label className="field-label">Band 8+ Paraphrase Target</label>
                    <input
                      className="input"
                      value={pManTarget}
                      onChange={(e) => setPManTarget(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="field-label">Bangla Meaning (বাংলা অর্থ)</label>
                  <input
                    className="input"
                    value={pManBangla}
                    onChange={(e) => setPManBangla(e.target.value)}
                    required
                  />
                </div>

                <div className="grid-2">
                  <div>
                    <label className="field-label">Synonyms</label>
                    <input className="input" value={pManSyn} onChange={(e) => setPManSyn(e.target.value)} />
                  </div>
                  <div>
                    <label className="field-label">Antonyms</label>
                    <input className="input" value={pManAnt} onChange={(e) => setPManAnt(e.target.value)} />
                  </div>
                </div>

                <div>
                  <label className="field-label">Example / Note</label>
                  <input className="input" value={pManExample} onChange={(e) => setPManExample(e.target.value)} />
                </div>

                <button type="submit" disabled={pSavingManual} className="btn btn-soft btn-full">
                  {pSavingManual ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
                  <span>{pSavingManual ? 'Saving...' : 'Add to Shared Deck'}</span>
                </button>
              </form>
            </div>

            <div className="ios-group">
              <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>All Vocabulary &amp; Paraphrase Decks</div>
                <span className="badge tnum">{practiceDecks.length} decks</span>
              </div>
              <table className="admin-table responsive-cards">
                <thead>
                  <tr>
                    <th>Deck Title</th>
                    <th>Type</th>
                    <th>Owner</th>
                    <th>Items</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {practiceDecks.map((d) => (
                    <tr key={d.id}>
                      <td data-label="Deck">
                        <div>
                          <div style={{ fontWeight: 600 }}>{d.title}</div>
                          {d.items?.[0] && (
                            <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 2 }}>
                              #1 {d.items[0].promptText} — {d.items[0].banglaMeaning}
                            </div>
                          )}
                        </div>
                      </td>
                      <td data-label="Type">
                        <span className={`badge ${d.kind === 'VOCABULARY' ? '' : 'ok'}`}>{d.kind}</span>
                      </td>
                      <td data-label="Owner">
                        <span className={`badge ${d.origin === 'ADMIN' ? 'neutral' : 'warn'}`}>
                          {d.origin === 'ADMIN' ? 'Admin Shared' : d.user?.name || 'Student Custom'}
                        </span>
                      </td>
                      <td data-label="Items" className="tnum" style={{ fontWeight: 600 }}>
                        {d._count?.items || 0}
                      </td>
                      <td data-label="Actions" style={{ textAlign: 'right' }}>
                        <div className="admin-actions-row">
                          <button
                            type="button"
                            className="btn btn-danger btn-sm btn-pill"
                            disabled={busyActionId === `del-deck-${d.id}`}
                            onClick={() => handleAdminDeletePracticeDeck(d.id, d.title)}
                          >
                            {busyActionId === `del-deck-${d.id}` ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                            <span>{busyActionId === `del-deck-${d.id}` ? 'Deleting...' : 'Delete'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {practiceDecks.length === 0 && (
                    <tr>
                      <td colSpan={5} className="card-empty" style={{ color: 'var(--mut)' }}>
                        No decks created yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* USERS LIST TABLE */}
        {section === 'users' && (
          <div style={{ display: 'grid', gap: 18 }}>
            {pendingTenMinUsers.length > 0 && (
              <div
                className="ios-group"
                style={{
                  borderColor: TEN_MIN_RED_BORDER,
                  background: `linear-gradient(135deg, ${TEN_MIN_RED_SOFT} 0%, var(--surface) 65%)`,
                }}
              >
                <div
                  style={{
                    padding: '14px 16px',
                    borderBottom: `0.5px solid ${TEN_MIN_RED_BORDER}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <TenMinLogo height={26} />
                    <div>
                      <div style={{ fontSize: 15.5, fontWeight: 700, color: TEN_MIN_RED }}>
                        10 Minute School Content Requests ({pendingTenMinUsers.length})
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>
                        Students waiting for module-by-module access approval
                      </div>
                    </div>
                  </div>
                  <span
                    className="badge tnum"
                    style={{
                      background: TEN_MIN_RED,
                      color: '#ffffff',
                      borderColor: TEN_MIN_RED,
                    }}
                  >
                    Pending Approval
                  </span>
                </div>
                {pendingTenMinUsers.map((u) => (
                  <div
                    key={`req-${u.id}`}
                    className="ios-row"
                    style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <TenMinLogo height={20} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                          {u.name}{' '}
                          <span className="mono" style={{ fontSize: 12, color: 'var(--mut)', fontWeight: 400 }}>
                            ({u.phone || u.email || `#${u.id}`})
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--mut)' }}>
                          Requested{' '}
                          {u.tenMinRequestedAt ? new Date(u.tenMinRequestedAt).toLocaleString() : 'recently'}
                        </div>
                      </div>
                    </div>
                    <div className="admin-actions-row">
                      <button
                        type="button"
                        className="btn btn-sm btn-pill"
                        style={{
                          background: TEN_MIN_RED,
                          color: '#ffffff',
                          fontWeight: 600,
                        }}
                        disabled={busyActionId === `tenmin-approve-${u.id}`}
                        onClick={() => handleTenMinAction(u.id, u.name, 'approve')}
                      >
                        {busyActionId === `tenmin-approve-${u.id}` ? (
                          <Loader2 size={13} className="spin" />
                        ) : (
                          <CheckCircle2 size={13} />
                        )}
                        <span>Approve Modules</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-pill"
                        disabled={busyActionId === `tenmin-reject-${u.id}`}
                        onClick={() => handleTenMinAction(u.id, u.name, 'reject')}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="ios-group">
              <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>Registered Users Table</div>
                  <div style={{ fontSize: 12.5, color: 'var(--mut)' }}>Dedicated student accounts stored in MySQL</div>
                </div>
                <span className="badge tnum">{users.length} users</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="admin-table responsive-cards">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Student Name</th>
                    <th>Contact</th>
                    <th>10 Min Contents</th>
                    <th>Attempts</th>
                    <th>Joined</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const tmStatus = u.tenMinStatus || 'NONE';
                    return (
                    <tr key={u.id}>
                      <td data-label="ID" className="mono" style={{ color: 'var(--mut)' }}>#{u.id}</td>
                      <td data-label="Name" style={{ fontWeight: 600 }}>{u.name}</td>
                      <td data-label="Contact" className="mono">{u.phone || u.email || '—'}</td>
                      <td data-label="10 Min Contents">
                        {tmStatus === 'APPROVED' ? (
                          <span className="badge ok" style={{ gap: 5 }}>
                            <TenMinLogo height={14} />
                            <span>Approved</span>
                          </span>
                        ) : tmStatus === 'REQUESTED' ? (
                          <span
                            className="badge"
                            style={{
                              background: TEN_MIN_RED_SOFT,
                              color: TEN_MIN_RED,
                              borderColor: TEN_MIN_RED_BORDER,
                              gap: 5,
                            }}
                          >
                            <TenMinLogo height={14} />
                            <span>Requested</span>
                          </span>
                        ) : tmStatus === 'OFFERED' ? (
                          <span
                            className="badge"
                            style={{
                              background: TEN_MIN_RED_SOFT,
                              color: TEN_MIN_RED,
                              borderColor: TEN_MIN_RED_BORDER,
                            }}
                          >
                            Card Sent · Waiting
                          </span>
                        ) : tmStatus === 'REJECTED' ? (
                          <span className="badge neutral">Declined</span>
                        ) : (
                          <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>Private</span>
                        )}
                      </td>
                      <td data-label="Attempts" className="tnum" style={{ fontWeight: 600 }}>{u._count?.attempts || 0}</td>
                      <td data-label="Joined" className="tnum" style={{ color: 'var(--mut)', whiteSpace: 'nowrap' }} title={new Date(u.createdAt).toLocaleString()}>
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td data-label="Actions" style={{ textAlign: 'right' }}>
                        <div className="admin-actions-row">
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.04 }}
                            whileTap={{ scale: 0.95 }}
                            transition={SPRING_SNAPPY}
                            title={u.routineEnabled ? 'Disable Daily Routine & Study Clock' : 'Grant Daily Routine & Study Clock'}
                            aria-label={`Toggle Daily Routine for ${u.name}`}
                            className="btn btn-sm btn-pill"
                            style={{
                              height: 32,
                              minWidth: 34,
                              padding: '0 10px',
                              gap: 5,
                              background: u.routineEnabled ? 'var(--soft)' : 'var(--surface-2)',
                              color: u.routineEnabled ? 'var(--a)' : 'var(--mut)',
                              border: `1px solid ${u.routineEnabled ? 'var(--soft-bd)' : 'var(--line)'}`,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            disabled={busyActionId === `routine-${u.id}`}
                            onClick={() => handleToggleRoutine(u.id, u.name, !u.routineEnabled)}
                          >
                            {busyActionId === `routine-${u.id}` ? (
                              <Loader2 size={14} className="spin" />
                            ) : (
                              <CalendarDays size={15} />
                            )}
                          </motion.button>
                          {(tmStatus === 'NONE' || tmStatus === 'REJECTED') && (
                            <motion.button
                              type="button"
                              whileHover={{ scale: 1.04 }}
                              whileTap={{ scale: 0.95 }}
                              transition={SPRING_SNAPPY}
                              title="Ask for 10 Min Contents"
                              aria-label={`Ask ${u.name} for 10 Min Contents`}
                              className="btn btn-sm btn-pill"
                              style={{
                                height: 32,
                                width: 78,
                                padding: '0 6px',
                                overflow: 'hidden',
                                background: '#ffffff',
                                border: `1px solid ${TEN_MIN_RED_BORDER}`,
                                boxShadow: '0 1px 4px rgba(236, 33, 40, 0.14), inset 0 1px 0 rgba(255,255,255,0.9)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                              disabled={busyActionId === `tenmin-offer-${u.id}`}
                              onClick={() => handleTenMinAction(u.id, u.name, 'offer')}
                            >
                              {busyActionId === `tenmin-offer-${u.id}` ? (
                                <Loader2 size={14} className="spin" color={TEN_MIN_RED} />
                              ) : (
                                <TenMinLogo height={18} />
                              )}
                            </motion.button>
                          )}
                          {tmStatus === 'OFFERED' && (
                            <button
                              type="button"
                              title="Cancel 10 Min Offer"
                              className="btn btn-ghost btn-sm btn-pill"
                              style={{ height: 32 }}
                              disabled={busyActionId === `tenmin-revoke-${u.id}`}
                              onClick={() => handleTenMinAction(u.id, u.name, 'revoke')}
                            >
                              Cancel
                            </button>
                          )}
                          {tmStatus === 'REQUESTED' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-pill"
                                style={{
                                  height: 32,
                                  background: TEN_MIN_RED,
                                  color: '#ffffff',
                                  fontWeight: 600,
                                }}
                                disabled={busyActionId === `tenmin-approve-${u.id}`}
                                onClick={() => handleTenMinAction(u.id, u.name, 'approve')}
                              >
                                {busyActionId === `tenmin-approve-${u.id}` ? (
                                  <Loader2 size={13} className="spin" />
                                ) : (
                                  <CheckCircle2 size={13} />
                                )}
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-pill"
                                style={{ height: 32 }}
                                disabled={busyActionId === `tenmin-reject-${u.id}`}
                                onClick={() => handleTenMinAction(u.id, u.name, 'reject')}
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {tmStatus === 'APPROVED' && (
                            <button
                              type="button"
                              title="Revoke 10 Minute School Access"
                              className="btn btn-ghost btn-sm btn-pill"
                              style={{ height: 32 }}
                              disabled={busyActionId === `tenmin-revoke-${u.id}`}
                              onClick={() => handleTenMinAction(u.id, u.name, 'revoke')}
                            >
                              Revoke
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger btn-sm btn-pill"
                            style={{ height: 32 }}
                            aria-label={`Delete ${u.name}`}
                            disabled={busyActionId === `del-user-${u.id}`}
                            onClick={() => handleDeleteUser(u.id, u.name)}
                          >
                            {busyActionId === `del-user-${u.id}` ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                            <span>{busyActionId === `del-user-${u.id}` ? 'Deleting...' : 'Delete'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={7} className="card-empty" style={{ color: 'var(--mut)' }}>No registered students yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </div>

            <div className="ios-group">
              <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--line)', fontSize: 16, fontWeight: 600 }}>
                Recent Mock Submissions ({attempts.length})
              </div>
              <table className="admin-table responsive-cards">
                <thead>
                  <tr>
                    <th>Paper</th>
                    <th>Student</th>
                    <th>Module</th>
                    <th>Score</th>
                    <th>Duration</th>
                    <th style={{ textAlign: 'right' }}>Report</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.slice(0, 20).map((a) => (
                    <tr key={a.id}>
                      <td data-label="Paper" style={{ fontWeight: 500 }}>{a.mockTest?.title || `Test #${a.mockTestId}`}</td>
                      <td data-label="Student">{a.studentName}</td>
                      <td data-label="Module">
                        <span className="badge neutral">{a.module}</span>
                      </td>
                      <td data-label="Score" className="tnum" style={{ fontWeight: 600, color: 'var(--ad)' }}>
                        {a.bandScore != null
                          ? `Band ${a.bandScore}`
                          : a.rawScore != null
                            ? `${a.rawScore}/${a.totalQuestions}`
                            : 'Saved'}
                      </td>
                      <td data-label="Duration" className="tnum">{fmtTime(a.timeSpentSec)}</td>
                      <td data-label="Report" style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setReportAttemptId(a.id)}
                          className="btn btn-soft btn-sm btn-pill"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {attempts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="card-empty" style={{ color: 'var(--mut)' }}>No attempts completed yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TRAFFIC & VISITS WITH GRAPH */}
        {section === 'traffic' && (
          <>
            <section className="stats-4" style={{ marginBottom: 18 }}>
              <div className="stat-card">
                <small>Total Traffic Hits</small>
                <strong className="tnum">{overview?.traffic?.totalEvents ?? trafficData.events.length}</strong>
              </div>
              <div className="stat-card">
                <small>Last 24h Hits</small>
                <strong className="tnum">{overview?.traffic?.events24h ?? 0}</strong>
              </div>
              <div className="stat-card">
                <small>Active Users (24h)</small>
                <strong className="tnum">{overview?.traffic?.uniqueVisitors24h ?? 0}</strong>
              </div>
              <div className="stat-card">
                <small>Exam Starts (24h)</small>
                <strong className="tnum">{overview?.traffic?.examStarts24h ?? 0}</strong>
              </div>
            </section>

            <div style={{ marginBottom: 18 }}>
              <TrafficAreaChart series24h={series24h} series7d={series7d} />
            </div>

            <div className="grid-2 split-wide">
              <div className="ios-group">
                <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--line)', fontSize: 15.5, fontWeight: 600 }}>
                  Live Traffic Events (Latest 100)
                </div>
                <table className="admin-table responsive-cards">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Route</th>
                      <th>User</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trafficData.events.map((ev) => (
                      <tr key={ev.id}>
                        <td data-label="Event">
                          <span
                            className={`badge ${
                              ev.eventType === 'EXAM_START'
                                ? 'ok'
                                : ev.eventType.startsWith('USER_')
                                  ? ''
                                  : 'neutral'
                            }`}
                          >
                            {ev.eventType}
                          </span>
                        </td>
                        <td data-label="Route" className="mono" style={{ fontSize: 12.5 }}>{ev.path}</td>
                        <td data-label="User">{ev.studentName || 'Guest'}</td>
                        <td data-label="Time" className="tnum" style={{ fontSize: 12, color: 'var(--mut)' }}>
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                    {trafficData.events.length === 0 && (
                      <tr>
                        <td colSpan={4} className="card-empty" style={{ color: 'var(--mut)' }}>No traffic recorded yet.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div>
                <div className="section-lbl">Top Routes</div>
                <div className="card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                  {trafficData.topPaths.length === 0 ? (
                    <div style={{ color: 'var(--mut)', fontSize: 14 }}>No path data yet.</div>
                  ) : (
                    (() => {
                      const maxHits = Math.max(1, ...trafficData.topPaths.map((x) => x.hits));
                      return trafficData.topPaths.map((tp) => (
                        <div key={tp.path}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                            <span className="mono">{tp.path}</span>
                            <span className="tnum" style={{ fontWeight: 600 }}>{tp.hits}</span>
                          </div>
                          <div style={{ height: 6, borderRadius: 99, background: 'rgba(65,42,20,0.08)', overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${Math.round((tp.hits / maxHits) * 100)}%`,
                                borderRadius: 99,
                                background: 'var(--a-vivid)',
                              }}
                            />
                          </div>
                        </div>
                      ));
                    })()
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* SEPARATE ADMIN ACCOUNTS & SECURITY */}
        {section === 'admins' && (
          <div className="grid-2">
            <div>
              <div className="section-lbl">Admins Table ({admins.length})</div>
              <div className="ios-group" style={{ marginBottom: 18 }}>
                {admins.map((a) => (
                  <div key={a.id} className="ios-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 15 }}>{a.name}</div>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--mut)' }}>
                        @{a.username} · Last login:{' '}
                        {a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString() : 'Never'}
                      </div>
                    </div>
                    <span className="badge">Admin</span>
                  </div>
                ))}
              </div>

              <div className="section-lbl">Add Admin Account</div>
              <form className="card" onSubmit={handleCreateAdmin}>
                <label className="field">
                  <span className="field-lbl">Full name</span>
                  <input
                    className="inp"
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Co-Admin Name"
                  />
                </label>
                <label className="field">
                  <span className="field-lbl">Username</span>
                  <input
                    className="inp"
                    required
                    value={newAdminUser}
                    onChange={(e) => setNewAdminUser(e.target.value)}
                    placeholder="e.g. moderator"
                  />
                </label>
                <label className="field">
                  <span className="field-lbl">Password (min 6 chars)</span>
                  <input
                    className="inp"
                    type="password"
                    required
                    minLength={6}
                    value={newAdminPass}
                    onChange={(e) => setNewAdminPass(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn btn-primary btn-full" disabled={creatingAdmin}>
                  {creatingAdmin ? <Loader2 size={15} className="spin" /> : <UserPlus size={15} />}
                  <span>{creatingAdmin ? 'Creating...' : 'Create Admin'}</span>
                </button>
              </form>
            </div>

            <div>
              <div className="section-lbl">Change My Password</div>
              <form className="card" onSubmit={handleChangePassword}>
                <label className="field">
                  <span className="field-lbl">Current password</span>
                  <input
                    className="inp"
                    type="password"
                    required
                    value={curPass}
                    onChange={(e) => setCurPass(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-lbl">New password (min 6 chars)</span>
                  <input
                    className="inp"
                    type="password"
                    required
                    minLength={6}
                    value={nextPass}
                    onChange={(e) => setNextPass(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn btn-soft btn-full" disabled={changingPass}>
                  {changingPass && <Loader2 size={14} className="spin" />}
                  <span>{changingPass ? 'Updating...' : 'Update Password'}</span>
                </button>
              </form>

              {adminSecMsg && (
                <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 12, background: 'var(--ok-bg)', color: 'var(--ok)', fontSize: 13.5 }}>
                  {adminSecMsg}
                </div>
              )}
              {adminSecErr && (
                <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 12, background: 'var(--bad-bg)', color: 'var(--bad)', fontSize: 13.5 }}>
                  {adminSecErr}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Edit Paper Modal Sheet */}
        {editOpen && (
          <div
            className="ios-sheet-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditOpen(false);
            }}
          >
            <form className="ios-sheet" onSubmit={handleSaveEdit}>
              <div
                style={{
                  width: 38,
                  height: 4,
                  borderRadius: 999,
                  background: 'rgba(60, 60, 67, 0.22)',
                  margin: '0 auto 14px',
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <button
                  type="button"
                  style={{ color: 'var(--a)', fontSize: 15, fontWeight: 500 }}
                  onClick={() => setEditOpen(false)}
                >
                  Cancel
                </button>
                <strong style={{ fontSize: 16, fontWeight: 600 }}>Edit Paper &amp; Key</strong>
                <button type="submit" className="btn btn-primary btn-sm btn-pill" disabled={savingEdit}>
                  {savingEdit ? (
                    <>
                      <Loader2 size={13} className="spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    'Save'
                  )}
                </button>
              </div>

              <div className="card">
                <label className="field">
                  <span className="field-lbl">Title</span>
                  <input className="inp" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                </label>

                <div className="grid-2" style={{ gap: 12 }}>
                  <label className="field">
                    <span className="field-lbl">Test Number</span>
                    <select className="inp" value={editTestNumber} onChange={(e) => setEditTestNumber(+e.target.value)}>
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          Test {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-lbl">Visibility</span>
                    <select className="inp" value={editOrigin} onChange={(e) => setEditOrigin(e.target.value as any)}>
                      <option value="LIBRARY">Library (Public)</option>
                      <option value="CUSTOM">Custom</option>
                    </select>
                  </label>
                </div>

                <div className="grid-2" style={{ gap: 12 }}>
                  <label className="field">
                    <span className="field-lbl">Duration (seconds)</span>
                    <input
                      className="inp mono"
                      type="number"
                      min={60}
                      value={editDurationSec}
                      onChange={(e) => setEditDurationSec(+e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="field-lbl">Review Time (seconds)</span>
                    <input
                      className="inp mono"
                      type="number"
                      min={0}
                      value={editReviewSec}
                      onChange={(e) => setEditReviewSec(+e.target.value)}
                    />
                  </label>
                </div>

                <label className="field" style={{ marginBottom: 0 }}>
                  <span className="field-lbl">
                    <span>Answer Key (1 per line)</span>
                    <span className="mono" style={{ color: 'var(--mut)' }}>e.g. 1 Jamieson</span>
                  </span>
                  <textarea
                    className="inp mono"
                    style={{ minHeight: 150 }}
                    value={editKeyText}
                    onChange={(e) => setEditKeyText(e.target.value)}
                    placeholder={'1 Jamieson\n2 afternoon\n3 communication'}
                  />
                </label>

                {editError && (
                  <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 10, background: 'var(--bad-bg)', color: 'var(--bad)', fontSize: 13 }}>
                    {editError}
                  </div>
                )}
              </div>
            </form>
          </div>
        )}

        <AttemptReportModal
          attemptId={reportAttemptId}
          onClose={() => setReportAttemptId(null)}
          onUpdated={loadDashboardData}
        />
      </main>
    </>
  );
}
