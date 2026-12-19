export interface RoutineSlot {
  id: string;
  time: string;
  task: string;
  kind?: 'mock' | 'drill' | 'review' | 'video' | 'vocab' | 'shadow' | 'reading' | 'break' | 'sleep';
}

export interface RoutineVideo {
  label: string;
  searchQuery: string;
}

export interface RoutineCheckItem {
  id: string;
  label: string;
}

export interface RoutineDay {
  day: number;
  title: string;
  subtitle: string;
  goal: string;
  shortLabel: string;
  hoursLabel: string;
  slots: RoutineSlot[];
  videos: RoutineVideo[];
  tips: string[];
  nightChecks: RoutineCheckItem[];
}

export const ROUTINE_OVERVIEW = {
  badge: 'IELTS LISTENING SPRINT',
  headline: '১১ দিনে Listening 5.5 → 7.0',
  subline:
    'Irfan এর জন্য ব্যক্তিগত প্ল্যান। তোমার Cambridge 11 Test 3 এর স্কোরশিট দেখে বানানো: দিন-ভিত্তিক রুটিন, video/channel, বই আর পরীক্ষার টিপস।',
  stats: [
    { value: '21/40', label: 'এখনকার স্কোর (5.5)' },
    { value: '31+', label: 'টার্গেট (Band 7)' },
    { value: '11', label: 'দিন' },
    { value: '~9 ঘণ্টা', label: 'রোজ কাজ' },
  ],
  partDiagnosis: [
    {
      part: 'Part 1',
      now: '7/10',
      target: '9',
      note: 'Q2, Q3 ভুল অপশন, Q10 ফাঁকা (উত্তর ছিল river)। Distractor আর শেষ মুহূর্তের সংশোধন ধরতে হবে।',
      pctNow: 70,
      pctTarget: 90,
      tone: 'ok',
    },
    {
      part: 'Part 2',
      now: '2/10',
      target: '7',
      note: '৮টা হারিয়েছ। Q11–13 আর Q15 পরপর ভুল, Q16–20 তে ৪টা ভুল। মাঝপথে হারিয়ে যাওয়ার ইঙ্গিত।',
      pctNow: 20,
      pctTarget: 70,
      tone: 'bad',
    },
    {
      part: 'Part 3',
      now: '9/10',
      target: '9',
      note: 'Q25 এ forest লিখেছ, উত্তর grass। শুধু maintain করো।',
      pctNow: 90,
      pctTarget: 90,
      tone: 'ok',
    },
    {
      part: 'Part 4',
      now: '3/10',
      target: '7',
      note: 'Q37, Q39, Q40 ফাঁকা, Q31/35/36/38 এ ভুল শব্দ (products, design, flight, criteria)। উত্তর ছিল attitude, patients, emotions, comfortable।',
      pctNow: 30,
      pctTarget: 70,
      tone: 'bad',
    },
  ],
  bandTable: [
    { correct: '16–17', band: '5.0' },
    { correct: '18–22', band: '5.5' },
    { correct: '23–25', band: '6.0' },
    { correct: '26–29', band: '6.5' },
    { correct: '30–32', band: '7.0', highlight: true },
    { correct: '33–34', band: '7.5' },
  ],
  checkpoints: [
    { when: 'Day 2', target: '২২–২৫', note: 'প্রথম test, নতুন ধরন, স্কোর কম আসতে পারে' },
    { when: 'Day 5', target: '২৭+', note: 'Part 4 নিয়ে কাজের ফল দেখা যাবে' },
    { when: 'Day 8', target: '২৯+', note: 'দুর্বলতা মেরামতের পর' },
    { when: 'Day 10', target: '৩১+', note: 'Final mock' },
  ],
  books: [
    {
      title: 'Cambridge IELTS 12–19',
      note: 'আসল পরীক্ষার মতো। এই plan এ Cambridge 11–19 ব্যবহার হয়েছে।',
    },
    {
      title: 'Cambridge Vocabulary for IELTS (Pauline Cullen)',
      note: 'topic-ভিত্তিক vocab আর paraphrase এর জন্য।',
    },
    {
      title: 'Official Cambridge Guide to IELTS',
      note: 'প্রতিটা question type এর কৌশল।',
    },
  ],
  channels: [
    { name: 'IELTS Liz', focus: 'Listening এর সব question type, strategy, spelling mistakes', q: 'IELTS Liz Listening tips' },
    { name: 'E2 IELTS', focus: 'Map labelling, matching, note completion, common mistakes', q: 'E2 IELTS Listening map labelling' },
    { name: 'IELTS Advantage', focus: 'Section 3 ও 4 কৌশল, test tips', q: 'IELTS Advantage Listening section 3 and 4' },
    { name: 'IELTS with Fiona', focus: 'Listening strategy ও practice', q: 'IELTS with Fiona Listening' },
    { name: 'BBC Learning English', focus: '6 Minute English: shadowing আর dictation এর জন্য', q: 'BBC Learning English 6 Minute English' },
    { name: 'TED-Ed', focus: 'Part 4 এর মতো ছোট একাডেমিক লেকচার, transcript সহ', q: 'TED-Ed short academic lecture' },
  ],
  spellingWords: [
    'Wednesday', 'Thursday', 'February', 'accommodation', 'environment', 'government',
    'necessary', 'separate', 'library', 'equipment', 'temperature', 'vegetable',
    'restaurant', 'receipt', 'guarantee', 'address', 'business', 'knowledge',
    'scientific', 'patients', 'attitude', 'emotions', 'income', 'comfortable',
    'observation', 'analysis', 'criteria',
  ],
  partStrategies: [
    { part: 'Part 1', desc: 'দুজনের কথোপকথন (বাস্তব জীবন)', rule: 'নাম, নম্বর, তারিখ সাবধানে। বক্তা নিজেই প্রায়ই তথ্য শুধরে দেয়, শেষ সংস্করণটা লেখো।' },
    { part: 'Part 2', desc: 'একজনের ভাষণ (MCQ + Map/Matching)', rule: 'শুরুর আগে ১০–২০ সেকেন্ড প্রশ্ন পড়ে keyword ধরো। ম্যাপে দিকের শব্দ (opposite, next to) শিখো। MCQ তে শেষ কথা শোনো, আগেরটা ফাঁদ।' },
    { part: 'Part 3', desc: '২–৪ জনের আলোচনা', rule: 'সবচেয়ে বেশি distractor। তুমি ভালো করছ (৯/১০), শুধু টিকিয়ে রাখো।' },
    { part: 'Part 4', desc: 'একাডেমিক লেকচার', rule: 'বিরতি নেই। ফাঁকার আগে-পরের শব্দ দেখো, উত্তর শব্দ-সীমা মেনে লেখো। হারিয়ে গেলে পরের ফাঁকায় চলে যাও।' },
  ],
  examTips: [
    'Preview সময়ে প্রশ্ন পড়ে keyword আন্ডারলাইন করো আর ভাবো উত্তর কী ধরনের (নাম, সংখ্যা, জায়গা)।',
    'Word limit মানো: NO MORE THAN TWO WORDS হলে ৩ শব্দ লিখলে ভুল।',
    'Spelling, plural, নম্বর/তারিখ নিয়ে সাবধান। এখান থেকেই অনেক নম্বর কাটে।',
    '“Actually”, “but”, “however”, “I mean” শুনলে সতর্ক হও, প্রায়ই আগের উত্তর বদলায়।',
    'একটা প্রশ্ন মিস হলে সাথে সাথে ছেড়ে পরেরটায় যাও, নইলে পরপর ২–৩টা হারাবে।',
    'অডিও চলার সময়ই উত্তর লেখো। পরে মনে রাখার ভরসা করো না।',
    'উত্তর ফাঁকা রাখবে না। ভুলের জন্য নম্বর কাটা যায় না, তাই অনুমান করে হলেও লেখো।',
  ],
};

function standardDaySlots(day: number, fullTest: string, partDrill: string, videoTask: string): RoutineSlot[] {
  return [
    { id: `d${day}-s1`, time: '08:30–09:00', task: 'Dictation warm-up (৩০ মিনিট): ১০ সেকেন্ড শুনে থামাও, লিখো, transcript মেলাও', kind: 'vocab' },
    { id: `d${day}-s2`, time: '09:00–10:00', task: `Full Listening Test: ${fullTest} পরীক্ষার মতো, একবারই শুনবে, কোনো pause নয়`, kind: 'mock' },
    { id: `d${day}-s3`, time: '10:00–11:30', task: 'ভুল বিশ্লেষণ (৯০ মিনিট): প্রতিটা ভুলে error log ভরো, transcript পড়ো, ওই অংশ আবার শোনো', kind: 'review' },
    { id: `d${day}-s4`, time: '11:30–11:45', task: 'বিরতি: পানি, হাঁটা, ফোন নয়', kind: 'break' },
    { id: `d${day}-s5`, time: '11:45–13:00', task: `Part drill: ${partDrill} Part 2 ×২ আর Part 4 ×২ সেকশন, একবার শুনে`, kind: 'drill' },
    { id: `d${day}-s6`, time: '13:00–14:30', task: 'লাঞ্চ + বিশ্রাম (চাইলে ২০ মিনিট ঘুম)', kind: 'break' },
    { id: `d${day}-s7`, time: '14:30–15:30', task: 'Drill-এর ভুল বিশ্লেষণ, transcript দেখে আবার শোনা', kind: 'review' },
    { id: `d${day}-s8`, time: '15:30–16:30', task: 'Reading: ১টা passage, ২০ মিনিট timed + ৪০ মিনিট বিশ্লেষণ', kind: 'reading' },
    { id: `d${day}-s9`, time: '16:30–17:00', task: 'বিরতি, হাঁটা', kind: 'break' },
    { id: `d${day}-s10`, time: '17:00–17:45', task: `Video: ${videoTask} (নোটসহ)`, kind: 'video' },
    { id: `d${day}-s11`, time: '17:45–18:30', task: 'Spelling list + vocab + paraphrase (৪৫ মিনিট)', kind: 'vocab' },
    { id: `d${day}-s12`, time: '18:30–19:30', task: 'ডিনার, পুরো বিশ্রাম', kind: 'break' },
    { id: `d${day}-s13`, time: '19:30–20:15', task: 'Shadowing (৪৫ মিনিট): TED-Ed / BBC 6 Minute English', kind: 'shadow' },
    { id: `d${day}-s14`, time: '20:15–20:45', task: 'Error log আপডেট, কালকের কাজ দেখে নাও', kind: 'review' },
    { id: `d${day}-s15`, time: 'রাত ১২টার আগে', task: 'ঘুম (৭–৮ ঘণ্টা)। ঘুম কমালে শুনে বোঝার ক্ষমতা কমে যায়', kind: 'sleep' },
  ];
}

export const ROUTINE_DAYS: RoutineDay[] = [
  {
    day: 1,
    title: 'আজ সন্ধ্যা: ভিত্তি তৈরি',
    subtitle: 'Technique শেখা + C11 T3 এর ১৯টা ভুল বিশ্লেষণ (আজ শুধু ~৪ ঘণ্টা, দেরিতে শুরু বলে)',
    goal: '৩টা video দেখে ৯টা পয়েন্ট নোট, Part 2 ও 4 এর ৪টা সেকশন drill, ১৯টা ভুলের error log শুরু',
    shortLabel: 'ভিত্তি + C11 T3',
    hoursLabel: '~৪ ঘণ্টা',
    slots: [
      { id: 'd1-s1', time: '৭:২০–৮:২০', task: 'Technique video ৩টা (নিচে দেখো), প্রতিটা থেকে শুধু ৩টা পয়েন্ট লিখো', kind: 'video' },
      { id: 'd1-s2', time: '৮:২০–৮:৩০', task: 'বিরতি', kind: 'break' },
      { id: 'd1-s3', time: '৮:৩০–৯:৩০', task: 'Drill: Cambridge 14 Test 1 ও Test 2 এর Part 2 ও Part 4 (একবার শুনে)', kind: 'drill' },
      { id: 'd1-s4', time: '৯:৩০–৯:৪৫', task: 'বিরতি, খাওয়া', kind: 'break' },
      { id: 'd1-s5', time: '৯:৪৫–১০:৩০', task: 'C11 T3 ভুল বিশ্লেষণ: প্রথমে A/B/C ভুলগুলো, তারপর ফাঁকা ও ভুল শব্দগুলো', kind: 'review' },
      { id: 'd1-s6', time: '১০:৩০–১১:০০', task: 'Dictation/Shadowing (৩০ মিনিট)', kind: 'shadow' },
      { id: 'd1-s7', time: '১১:০০–১১:১৫', task: 'Vocab: attitude, patients, emotions, income, comfortable, observation, analysis, criteria', kind: 'vocab' },
      { id: 'd1-s8', time: '১১:১৫', task: 'ঘুম, কাল সকাল থেকে পুরো দিন', kind: 'sleep' },
    ],
    videos: [
      { label: 'IELTS Liz: “Listening Multiple Choice”', searchQuery: 'IELTS Liz Listening Multiple Choice' },
      { label: 'E2 IELTS: “Listening map labelling / matching”', searchQuery: 'E2 IELTS Listening map labelling matching' },
      { label: 'IELTS Liz বা E2 IELTS: “Listening Part 4 note completion”', searchQuery: 'IELTS Listening Part 4 note completion' },
    ],
    tips: [
      'ভিডিও দেখার সময় খাতা হাতে, শুধু দেখলে মনে থাকবে না',
      'MCQ তে প্রতিটা অপশনের পাশে ✓ / ✗ দাও',
      'ফোন দূরে, হেডফোন ব্যবহার করো',
    ],
    nightChecks: [
      { id: 'd1-c1', label: 'Error log এর কলাম বানানো হয়েছে' },
      { id: 'd1-c2', label: '৮টা শব্দের বানান + বাক্য লেখা শেষ' },
      { id: 'd1-c3', label: '১১:১৫ এর মধ্যে ঘুম' },
    ],
  },
  {
    day: 2,
    title: 'Baseline + MCQ কৌশল',
    subtitle: 'Part 2 এর MCQ (Q11–15 টাইপ) ঠিক করা',
    goal: 'প্রথম full test এ ২২–২৫ আসলেও ঘাবড়াবে না। আসল কাজ ভুলের কারণ খুঁজে বের করা',
    shortLabel: 'C17 T1 + MCQ',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      2,
      'Cambridge 17 Test 1।',
      'Cambridge 14 Test 3 ও 4 (Part 2 + Part 4)।',
      'IELTS Liz: “Listening distractors / changed answers”',
    ),
    videos: [
      { label: 'IELTS Liz: “Listening distractors / changed answers”', searchQuery: 'IELTS Liz Listening distractors changed answers' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      'MCQ তে প্রশ্ন পড়ার সময় তিনটা অপশনের keyword আন্ডারলাইন করো',
      'বক্তা প্রথম যে অপশন বলে সেটা প্রায়ই ফাঁদ, শেষ কথা শোনো',
      'উত্তর না জানলে ছেড়ে পরেরটায় যাও, থেমে থাকলে পরের ২টাও যাবে',
    ],
    nightChecks: [
      { id: 'd2-c1', label: 'Cambridge 17 Test 1 শেষ' },
      { id: 'd2-c2', label: 'Error log আপডেট' },
      { id: 'd2-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd2-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 3,
    title: 'Map / Plan Labelling + Matching',
    subtitle: 'Part 2 এর Q16–20 টাইপ (অক্ষর মেলানো, ম্যাপ)',
    goal: 'Map/Matching এ দিকের শব্দ চিনে ৫ এর মধ্যে ৩+ আনা',
    shortLabel: 'C17 T2 + Map',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      3,
      'Cambridge 17 Test 2।',
      'Cambridge 15 Test 1 ও 2 (Part 2 + Part 4)।',
      'E2 IELTS: “Map labelling” (আবার দেখো, এবার practice সহ)',
    ),
    videos: [
      { label: 'E2 IELTS: “Map labelling” (আবার দেখো, এবার practice সহ)', searchQuery: 'E2 IELTS Listening map labelling practice' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      'শোনার আগে ম্যাপে entrance বা starting point খুঁজে নাও',
      'শব্দ শিখো: opposite, next to, behind, beside, between, along, junction, corner, roundabout, bridge',
      'ম্যাচিং এ বক্তা ক্রমানুসারে বলে, প্রশ্নের ক্রম ধরে এগোও',
    ],
    nightChecks: [
      { id: 'd3-c1', label: 'Cambridge 17 Test 2 শেষ' },
      { id: 'd3-c2', label: 'Error log আপডেট' },
      { id: 'd3-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd3-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 4,
    title: 'Distractor + Spelling',
    subtitle: 'Part 1 এর ভুল (Q2, Q3, Q10 টাইপ) আর বানান',
    goal: 'Part 1 এ ৯/১০, বানানের ভুল শূন্য',
    shortLabel: 'C17 T3 + Spelling',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      4,
      'Cambridge 17 Test 3।',
      'Cambridge 15 Test 3 ও 4 (Part 2 + Part 4)।',
      'IELTS Liz: “Listening spelling mistakes”',
    ),
    videos: [
      { label: 'IELTS Liz: “Listening spelling mistakes”', searchQuery: 'IELTS Liz Listening spelling mistakes' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      'নাম/সংখ্যা/তারিখ বক্তা প্রায়ই সংশোধন করে, “sorry, I mean…” শুনলে শেষটা লেখো',
      'Part 1 এর প্রতিটা blank এ কী ধরনের উত্তর (নাম, সংখ্যা, জায়গা) আগেই ভাবো',
      'উত্তর ফাঁকা রাখবে না, অনুমান করে হলেও লেখো (ভুলে নম্বর কাটা যায় না)',
    ],
    nightChecks: [
      { id: 'd4-c1', label: 'Cambridge 17 Test 3 শেষ' },
      { id: 'd4-c2', label: 'Error log আপডেট' },
      { id: 'd4-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd4-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 5,
    title: 'Part 4 একাডেমিক লেকচার',
    subtitle: 'Part 4 ঠিক করা, তোমার সবচেয়ে বড় ঘাটতি (৩/১০)',
    goal: 'Part 4 এ আজ ৬+ আনা',
    shortLabel: 'C17 T4 + Part 4',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      5,
      'Cambridge 17 Test 4।',
      'Cambridge 13 Test 1 ও 2 (Part 2 + Part 4)।',
      'TED-Ed + BBC Learning English (৩টা ছোট লেকচার, note-taking practice)',
    ),
    videos: [
      { label: 'TED-Ed + BBC Learning English (note-taking practice)', searchQuery: 'TED-Ed academic lecture note taking' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      'Part 4 এ বিরতি নেই, একবার হারিয়ে গেলে শেষ পর্যন্ত যাবে। পরের blank এর আগের শব্দটা ধরে রাখো',
      'ফাঁকার আগে-পরের শব্দ আন্ডারলাইন করো, ওটাই signal',
      'শেষ ৪টা blank ফাঁকা রাখা বন্ধ, শেষ পর্যন্ত মনোযোগ ধরে রাখার practice আজ থেকে',
    ],
    nightChecks: [
      { id: 'd5-c1', label: 'Cambridge 17 Test 4 শেষ' },
      { id: 'd5-c2', label: 'Error log আপডেট' },
      { id: 'd5-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd5-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 6,
    title: 'Checkpoint + রি-ক্যালিব্রেশন',
    subtitle: 'এখনও ৫ দিন বাকি, এখান থেকে প্ল্যান ঠিক করা',
    goal: 'Full test এ ২৭+। না এলে কারণ খুঁজে প্ল্যান বদলাবো',
    shortLabel: 'C16 T1 + Checkpoint',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      6,
      'Cambridge 16 Test 1।',
      'Cambridge 13 Test 3 ও 4, আর C11 T3 এর Part 2 ও Part 4 আবার করো।',
      'E2 IELTS: “Listening mistakes to avoid”',
    ),
    videos: [
      { label: 'E2 IELTS: “Listening mistakes to avoid”', searchQuery: 'E2 IELTS Listening mistakes to avoid' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      '৫ দিনের error log থেকে গুনে দেখো: কোন ধরনের ভুল সবচেয়ে বেশি (spelling / distractor / শব্দ না বোঝা / প্রশ্ন মিস)',
      'সবচেয়ে বেশি ভুলের ধরন নিয়েই কাল আর পরশু কাজ করো',
      'স্কোর আর error log Nikolas AI কে জানাও, প্ল্যান ঠিক করে দেবে',
    ],
    nightChecks: [
      { id: 'd6-c1', label: 'Cambridge 16 Test 1 শেষ' },
      { id: 'd6-c2', label: 'Error log আপডেট' },
      { id: 'd6-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd6-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 7,
    title: 'মনোযোগ + গতি',
    subtitle: 'Part 3 ও 4 এ ৪০ মিনিট একটানা মনোযোগ রাখা',
    goal: 'Full test এ ২৮+',
    shortLabel: 'C16 T2 + মনোযোগ',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      7,
      'Cambridge 16 Test 2।',
      'Cambridge 12 Test 1 ও 2 (Part 2 + Part 4)।',
      'IELTS Advantage: “Listening Section 3 and 4 tips”',
    ),
    videos: [
      { label: 'IELTS Advantage: “Listening Section 3 and 4 tips”', searchQuery: 'IELTS Advantage Listening Section 3 and 4 tips' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'TED-Ed English listening practice' },
    ],
    tips: [
      'পরীক্ষার ৪০ মিনিটের মধ্যে ফোন হাতে নয়, ঘর শান্ত',
      'Shadowing আজ ৬০ মিনিট, নতুন audio থেকে',
      'ভুল করলে সাথে সাথে ঝেড়ে ফেলো, পরের প্রশ্নে যাও',
    ],
    nightChecks: [
      { id: 'd7-c1', label: 'Cambridge 16 Test 2 শেষ' },
      { id: 'd7-c2', label: 'Error log আপডেট' },
      { id: 'd7-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd7-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 8,
    title: 'দুর্বলতা মেরামত',
    subtitle: 'Error log এর সবচেয়ে বড় ২টা ধরন ঠিক করা',
    goal: 'Full test এ ২৯+',
    shortLabel: 'C18 T1 + মেরামত',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      8,
      'Cambridge 18 Test 1।',
      'Cambridge 12 Test 3 ও 4 (Part 2 + Part 4)।',
      'IELTS with Fiona বা IELTS Liz: তোমার সবচেয়ে বেশি ভুলের ধরনের উপর video',
    ),
    videos: [
      { label: 'IELTS with Fiona বা IELTS Liz: দুর্বল টপিকের ভিডিও', searchQuery: 'IELTS with Fiona Listening tips' },
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      'Paraphrase practice: প্রতিটা ভুল উত্তরের প্রশ্ন আর transcript এর শব্দ পাশাপাশি লেখো',
      'আজ নতুন কিছু শুরু নয়, পুরনো ভুল ধরন বন্ধ করো',
      'বিকেলে ১৫ মিনিট ধরে spelling quiz নিজেকে নাও',
    ],
    nightChecks: [
      { id: 'd8-c1', label: 'Cambridge 18 Test 1 শেষ' },
      { id: 'd8-c2', label: 'Error log আপডেট' },
      { id: 'd8-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd8-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 9,
    title: 'পরীক্ষার পরিবেশে সিমুলেশন',
    subtitle: 'আসল পরীক্ষার সময়, ডিভাইস, হেডফোন ঠিক করে নাও',
    goal: 'Full test এ ৩০+, পরীক্ষার মতো শান্তভাবে',
    shortLabel: 'C18 T2 + সিমুলেশন',
    hoursLabel: '~৯ ঘণ্টা',
    slots: standardDaySlots(
      9,
      'Cambridge 18 Test 2।',
      'Cambridge 19 Test 1 ও 2 (Part 2 + Part 4)।',
      'কোনো নতুন video নয়। আজ পুরনো নোটগুলো আবার পড়ো',
    ),
    videos: [
      { label: 'BBC 6 Minute English বা TED-Ed থেকে ১টা shadowing', searchQuery: 'BBC Learning English 6 Minute English' },
    ],
    tips: [
      'পরীক্ষার সময়ে (যে সময়ে পরীক্ষা) উঠে শুরু করো',
      'Paper-based হলে উত্তর শেষে ১০ মিনিট transfer time সহ অভ্যাস করো',
      'Computer-based হলে প্রশ্ন নেভিগেশন আর হেডফোন টেস্ট',
    ],
    nightChecks: [
      { id: 'd9-c1', label: 'Cambridge 18 Test 2 শেষ' },
      { id: 'd9-c2', label: 'Error log আপডেট' },
      { id: 'd9-c3', label: 'Spelling/vocab শেষ' },
      { id: 'd9-c4', label: 'রাত ১২টার আগে ঘুম' },
    ],
  },
  {
    day: 10,
    title: 'Final Mock',
    subtitle: 'আসল পরীক্ষার মতো full mock, তারপর হালকা',
    goal: 'Full test এ ৩১+ (এটাই লক্ষ্য)',
    shortLabel: 'C18 T3 Final',
    hoursLabel: '~৭ ঘণ্টা',
    slots: [
      { id: 'd10-s1', time: '09:00–10:00', task: 'Full Mock: Cambridge 18 Test 3, পরীক্ষার মতো, কোনো বিরতি নয়', kind: 'mock' },
      { id: 'd10-s2', time: '10:00–11:30', task: 'ভুল বিশ্লেষণ, শুধু নতুন ধরনের ভুল খোঁজো', kind: 'review' },
      { id: 'd10-s3', time: '11:30–13:00', task: 'Error log থেকে সবচেয়ে বেশি ভুলের ধরনের ২টা sectional drill', kind: 'drill' },
      { id: 'd10-s4', time: '13:00–15:00', task: 'লাঞ্চ + পুরো বিশ্রাম', kind: 'break' },
      { id: 'd10-s5', time: '15:00–16:00', task: 'Reading ১টা passage (হালকা)', kind: 'reading' },
      { id: 'd10-s6', time: '16:00–17:00', task: 'Spelling list + vocab revision', kind: 'vocab' },
      { id: 'd10-s7', time: '17:00–17:45', task: 'Shadowing ৩০–৪৫ মিনিট', kind: 'shadow' },
      { id: 'd10-s8', time: 'সন্ধ্যা', task: 'হালকা হাঁটা, ভারী কিছু নয়। রাত ১১টার আগে ঘুম', kind: 'sleep' },
    ],
    videos: [],
    tips: [
      'আজ ৩০+ না এলেও থেমো না, দুর্বল জায়গা ধরে কাল হালকা revision',
      'রাতে পড়াশোনা বন্ধ করে ঘুমাও',
    ],
    nightChecks: [
      { id: 'd10-c1', label: 'Full mock শেষ' },
      { id: 'd10-c2', label: 'Error log এর শেষ বিশ্লেষণ' },
      { id: 'd10-c3', label: 'রাত ১১টার আগে ঘুম' },
    ],
  },
  {
    day: 11,
    title: 'শেষ দিন: হালকা revision + গোছানো',
    subtitle: 'নতুন কিছু নয়। মাথা তাজা রাখাই আজকের কাজ',
    goal: 'পরীক্ষার জন্য শান্ত ও প্রস্তুত থাকা',
    shortLabel: 'হালকা revision',
    hoursLabel: '~৩ ঘণ্টা',
    slots: [
      { id: 'd11-s1', time: '09:00–09:40', task: 'Part 2 ও Part 4 এর ১টা করে হালকা সেকশন (warm-up)', kind: 'drill' },
      { id: 'd11-s2', time: '09:40–10:40', task: 'নিজের error log ও spelling list শুধু পড়ো', kind: 'review' },
      { id: 'd11-s3', time: '10:40–11:00', task: 'বিরতি', kind: 'break' },
      { id: 'd11-s4', time: '11:00–12:00', task: 'Dictation ৩০ মিনিট + Exam tips পড়ে নাও', kind: 'vocab' },
      { id: 'd11-s5', time: 'দুপুর', task: 'ডকুমেন্ট (ID/পাসপোর্ট), হেডফোন, চার্জার, পরীক্ষা কেন্দ্রের রাস্তা চেক করো', kind: 'review' },
      { id: 'd11-s6', time: 'বিকেল', task: 'বিশ্রাম, হাঁটা, পছন্দের কাজ করো', kind: 'break' },
      { id: 'd11-s7', time: 'রাত ১০টা', task: 'ঘুম, ৮ ঘণ্টা', kind: 'sleep' },
    ],
    videos: [],
    tips: [
      'Full test নয়, নতুন ভুলে ঘাবড়ে যেতে পারো',
      'ক্যাফেইন বা ভারী খাবার এড়াও',
    ],
    nightChecks: [
      { id: 'd11-c1', label: 'ডকুমেন্ট ঠিক আছে' },
      { id: 'd11-c2', label: 'ডিভাইস/হেডফোন ঠিক' },
      { id: 'd11-c3', label: '১০টার মধ্যে ঘুম' },
    ],
  },
];

export function getAllCheckableIds(): string[] {
  const ids: string[] = [];
  for (const d of ROUTINE_DAYS) {
    for (const s of d.slots) ids.push(s.id);
    for (const c of d.nightChecks) ids.push(c.id);
  }
  return ids;
}
