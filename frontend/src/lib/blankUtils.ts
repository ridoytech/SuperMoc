export function normalizeBlankPlaceholders(
  text: string,
  rangeHint?: [number, number] | null,
  usedSet?: Set<number> | null,
): string {
  let s = String(text || '')
    .replace(/swimming\.ng\./g, 'swimming.')
    .replace(/\b([1-9]|[1-3]\d|40)\s*(?:_{2,}|\.{3,}|…+)/g, '{{$1}}')
    .replace(/\(([1-9]|[1-3]\d|40)\)\s*(?:_{2,}|\.{2,}|…+)/g, '{{$1}}')
    .replace(/(?:_{2,}|\.{3,}|…+)\s*\(([1-9]|[1-3]\d|40)\)/g, '{{$1}}')
    .replace(/(?:_{2,}|\.{3,}|…+)\s*\b([1-9]|[1-3]\d|40)\b/g, '{{$1}}')
    .replace(/\[([1-9]|[1-3]\d|40)\](?:\s*(?:_{2,}|\.{2,}|…+))?/g, '{{$1}}');

  // If {{N}} is at the very start AND there's a ____ / . .. / ... blank later, move {{N}} into the blank
  const lead = s.match(/^\s*\{\{(\d{1,2})\}\}\s*(.+)$/);
  if (lead) {
    const n = lead[1];
    let rest = lead[2];
    if (/_{2,}|\.\s*\.\.|\.\.\./.test(rest)) {
      rest = rest.replace(/(?:\s*[„"'*]?\s*)?(?:_{2,}|\.\s*\.\.|\.\.\.)(?:\s*)/, ` {{${n}}} `);
      s = `${n} ${rest.replace(/\s+/g, ' ').trim()}`;
    }
  }
  // Remove leftover . ____ / „ ____ right after {{N}}
  s = s.replace(/(\{\{\d{1,2}\}\})\s*[.,„"'*]*\s*_{2,}(?:\s*\.\s*_{2,})*/g, '$1');

  if (rangeHint && !/\{\{\d{1,2}\}\}/.test(s)) {
    const [rStart, rEnd] = rangeHint;
    const canUse = (n: number) => n >= rStart && n <= rEnd && (!usedSet || !usedSet.has(n));
    const trimmed = s.trim();

    const solo = trimmed.match(/^([£$€]?\s*)([1-9]|[1-3]\d|40)(?:\s*([£$€%]))?[.)]?$/);
    if (solo && canUse(+solo[2])) {
      const cur = (solo[1] || solo[3] || '').trim();
      return cur ? `${cur} {{${solo[2]}}}` : `{{${solo[2]}}}`;
    }

    const trailCur = trimmed.match(/^(.+?[\s:])([1-9]|[1-3]\d|40)\s*([£$€%])$/);
    if (trailCur && canUse(+trailCur[2])) {
      return `${trailCur[1]}${trailCur[3]} {{${trailCur[2]}}}`;
    }

    const trailNum = trimmed.match(/^(.+?[\s:£$€])([1-9]|[1-3]\d|40)[.)]?$/);
    if (trailNum && canUse(+trailNum[2])) {
      const prefix = trailNum[1];
      if (!/\b(?:Part|Section|Test|Page|Passage|Question|Questions|Room|Bus|Platform|Floor|Gate|Road|Street|Track|Chapter|Unit|Level|Group|No\.?)\s*$/i.test(prefix)) {
        return `${prefix}{{${trailNum[2]}}}`;
      }
    }
  }
  return s;
}

export function shouldMergeSub(sub: string, text: string): boolean {
  const s = String(sub || '').trim();
  const t = String(text || '').trim();
  if (!s || !t) return false;
  if (/[:：]$/.test(s)) return true;
  if (/^(?:\{\{|[£$€]?\s*\d{1,2}\b|\.{2,}|_{2,})/.test(t)) return true;
  if (/\b(?:in|the|a|an|one|at|on|of|to|for|with|by|your|good|usually|process|agency|applicant's|her|his|their|is|are|was|were|have|has|need|takes|costs?|around|about)$/i.test(s)) {
    return true;
  }
  return t.length < 36 && s.length < 60;
}

export function getAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      const d = a.duration;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) ? d : 0);
    };
    a.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    a.src = url;
  });
}

export function pickAudioForTest(files: File[], testNum: number) {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (sorted.length <= 4) return sorted;
  const rxTest = new RegExp(`(?:^|[^a-z0-9])(?:test[\\s._-]*0?${testNum}|t0?${testNum}(?:[\\s._-]*(?:p|part|s|sec)\\d*)?)(?:[^0-9]|$)`, 'i');
  const matched = sorted.filter((f) => rxTest.test(f.name));
  if (matched.length >= 1 && matched.length <= 4) return matched;
  if (sorted.length % 4 === 0 && testNum * 4 <= sorted.length) {
    return sorted.slice((testNum - 1) * 4, testNum * 4);
  }
  return sorted.slice(0, 4);
}

export function countWords(text: string): number {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}
