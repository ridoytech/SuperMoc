'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  AudioLines,
  BookA,
  BookOpen,
  Headphones,
  History,
  LayoutGrid,
  LogOut,
  Mic,
  PenLine,
  Plus,
  Repeat,
  Settings,
} from 'lucide-react';
import { AuthUser, clearAuthUser, getAuthUser, MODULE_CATALOG, trackTraffic } from '@/lib/api';

const MODULE_LINKS = [
  { href: '/modules/listening', label: 'Listening', icon: Headphones },
  { href: '/modules/reading', label: 'Reading', icon: BookOpen },
  { href: '/modules/writing', label: 'Writing', icon: PenLine },
  { href: '/modules/speaking', label: 'Speaking', icon: Mic },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setUser(getAuthUser());
    if (pathname && !pathname.startsWith('/admin')) {
      trackTraffic('PAGE_VIEW', pathname);
    }
  }, [pathname]);

  if (pathname === '/' || pathname?.startsWith('/exam/') || pathname?.startsWith('/admin')) {
    return null;
  }

  function handleSignOut() {
    clearAuthUser();
    setUser(null);
    router.push('/');
  }

  const isHub = pathname === '/hub';
  const isVocab = pathname === '/vocabulary';
  const isPara = pathname === '/paraphrase';
  const isVoice = pathname === '/voice';
  const isHistory = pathname?.startsWith('/attempts');
  const isSettings = pathname === '/settings';
  const activeMod = MODULE_CATALOG.find((m) => pathname === `/modules/${m.slug}`);
  const sectionTitle = isHub
    ? 'All Modules'
    : isVocab
      ? 'Vocabulary Lab'
      : isPara
        ? 'Paraphrase Lab'
        : isVoice
          ? 'Live Voice Tutor'
          : activeMod
          ? `${activeMod.label} Practice`
          : isHistory
            ? pathname === '/attempts'
              ? 'Attempt History'
              : 'Score Report'
            : isSettings
              ? 'Settings'
              : pathname === '/custom'
                ? 'Custom Mock'
                : 'Library';

  const initials = (user?.name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');

  return (
    <>
      {/* Desktop iPadOS / macOS Translucent Sidebar */}
      <aside className="ios-sidebar" aria-label="App Navigation">
        <div className="sidebar-header">
          <Link href="/hub" className="brand" style={{ padding: 0 }}>
            <div className="logo-squircle" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <rect x="4" y="5" width="7" height="14" rx="1.6" fill="currentColor" />
                <rect x="13" y="5" width="7" height="14" rx="1.6" stroke="currentColor" strokeWidth="2" />
                <line x1="15.5" y1="9.5" x2="17.5" y2="9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <line x1="15.5" y1="13" x2="17.5" y2="13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <h1>SuperMoc</h1>
              <small>IELTS Studio</small>
            </div>
          </Link>
        </div>

        <div className="sidebar-nav">
          <div>
            <div className="sidebar-group-lbl">Studio</div>
            <div className="sidebar-list">
              <Link href="/hub" className={`sidebar-item ${isHub ? 'on' : ''}`}>
                <LayoutGrid size={17} strokeWidth={1.9} />
                <span>All Modules</span>
              </Link>
              <Link href="/attempts" className={`sidebar-item ${isHistory ? 'on' : ''}`}>
                <History size={17} strokeWidth={1.9} />
                <span>History</span>
              </Link>
            </div>
          </div>

          <div>
            <div className="sidebar-group-lbl">Skills</div>
            <div className="sidebar-list">
              {MODULE_LINKS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link key={item.href} href={item.href} className={`sidebar-item ${active ? 'on' : ''}`}>
                    <Icon size={17} strokeWidth={1.9} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div>
            <div className="sidebar-group-lbl">Daily Practice</div>
            <div className="sidebar-list">
              <Link href="/voice" className={`sidebar-item ${isVoice ? 'on' : ''}`}>
                <AudioLines size={17} strokeWidth={1.9} />
                <span>Live Voice Tutor</span>
              </Link>
              <Link href="/vocabulary" className={`sidebar-item ${isVocab ? 'on' : ''}`}>
                <BookA size={17} strokeWidth={1.9} />
                <span>Vocabulary</span>
              </Link>
              <Link href="/paraphrase" className={`sidebar-item ${isPara ? 'on' : ''}`}>
                <Repeat size={17} strokeWidth={1.9} />
                <span>Paraphrase</span>
              </Link>
            </div>
          </div>

          <div>
            <div className="sidebar-group-lbl">Preferences</div>
            <div className="sidebar-list">
              <Link href="/settings" className={`sidebar-item ${isSettings ? 'on' : ''}`}>
                <Settings size={17} strokeWidth={1.9} />
                <span>Settings</span>
              </Link>
            </div>
          </div>
        </div>

        {user ? (
          <div className="sidebar-user">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span className="avatar-dot">{initials}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.name}
                </div>
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--mut)' }}>
                  {user.phone}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                color: 'var(--mut)',
                padding: 6,
                borderRadius: 8,
              }}
            >
              <LogOut size={15} strokeWidth={1.8} />
            </button>
          </div>
        ) : (
          <Link href="/" className="btn btn-primary btn-full btn-sm" style={{ margin: '0 14px', width: 'auto' }}>
            Sign in
          </Link>
        )}
      </aside>

      {/* Desktop Top Window Toolbar */}
      <div className="ios-topbar">
        <div className="ios-topbar-in">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 600, fontSize: 15, color: 'var(--fg)' }}>{sectionTitle}</span>
            <span style={{ fontSize: 12.5, color: 'var(--mut)' }}>Cambridge &amp; Custom Mocks</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link href="/custom" className="btn btn-soft btn-sm btn-pill">
              <Plus size={14} strokeWidth={2} />
              <span>Custom Paper</span>
            </Link>
            <Link href="/settings" className="btn btn-ghost btn-sm btn-pill" title="Settings">
              <Settings size={14} strokeWidth={1.8} />
              <span>Settings</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Compact Mobile Header (< 860px) */}
      <header className="mobile-nav">
        <Link href="/hub" className="brand" style={{ padding: 0, gap: 8, flex: 'none' }}>
          <div className="logo-squircle" style={{ width: 28, height: 28, borderRadius: 8 }} aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="5" width="7" height="14" rx="1.6" fill="currentColor" />
              <rect x="13" y="5" width="7" height="14" rx="1.6" stroke="currentColor" strokeWidth="2" />
            </svg>
          </div>
        </Link>

        <div className="mobile-nav-center">{sectionTitle}</div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
          <Link href="/custom" className="btn btn-soft btn-sm btn-pill" style={{ padding: '5px 10px', fontSize: 12 }} title="Add Custom Paper">
            <Plus size={13} strokeWidth={2.2} />
            <span>Custom</span>
          </Link>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              style={{ color: 'var(--mut)', display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: 999 }}
            >
              <LogOut size={15} strokeWidth={1.8} />
            </button>
          )}
        </div>
      </header>

      {/* Bottom Tab Bar on compact mobile screens (< 860px) */}
      <nav className="ios-tabbar" aria-label="Tab Bar">
        <Link href="/hub" className={isHub || pathname?.startsWith('/modules/') ? 'on' : ''}>
          <span className="tab-ico">
            <LayoutGrid size={18} strokeWidth={1.9} />
          </span>
          <span>Modules</span>
        </Link>
        <Link href="/voice" className={isVoice ? 'on' : ''}>
          <span className="tab-ico">
            <AudioLines size={18} strokeWidth={1.9} />
          </span>
          <span>Voice</span>
        </Link>
        <Link href="/vocabulary" className={isVocab ? 'on' : ''}>
          <span className="tab-ico">
            <BookA size={18} strokeWidth={1.9} />
          </span>
          <span>Vocab</span>
        </Link>
        <Link href="/paraphrase" className={isPara ? 'on' : ''}>
          <span className="tab-ico">
            <Repeat size={18} strokeWidth={1.9} />
          </span>
          <span>Para</span>
        </Link>
        <Link href="/attempts" className={isHistory ? 'on' : ''}>
          <span className="tab-ico">
            <History size={18} strokeWidth={1.9} />
          </span>
          <span>History</span>
        </Link>
        <Link href="/settings" className={isSettings ? 'on' : ''}>
          <span className="tab-ico">
            <Settings size={18} strokeWidth={1.9} />
          </span>
          <span>Settings</span>
        </Link>
      </nav>
    </>
  );
}
