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
  FilePlus2,
  Headphones,
  Highlighter,
  Infinity as InfinityIcon,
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
    tabLabel: 'Cambridge ও Custom মক',
    icon: Headphones,
    title: 'Unlimited ও Cambridge মক',
    desc: 'Cambridge 11–19 Listening, Reading ও Speaking সহ ১০৮+ আসল মক পেপার, সাথে নিজের PDF/Audio আপলোড করে Custom Mock দেওয়ার সুবিধা।',
    stat: 'সম্পূর্ণ ফ্রি · আনলিমিটেড',
    cta: 'মক শুরু করো',
  },
  {
    key: 'voice',
    tabLabel: 'Live Voice ও AI Fix',
    icon: AudioLines,
    title: 'Live Voice ও ভুল সংশোধন',
    desc: 'প্রাকৃতিক বাংলাদেশি বাংলা ও ইংরেজি ভয়েসে Speaking, Debate ও Vocab Quiz — মকের পর প্রতিটি ভুলের অডিও ক্লিপসহ AI ব্যাখ্যা।',
    stat: '৪টি লাইভ মোড · ফ্রি',
    cta: 'ভয়েস প্র্যাকটিস',
  },
  {
    key: 'vocab',
    tabLabel: 'AI রুটিন ও Vocab',
    icon: BookA,
    title: 'AI Routine ও Vocabulary',
    desc: 'প্রতিদিনের পড়ার রুটিন প্ল্যান, Study Clock ও Weekly Report, সাথে ২,৯৪৫+ শব্দের ভোকাব ল্যাব ও ১-লাইন AI বাক্য সাজেশন।',
    stat: '২,৯৪৫+ শব্দ · ফ্রি',
    cta: 'প্র্যাকটিস শুরু করো',
  },
];

const UNIQUE_FEATURES = [
  {
    icon: CalendarDays,
    badge: '100% Free',
    title: 'AI রুটিন প্ল্যানার',
    desc: 'প্রতিদিন কী পড়বে, কত ঘণ্টা পড়বে—AI রুটিন প্ল্যান, টু-ডু চেকলিস্ট, স্টাডি ক্লক ও সাপ্তাহিক রিপোর্টে সব ট্র্যাক থাকুক।',
    accent: true,
  },
  {
    icon: InfinityIcon,
    badge: '100% Free',
    title: 'আনলিমিটেড মক টেস্ট',
    desc: 'কোনো ডেইলি লিমিট বা পেওয়াল নেই। Listening, Reading ও Speaking—যতবার খুশি ততবার ফুল মক টেস্ট দাও।',
  },
  {
    icon: Headphones,
    badge: '108+ Papers',
    title: 'Cambridge 11–19 মক',
    desc: 'আসল Cambridge 11–19 বইয়ের মক পেপার—টাইমার, ম্যাপ ইমেজ, হাইলাইটার, পেন ও ইরেজারসহ হুবহু পরীক্ষার অভিজ্ঞতা।',
  },
  {
    icon: FilePlus2,
    badge: 'Unique',
    title: 'কাস্টম মক (Custom Mock)',
    desc: 'নিজের যেকোনো PDF, ছবি, প্রশ্ন ও অডিও আপলোড করে নিজের মতো Custom Mock তৈরি করে পরীক্ষা দাও।',
  },
  {
    icon: Mic,
    badge: 'BD Voice',
    title: 'লাইভ ভয়েস প্র্যাকটিস',
    desc: 'Natural বাংলা (Nabanita/Pradeep) ও ইংরেজি ভয়েসে Speaking, Grammar Coach, Debate ও মুখে মুখে Vocab Quiz (পড়া ধরা)।',
  },
  {
    icon: Sparkles,
    badge: 'AI Fix Plan',
    title: 'ভুল শনাক্ত ও AI সংশোধন',
    desc: 'মক শেষে প্রতিটি ভুল প্রশ্নের এক্সাক্ট অডিও ক্লিপ কেটে এনে শোনাবে, চার্ট দেখাবে এবং কীভাবে Band 7+ করবে তার সমাধান দেবে।',
    accent: true,
  },
];

const MARQUEE_ITEMS = [
  { icon: ShieldCheck, label: 'সব ফিচার ১০০% ফ্রি' },
  { icon: InfinityIcon, label: 'Unlimited Mock Tests' },
  { icon: Headphones, label: 'Cambridge 11–19 Listening' },
  { icon: BookOpen, label: 'Cambridge 11–19 Reading' },
  { icon: Mic, label: 'Cambridge 11–19 Speaking' },
  { icon: FilePlus2, label: 'Custom Mock Builder' },
  { icon: Sparkles, label: 'AI Mistake Finder & Fix' },
  { icon: AudioLines, label: 'Live Voice Practice (BD)' },
  { icon: BookA, label: 'Vocabulary Lab (2,945+)' },
  { icon: CalendarDays, label: 'AI Routine & Study Clock' },
  { icon: Repeat, label: 'Paraphrase Lab' },
  { icon: BookMarked, label: '3D Page-Flip Book Reader' },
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
  const primaryLabel = user ? 'Open Dashboard' : 'ফ্রি শুরু করো';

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
      {/* ==================== HERO FRAME (Pure White #FFFFFF) ==================== */}
      <section className="sm-hero-frame" aria-label="SuperMoc Hero">
        {/* Navigation Bar */}
        <header className="sm-nav">
          <Link href="/" className="sm-brand">
            <BrandLogo size={34} radius={10} />
            <span>SuperMoc</span>
          </Link>

          <nav className="sm-nav-links" aria-label="Primary">
            <a href="#unique" className="sm-nav-link">Features</a>
            <a href="#coach" className="sm-nav-link">AI Fix</a>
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
          {/* Left: Bilingual Copy & Actions */}
          <motion.div
            className="sm-hero-copy"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_APPLE }}
          >
            <div className="sm-hero-pill">
              <span className="sm-free-tag">১০০% ফ্রি</span>
              <span>Cambridge 11–19 · Custom Mock · Live Voice</span>
            </div>

            <h1 className="sm-hero-h1">
              IELTS প্রস্তুতির সবকিছু
              <br />
              এক জায়গায়, <span className="sm-hero-accent">সম্পূর্ণ ফ্রি।</span>
            </h1>

            <p className="sm-hero-sub">
              <strong>Unlimited ও Cambridge মক</strong>, নিজের <strong>Custom Mock</strong>, <strong>AI রুটিন প্ল্যান</strong>, <strong>Vocab ল্যাব</strong> এবং <strong>Live Voice Practice</strong>—আর প্রতিটা মকের পর AI নিজেই তোমার ভুলগুলো চিহ্নিত করে সংশোধনের উপায় বলে দেবে।
            </p>

            <form className="sm-cta-bar" onSubmit={handleQuickStart}>
              <input
                type="text"
                className="sm-cta-input"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                placeholder={user ? `Signed in as ${user.name}` : 'তোমার ফোন নাম্বার দাও (Free Account)'}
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
                <strong>১০০% ফ্রি</strong>
                <span>কোনো Hidden Fee নেই</span>
              </div>
              <div className="sm-stat-div" aria-hidden="true" />
              <div className="sm-stat-item">
                <strong>108+</strong>
                <span>Cambridge Mock</span>
              </div>
              <div className="sm-stat-div" aria-hidden="true" />
              <div className="sm-stat-item">
                <strong>2,945+</strong>
                <span>Vocab Words</span>
              </div>
            </div>
          </motion.div>

          {/* Right: Crisp White Product Preview Stack */}
          <motion.div
            className="sm-hero-visual"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_APPLE }}
          >
            {/* Top-Right: Vocab Quiz Card */}
            <div className="sm-float-card top">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className="sm-float-chip"><Mic size={11} /> Live Vocab Quiz</span>
                <span className="sm-float-meta">Nabanita (BD)</span>
              </div>
              <div className="sm-float-title">
                &ldquo;Grim&rdquo; <span lang="bn" className="sm-bn">মানে কী?</span>
              </div>
              <div className="sm-float-sub">
                সঠিক উত্তর: <span lang="bn" className="sm-bn" style={{ color: '#e25303' }}>গম্ভীর</span> · 18/19
              </div>
            </div>

            {/* Centerpiece Mock Report Card */}
            <div className="sm-hero-main-card">
              <div className="sm-hmc-head">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <BrandLogo size={28} radius={8} />
                  <div>
                    <div className="sm-hmc-title">Cambridge 19 · Listening</div>
                    <div className="sm-hmc-sub">Unlimited Timed Mock · Free</div>
                  </div>
                </div>
                <span className="sm-hmc-band">Band 7.5</span>
              </div>

              <div className="sm-hmc-score">
                <span className="num">33</span>
                <span className="den">/ 40</span>
                <span className="lbl">সঠিক উত্তর</span>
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
                  <Volume2 size={13} /> ৭টি ভুলের অডিও ও AI সমাধান
                </span>
              </div>
            </div>

            {/* Bottom-Left: AI Daily Routine Card */}
            <div className="sm-float-card bottom">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span className="sm-float-chip green"><CalendarDays size={11} /> AI Routine Plan</span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#1b6b2f' }}>6 / 6 done</span>
              </div>
              <div className="sm-float-row">
                <span>1 Full Mock · 8h Goal</span>
                <CheckCircle2 size={14} color="#1b6b2f" />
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
          সব ফিচার <strong>১০০% ফ্রি</strong> — <strong>108+ Cambridge মক</strong> ও <strong>2,945+ Vocab</strong>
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

      {/* ==================== UNIQUE FREE FEATURES BENTO GRID ==================== */}
      <section id="unique" className="sm-sec">
        <motion.div
          className="sm-sec-head"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: EASE_APPLE }}
        >
          <span className="sm-eyebrow"><ShieldCheck size={13} /> সব ফিচার সম্পূর্ণ ফ্রি</span>
          <h2 className="sm-h2">
            SuperMoc-এর <em>Unique</em> ফিচারগুলো
          </h2>
          <p className="sm-lead">
            অন্য কোথাও যেসব ফিচারের জন্য আলাদা সাবস্ক্রিপশন লাগে, SuperMoc-এ তার সবকিছুই পাচ্ছ একদম ফ্রিতে।
          </p>
        </motion.div>

        <div className="sm-bento-grid">
          {UNIQUE_FEATURES.map((f, idx) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={f.title}
                className={`sm-bento-card ${f.accent ? 'free-accent' : ''}`}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.32, delay: idx * 0.04, ease: EASE_APPLE }}
              >
                <div className="sm-bento-top">
                  <span className="sm-bento-ico"><Icon size={20} strokeWidth={2.1} /></span>
                  <span className="sm-bento-badge">{f.badge}</span>
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </motion.div>
            );
          })}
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
            একটি প্ল্যাটফর্মেই <em>IELTS</em>-এর পুরো প্রস্তুতি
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

      {/* ==================== SPOTLIGHT 1: MISTAKE CLIPS & AI FIX ==================== */}
      <section id="coach" className="sm-sec">
        <motion.div
          className="sm-sec-head"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: EASE_APPLE }}
        >
          <span className="sm-eyebrow"><Sparkles size={13} /> AI ভুল শনাক্ত ও সংশোধন</span>
          <h2 className="sm-h2">
            মকের পর প্রতিটি ভুলকে বদলে দাও <em>Band 7+</em> প্ল্যানে
          </h2>
          <p className="sm-lead">
            Listening-এর কোন প্রশ্নে কেন ভুল হলো—অডিওর ঠিক ওই অংশটি কেটে এনে শোনাবে, চার্টে দুর্বল পার্ট দেখাবে এবং বাংলা/ইংরেজিতে সহজ সমাধান দেবে।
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
                  আপনার উত্তর: D
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(36,138,61,0.1)', color: '#1b6b2f', whiteSpace: 'nowrap' }}>
                  সঠিক: B
                </span>
              </div>
              <span style={{ fontSize: 12, color: '#6f6258', fontWeight: 600, whiteSpace: 'nowrap' }}>Exact Audio Clip</span>
            </div>

            <p style={{ margin: '14px 0 0', fontSize: 14.5, fontWeight: 700, color: '#1c1917', lineHeight: 1.5 }}>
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
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#e25303', marginBottom: 3 }}>অডিওতে যা বলা হয়েছে</div>
              &ldquo;We&rsquo;ve installed a new type of seating throughout the auditorium.&rdquo;
            </div>

            <Link
              href={primaryHref}
              className="sm-cta-submit"
              style={{ width: '100%', justifyContent: 'center', padding: '0 20px' }}
            >
              <TrendingUp size={15} />
              <span>ভুলগুলোর চার্ট ও সমাধান দেখো</span>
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
          <span className="sm-eyebrow"><Mic size={13} /> Live Voice Practice</span>
          <h2 className="sm-h2">
            ইংরেজি ও <em>বাংলায়</em> লাইভ কথা বলে প্র্যাকটিস করো
          </h2>
          <p className="sm-lead">
            IELTS Speaking মক, Grammar Coach, Topic Debate অথবা নিজের Vocab লিস্ট ধরে মুখে মুখে পড়া ধরা—প্রাকৃতিক বাংলাদেশি ভয়েসসহ একদম ফ্রি।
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
                <div style={{ fontWeight: 700, fontSize: 16 }}>Live Vocab Quiz (পড়া ধরা)</div>
                <div style={{ fontSize: 12.5, color: '#6f6258' }}>Ava · Sonia · Nabanita (BD) · Pradeep (BD)</div>
              </div>
            </div>
            <div className="sm-mock-row">
              <span>Selected Deck</span>
              <span style={{ color: '#e25303' }}>Cambridge 10–18</span>
            </div>
            <div style={{ padding: '12px 14px', borderRadius: 14, background: '#fcf8f3', border: '1px solid rgba(28,25,23,0.08)', fontSize: 13.5, lineHeight: 1.6 }}>
              <span style={{ color: '#6f6258', fontWeight: 600 }}>AI Tutor: </span>
              <strong>&ldquo;Wrong. Grim means <span lang="bn" className="sm-bn">গম্ভীর</span>. Next: What does Gist mean?&rdquo;</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: '#6f6258', fontWeight: 600 }}>
              <span>ভুল হলে সাথে সাথে সঠিক উত্তর</span>
              <span style={{ color: '#1b6b2f', fontWeight: 700 }}>100% Free</span>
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

      {/* ==================== SPLIT SPOTLIGHT: AI ROUTINE & STUDY SYSTEM ==================== */}
      <section id="routine" className="sm-sec">
        <div className="sm-split">
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.42, ease: EASE_APPLE }}
          >
            <span className="sm-eyebrow"><BookMarked size={13} /> AI রুটিন ও স্টাডি সিস্টেম</span>
            <h2 className="sm-h2" style={{ textAlign: 'left' }}>
              প্রতিদিনের পড়া থাকুক <em>AI রুটিন</em>-এ গুছানো
            </h2>
            <p className="sm-lead" style={{ margin: '14px 0 0', textAlign: 'left' }}>
              ডেইলি টার্গেট ঘণ্টা সেট করো, প্রতিদিনের টাস্ক টিক দাও, Study Clock-এ সময় ট্র্যাক করো এবং 3D পেজ-ফ্লিপ Book Reader ও Highlighter দিয়ে নোট রেখে পড়ো।
            </p>
            <div className="sm-pill-grid">
              <div className="sm-mini-feat"><CalendarDays size={15} /> AI Daily Routine</div>
              <div className="sm-mini-feat"><Clock size={15} /> Built-in Study Clock</div>
              <div className="sm-mini-feat"><BookMarked size={15} /> 3D Page-Flip Reader</div>
              <div className="sm-mini-feat"><Highlighter size={15} /> Highlight &amp; Eraser</div>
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
                <div style={{ fontSize: 12.5, color: '#6f6258', fontWeight: 700 }}>Weekly Study Tracker</div>
                <div className="sm-mock-kpi" style={{ fontSize: 30 }}>44h 20m<span>এই সপ্তাহে</span></div>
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
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#6f6258' }}>{b.day}</span>
                </div>
              ))}
            </div>

            <div className="sm-status-strip">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} /> ডেইলি রুটিন ও টার্গেট চালু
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
        <h2>আজই ফ্রি শুরু করো তোমার IELTS প্রস্তুতি</h2>
        <p style={{ position: 'relative', zIndex: 2, margin: '0 auto 24px', maxWidth: 540, fontSize: 15.5, color: 'rgba(255,255,255,0.92)' }}>
          Unlimited Mock, Cambridge 11–19, Custom Mock, AI রুটিন ও Live Voice Practice — সবকিছুই সম্পূর্ণ ফ্রি।
        </p>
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
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: '#6f6258', maxWidth: 310 }}>
              সম্পূর্ণ ফ্রি IELTS প্রস্তুতি স্টুডিও — Cambridge 11–19 ও Custom মক, AI ভুল সংশোধন, Live Voice Practice, Vocab ল্যাব ও Daily Routine।
            </p>
          </div>

          <div className="sm-footer-col">
            <h4>Studio</h4>
            <a href="#unique">Free Features</a>
            <a href="#coach">AI Mistake Fix</a>
            <a href="#voice">Live Voice Practice</a>
            <a href="#routine">AI Routine &amp; Clock</a>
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
            <span style={{ fontSize: 12.5, color: '#6f6258' }}>supermoc.vercel.app</span>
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
