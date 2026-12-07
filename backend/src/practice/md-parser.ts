import { PracticeKind } from '@prisma/client';

export interface ParsedPracticeEntry {
  serialNumber: number;
  promptText: string;
  targetText: string;
  banglaMeaning: string;
  synonyms: string | null;
  antonyms: string | null;
  exampleNote: string | null;
}

function cleanCell(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^`|`$/g, '')
    .trim();
}

function stripLeadingIndex(raw: string): string {
  return raw.replace(/^\s*(?:\d+[.):-]\s*|[-*•]\s+)/, '').trim();
}

function normalizeHeaderKey(col: string): string {
  const c = col.toLowerCase().trim();
  if (c.includes('paraphrase') || c.includes('rewrite') || c.includes('target')) return 'target';
  if (c.includes('original') || c.includes('source') || c.includes('word') || c.includes('vocab') || c.includes('term') || c.includes('phrase')) {
    return 'prompt';
  }
  if (c.includes('bangla') || c.includes('bn') || c.includes('meaning') || c.includes('অর্থ') || c.includes('বাংলা')) {
    return 'bangla';
  }
  if (c.includes('syn')) return 'synonyms';
  if (c.includes('ant')) return 'antonyms';
  if (c.includes('examp') || c.includes('senten') || c.includes('note') || c.includes('usage')) return 'example';
  return '';
}

function parseMarkdownTable(lines: string[], kind: PracticeKind): ParsedPracticeEntry[] {
  const tableLines = lines.filter((l) => l.trim().startsWith('|') && l.trim().includes('|', 1));
  if (tableLines.length < 2) return [];

  const splitRow = (line: string) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((s) => cleanCell(s));

  const isDivider = (cells: string[]) => cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '');

  const firstCells = splitRow(tableLines[0]);
  const secondCells = splitRow(tableLines[1]);
  const hasHeader = isDivider(secondCells);

  let colMap: string[] = [];
  let dataStart = 0;

  if (hasHeader) {
    colMap = firstCells.map(normalizeHeaderKey);
    dataStart = 2;
  }

  const out: ParsedPracticeEntry[] = [];
  for (let i = dataStart; i < tableLines.length; i++) {
    const row = splitRow(tableLines[i]);
    if (isDivider(row) || row.every((c) => !c)) continue;

    let promptText = '';
    let targetText = '';
    let banglaMeaning = '';
    let synonyms = '';
    let antonyms = '';
    let exampleNote = '';

    if (colMap.length > 0 && colMap.some(Boolean)) {
      row.forEach((val, idx) => {
        const key = colMap[idx];
        if (key === 'prompt' && !promptText) promptText = val;
        else if (key === 'target' && !targetText) targetText = val;
        else if (key === 'bangla') banglaMeaning = val;
        else if (key === 'synonyms') synonyms = val;
        else if (key === 'antonyms') antonyms = val;
        else if (key === 'example') exampleNote = val;
      });
    } else if (kind === 'PARAPHRASE') {
      promptText = row[0] || '';
      targetText = row[1] || '';
      banglaMeaning = row[2] || '';
      synonyms = row[3] || '';
      antonyms = row[4] || '';
      exampleNote = row[5] || '';
    } else {
      promptText = row[0] || '';
      targetText = row[0] || '';
      banglaMeaning = row[1] || '';
      synonyms = row[2] || '';
      antonyms = row[3] || '';
      exampleNote = row[4] || '';
    }

    promptText = stripLeadingIndex(promptText);
    targetText = stripLeadingIndex(targetText || promptText);
    if (!promptText && !targetText) continue;
    if (kind === 'VOCABULARY' && !targetText) targetText = promptText;

    out.push({
      serialNumber: out.length + 1,
      promptText: promptText || targetText,
      targetText,
      banglaMeaning: banglaMeaning || 'অর্থ যোগ করা হয়নি',
      synonyms: synonyms || null,
      antonyms: antonyms || null,
      exampleNote: exampleNote || null,
    });
  }

  return out;
}

export function parsePracticeMarkdown(markdown: string, kind: PracticeKind): ParsedPracticeEntry[] {
  const normalized = String(markdown || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');

  // 1. Prefer Markdown table if present cleanly
  const tableEntries = parseMarkdownTable(lines, kind);
  if (tableEntries.length > 0) {
    return tableEntries;
  }

  // 2. Parse heading/list blocks (## Word / 1. Word followed by - Key: Value)
  const blockEntries: ParsedPracticeEntry[] = [];
  let current: {
    promptText: string;
    targetText: string;
    banglaMeaning: string;
    synonyms: string;
    antonyms: string;
    exampleNote: string;
  } | null = null;

  const flushCurrent = () => {
    if (!current) return;
    const prompt = stripLeadingIndex(cleanCell(current.promptText));
    const target = stripLeadingIndex(cleanCell(current.targetText || current.promptText));
    if (prompt || target) {
      blockEntries.push({
        serialNumber: blockEntries.length + 1,
        promptText: prompt || target,
        targetText: kind === 'VOCABULARY' ? target || prompt : target,
        banglaMeaning: cleanCell(current.banglaMeaning) || 'অর্থ যোগ করা হয়নি',
        synonyms: cleanCell(current.synonyms) || null,
        antonyms: cleanCell(current.antonyms) || null,
        exampleNote: cleanCell(current.exampleNote) || null,
      });
    }
    current = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Ignore document main title `# Title` when it looks like a deck header before items
    if (/^#\s+/.test(trimmed) && blockEntries.length === 0 && !current) {
      continue;
    }

    // Delimited single line: `1. Mitigate :: কমানো :: alleviate, lessen :: aggravate`
    if (trimmed.includes('::')) {
      flushCurrent();
      const parts = trimmed.split('::').map((p) => cleanCell(p));
      const first = stripLeadingIndex(parts[0] || '');
      if (first) {
        if (kind === 'PARAPHRASE') {
          blockEntries.push({
            serialNumber: blockEntries.length + 1,
            promptText: first,
            targetText: parts[1] || first,
            banglaMeaning: parts[2] || 'অর্থ যোগ করা হয়নি',
            synonyms: parts[3] || null,
            antonyms: parts[4] || null,
            exampleNote: parts[5] || null,
          });
        } else {
          blockEntries.push({
            serialNumber: blockEntries.length + 1,
            promptText: first,
            targetText: first,
            banglaMeaning: parts[1] || 'অর্থ যোগ করা হয়নি',
            synonyms: parts[2] || null,
            antonyms: parts[3] || null,
            exampleNote: parts[4] || null,
          });
        }
      }
      continue;
    }

    // Heading item: `## 1. Mitigate` or `### Ubiquitous`
    const headingMatch = trimmed.match(/^#{2,4}\s+(.+)$/);
    if (headingMatch) {
      flushCurrent();
      const headingText = stripLeadingIndex(cleanCell(headingMatch[1]));
      current = {
        promptText: headingText,
        targetText: kind === 'VOCABULARY' ? headingText : '',
        banglaMeaning: '',
        synonyms: '',
        antonyms: '',
        exampleNote: '',
      };
      continue;
    }

    // Numbered standalone item line starting a new block (when no markdown key prefix before colon)
    const numberedHeader = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (numberedHeader && !/^(?:bangla|bn|meaning|synonym|antonym|paraphrase|target|example|note|অর্থ|বাংলা|সমার্থক|বিপরীতার্থক)/i.test(numberedHeader[1])) {
      flushCurrent();
      const body = cleanCell(numberedHeader[1]);
      // Support `Word - বাংলা অর্থ` inline shortcut
      const dashParts = body.split(/\s+[—–-]\s+/);
      current = {
        promptText: dashParts[0] || body,
        targetText: kind === 'VOCABULARY' ? dashParts[0] || body : dashParts[1] || '',
        banglaMeaning: kind === 'VOCABULARY' ? dashParts.slice(1).join(' - ') : dashParts[2] || '',
        synonyms: '',
        antonyms: '',
        exampleNote: '',
      };
      continue;
    }

    // Field line inside active block: `- Bangla: ...` or `**Synonyms:** ...`
    const fieldLine = trimmed.replace(/^[-*•]\s+/, '');
    const kvMatch = fieldLine.match(/^\*{0,2}([^:*]+?)\*{0,2}\s*:\s*(.+)$/);
    if (kvMatch && current) {
      const key = kvMatch[1].toLowerCase().trim();
      const val = cleanCell(kvMatch[2]);
      if (
        key.includes('bangla') ||
        key === 'bn' ||
        key.includes('meaning') ||
        key.includes('বাংলা') ||
        key.includes('অর্থ')
      ) {
        current.banglaMeaning = val;
      } else if (
        key.includes('paraphrase') ||
        key.includes('target') ||
        key.includes('rewrite') ||
        key.includes('academic')
      ) {
        current.targetText = val;
      } else if (key.includes('word') || key.includes('original') || key.includes('term')) {
        current.promptText = val;
        if (kind === 'VOCABULARY' && !current.targetText) current.targetText = val;
      } else if (key.includes('syn') || key.includes('swap') || key.includes('সমার্থক')) {
        current.synonyms = val;
      } else if (key.includes('ant') || key.includes('বিপরীত')) {
        current.antonyms = val;
      } else if (key.includes('exam') || key.includes('sent') || key.includes('note') || key.includes('usage') || key.includes('উদাহরণ')) {
        current.exampleNote = val;
      }
      continue;
    }

    // Continuation plain text if banglaMeaning is still empty
    if (current && !current.banglaMeaning && /[\u0980-\u09FF]/.test(trimmed)) {
      current.banglaMeaning = cleanCell(trimmed.replace(/^[-*•]\s+/, ''));
    }
  }

  flushCurrent();
  return blockEntries;
}
