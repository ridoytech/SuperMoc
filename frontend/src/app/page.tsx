'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BarChart3,
  BookA,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FilePlus2,
  Headphones,
  Highlighter,
  Infinity as InfinityIcon,
  LayoutGrid,
  Mic,
  Minus,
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

type Lang = 'bn' | 'en';
type ShowcaseKey = 'mocks' | 'voice' | 'vocab';

const CONTENT: Record<Lang, any> = {
  bn: {
    nav: { features: 'ফিচার', coach: 'AI সমাধান', voice: 'ভয়েস', routine: 'রুটিন', dashboard: 'Dashboard' },
    hero: {
      freeBadge: '১০০% ফ্রি',
      pillText: 'Cambridge 11–19 · Custom Mock · Live Voice',
      h1a: 'IELTS প্রস্তুতির সবকিছু',
      h1b: 'এক জায়গায়,',
      h1Accent: 'সম্পূর্ণ ফ্রি।',
      sub: 'Unlimited ও Cambridge মক টেস্ট, নিজের Custom Mock, AI রুটিন প্ল্যান, Vocabulary ল্যাব এবং Live Voice Practice—আর প্রতিটি মকের পর AI নিজেই তোমার ভুলগুলো ধরে অডিও ক্লিপসহ সংশোধনের উপায় বলে দেবে।',
      phonePlaceholder: 'তোমার ফোন নাম্বার দাও (Free Account)',
      ctaGuest: 'ফ্রি শুরু করো',
      ctaUser: 'Open Dashboard',
      stat1: ['১০০% ফ্রি', 'কোনো Hidden Fee নেই'],
      stat2: ['108+', 'Cambridge মক পেপার'],
      stat3: ['2,945+', 'Vocabulary শব্দ'],
      mockSub: 'Unlimited Timed Mock · Free',
      mockCorrect: 'সঠিক উত্তর',
      mockClipNote: '৭টি ভুলের অডিও ও AI সমাধান',
      vocabChip: 'Live Vocab Quiz',
      vocabAns: 'সঠিক উত্তর:',
      routineChip: 'AI Routine Plan',
      routineRow: '1 Full Mock · 8h Goal',
    },
    metrics: [
      { v: '108+', l: 'Cambridge 11–19 মক', s: 'Listening · Reading · Speaking' },
      { v: '2,945+', l: 'Vocabulary শব্দভাণ্ডার', s: 'A–Z ও Cambridge 10–18 লিস্ট' },
      { v: '4 মোড', l: 'Live Voice Practice', s: 'BD বাংলা ও ইংরেজি ভয়েস' },
      { v: '৳০', l: 'সব সময় সম্পূর্ণ ফ্রি', s: 'কোনো কার্ড বা লিমিট নেই' },
    ],
    marqueeHeading: ['সব ফিচার ', '১০০% ফ্রি', ' — ', '108+ Cambridge মক', ' ও ', '2,945+ Vocab'],
    unique: {
      eyebrow: 'সব ফিচার সম্পূর্ণ ফ্রি',
      h2a: 'SuperMoc-এর ',
      h2em: 'Unique',
      h2b: ' ফিচারগুলো',
      lead: 'যেসব টুলের জন্য অন্য সাইটে মাসিক টাকা দিতে হয়, SuperMoc-এ তার প্রতিটিই একদম ফ্রি ও আনলিমিটেড।',
      items: [
        {
          icon: CalendarDays,
          badge: '100% Free',
          title: 'AI রুটিন প্ল্যানার',
          desc: 'প্রতিদিন কী পড়বে ও কত ঘণ্টা পড়বে—AI দিয়ে সাজানো ডেইলি চেকলিস্ট, স্টাডি ক্লক ও সাপ্তাহিক রিপোর্ট।',
          points: ['Daily To-Do ও টার্গেট ঘণ্টা', 'Built-in Study Clock ট্র্যাকিং', 'Weekly প্রগ্রেস বার চার্ট'],
          accent: true,
        },
        {
          icon: InfinityIcon,
          badge: '100% Free',
          title: 'আনলিমিটেড মক টেস্ট',
          desc: 'কোনো ডেইলি লিমিট বা পেওয়াল ছাড়াই যতবার খুশি Listening, Reading ও Speaking মক দাও।',
          points: ['রিয়েল IELTS টাইমার ও লেআউট', 'তাৎক্ষণিক Band স্কোর হিসাব', 'সম্পূর্ণ অ্যাটেম্পট হিস্ট্রি সেভ'],
        },
        {
          icon: Headphones,
          badge: '108+ Papers',
          title: 'Cambridge 11–19 মক',
          desc: 'Cambridge 11 থেকে 19 পর্যন্ত আসল প্রশ্নপত্র—ম্যাপ ইমেজ, অডিও প্লেয়ার, হাইলাইটার ও ইরেজারসহ।',
          points: ['৩৬ Listening · ৩৬ Reading · ৩৬ Speaking', 'হাইলাইট, পেন ও ইরেজার টুল', 'Lecture 2–7 স্পেশাল ড্রিলস'],
        },
        {
          icon: FilePlus2,
          badge: 'Unique',
          title: 'কাস্টম মক (Custom Mock)',
          desc: 'নিজের PDF, ছবি, প্রশ্ন বা অডিও ফাইল আপলোড করে যেকোনো সময় Custom Mock বানিয়ে পরীক্ষা দাও।',
          points: ['PDF / ইমেজ / অডিও সাপোর্ট', 'ম্যানুয়াল বা AI অ্যানসার কী', 'নিজের লাইব্রেরিতে সেভ থাকে'],
        },
        {
          icon: Mic,
          badge: 'BD Voice',
          title: 'লাইভ ভয়েস প্র্যাকটিস',
          desc: 'ন্যাচারাল বাংলাদেশি বাংলা ও ইংরেজি ভয়েসে Speaking, Debate, Grammar এবং মুখে মুখে Vocab Quiz।',
          points: ['Nabanita ও Pradeep (BD বাংলা)', 'Vocab Quiz (রেঞ্জ সিলেক্ট করে পড়া ধরা)', 'ভুল হলে সাথে সাথে সঠিক উত্তর'],
        },
        {
          icon: Sparkles,
          badge: 'AI Fix Plan',
          title: 'ভুল শনাক্ত ও AI সংশোধন',
          desc: 'মক শেষে কোন প্রশ্নে কেন ভুল হলো—অডিওর ঠিক ওই অংশ কেটে এনে শোনায় ও Band 7+ গাইড দেয়।',
          points: ['এক্সাক্ট অডিও টাইমস্ট্যাম্প ক্লিপ', 'Part ও Question-Type চার্ট', 'বাংলা ও ইংরেজিতে সহজ ব্যাখ্যা'],
          accent: true,
        },
      ],
    },
    steps: {
      eyebrow: 'কীভাবে কাজ করে',
      h2a: 'তিন ধাপে ',
      h2em: 'Band 7+',
      h2b: ' প্রস্তুতি',
      items: [
        { num: '01', title: 'মক বেছে নাও বা আপলোড করো', desc: 'Cambridge 11–19, 10MS লেকচার বা নিজের Custom PDF/Audio দিয়ে পরীক্ষা শুরু করো।' },
        { num: '02', title: 'আসল পরীক্ষার মতো প্র্যাকটিস করো', desc: 'টাইমার, প্যাসেজ হাইলাইটার, আন্ডারলাইন পেন, ইরেজার ও ম্যাপ ইমেজসহ ফুল ফোকাসে টেস্ট দাও।' },
        { num: '03', title: 'AI-এর সাহায্যে ভুল ঠিক করো', desc: 'রেজাল্ট পেজেই অডিও ক্লিপ, পার্ট-ভিত্তিক চার্ট, বাংলা ব্যাখ্যা ও ডেইলি রুটিনে দুর্বল জায়গা শোধরাও।' },
      ],
    },
    showcase: {
      eyebrow: 'All-in-one Studio',
      h2a: 'একটি প্ল্যাটফর্মেই ',
      h2em: 'IELTS',
      h2b: '-এর পুরো প্রস্তুতি',
      items: [
        {
          key: 'mocks' as ShowcaseKey,
          tabLabel: 'Cambridge ও Custom মক',
          icon: Headphones,
          title: 'Unlimited ও Cambridge মক',
          desc: 'Cambridge 11–19 সহ ১০৮+ আসল মক পেপার এবং নিজের ফাইল দিয়ে Custom Mock।',
          bullets: ['Listening, Reading ও Speaking', 'ম্যাপ ইমেজ ও অটো টাইমার', 'হাইলাইট, পেন ও ইরেজার'],
          stat: 'সম্পূর্ণ ফ্রি · আনলিমিটেড',
          cta: 'মক শুরু করো',
        },
        {
          key: 'voice' as ShowcaseKey,
          tabLabel: 'Live Voice ও AI Fix',
          icon: AudioLines,
          title: 'Live Voice ও ভুল সংশোধন',
          desc: 'বাংলাদেশি বাংলা ও ইংরেজি ভয়েসে লাইভ প্র্যাকটিস ও প্রতিটি ভুলের অডিও ক্লিপ ব্যাখ্যা।',
          bullets: ['Speaking, Debate ও Grammar', 'Vocab Quiz (পড়া ধরা)', 'এক্সাক্ট অডিও টাইমস্ট্যাম্প ক্লিপ'],
          stat: '৪টি লাইভ মোড · ফ্রি',
          cta: 'ভয়েস প্র্যাকটিস',
        },
        {
          key: 'vocab' as ShowcaseKey,
          tabLabel: 'AI রুটিন ও Vocab',
          icon: BookA,
          title: 'AI Routine ও Vocabulary',
          desc: 'প্রতিদিনের পড়ার রুটিন, Study Clock, ২,৯৪৫+ শব্দের ল্যাব ও 3D Book Reader।',
          bullets: ['AI ১-লাইন বাক্য সাজেশন', 'Paraphrase Lab ও C10–18 ডেক', 'Weekly Study Report চার্ট'],
          stat: '২,৯৪৫+ শব্দ · ফ্রি',
          cta: 'প্র্যাকটিস শুরু করো',
        },
      ],
    },
    coach: {
      eyebrow: 'AI ভুল শনাক্ত ও সংশোধন',
      h2a: 'মকের পর প্রতিটি ভুলকে বদলে দাও ',
      h2em: 'Band 7+',
      h2b: ' প্ল্যানে',
      lead: 'শুধু স্কোর দেখা নয়—কেন ভুল হলো, কোন Question Type-এ বারবার ভুল হচ্ছে এবং অডিওতে ঠিক কী বলা হয়েছিল, সব এক পেজেই পাওয়া যায়।',
      points: [
        { icon: BarChart3, title: 'পার্ট ও Question-Type চার্ট', desc: 'Part 1–4 এবং MCQ, Matching, Form Completion-এ আলাদা আলাদা নির্ভুলতার চার্ট।' },
        { icon: Headphones, title: 'এক্সাক্ট অডিও ক্লিপ প্লেব্যাক', desc: 'পুরো ৪০ মিনিট না শুনেই শুধু ভুল প্রশ্নের ১০–২০ সেকেন্ডের অংশ কেটে প্লে করো।' },
        { icon: Sparkles, title: 'বাংলা ও ইংরেজিতে সমাধান', desc: 'ট্রান্সক্রিপ্টসহ কোন ডিস্ট্র্যাক্টর ট্র্যাপে ভুল হয়েছে তা সহজ ভাষায় বুঝিয়ে দেয়।' },
      ],
      yourAns: 'আপনার উত্তর: D',
      correctAns: 'সঠিক: B',
      transcriptTitle: 'অডিওতে যা বলা হয়েছে',
      btn: 'ভুলগুলোর চার্ট ও সমাধান দেখো',
    },
    voice: {
      eyebrow: 'Live Voice Practice',
      h2a: 'ইংরেজি ও ',
      h2em: 'বাংলায়',
      h2b: ' লাইভ কথা বলে প্র্যাকটিস করো',
      lead: 'কোনো ভয় বা লজ্জা ছাড়াই প্রাকৃতিক বাংলাদেশি বাংলা ও ইংরেজি ভয়েসে প্রতিদিন Speaking এবং Vocabulary প্র্যাকটিস করো।',
      hubTitle: 'Live Vocab Quiz (পড়া ধরা)',
      hubNote: 'ভুল হলে সাথে সাথে সঠিক উত্তর',
      modes: [
        { title: 'IELTS Speaking', desc: 'Part 1, 2 ও 3 প্রশ্নে রিয়েল এক্সামিনারের মতো কথোপকথন ও ফিডব্যাক।' },
        { title: 'Grammar Coach', desc: 'ভুল বাক্য বললে সাথে সাথে সংশোধন করে প্রাকৃতিক ইংরেজি শেখায়।' },
        { title: 'Topic Debate', desc: 'আধুনিক IELTS টপিকে যুক্তি সাজিয়ে ফ্লুয়েন্সি বাড়ানোর লাইভ সেশন।' },
        { title: 'Vocab Quiz (পড়া ধরা)', desc: 'নিজের ডেক ও রেঞ্জ সিলেক্ট করে মুখে মুখে শব্দার্থ প্র্যাকটিস।' },
      ],
    },
    routine: {
      eyebrow: 'AI রুটিন ও স্টাডি সিস্টেম',
      h2a: 'প্রতিদিনের পড়া থাকুক ',
      h2em: 'AI রুটিন',
      h2b: '-এ গুছানো',
      lead: 'ডেইলি টার্গেট ঘণ্টা সেট করো, প্রতিদিনের টাস্ক টিক দাও, Study Clock-এ সময় ট্র্যাক করো এবং 3D পেজ-ফ্লিপ Book Reader দিয়ে পড়ো।',
      pills: ['AI Daily Routine', 'Built-in Study Clock', '3D Page-Flip Reader', 'Highlight & Eraser'],
      weekLbl: 'এই সপ্তাহে',
      status: 'ডেইলি রুটিন ও টার্গেট চালু',
    },
    compare: {
      eyebrow: 'কেন SuperMoc আলাদা',
      h2a: 'অন্য সাইট vs ',
      h2em: 'SuperMoc',
      h2b: ' (১০০% ফ্রি)',
      colA: 'ফিচার',
      colB: 'SuperMoc',
      colC: 'অন্য পেইড সাইট',
      rows: [
        ['Unlimited Cambridge 11–19 মক', 'সম্পূর্ণ ফ্রি', 'সীমিত / পেইড'],
        ['নিজের Custom PDF/Audio Mock', 'সম্পূর্ণ ফ্রি', 'সাপোর্ট নেই'],
        ['ভুলের এক্সাক্ট অডিও ক্লিপ + চার্ট', 'অটো জেনারেটেড', 'ম্যানুয়ালি খুঁজতে হয়'],
        ['বাংলায় Live Voice Vocab Quiz', 'Nabanita / Pradeep', 'নেই'],
        ['AI রুটিন ও Study Clock', 'ইন-বিল্ট ও ফ্রি', 'আলাদা অ্যাপ লাগে'],
      ],
    },
    faq: {
      eyebrow: 'সাধারণ প্রশ্ন (FAQ)',
      h2a: 'জানার মতো ',
      h2em: 'গুরুত্বপূর্ণ',
      h2b: ' তথ্য',
      items: [
        { q: 'SuperMoc কি সত্যিই সম্পূর্ণ ফ্রি?', a: 'হ্যাঁ। Cambridge 11–19 মক, Custom Mock, Vocabulary ল্যাব, Live Voice Practice, AI Routine এবং ভুল সংশোধন—সব ফিচার ১০০% ফ্রি।' },
        { q: 'কতগুলো Cambridge টেস্ট ও শব্দভাণ্ডার আছে?', a: 'Cambridge 11 থেকে 19 পর্যন্ত ১০৮+ Listening, Reading ও Speaking টেস্ট এবং ২,৯৪৫+ IELTS Vocabulary শব্দ (A–Z ও Cambridge 10–18) রয়েছে।' },
        { q: 'আমি কি নিজের PDF ও Audio দিয়ে মক টেস্ট দিতে পারব?', a: 'অবশ্যই। Custom Mock সেকশন থেকে নিজের প্রশ্নপত্র, ছবি ও অডিও আপলোড করে আসল টাইমারসহ পরীক্ষা দেওয়া যাবে।' },
        { q: 'ভুল হলে AI কীভাবে সাহায্য করে?', a: 'মক শেষে প্রতিটি ভুল প্রশ্নের অডিও ক্লিপ কেটে এনে শোনায়, পার্ট ও Question-Type অনুযায়ী চার্ট দেখায় এবং বাংলা/ইংরেজিতে Band 7+ সংশোধনের উপায় বলে দেয়।' },
        { q: 'Live Voice-এ কি বাংলায় প্র্যাকটিস করা যায়?', a: 'হ্যাঁ, প্রাকৃতিক বাংলাদেশি বাংলা ভয়েস (Nabanita ও Pradeep) ও ইংরেজি ভয়েসে Speaking, Debate এবং Vocab Quiz (পড়া ধরা) প্র্যাকটিস করা যায়।' },
      ],
    },
    cta: {
      h2: 'আজই ফ্রি শুরু করো তোমার IELTS প্রস্তুতি',
      sub: 'Unlimited Mock, Cambridge 11–19, Custom Mock, AI রুটিন ও Live Voice Practice — সবকিছুই সম্পূর্ণ ফ্রি।',
      explore: 'Explore Dashboard',
    },
    footerDesc: 'সম্পূর্ণ ফ্রি IELTS প্রস্তুতি স্টুডিও — Cambridge 11–19 ও Custom মক, AI ভুল সংশোধন, Live Voice Practice, Vocab ল্যাব ও Daily Routine।',
  },

  en: {
    nav: { features: 'Features', coach: 'AI Fix', voice: 'Live Voice', routine: 'Routine', dashboard: 'Dashboard' },
    hero: {
      freeBadge: '100% Free',
      pillText: 'Cambridge 11–19 · Custom Mock · Live Voice',
      h1a: 'Everything for IELTS',
      h1b: 'in one place,',
      h1Accent: '100% Free.',
      sub: 'Unlimited Cambridge mocks, your own Custom Mocks, AI Routine planning, a 2,945+ Vocabulary Lab, and Live Voice Practice—plus AI finds every mistake with exact audio clips and fixes.',
      phonePlaceholder: 'Enter your phone number (Free Account)',
      ctaGuest: 'Start Free',
      ctaUser: 'Open Dashboard',
      stat1: ['100% Free', 'No Hidden Fees'],
      stat2: ['108+', 'Cambridge Papers'],
      stat3: ['2,945+', 'Vocab Words'],
      mockSub: 'Unlimited Timed Mock · Free',
      mockCorrect: 'correct answers',
      mockClipNote: '7 mistake clips & AI fixes',
      vocabChip: 'Live Vocab Quiz',
      vocabAns: 'Correct answer:',
      routineChip: 'AI Routine Plan',
      routineRow: '1 Full Mock · 8h Goal',
    },
    metrics: [
      { v: '108+', l: 'Cambridge 11–19 Mocks', s: 'Listening · Reading · Speaking' },
      { v: '2,945+', l: 'Vocabulary Deck Library', s: 'A–Z + Cambridge 10–18 Lists' },
      { v: '4 Modes', l: 'Live Voice Practice', s: 'Natural BD Bangla & English' },
      { v: '$0', l: 'Always 100% Free', s: 'No Card or Daily Limits' },
    ],
    marqueeHeading: ['Everything is ', '100% Free', ' — ', '108+ Cambridge Mocks', ' & ', '2,945+ Words'],
    unique: {
      eyebrow: 'All Features 100% Free',
      h2a: 'Unique Features of ',
      h2em: 'SuperMoc',
      h2b: '',
      lead: 'Tools that usually require monthly subscriptions are completely free and unlimited inside SuperMoc.',
      items: [
        {
          icon: CalendarDays,
          badge: '100% Free',
          title: 'AI Routine Planner',
          desc: 'Plan daily study tasks, track focused hours with the built-in clock, and monitor weekly consistency.',
          points: ['Daily To-Do & Target Hours', 'Built-in Study Clock Tracker', 'Weekly Progress Bar Charts'],
          accent: true,
        },
        {
          icon: InfinityIcon,
          badge: '100% Free',
          title: 'Unlimited Mock Tests',
          desc: 'Zero daily caps or paywalls. Take Listening, Reading & Speaking mocks as many times as you need.',
          points: ['Authentic Exam Timer & UI', 'Instant Band Score Calculation', 'Full Saved Attempt History'],
        },
        {
          icon: Headphones,
          badge: '108+ Papers',
          title: 'Cambridge 11–19 Mocks',
          desc: 'Real Cambridge 11–19 papers with map images, audio player, highlighter, pen, and eraser.',
          points: ['36 Listening · 36 Reading · 36 Speaking', 'Highlighter, Pen & Eraser Tools', '10MS Lecture 2–7 Drills'],
        },
        {
          icon: FilePlus2,
          badge: 'Unique',
          title: 'Custom Mock Builder',
          desc: 'Upload your own PDF, images, questions, and audio to create and take custom timed mocks.',
          points: ['PDF / Image / Audio Upload', 'Manual or AI Answer Key', 'Saved in Personal Library'],
        },
        {
          icon: Mic,
          badge: 'BD Voice',
          title: 'Live Voice Practice',
          desc: 'Practice Speaking, Debate, Grammar, and live Vocab Quiz using natural Bangla & English neural voices.',
          points: ['Nabanita & Pradeep (BD Bangla)', 'Range-based Vocab Quiz', 'Direct Instant Corrections'],
        },
        {
          icon: Sparkles,
          badge: 'AI Fix Plan',
          title: 'AI Mistake Finder & Fix',
          desc: 'After every mock, hear the exact audio slice behind wrong answers with charts and Band 7+ advice.',
          points: ['Exact Audio Timestamp Clips', 'Part & Question-Type Charts', 'Bilingual EN / BN Explanations'],
          accent: true,
        },
      ],
    },
    steps: {
      eyebrow: 'How It Works',
      h2a: 'Three Steps to ',
      h2em: 'Band 7+',
      h2b: '',
      items: [
        { num: '01', title: 'Pick or Upload a Mock', desc: 'Start with Cambridge 11–19, 10MS drills, or upload your own Custom PDF & Audio.' },
        { num: '02', title: 'Practice Like Exam Day', desc: 'Use authentic timers, passage highlighter, underline pen, eraser, and map images.' },
        { num: '03', title: 'Fix Mistakes With AI', desc: 'Replay sliced audio clips, review part charts, read explanations, and update your daily routine.' },
      ],
    },
    showcase: {
      eyebrow: 'All-in-one Studio',
      h2a: 'Your Complete ',
      h2em: 'IELTS',
      h2b: ' Workspace',
      items: [
        {
          key: 'mocks' as ShowcaseKey,
          tabLabel: 'Cambridge & Custom',
          icon: Headphones,
          title: 'Unlimited & Cambridge Mocks',
          desc: '108+ real Cambridge 11–19 papers plus Custom Mocks from your own files.',
          bullets: ['Listening, Reading & Speaking', 'Map Images & Auto Timers', 'Highlight, Pen & Eraser'],
          stat: '100% Free · Unlimited',
          cta: 'Open Mocks',
        },
        {
          key: 'voice' as ShowcaseKey,
          tabLabel: 'Live Voice & AI Fix',
          icon: AudioLines,
          title: 'Live Voice & Mistake Fix',
          desc: 'Natural BD Bangla & English voice practice plus exact audio clips for wrong answers.',
          bullets: ['Speaking, Debate & Grammar', 'Live Vocab Quiz Mode', 'Exact Timestamp Audio Clips'],
          stat: '4 Live Modes · Free',
          cta: 'Try Voice Tutor',
        },
        {
          key: 'vocab' as ShowcaseKey,
          tabLabel: 'AI Routine & Vocab',
          icon: BookA,
          title: 'AI Routine & Vocabulary',
          desc: 'Daily study routine, Study Clock, 2,945+ word lab, and 3D page-flip Book Reader.',
          bullets: ['1-Line AI Sentence Hints', 'Paraphrase Lab & C10–18 Deck', 'Weekly Study Report Chart'],
          stat: '2,945+ Words · Free',
          cta: 'Start Practice',
        },
      ],
    },
    coach: {
      eyebrow: 'AI Mistake Finder & Fix',
      h2a: 'Turn Every Mistake Into a ',
      h2em: 'Band 7+',
      h2b: ' Fix Plan',
      lead: 'Don’t just see a score—understand exactly why an answer went wrong, which question types cost you marks, and hear the exact audio line.',
      points: [
        { icon: BarChart3, title: 'Part & Question-Type Charts', desc: 'Instant accuracy breakdown across Parts 1–4, MCQ, Matching, and Form Completion.' },
        { icon: Headphones, title: 'Exact Audio Clip Playback', desc: 'Replay only the 10–20 second slice for each missed question instead of scrubbing 40 minutes.' },
        { icon: Sparkles, title: 'EN & BN Explanations', desc: 'Read the transcript and distractor trap explanation in crisp English or Bangla.' },
      ],
      yourAns: 'Your answer: D',
      correctAns: 'Correct: B',
      transcriptTitle: 'Audio Transcript Clip',
      btn: 'View Full Mistakes & Charts',
    },
    voice: {
      eyebrow: 'Live Voice Practice',
      h2a: 'Speak Naturally in English & ',
      h2em: 'Bangla',
      h2b: '',
      lead: 'Practice Speaking and Vocabulary out loud every day with natural Bangladeshi Bangla and English neural voices—completely free.',
      hubTitle: 'Live Vocab Quiz',
      hubNote: 'Instant direct corrections',
      modes: [
        { title: 'IELTS Speaking', desc: 'Part 1, 2 & 3 interactive examiner practice with follow-ups and feedback.' },
        { title: 'Grammar Coach', desc: 'Fixes awkward sentences live and suggests clearer natural phrasing.' },
        { title: 'Topic Debate', desc: 'Build fluency by arguing real IELTS topics back and forth out loud.' },
        { title: 'Vocab Quiz', desc: 'Pick any deck and word range to be quizzed out loud with direct answers.' },
      ],
    },
    routine: {
      eyebrow: 'AI Routine & Study System',
      h2a: 'Keep Every Study Day ',
      h2em: 'On Track',
      h2b: '',
      lead: 'Set your daily hour target, check off tasks, track focus time with the embedded Study Clock, and read IELTS books with 3D page turns.',
      pills: ['AI Daily Routine', 'Built-in Study Clock', '3D Page-Flip Reader', 'Highlight & Eraser'],
      weekLbl: 'this week',
      status: 'Routine & Study Target Active',
    },
    compare: {
      eyebrow: 'Why SuperMoc Stands Out',
      h2a: 'Other Sites vs ',
      h2em: 'SuperMoc',
      h2b: ' (100% Free)',
      colA: 'Feature',
      colB: 'SuperMoc',
      colC: 'Paid Sites',
      rows: [
        ['Unlimited Cambridge 11–19 Mocks', '100% Free', 'Limited / Paid'],
        ['Custom PDF / Audio Mock Builder', '100% Free', 'Not Supported'],
        ['Exact Audio Clip + Mistake Charts', 'Auto Generated', 'Manual Scrubbing'],
        ['Bangla Live Voice Vocab Quiz', 'Nabanita / Pradeep', 'Unavailable'],
        ['AI Routine & Study Clock', 'Built-in & Free', 'Separate App'],
      ],
    },
    faq: {
      eyebrow: 'FAQ',
      h2a: 'Quick ',
      h2em: 'Questions',
      h2b: ' Answered',
      items: [
        { q: 'Is SuperMoc really 100% free?', a: 'Yes. Cambridge 11–19 mocks, Custom Mocks, Vocabulary Lab, Live Voice Practice, AI Routine, and mistake analysis are all completely free.' },
        { q: 'How many Cambridge tests and words are included?', a: 'You get 108+ Listening, Reading & Speaking tests across Cambridge 11–19 and 2,945+ vocabulary words (A–Z and Cambridge 10–18).' },
        { q: 'Can I upload my own PDF and audio for mocks?', a: 'Yes. Use the Custom Mock builder to upload PDFs, images, and audio files and take timed exams inside your library.' },
        { q: 'How does AI help after a mock test?', a: 'It slices exact audio clips for wrong Listening answers, plots part & question-type charts, and explains fixes in English or Bangla.' },
        { q: 'Can I practice Live Voice in Bangla?', a: 'Yes. Natural Bangladeshi Bangla neural voices (Nabanita & Pradeep) and English examiner voices work across all 4 live modes.' },
      ],
    },
    cta: {
      h2: 'Start Your Free IELTS Prep Today',
      sub: 'Unlimited Mocks, Cambridge 11–19, Custom Mocks, AI Routine & Live Voice Practice — all completely free.',
      explore: 'Explore Dashboard',
    },
    footerDesc: 'A 100% free IELTS studio with Cambridge 11–19 & Custom mocks, AI mistake clips, Live Voice Practice, Vocabulary Lab, and Daily Routine.',
  },
};

const MARQUEE_ITEMS = [
  { icon: ShieldCheck, label: '100% Free Forever' },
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
  const [lang, setLang] = useState<Lang>('bn');
  const [activeTab, setActiveTab] = useState<ShowcaseKey>('voice');
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [quickPhone, setQuickPhone] = useState('');

  useEffect(() => {
    setUser(getAuthUser());
    try {
      const saved = localStorage.getItem('supermoc_landing_lang');
      if (saved === 'en' || saved === 'bn') setLang(saved);
    } catch {}
  }, []);

  function switchLang(next: Lang) {
    setLang(next);
    try {
      localStorage.setItem('supermoc_landing_lang', next);
    } catch {}
  }

  const t = CONTENT[lang];
  const primaryHref = user ? '/dashboard' : '/login';
  const primaryLabel = user ? t.hero.ctaUser : t.hero.ctaGuest;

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
    <div className="sm-land" data-lang={lang}>
      {/* ==================== STICKY TOP NAV ==================== */}
      <div className="sm-sticky-nav-wrap">
        <header className="sm-nav">
          <Link href="/" className="sm-brand">
            <BrandLogo size={34} radius={10} />
            <span>SuperMoc</span>
          </Link>

          <nav className="sm-nav-links" aria-label="Primary">
            <a href="#unique" className="sm-nav-link">{t.nav.features}</a>
            <a href="#coach" className="sm-nav-link">{t.nav.coach}</a>
            <a href="#voice" className="sm-nav-link">{t.nav.voice}</a>
            <a href="#routine" className="sm-nav-link">{t.nav.routine}</a>
          </nav>

          <div className="sm-nav-right">
            <div className="sm-lang-toggle" role="group" aria-label="Language toggle">
              <button
                type="button"
                className={`sm-lang-btn ${lang === 'bn' ? 'on' : ''}`}
                onClick={() => switchLang('bn')}
              >
                বাং
              </button>
              <button
                type="button"
                className={`sm-lang-btn ${lang === 'en' ? 'on' : ''}`}
                onClick={() => switchLang('en')}
              >
                EN
              </button>
            </div>

            <Link href="/dashboard" className="sm-dash-btn">
              <span className="sm-dash-dot">
                <LayoutGrid size={13} strokeWidth={2.2} />
              </span>
              <span>{t.nav.dashboard}</span>
            </Link>
          </div>
        </header>
      </div>

      {/* ==================== SEAMLESS WHITE HERO (CENTERED + UNIFIED STUDIO WINDOW) ==================== */}
      <section className="sm-hero-frame" aria-label="SuperMoc Hero">
        <div className="sm-hero-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: EASE_APPLE }}
          >
            <div className="sm-hero-pill">
              <span className="sm-free-tag">{t.hero.freeBadge}</span>
              <span>{t.hero.pillText}</span>
            </div>

            <h1 className="sm-hero-h1 sm-hero-h1-center">
              {t.hero.h1a}
              <br />
              {t.hero.h1b}{' '}
              <span className="sm-hero-accent" style={{ whiteSpace: 'nowrap' }}>
                {t.hero.h1Accent}
              </span>
            </h1>

            <p className="sm-hero-sub sm-hero-sub-center">{t.hero.sub}</p>

            <form className="sm-cta-bar sm-cta-bar-center" onSubmit={handleQuickStart}>
              <input
                type="text"
                className="sm-cta-input"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                placeholder={user ? `Signed in as ${user.name}` : t.hero.phonePlaceholder}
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
          </motion.div>

          {/* Unified Clean 3-Column Studio Window Preview */}
          <motion.div
            className="sm-studio-win"
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_APPLE }}
          >
            <div className="sm-win-bar">
              <div className="sm-win-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className="sm-win-url">supermoc.vercel.app/dashboard</div>
              <span className="sm-hmc-band">Band 7.5</span>
            </div>

            <div className="sm-win-grid">
              {/* Col 1: Listening Mock Report */}
              <div className="sm-win-pane">
                <div className="sm-hmc-head">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                    <BrandLogo size={26} radius={7} />
                    <div>
                      <div className="sm-hmc-title">Cambridge 19 · Listening</div>
                      <div className="sm-hmc-sub">{t.hero.mockSub}</div>
                    </div>
                  </div>
                </div>

                <div className="sm-hmc-score">
                  <span className="num" style={{ fontSize: 38 }}>33</span>
                  <span className="den">/ 40</span>
                  <span className="lbl">{t.hero.mockCorrect}</span>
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
                    <Volume2 size={13} /> {t.hero.mockClipNote}
                  </span>
                </div>
              </div>

              {/* Col 2: Live Voice Tutor */}
              <div className="sm-win-pane">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="sm-float-chip"><Mic size={11} /> {t.hero.vocabChip}</span>
                  <span className="sm-float-meta">Nabanita (BD)</span>
                </div>

                <div className="sm-win-voice-box">
                  <div className="sm-float-title" style={{ fontSize: 15.5 }}>
                    &ldquo;Grim&rdquo; <span lang="bn" className="sm-bn">মানে কী?</span>
                  </div>
                  <div className="sm-float-sub" style={{ fontSize: 13, marginTop: 4 }}>
                    {t.hero.vocabAns} <span lang="bn" className="sm-bn" style={{ color: '#e25303' }}>গম্ভীর</span> · Score 18/19
                  </div>
                </div>

                <div className="sm-win-chip-row">
                  <span>IELTS Speaking</span>
                  <span>Grammar Coach</span>
                  <span>Topic Debate</span>
                  <span>Vocab Quiz</span>
                </div>
              </div>

              {/* Col 3: AI Routine Plan */}
              <div className="sm-win-pane">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="sm-float-chip green"><CalendarDays size={11} /> {t.hero.routineChip}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#1b6b2f' }}>6 / 6 done</span>
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  {['1 Full Mock Test', 'New Vocab 30+', 'Shadowing · 20m'].map((task) => (
                    <div key={task} className="sm-win-task">
                      <span>{task}</span>
                      <CheckCircle2 size={14} color="#1b6b2f" />
                    </div>
                  ))}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600, color: '#6f6258', marginBottom: 6 }}>
                    <span>Daily Goal</span>
                    <span style={{ color: '#1c1917' }}>6.7h / 8h</span>
                  </div>
                  <div className="sm-hmc-track" style={{ height: 6 }}>
                    <div className="sm-hmc-fill" style={{ width: '84%' }} />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ==================== METRICS & MARQUEE ==================== */}
      <section className="sm-sec" style={{ paddingTop: 34, paddingBottom: 28 }}>
        <div className="sm-metrics-grid">
          {t.metrics.map((m: any) => (
            <div key={m.l} className="sm-metric-card">
              <strong>{m.v}</strong>
              <span className="lbl">{m.l}</span>
              <span className="sub">{m.s}</span>
            </div>
          ))}
        </div>

        <div className="sm-marquee-wrap" style={{ marginTop: 28 }}>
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
      <div className="sm-sec-band">
        <section id="unique" className="sm-sec">
          <div className="sm-sec-head">
            <span className="sm-eyebrow"><ShieldCheck size={13} /> {t.unique.eyebrow}</span>
            <h2 className="sm-h2">
              {t.unique.h2a}<em>{t.unique.h2em}</em>{t.unique.h2b}
            </h2>
            <p className="sm-lead">{t.unique.lead}</p>
          </div>

          <div className="sm-bento-grid">
            {t.unique.items.map((f: any, idx: number) => {
              const Icon = f.icon;
              return (
                <motion.div
                  key={f.title}
                  className={`sm-bento-card ${f.accent ? 'free-accent' : ''}`}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.18 }}
                  transition={{ duration: 0.28, delay: idx * 0.03, ease: EASE_APPLE }}
                >
                  <div className="sm-bento-top">
                    <span className="sm-bento-ico"><Icon size={20} strokeWidth={2.1} /></span>
                    <span className="sm-bento-badge">{f.badge}</span>
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                  <div className="sm-feat-list">
                    {f.points.map((pt: string) => (
                      <div key={pt} className="sm-feat-li">
                        <Check size={14} strokeWidth={2.6} />
                        <span>{pt}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ==================== HOW IT WORKS (3 STEPS) ==================== */}
      <section className="sm-sec">
        <div className="sm-sec-head">
          <span className="sm-eyebrow"><Sparkles size={13} /> {t.steps.eyebrow}</span>
          <h2 className="sm-h2">
            {t.steps.h2a}<em>{t.steps.h2em}</em>{t.steps.h2b}
          </h2>
        </div>
        <div className="sm-steps-grid">
          {t.steps.items.map((st: any) => (
            <div key={st.num} className="sm-step-card">
              <span className="sm-step-num">{st.num}</span>
              <h3>{st.title}</h3>
              <p>{st.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ==================== INTERACTIVE 3-TAB SHOWCASE ==================== */}
      <div className="sm-sec-band">
        <section id="features" className="sm-sec">
          <div className="sm-sec-head">
            <span className="sm-eyebrow"><LayoutGrid size={13} /> {t.showcase.eyebrow}</span>
            <h2 className="sm-h2">
              {t.showcase.h2a}<em>{t.showcase.h2em}</em>{t.showcase.h2b}
            </h2>
          </div>

          <div className="sm-tabs-wrap">
            <div className="sm-tabs" role="tablist" aria-label="Core studio modules">
              {t.showcase.items.map((item: any) => {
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
            {t.showcase.items.map((item: any) => {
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
                    <div style={{ display: 'grid', gap: 6, marginTop: 14 }}>
                      {item.bullets.map((b: string) => (
                        <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, opacity: featured ? 0.96 : 0.88 }}>
                          <Check size={14} strokeWidth={2.6} />
                          <span>{b}</span>
                        </div>
                      ))}
                    </div>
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
      </div>

      {/* ==================== SPOTLIGHT 1: 2-COLUMN MISTAKE CLIPS & AI FIX ==================== */}
      <section id="coach" className="sm-sec">
        <div className="sm-coach-grid">
          <div>
            <span className="sm-eyebrow"><Sparkles size={13} /> {t.coach.eyebrow}</span>
            <h2 className="sm-h2" style={{ textAlign: 'left' }}>
              {t.coach.h2a}<em>{t.coach.h2em}</em>{t.coach.h2b}
            </h2>
            <p className="sm-lead" style={{ textAlign: 'left', margin: '12px 0 0' }}>{t.coach.lead}</p>
            <div className="sm-coach-points">
              {t.coach.points.map((pt: any) => {
                const Icon = pt.icon;
                return (
                  <div key={pt.title} className="sm-coach-pt">
                    <span className="sm-coach-pt-ico"><Icon size={17} /></span>
                    <div>
                      <strong>{pt.title}</strong>
                      <span>{pt.desc}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <motion.div
            className="sm-spotlight-card"
            style={{ maxWidth: 'none' }}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.48, ease: EASE_APPLE }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="sm-mock-chip">Q12 · Part 2</span>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(215,0,21,0.09)', color: '#b80012', whiteSpace: 'nowrap' }}>
                  {t.coach.yourAns}
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(36,138,61,0.1)', color: '#1b6b2f', whiteSpace: 'nowrap' }}>
                  {t.coach.correctAns}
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
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#e25303', marginBottom: 3 }}>{t.coach.transcriptTitle}</div>
              &ldquo;We&rsquo;ve installed a new type of seating throughout the auditorium.&rdquo;
            </div>

            <Link
              href={primaryHref}
              className="sm-cta-submit"
              style={{ width: '100%', justifyContent: 'center', padding: '0 20px' }}
            >
              <TrendingUp size={15} />
              <span>{t.coach.btn}</span>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* ==================== SPOTLIGHT 2: LIVE VOICE HUB + 4 MODES ==================== */}
      <div className="sm-sec-band">
        <section id="voice" className="sm-sec">
          <div className="sm-sec-head">
            <span className="sm-eyebrow"><Mic size={13} /> {t.voice.eyebrow}</span>
            <h2 className="sm-h2">
              {t.voice.h2a}<em>{t.voice.h2em}</em>{t.voice.h2b}
            </h2>
            <p className="sm-lead">{t.voice.lead}</p>
          </div>

          <div className="sm-hub-stage">
            <motion.div
              className="sm-spoke-col left"
              initial={{ opacity: 0, x: -26 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.46, delay: 0.08, ease: EASE_APPLE }}
            >
              <div className="sm-spoke-pill">
                <span className="sm-spoke-ico"><Mic size={15} /></span>
                <span>IELTS Speaking</span>
              </div>
              <div className="sm-spoke-pill">
                <span className="sm-spoke-ico"><PenLine size={15} /></span>
                <span>Grammar Coach</span>
              </div>
            </motion.div>

            <motion.div
              className="sm-voice-hub"
              initial={{ opacity: 0, y: 22, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.48, ease: EASE_APPLE }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div className="sm-orb-mini">
                  <AudioLines size={26} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{t.voice.hubTitle}</div>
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
                <span>{t.voice.hubNote}</span>
                <span style={{ color: '#1b6b2f', fontWeight: 700 }}>100% Free</span>
              </div>
            </motion.div>

            <motion.div
              className="sm-spoke-col right"
              initial={{ opacity: 0, x: 26 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.46, delay: 0.08, ease: EASE_APPLE }}
            >
              <div className="sm-spoke-pill">
                <span className="sm-spoke-ico"><Sparkles size={15} /></span>
                <span>Topic Debate</span>
              </div>
              <div className="sm-spoke-pill">
                <span className="sm-spoke-ico"><BookA size={15} /></span>
                <span>Vocab Quiz</span>
              </div>
            </motion.div>
          </div>

          <div className="sm-voice-modes-grid">
            {t.voice.modes.map((m: any) => (
              <div key={m.title} className="sm-vmode-card">
                <strong>{m.title}</strong>
                <span>{m.desc}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ==================== SPLIT SPOTLIGHT: AI ROUTINE & STUDY SYSTEM ==================== */}
      <section id="routine" className="sm-sec">
        <div className="sm-split">
          <div>
            <span className="sm-eyebrow"><BookMarked size={13} /> {t.routine.eyebrow}</span>
            <h2 className="sm-h2" style={{ textAlign: 'left' }}>
              {t.routine.h2a}<em>{t.routine.h2em}</em>{t.routine.h2b}
            </h2>
            <p className="sm-lead" style={{ margin: '12px 0 0', textAlign: 'left' }}>{t.routine.lead}</p>
            <div className="sm-pill-grid">
              <div className="sm-mini-feat"><CalendarDays size={15} /> {t.routine.pills[0]}</div>
              <div className="sm-mini-feat"><Clock size={15} /> {t.routine.pills[1]}</div>
              <div className="sm-mini-feat"><BookMarked size={15} /> {t.routine.pills[2]}</div>
              <div className="sm-mini-feat"><Highlighter size={15} /> {t.routine.pills[3]}</div>
            </div>
          </div>

          <div className="sm-split-visual">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 12.5, color: '#6f6258', fontWeight: 700 }}>Weekly Study Tracker</div>
                <div className="sm-mock-kpi" style={{ fontSize: 30 }}>44h 20m<span>{t.routine.weekLbl}</span></div>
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
                <CheckCircle2 size={16} /> {t.routine.status}
              </span>
              <Link href={primaryHref} style={{ textDecoration: 'underline' }}>Open →</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== COMPARISON TABLE ==================== */}
      <div className="sm-sec-band">
        <section className="sm-sec">
          <div className="sm-sec-head">
            <span className="sm-eyebrow"><ShieldCheck size={13} /> {t.compare.eyebrow}</span>
            <h2 className="sm-h2">
              {t.compare.h2a}<em>{t.compare.h2em}</em>{t.compare.h2b}
            </h2>
          </div>

          <div className="sm-cmp-wrap">
            <div className="sm-cmp-row head">
              <span>{t.compare.colA}</span>
              <span style={{ color: '#e25303' }}>{t.compare.colB}</span>
              <span>{t.compare.colC}</span>
            </div>
            {t.compare.rows.map(([feat, ours, other]: [string, string, string]) => (
              <div key={feat} className="sm-cmp-row">
                <span style={{ fontWeight: 600, color: '#1c1917' }}>{feat}</span>
                <span className="sm-cmp-yes"><Check size={15} strokeWidth={2.6} /> {ours}</span>
                <span className="sm-cmp-no"><Minus size={14} /> {other}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ==================== FAQ ACCORDION ==================== */}
      <section className="sm-sec">
        <div className="sm-sec-head">
          <span className="sm-eyebrow"><Sparkles size={13} /> {t.faq.eyebrow}</span>
          <h2 className="sm-h2">
            {t.faq.h2a}<em>{t.faq.h2em}</em>{t.faq.h2b}
          </h2>
        </div>

        <div className="sm-faq-list">
          {t.faq.items.map((item: any, idx: number) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="sm-faq-item">
                <button
                  type="button"
                  className="sm-faq-q"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={17}
                    style={{
                      flexShrink: 0,
                      color: '#e25303',
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 180ms ease',
                    }}
                  />
                </button>
                {isOpen && <div className="sm-faq-a">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>

      {/* ==================== BOTTOM CTA BANNER ==================== */}
      <section className="sm-bottom-cta" aria-label="Get started">
        <div className="sm-hero-geo" aria-hidden="true">
          <div className="sm-hero-tile t1" style={{ top: '12%', left: '-50px' }} />
          <div className="sm-hero-tile t2" style={{ top: '8%', right: '-40px' }} />
        </div>
        <h2>{t.cta.h2}</h2>
        <p style={{ position: 'relative', zIndex: 2, margin: '0 auto 24px', maxWidth: 560, fontSize: 15.5, color: 'rgba(255,255,255,0.92)' }}>
          {t.cta.sub}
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
              <span>{t.cta.explore}</span>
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
              {t.footerDesc}
            </p>
          </div>

          <div className="sm-footer-col">
            <h4>Studio</h4>
            <a href="#unique">{t.nav.features}</a>
            <a href="#coach">{t.nav.coach}</a>
            <a href="#voice">{t.nav.voice}</a>
            <a href="#routine">{t.nav.routine}</a>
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
