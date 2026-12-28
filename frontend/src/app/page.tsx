'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookA,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Headphones,
  Highlighter,
  LayoutGrid,
  Mic,
  PenLine,
  Play,
  Repeat,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { AuthUser, getAuthUser } from '@/lib/api';
import BrandLogo from '@/components/BrandLogo';
import { EASE_APPLE, SPRING_SNAPPY } from '@/components/MotionPrimitives';
import './landing.css';

type ShowcaseKey = 'mocks' | 'voice' | 'vocab';

const SHOWCASE_ITEMS: Array<{
  key: ShowcaseKey;
  tabLabel: string;
  icon: any;
  title: string;
  desc: string;
  stat: string;
  cta: string;
}> = [
  {
    key: 'mocks',
    tabLabel: 'Cambridge Mocks',
    icon: Headphones,
    title: 'Cambridge Mocks',
    desc: 'Full Cambridge 11–19 Listening, Reading & Speaking papers with authentic timers, map images, highlighter, pen, and eraser.',
    stat: '108+ Real Papers',
    cta: 'Open Mocks',
  },
  {
    key: 'voice',
    tabLabel: 'AI Voice & Coach',
    icon: AudioLines,
    title: 'AI Voice & Coach',
    desc: 'Live speaking partner with natural Bangladeshi Bangla & English voices, Vocab Quiz mode, and exact audio clips for every mistake.',
    stat: '4 Live Modes',
    cta: 'Try Voice Tutor',
  },
  {
    key: 'vocab',
    tabLabel: 'Vocab & Routine',
    icon: BookA,
    title: 'Vocab & Routine',
    desc: '2,900+ IELTS words with 1-line AI sentence suggestions, Paraphrase Lab, 3D page-flip Book Reader, and Daily Study Clock.',
    stat: '2,945+ Words',
    cta: 'Start Practice',
  },
];

const MARQUEE_ITEMS = [
  { icon: Headphones, label: 'Cambridge 11–19 Listening' },
  { icon: BookOpen, label: 'Cambridge 11–19 Reading' },
  { icon: Mic, label: 'Cambridge 11–19 Speaking' },
  { icon: Sparkles, label: 'AI Band Coach' },
  { icon: AudioLines, label: 'Live Voice Tutor' },
  { icon: BookA, label: 'Vocabulary Lab' },
  { icon: Repeat, label: 'Paraphrase Lab' },
  { icon: BookMarked, label: '3D Book Reader' },
  { icon: CalendarDays, label: 'Daily Routine & Clock' },
  { icon: ShieldCheck, label: '10 Minute School Drills' },
];

export default function LandingPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<ShowcaseKey>('voice');
  const [quickPhone, setQuickPhone] = useState('');

  useEffect(() => {
    setUser(getAuthUser());
  }, []);

  const primaryHref = user ? '/dashboard' : '/login';
  const primaryLabel = user ? 'Open Dashboard' : 'Get Started';

  function handleQuickStart(e: React.FormEvent) {
    e.preventDefault();
    if (user) {
      router.push('/dashboard');
      return;
    }
    const clean = quickPhone.trim();
    router.push(clean ? `/login?phone=${encodeURIComponent(clean)}` : '/login');
  }

  return (
    <div className="sm-land">
      {/* ==================== HERO FRAME (Dark Editorial Split) ==================== */}
      <section className="sm-hero-frame" aria-label="SuperMoc Hero">
        <div className="sm-hero-ambient" aria-hidden="true">
          <div className="sm-hero-grid-bg" />
          <div className="sm-hero-glow-a" />
          <div className="sm-hero-glow-b" />
        </div>

        {/* Navigation Bar */}
        <header className="sm-nav">
          <Link href="/" className="sm-brand">
            <BrandLogo size={34} radius={10} />
            <span>SuperMoc</span>
          </Link>

          <nav className="sm-nav-links" aria-label="Primary">
            <a href="#features" className="sm-nav-link">Features</a>
            <a href="#coach" className="sm-nav-link">AI Coach</a>
            <a href="#voice" className="sm-nav-link">Live Voice</a>
            <a href="#routine" className="sm-nav-link">Routine</a>
          </nav>

          <div className="sm-nav-right">
            <Link href="/dashboard" className="sm-dash-btn">
              <span className="sm-dash-dot">
                <LayoutGrid size={13} strokeWidth={2.2} />
              </span>
              <span>Dashboard</span>
            </Link>
          </div>
        </header>

        {/* Split Asymmetric Hero Content */}
        <div className="sm-hero-split">
          {/* Left: Editorial Copy & Actions */}
          <motion.div
            className="sm-hero-copy"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_APPLE }}
          >
            <div className="sm-hero-pill">
              <span className="sm-live-dot" aria-hidden="true" />
              <span>Cambridge 11–19 · AI Band Coach · BD Voice</span>
            </div>

            <h1 className="sm-hero-h1">
              Master IELTS
              <br />
              With Real Mocks
              <br />
              &amp; <span className="sm-hero-accent">Live AI.</span>
            </h1>

            <p className="sm-hero-sub">
              Practice authentic Listening, Reading &amp; Speaking papers, replay exact audio clips for every mistake, and drill vocabulary live in natural English &amp; Bangla.
            </p>

            <form className="sm-cta-bar" onSubmit={handleQuickStart}>
              <input
                type="text"
                className="sm-cta-input"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                placeholder={user ? `Signed in as ${user.name}` : 'Enter your phone number'}
                aria-label="Phone number"
                disabled={Boolean(user)}
              />
              <button type="submit" className="sm-cta-submit">
                <span className="sm-cta-play">
                  <Play size={11} fill="currentColor" />
                </span>
                <span>{primaryLabel}</span>
              </button>
            </form>

            <div className="sm-hero-stats" aria-label="Platform highlights">
              <div className="sm-stat-item">
                <strong>108+</strong>
                <span>Cambridge Papers</span>
              </div>
              <div className="sm-stat-div" aria-hidden="true" />
              <div className="sm-stat-item">
                <strong>2,945+</strong>
                <span>Vocab Words</span>
              </div>
              <div className="sm-stat-div" aria-hidden="true" />
              <div className="sm-stat-item">
                <strong>4 Modes</strong>
                <span>Live Voice Tutor</span>
              </div>
            </div>
          </motion.div>

          {/* Right: Layered Floating App Preview Stack */}
          <motion.div
            className="sm-hero-visual"
            initial={{ opacity: 0, y: 26, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.52, delay: 0.08, ease: EASE_APPLE }}
          >
            {/* Floating Top-Right: Vocab Quiz Pill */}
            <div className="sm-float-card top">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className="sm-float-chip"><Mic size={11} /> Vocab Quiz</span>
                <span className="sm-float-meta">Nabanita (BD)</span>
              </div>
              <div className="sm-float-title">
                &ldquo;Grim&rdquo; <span lang="bn" className="sm-bn">মানে কী?</span>
              </div>
              <div className="sm-float-sub">
                Correct answer: <span lang="bn" className="sm-bn" style={{ color: '#ffb06b' }}>গম্ভীর</span> · 18/19
              </div>
            </div>

            {/* Centerpiece Elevated Mock Report Card */}
            <div className="sm-hero-main-card">
              <div className="sm-hmc-head">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <BrandLogo size={28} radius={8} />
                  <div>
                    <div className="sm-hmc-title">Cambridge 19 · Listening</div>
                    <div className="sm-hmc-sub">Full Timed Mock · 4 Parts</div>
                  </div>
                </div>
                <span className="sm-hmc-band">Band 7.5</span>
              </div>

              <div className="sm-hmc-score">
                <span className="num">33</span>
                <span className="den">/ 40</span>
                <span className="lbl">correct answers</span>
              </div>

              <div className="sm-hmc-parts">
                {[
                  { p: 'P1', s: '9/10', w: '90%' },
                  { p: 'P2', s: '8/10', w: '80%' },
                  { p: 'P3', s: '7/10', w: '70%' },
                  { p: 'P4', s: '9/10', w: '90%' },
                ].map((x) => (
                  <div key={x.p} className="sm-hmc-part">
                    <div className="p">{x.p}</div>
                    <div className="s">{x.s}</div>
                    <div className="sm-hmc-track">
                      <div className="sm-hmc-fill" style={{ width: x.w }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="sm-hmc-clip">
                <span className="sm-hmc-play">
                  <Play size={10} fill="currentColor" /> Play Clip · 00:43–01:01
                </span>
                <span className="sm-hmc-clip-txt">
                  <Volume2 size={13} /> 7 mistakes ready
                </span>
              </div>
            </div>

            {/* Floating Bottom-Left: Daily Routine Pill */}
            <div className="sm-float-card bottom">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className="sm-float-chip green"><CalendarDays size={11} /> Daily Routine</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#4ade80' }}>6 / 6 done</span>
              </div>
              <div className="sm-float-row">
                <span>1 Full Mock · 8h Goal</span>
                <CheckCircle2 size={14} color="#4ade80" />
              </div>
              <div className="sm-hmc-track" style={{ height: 5 }}>
                <div className="sm-hmc-fill" style={{ width: '84%' }} />
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ==================== CONTENT PILL MARQUEE ==================== */}
      <section className="sm-strip-sec" aria-label="Included Content">
        <h2 className="sm-strip-heading">
          Loaded With <strong>108+ Cambridge Tests</strong> &amp; <strong>2,945+ Words</strong>
        </h2>
        <div className="sm-marquee-wrap">
          <div className="sm-marquee-track">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={idx} className="sm-brand-pill">
                  <Icon size={16} color="#e25303" strokeWidth={2.1} />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== INTERACTIVE 3-TAB SHOWCASE ==================== */}
      <section id="features" className="sm-sec">
        <motion.div
          className="sm-sec-head"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: EASE_APPLE }}
        >
          <span className="sm-eyebrow"><LayoutGrid size={13} /> All-in-one Studio</span>
          <h2 className="sm-h2">
            Get the Most Complete and
            <br />
            <em>Easy-to-Use</em> IELTS Workspace
          </h2>
        </motion.div>

        <div className="sm-tabs-wrap">
          <div className="sm-tabs" role="tablist" aria-label="Core studio modules">
            {SHOWCASE_ITEMS.map((item) => {
              const Icon = item.icon;
              const isOn = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={isOn}
                  className={`sm-tab-btn ${isOn ? 'on' : ''}`}
                  onClick={() => setActiveTab(item.key)}
                >
                  {isOn && (
                    <motion.span
                      layoutId="landing-tab-pill"
                      className="sm-tab-pill"
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  <Icon size={15} />
                  <span>{item.tabLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm-showcase-grid">
          {SHOWCASE_ITEMS.map((item) => {
            const Icon = item.icon;
            const featured = activeTab === item.key;
            return (
              <motion.div
                key={item.key}
                layout
                transition={SPRING_SNAPPY}
                className={`sm-show-card ${featured ? 'featured' : ''}`}
                onClick={() => setActiveTab(item.key)}
              >
                <div>
                  <div className="sm-show-ico">
                    <Icon size={22} strokeWidth={2.1} />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </div>

                <div className="sm-show-foot">
                  <span className="sm-show-stat">{item.stat}</span>
                  <Link
                    href={primaryHref}
                    className="sm-learn-pill"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>{item.cta}</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* ==================== SPOTLIGHT 1: MISTAKE CLIPS & COACH ==================== */}
      <section id="coach" className="sm-sec">
        <motion.div
          className="sm-sec-head"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: EASE_APPLE }}
        >
          <span className="sm-eyebrow"><Sparkles size={13} /> AI Band Coach</span>
          <h2 className="sm-h2">
            Turn Every Mistake Into a
            <br />
            <em>Band 7+</em> Fix Plan
          </h2>
          <p className="sm-lead">
            Hear the exact audio slice behind every wrong Listening answer, see part-by-part charts, and read a direct explanation in English or Bangla.
          </p>
        </motion.div>

        <motion.div
          className="sm-circuit-stage"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE_APPLE }}
        >
          <div className="sm-circuit-line" aria-hidden="true" />
          <div className="sm-spotlight-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="sm-mock-chip">Q12 · Part 2</span>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(215,0,21,0.09)', color: '#b80012', whiteSpace: 'nowrap' }}>
                  Your answer: D
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(36,138,61,0.1)', color: '#1b6b2f', whiteSpace: 'nowrap' }}>
                  Correct: B
                </span>
              </div>
              <span style={{ fontSize: 12, color: '#7a6d62', fontWeight: 600, whiteSpace: 'nowrap' }}>Exact Timestamp</span>
            </div>

            <p style={{ margin: '14px 0 0', fontSize: 14.5, fontWeight: 700, color: '#1c1917', lineHeight: 1.45 }}>
              Which change has been made so far during the refurbishment of the theatre?
            </p>

            <div className="sm-clip-bar">
              <span className="sm-clip-play">
                <Play size={11} fill="currentColor" /> Play Clip · 00:43–01:01
              </span>
              <div className="sm-wave" aria-hidden="true">
                {[30, 55, 80, 42, 95, 70, 50, 88, 60, 40, 76, 48, 36, 62, 44, 28, 52, 34].map((h, i) => (
                  <span key={i} className={i < 9 ? 'lit' : ''} style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>

            <div className="sm-quote-box">
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#e25303', marginBottom: 3 }}>Audio Transcript</div>
              &ldquo;We&rsquo;ve installed a new type of seating throughout the auditorium.&rdquo;
            </div>

            <Link
              href={primaryHref}
              className="sm-cta-submit"
              style={{ width: '100%', justifyContent: 'center', padding: '0 20px', background: 'linear-gradient(135deg, #ff6b00, #e25303)' }}
            >
              <TrendingUp size={15} />
              <span>View Full Mistakes &amp; Charts</span>
            </Link>
          </div>
        </motion.div>
      </section>

      {/* ==================== SPOTLIGHT 2: LIVE VOICE TUTOR HUB ==================== */}
      <section id="voice" className="sm-sec">
        <motion.div
          className="sm-sec-head"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: EASE_APPLE }}
        >
          <span className="sm-eyebrow"><Mic size={13} /> Live Voice Tutor</span>
          <h2 className="sm-h2">
            Speak Naturally in English &amp; <em>Bangla</em>
          </h2>
          <p className="sm-lead">
            Practice IELTS Speaking, debate ideas, or quiz your custom vocabulary range with instant voice replies and natural Bangladeshi neural voices.
          </p>
        </motion.div>

        <motion.div
          className="sm-hub-stage"
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE_APPLE }}
        >
          <div className="sm-spoke-col left">
            <div className="sm-spoke-pill">
              <span className="sm-spoke-ico"><Mic size={15} /></span>
              <span>IELTS Speaking</span>
            </div>
            <div className="sm-spoke-pill">
              <span className="sm-spoke-ico"><PenLine size={15} /></span>
              <span>Grammar Coach</span>
            </div>
          </div>

          <div className="sm-voice-hub">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="sm-orb-mini">
                <AudioLines size={26} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>Live Vocab Quiz</div>
                <div style={{ fontSize: 12.5, color: '#7a6d62' }}>Ava · Sonia · Nabanita (BD) · Pradeep (BD)</div>
              </div>
            </div>
            <div className="sm-mock-row">
              <span>Selected Deck</span>
              <span style={{ color: '#e25303' }}>Cambridge 10–18</span>
            </div>
            <div style={{ padding: '12px 14px', borderRadius: 14, background: '#fcf8f3', border: '1px solid rgba(28,25,23,0.08)', fontSize: 13.5, lineHeight: 1.6 }}>
              <span style={{ color: '#7a6d62', fontWeight: 600 }}>AI Tutor: </span>
              <strong>&ldquo;Wrong. Grim means <span lang="bn" className="sm-bn">গম্ভীর</span>. Next: What does Gist mean?&rdquo;</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: '#7a6d62', fontWeight: 600 }}>
              <span>1 word at a time · No loops</span>
              <span style={{ color: '#248a3d', fontWeight: 700 }}>Direct Answers</span>
            </div>
          </div>

          <div className="sm-spoke-col right">
            <div className="sm-spoke-pill">
              <span className="sm-spoke-ico"><Sparkles size={15} /></span>
              <span>Topic Debate</span>
            </div>
            <div className="sm-spoke-pill">
              <span className="sm-spoke-ico"><BookA size={15} /></span>
              <span>Vocab Quiz</span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ==================== SPLIT SPOTLIGHT: BOOKS, NOTES & ROUTINE ==================== */}
      <section id="routine" className="sm-sec">
        <div className="sm-split">
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.42, ease: EASE_APPLE }}
          >
            <span className="sm-eyebrow"><BookMarked size={13} /> Study System</span>
            <h2 className="sm-h2" style={{ textAlign: 'left' }}>
              Keep Every Study Session
              <br />
              <em>On Track</em> Every Day
            </h2>
            <p className="sm-lead" style={{ margin: '14px 0 0', textAlign: 'left' }}>
              Read IELTS books with 3D page turns, highlight and erase notes cleanly, follow a daily checklist with custom hours, and review weekly study progress.
            </p>
            <div className="sm-pill-grid">
              <div className="sm-mini-feat"><BookMarked size={15} /> 3D Page-Flip Reader</div>
              <div className="sm-mini-feat"><Highlighter size={15} /> Highlight &amp; Eraser</div>
              <div className="sm-mini-feat"><Clock size={15} /> Embedded Study Clock</div>
              <div className="sm-mini-feat"><TrendingUp size={15} /> Weekly Report Chart</div>
            </div>
          </motion.div>

          <motion.div
            className="sm-split-visual"
            initial={{ opacity: 0, x: 16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.42, ease: EASE_APPLE }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 12.5, color: '#7a6d62', fontWeight: 700 }}>Weekly Study Tracker</div>
                <div className="sm-mock-kpi" style={{ fontSize: 30 }}>44h 20m<span>this week</span></div>
              </div>
              <span className="sm-mock-chip">Goal: 8h/day</span>
            </div>

            <div className="sm-week-bars" aria-hidden="true">
              {[
                { day: 'Sun', h: 72, goal: false },
                { day: 'Mon', h: 92, goal: true },
                { day: 'Tue', h: 86, goal: true },
                { day: 'Wed', h: 64, goal: false },
                { day: 'Thu', h: 98, goal: true },
                { day: 'Fri', h: 82, goal: true },
                { day: 'Sat', h: 55, goal: false },
              ].map((b) => (
                <div key={b.day} className="sm-week-bar-col">
                  <div className={`sm-week-bar ${b.goal ? 'goal' : ''}`} style={{ height: `${b.h}%` }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#7a6d62' }}>{b.day}</span>
                </div>
              ))}
            </div>

            <div className="sm-status-strip">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} /> Routine &amp; Study Target Active
              </span>
              <Link href={primaryHref} style={{ textDecoration: 'underline' }}>Open →</Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ==================== BOTTOM CTA BANNER ==================== */}
      <section className="sm-bottom-cta" aria-label="Get started">
        <div className="sm-hero-geo" aria-hidden="true">
          <div className="sm-hero-tile t1" style={{ top: '12%', left: '-50px' }} />
          <div className="sm-hero-tile t2" style={{ top: '8%', right: '-40px' }} />
        </div>
        <h2>Start Your IELTS Prep in Under 1 Minute</h2>
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Link href={primaryHref} className="sm-cta-submit" style={{ padding: '0 26px 0 10px', height: 48, fontSize: 15 }}>
            <span className="sm-cta-play" style={{ width: 32, height: 32 }}>
              <Play size={12} fill="currentColor" />
            </span>
            <span>{primaryLabel}</span>
          </Link>
          {!user && (
            <Link
              href="/dashboard"
              className="sm-cta-submit"
              style={{ padding: '0 22px', height: 48, fontSize: 15, background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.42)' }}
            >
              <span>Explore Dashboard</span>
              <ArrowRight size={15} />
            </Link>
          )}
        </div>
      </section>

      {/* ==================== FOOTER ==================== */}
      <footer className="sm-footer">
        <div className="sm-footer-grid">
          <div>
            <div className="sm-brand sm-brand-dark" style={{ marginBottom: 12 }}>
              <BrandLogo size={34} radius={10} />
              <span>SuperMoc</span>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: '#7a6d62', maxWidth: 300 }}>
              A focused IELTS preparation studio with Cambridge 11–19 mocks, AI mistake clips, live voice tutoring, and daily routine tracking.
            </p>
          </div>

          <div className="sm-footer-col">
            <h4>Studio</h4>
            <a href="#features">Cambridge Mocks</a>
            <a href="#coach">AI Band Coach</a>
            <a href="#voice">Live Voice Tutor</a>
            <a href="#routine">Books &amp; Routine</a>
          </div>

          <div className="sm-footer-col">
            <h4>Account</h4>
            <Link href="/login">Login</Link>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/vocabulary">Vocabulary Lab</Link>
            <Link href="/settings">Settings</Link>
          </div>

          <div className="sm-footer-col">
            <h4>Creator</h4>
            <a
              href="https://www.facebook.com/irfanhasan007"
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: '#1c1917' }}
            >
              <span>Irfan Hasan Hridoy</span>
              <ArrowUpRight size={13} />
            </a>
            <span style={{ fontSize: 12.5, color: '#7a6d62' }}>supermoc.vercel.app</span>
          </div>
        </div>

        <div className="sm-footer-bottom">
          <span>SuperMoc · IELTS Studio</span>
          <span>© 2026 SuperMoc. All Rights Reserved.</span>
        </div>
      </footer>
    </div>
  );
}
