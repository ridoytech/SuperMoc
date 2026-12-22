'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AudioLines,
  BookA,
  BookMarked,
  BookOpen,
  CalendarDays,
  Clock,
  GraduationCap,
  Headphones,
  History,
  LayoutGrid,
  LogOut,
  Mic,
  PenLine,
  Plus,
  Repeat,
  Settings,
  Sparkles,
} from 'lucide-react';
import { apiFetch, AuthUser, clearAuthUser, getAuthUser, MODULE_CATALOG, trackTraffic } from '@/lib/api';
import { SPRING_SNAPPY } from '@/components/MotionPrimitives';
import BrandLogo from '@/components/BrandLogo';
import NikolasLogo from '@/components/NikolasLogo';
import { useStudyTimeTracker } from '@/components/StudyTimeModal';

function NikolasMenuIcon() {
  return <NikolasLogo size={18} rounded={5} />;
}

const MODULE_LINKS = [
  { href: '/modules/listening', label: 'Listening', icon: Headphones },
  { href: '/modules/reading', label: 'Reading', icon: BookOpen },
  { href: '/modules/writing', label: 'Writing', icon: PenLine },
  { href: '/modules/speaking', label: 'Speaking', icon: Mic },
];

function SidebarNavItem({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: any;
  active: boolean;
}) {
  return (
    <Link href={href} className={`sidebar-item ${active ? 'on' : ''}`}>
      {active && (
        <motion.span
          layoutId="sidebar-active-pill"
          className="sidebar-active-pill"
          transition={SPRING_SNAPPY}
          aria-hidden="true"
        />
      )}
      <Icon size={17} strokeWidth={1.9} style={{ position: 'relative', zIndex: 1 }} />
      <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
    </Link>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [routineEnabled, setRoutineEnabled] = useState(false);
  useStudyTimeTracker(user?.id ?? null);

  useEffect(() => {
    const auth = getAuthUser();
    setUser(auth);
    if (auth?.id && !pathname?.startsWith('/admin')) {
      apiFetch<any>(`/routine?userId=${auth.id}`)
        .then((res) => setRoutineEnabled(Boolean(res?.enabled)))
        .catch(() => setRoutineEnabled(false));
    } else {
      setRoutineEnabled(false);
    }
    if (pathname && !pathname.startsWith('/admin')) {
      trackTraffic('PAGE_VIEW', pathname);
    }
  }, [pathname]);

  useEffect(() => {
    const ping = () => {
      apiFetch('/health').catch(() => {});
    };
    const timer = window.setInterval(ping, 9 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (pathname === '/' || pathname?.startsWith('/exam/') || pathname?.startsWith('/admin')) {
    return null;
  }

  function handleSignOut() {
    clearAuthUser();
    setUser(null);
    router.push('/');
  }

  const isHub = pathname === '/hub';
  const isTenMin = pathname === '/ten-minute';
  const isVocab = pathname === '/vocabulary';
  const isPara = pathname === '/paraphrase';
  const isBooks = pathname?.startsWith('/books');
  const isVoice = pathname === '/voice';
  const isNikolas = pathname === '/nikolas';
  const isCoach = pathname === '/coach';
  const isRoutine = pathname === '/routine';
  const isStudyTime = pathname === '/study-time';
  const isHistory = pathname?.startsWith('/attempts');
  const isSettings = pathname === '/settings';
  const activeMod = MODULE_CATALOG.find((m) => pathname === `/modules/${m.slug}`);
  const sectionTitle = isHub
    ? 'All Modules'
    : isTenMin
      ? '10 Minute School'
      : isVocab
      ? 'Vocabulary Lab'
        : isPara
          ? 'Paraphrase Lab'
          : isBooks
            ? 'Books Library'
            : isVoice
          ? 'Live Voice Tutor'
          : isNikolas
            ? 'Nikolas AI'
            : isCoach
              ? 'AI Band Coach'
              : isRoutine
                ? 'Special Routine'
                : isStudyTime
                  ? 'Study Time'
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
            <motion.div
              aria-hidden="true"
              whileHover={{ rotate: -6, scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              style={{ flex: 'none' }}
            >
              <BrandLogo size={34} radius={10} />
            </motion.div>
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
              <SidebarNavItem href="/hub" label="All Modules" icon={LayoutGrid} active={Boolean(isHub)} />
              <SidebarNavItem href="/coach" label="AI Band Coach" icon={Sparkles} active={Boolean(isCoach)} />
              <SidebarNavItem href="/attempts" label="History" icon={History} active={Boolean(isHistory)} />
            </div>
          </div>

          <div>
            <div className="sidebar-group-lbl">Skills</div>
            <div className="sidebar-list">
              {MODULE_LINKS.map((item) => (
                <SidebarNavItem
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  active={pathname === item.href}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="sidebar-group-lbl">Daily Practice</div>
            <div className="sidebar-list">
              <SidebarNavItem href="/voice" label="Live Voice Tutor" icon={AudioLines} active={Boolean(isVoice)} />
              <SidebarNavItem href="/nikolas" label="Nikolas AI" icon={NikolasMenuIcon} active={Boolean(isNikolas)} />
              <SidebarNavItem href="/vocabulary" label="Vocabulary" icon={BookA} active={Boolean(isVocab)} />
              <SidebarNavItem href="/paraphrase" label="Paraphrase" icon={Repeat} active={Boolean(isPara)} />
              <SidebarNavItem href="/books" label="Books" icon={BookMarked} active={Boolean(isBooks)} />
            </div>
          </div>

          <div>
            <div className="sidebar-group-lbl">Preferences</div>
            <div className="sidebar-list">
              <SidebarNavItem href="/settings" label="Settings" icon={Settings} active={Boolean(isSettings)} />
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
                <div className="mono" style={{ fontSize: 11.5, color: 'var(--mut)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.phone || user.email || 'Signed in'}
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
            {user && (
              <Link
                href="/study-time"
                title="Study Time & Analytics"
                aria-label="Study Time & Analytics"
                className={`btn btn-sm btn-pill ${isStudyTime ? 'btn-primary' : 'btn-ghost'}`}
                style={{
                  width: 34,
                  height: 32,
                  padding: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Clock size={15} strokeWidth={1.9} />
              </Link>
            )}
            {routineEnabled && (
              <Link
                href="/routine"
                title="11-Day Routine"
                aria-label="11-Day Routine"
                className={`btn btn-sm btn-pill ${isRoutine ? 'btn-primary' : 'btn-ghost'}`}
                style={{
                  width: 34,
                  height: 32,
                  padding: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CalendarDays size={15} strokeWidth={1.9} />
              </Link>
            )}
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
          <BrandLogo size={28} radius={8} />
        </Link>

        <div className="mobile-nav-center">{sectionTitle}</div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
          {user && (
            <Link
              href="/study-time"
              title="Study Time & Analytics"
              aria-label="Study Time & Analytics"
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: isStudyTime ? '#fff' : 'var(--fg)',
                background: isStudyTime ? 'var(--a)' : 'transparent',
              }}
            >
              <Clock size={16} strokeWidth={1.9} />
            </Link>
          )}
          {routineEnabled && (
            <Link
              href="/routine"
              title="11-Day Routine"
              aria-label="11-Day Routine"
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: isRoutine ? '#fff' : 'var(--fg)',
                background: isRoutine ? 'var(--a)' : 'transparent',
              }}
            >
              <CalendarDays size={16} strokeWidth={1.9} />
            </Link>
          )}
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
        {[
          { href: '/hub', label: 'Modules', icon: LayoutGrid, active: Boolean(isHub || pathname?.startsWith('/modules/')) },
          { href: '/coach', label: 'Coach', icon: Sparkles, active: Boolean(isCoach) },
          { href: '/voice', label: 'Voice', icon: AudioLines, active: Boolean(isVoice) },
          { href: '/nikolas', label: 'Nikolas', icon: NikolasMenuIcon, active: Boolean(isNikolas) },
          { href: '/vocabulary', label: 'Vocab', icon: BookA, active: Boolean(isVocab) },
          { href: '/paraphrase', label: 'Para', icon: Repeat, active: Boolean(isPara) },
          { href: '/books', label: 'Books', icon: BookMarked, active: Boolean(isBooks) },
          { href: '/attempts', label: 'History', icon: History, active: Boolean(isHistory) },
          { href: '/settings', label: 'Settings', icon: Settings, active: Boolean(isSettings) },
        ].map((tab) => {
          const TabIcon = tab.icon;
          return (
            <Link key={tab.href} href={tab.href} className={tab.active ? 'on' : ''}>
              <motion.span
                className="tab-ico"
                whileTap={{ scale: 0.88 }}
                transition={SPRING_SNAPPY}
                style={{ position: 'relative' }}
              >
                {tab.active && (
                  <motion.span
                    layoutId="tabbar-active-pill"
                    className="tabbar-active-pill"
                    transition={SPRING_SNAPPY}
                    aria-hidden="true"
                  />
                )}
                <TabIcon size={18} strokeWidth={1.9} style={{ position: 'relative', zIndex: 1 }} />
              </motion.span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
