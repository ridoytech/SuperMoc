export type PassageBlock =
  | { type: 'heading'; text: string }
  | { type: 'subheading'; text: string }
  | { type: 'paragraph'; label?: string; text: string }
  | { type: 'bullets'; items: string[] };

export interface VisualRequirement {
  partNumber: number;
  partLabel: string;
  hint: string;
}

function cleanInlineMd(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?sup[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNoiseLine(line: string): boolean {
  const s = line.trim();
  if (!s) return true;
  if (/^<!--.*-->$/.test(s)) return true;
  if (/^(?:READING|LISTENING|WRITING|SPEAKING|Test\s+\d+|Reading|Listening)$/i.test(s)) return true;
  if (/^\d{1,3}$/.test(s)) return true; // page numbers
  if (/^[→\-]?\s*p\.\s*\d+/i.test(s)) return true; // page refs
  return false;
}

function stripQuestionBlocksFromSection(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const kept: string[] = [];
  let inQuestions = false;

  for (const line of lines) {
    const t = line.trim().replace(/^#{1,6}\s+/, '');

    // Start of a new reading sub-text stops skipping questions
    if (
      /^(?:SECTION|PASSAGE)\s+\d+/i.test(t) ||
      /^Read the text(?:s)? below and answer Questions/i.test(t) ||
      /^READING PASSAGE\s+\d+/i.test(t)
    ) {
      inQuestions = false;
      kept.push(line);
      continue;
    }

    // Start of a question set block
    if (/^Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2}\b/i.test(t) && !/^SECTION\s+\d+/i.test(t)) {
      inQuestions = true;
      continue;
    }

    if (inQuestions) continue;
    kept.push(line);
  }

  return kept.join('\n');
}

function getPartTargetRange(partData: any, partIdx: number): [number, number] {
  const groups: any[] = Array.isArray(partData?.groups) ? partData.groups : [];
  let minQ = 999;
  let maxQ = 0;
  for (const g of groups) {
    const rm = String(g?.range || '').match(/(\d{1,2})\s*[-–]\s*(\d{1,2})/);
    if (rm) {
      minQ = Math.min(minQ, +rm[1]);
      maxQ = Math.max(maxQ, +rm[2]);
    }
    if (Array.isArray(g?.nums)) {
      g.nums.forEach((n: any) => {
        if (+n > 0) {
          minQ = Math.min(minQ, +n);
          maxQ = Math.max(maxQ, +n);
        }
      });
    }
  }
  if (minQ <= maxQ) return [minQ, maxQ];
  const fallback: Array<[number, number]> = [[1, 13], [14, 26], [27, 40]];
  return fallback[partIdx] || [1, 13];
}

function rangesOverlap(a: [number, number], b: [number, number]): boolean {
  return Math.max(a[0], b[0]) <= Math.min(a[1], b[1]);
}

function sliceRawTextForPart(sourceText: string, partIdx: number, partData: any): string {
  const normalized = String(sourceText || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return '';

  const [targetStart, targetEnd] = getPartTargetRange(partData, partIdx);
  const titleHints = String(partData?.passage_title || '')
    .split(/[/|·]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 4);

  // Split by "Read the text below and answer Questions X-Y" or "READING PASSAGE N" or "SECTION N"
  const lines = normalized.split('\n');
  interface SubSegment {
    headingLine: string;
    qRange: [number, number] | null;
    bodyLines: string[];
  }

  const segments: SubSegment[] = [];
  let current: SubSegment = { headingLine: '', qRange: null, bodyLines: [] };

  const markerRegex =
    /^(?:#{1,6}\s+)?(?:(?:SECTION|READING PASSAGE|PASSAGE)\s+(\d+)(?:\s+Questions?\s+(\d{1,2})\s*[-–]\s*(\d{1,2}))?|Read the text(?:s)? below and answer Questions?\s+(\d{1,2})\s*[-–]\s*(\d{1,2}))/i;

  for (const line of lines) {
    const clean = line.trim().replace(/^#{1,6}\s+/, '');
    const m = clean.match(markerRegex);
    if (m) {
      if (current.bodyLines.some((l) => !isNoiseLine(l))) {
        segments.push(current);
      }
      const qS = m[2] || m[4];
      const qE = m[3] || m[5];
      current = {
        headingLine: clean,
        qRange: qS && qE ? [+qS, +qE] : null,
        bodyLines: [line],
      };
    } else {
      current.bodyLines.push(line);
    }
  }
  if (current.bodyLines.some((l) => !isNoiseLine(l))) {
    segments.push(current);
  }

  // Filter segments belonging specifically to this part
  const matchedSegments = segments.filter((seg) => {
    const joined = seg.bodyLines.join('\n').toLowerCase();
    // Skip tiny preamble-only blocks like `# READING` before Section 1
    const bodyOnly = stripQuestionBlocksFromSection(seg.bodyLines.join('\n'));
    const meaningfulLines = bodyOnly.split('\n').filter((l) => !isNoiseLine(l));
    if (meaningfulLines.length === 0) return false;

    if (seg.qRange && rangesOverlap(seg.qRange, [targetStart, targetEnd])) {
      // Wait: if segment header is "SECTION 1 Questions 1-14 Read the text below and answer Questions 1-5", check inner "answer Questions X-Y"!
      const innerMatch = seg.headingLine.match(/answer Questions?\s+(\d{1,2})\s*[-–]\s*(\d{1,2})/i);
      const exactRange: [number, number] = innerMatch
        ? [+innerMatch[1], +innerMatch[2]]
        : seg.qRange;
      if (rangesOverlap(exactRange, [targetStart, targetEnd])) return true;
      return false;
    }

    if (titleHints.length > 0 && titleHints.some((th) => joined.includes(th))) {
      return true;
    }

    return false;
  });

  if (matchedSegments.length > 0) {
    return matchedSegments.map((s) => stripQuestionBlocksFromSection(s.bodyLines.join('\n'))).join('\n\n');
  }

  // Fallback split strictly by SECTION N / PASSAGE N
  const secRegex = /(?:^|\n)\s*(?:#{1,6}\s+)?(?:SECTION|READING PASSAGE|PASSAGE)\s+(\d+)\b/gi;
  const matches = [...normalized.matchAll(secRegex)];
  if (matches.length >= 2) {
    const targetSec = matches[partIdx] || matches[matches.length - 1];
    const startIdx = targetSec.index ?? 0;
    const nextMatch = matches.find((m) => (m.index ?? 0) > startIdx);
    const slice = normalized.slice(startIdx, nextMatch?.index ?? normalized.length);
    return stripQuestionBlocksFromSection(slice);
  }

  return stripQuestionBlocksFromSection(normalized);
}

export function extractPassageBlocks(
  sourceText: string,
  partIdx: number,
  partData: any,
): PassageBlock[] {
  const sliced = sliceRawTextForPart(sourceText, partIdx, partData);
  const lines = sliced.split('\n');
  const blocks: PassageBlock[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = () => {
    if (bulletBuffer.length > 0) {
      blocks.push({ type: 'bullets', items: bulletBuffer });
      bulletBuffer = [];
    }
  };

  for (const rawLine of lines) {
    let trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets();
      continue;
    }

    // Remove HTML comments
    trimmed = trimmed.replace(/<!--[\s\S]*?-->/g, '').trim();
    if (isNoiseLine(trimmed)) continue;

    // Strip section preamble line like "###### SECTION 1 Questions 1-14 Read the text below..."
    const strippedHash = trimmed.replace(/^#{1,6}\s+/, '').trim();
    if (
      /^(?:SECTION|PASSAGE|READING PASSAGE)\s+\d+/i.test(strippedHash) ||
      /^Read the text(?:s)? below and answer Questions/i.test(strippedHash)
    ) {
      const afterPrompt = strippedHash
        .replace(/^(?:SECTION|PASSAGE|READING PASSAGE)\s+\d+(?:\s+Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2})?\s*/i, '')
        .replace(/^Read the text(?:s)? below and answer Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2}(?:\s+on page \d+)?\.?\s*/i, '')
        .trim();
      flushBullets();
      if (afterPrompt && !isNoiseLine(afterPrompt)) {
        blocks.push({ type: 'heading', text: cleanInlineMd(afterPrompt) });
      }
      continue;
    }

    // Markdown Heading (`###### Heading` or `## Heading`)
    if (/^#{1,6}\s+/.test(trimmed)) {
      flushBullets();
      const level = trimmed.match(/^(#{1,6})/)?.[1].length || 3;
      const text = cleanInlineMd(trimmed);
      if (text && !isNoiseLine(text)) {
        blocks.push({ type: level <= 2 ? 'heading' : 'subheading', text });
      }
      continue;
    }

    // Bullet item (`• ...`, `- ...`, `* ...`)
    if (/^[•\-*]\s+/.test(trimmed)) {
      const itemText = cleanInlineMd(trimmed.replace(/^[•\-*]\s+/, ''));
      if (itemText) bulletBuffer.push(itemText);
      continue;
    }

    flushBullets();
    const cleanText = cleanInlineMd(trimmed);
    if (!cleanText || isNoiseLine(cleanText)) continue;

    // Paragraph label like "A Many experts..."
    const paraLabelMatch = cleanText.match(/^([A-H])\s+([A-Z"“].{25,})$/);
    if (paraLabelMatch) {
      blocks.push({ type: 'paragraph', label: paraLabelMatch[1], text: paraLabelMatch[2] });
      continue;
    }

    // Short title-like line (no ending punctuation, short length)
    if (cleanText.length <= 68 && !/[.?!,:;]$/.test(cleanText) && blocks.length <= 12) {
      blocks.push({ type: 'subheading', text: cleanText });
      continue;
    }

    blocks.push({ type: 'paragraph', text: cleanText });
  }

  flushBullets();
  return blocks;
}

export function sliceMarkdownForTestAndModule(
  rawText: string,
  testNumber: number,
  module: string,
): string {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  let curTest = 0;
  let curSec: 'exam' | 'scripts' | 'keys' | 'other' = 'exam';
  const buckets: Record<'exam', Record<number, string[]>> = { exam: {} };

  for (const ln of lines) {
    const trimmed = ln.trim();
    const plain = trimmed.replace(/^[#*_`>\-\s]+/, '').replace(/[*_`]+$/g, '').trim();
    const isHeading =
      /^#{1,6}\s+/.test(trimmed) ||
      /^(?:TEST\s+[1-4]|LISTENING|READING|WRITING|SPEAKING|AUDIOSCRIPTS?|ANSWER\s*KEYS?)\b/i.test(plain);

    if (isHeading) {
      if (/\banswer\s*keys?\b/i.test(plain)) curSec = 'keys';
      else if (/\baudio\s*scripts?\b|\btape\s*scripts?\b/i.test(plain)) curSec = 'scripts';
      else if (/\b(?:sample\s+writing|model\s+answers?)\b/i.test(plain)) curSec = 'other';
      else if (/\bspeaking\b/i.test(plain)) curSec = module === 'SPEAKING' ? 'exam' : 'other';
      else if (/^(?:test\s+[1-4]|listening|reading|writing)\b/i.test(plain)) curSec = 'exam';

      const tm = plain.match(/\btest\s*([1-4])\b/i);
      if (tm) {
        const allT = [...plain.matchAll(/\btest\s*([1-4])\b/gi)];
        if (allT.length <= 1) curTest = +tm[1];
      }
    }
    if (curSec === 'exam') {
      const k = curTest || 0;
      buckets.exam[k] = buckets.exam[k] || [];
      buckets.exam[k].push(ln);
    }
  }

  let examText = (buckets.exam[testNumber] || []).join('\n');
  if (!examText.trim()) {
    examText = (buckets.exam[0] || Object.values(buckets.exam).flat()).join('\n') || rawText;
  }

  const modUp = String(module || '').toUpperCase();
  if (modUp === 'LISTENING') {
    const mRead = examText.search(/^[#*_`>\s]*(?:READING(?:\s+PASSAGE\s*1)?\s*$|READING\s+PASSAGE\s*1\b|SECTION\s*1\s+Questions?\s+1\b)/m);
    if (mRead > 15) examText = examText.slice(0, mRead);
  } else if (modUp === 'READING') {
    const mRead = examText.search(/^[#*_`>\s]*(?:READING\s*$|#{1,6}\s*READING\b|READING\s+PASSAGE\s*1\b|SECTION\s*1\s+Questions?\s+1\b)/im);
    if (mRead >= 0) {
      let sliced = examText.slice(mRead);
      const mWrite = sliced.search(/^[#*_`>\s]*(?:WRITING\s*$|WRITING\s+TASK\s*1\b|SPEAKING\s*$)/m);
      if (mWrite > 15) sliced = sliced.slice(0, mWrite);
      examText = sliced;
    }
  } else if (modUp === 'WRITING') {
    const mWrite = examText.search(/^[#*_`>\s]*(?:WRITING\s*$|WRITING\s+TASK\s*1\b)/m);
    if (mWrite >= 0) {
      let sliced = examText.slice(mWrite);
      const mSpeak = sliced.search(/^[#*_`>\s]*SPEAKING\s*$/m);
      if (mSpeak > 15) sliced = sliced.slice(0, mSpeak);
      examText = sliced;
    }
  }

  return examText;
}

export function detectVisualPromptsInMarkdown(
  markdown: string,
  module: string,
  testNumber = 1,
): VisualRequirement[] {
  const scoped = sliceMarkdownForTestAndModule(String(markdown || ''), testNumber, module)
    .replace(/\r\n/g, '\n')
    .trim();
  if (!scoped) return [];

  const partRegex =
    /(?:^|\n)\s*(?:#{1,6}\s+)?(?:PART|SECTION|PASSAGE|READING PASSAGE|TASK)\s+(\d+)\b/gi;
  const matches = [...scoped.matchAll(partRegex)];

  const slices: Array<{ partNumber: number; text: string }> = [];
  if (matches.length > 0) {
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const partNumber = Math.max(1, parseInt(m[1], 10) || i + 1);
      const start = m.index ?? 0;
      const end = matches[i + 1]?.index ?? scoped.length;
      slices.push({ partNumber, text: scoped.slice(start, end) });
    }
  } else {
    slices.push({ partNumber: 1, text: scoped });
  }

  const labelPrefix = module === 'READING' ? 'Passage' : module === 'WRITING' ? 'Task' : 'Part';
  const visualPatterns: Array<{ re: RegExp; hint: string }> = [
    { re: /!\[[^\]]*\]\([^)]+\)/, hint: 'Markdown image reference (![...])' },
    { re: /\b(?:label the map|map below|plan below|floor plan|street map|site map|look at the map|complete the map|on the map)\b/i, hint: 'Map / Floor plan labelling question' },
    { re: /\b(?:label the diagram|diagram below|f(?:l)?ow[- ]?chart below|complete the f(?:l)?ow[- ]?chart|process diagram|cross[- ]?section|look at the diagram|label the diagram)\b/i, hint: 'Diagram / Flow-chart visual question' },
    { re: /\b(?:chart below|graph below|bar chart|line graph|pie chart|picture below|refer to the picture|illustration below)\b/i, hint: 'Chart / Graph / Picture reference' },
  ];

  const found: VisualRequirement[] = [];
  const seenParts = new Set<number>();

  for (const sl of slices) {
    if (seenParts.has(sl.partNumber)) continue;
    for (const pat of visualPatterns) {
      const match = sl.text.match(pat.re);
      if (match) {
        seenParts.add(sl.partNumber);
        found.push({
          partNumber: sl.partNumber,
          partLabel: `${labelPrefix} ${sl.partNumber}`,
          hint: `${pat.hint} ("${match[0].slice(0, 48)}")`,
        });
        break;
      }
    }
  }

  return found;
}
