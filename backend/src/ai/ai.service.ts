import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KeyCooldownPool, readKeyPool } from './llm-keys.util';

export type AiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly keyPool = new KeyCooldownPool();

  constructor(private readonly config: ConfigService) {}

  private getApiKey(overrideKey?: string): string {
    return (overrideKey || this.config.get<string>('OPENROUTER_API_KEY') || '').trim();
  }

  private getModelPool(hasImages: boolean): string[] {
    const raw = hasImages
      ? this.config.get<string>('AI_VISION_MODELS') ||
        'google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free,nvidia/nemotron-3.5-super-vl:free,openrouter/free'
      : this.config.get<string>('AI_TEXT_MODELS') ||
        'baidu/ernie-5.5-flash-preview:free,nvidia/nemotron-3.5-lightning:free,google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free,openrouter/free';
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  parseJsonSafe(raw: string): any {
    let clean = String(raw || '').trim();
    clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const s = clean.search(/[\[{]/);
    const e = Math.max(clean.lastIndexOf(']'), clean.lastIndexOf('}'));
    if (s < 0 || e <= s) {
      throw new Error('AI থেকে সঠিক JSON পাওয়া যায়নি।');
    }
    const slice = clean.slice(s, e + 1);
    try {
      return JSON.parse(slice);
    } catch {
      try {
        return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
      } catch {
        throw new Error('AI-এর উত্তর JSON হিসেবে পড়া যায়নি।');
      }
    }
  }

  private async callOpenRouterOnce(
    content: AiContentPart[],
    json: boolean,
    modelName: string,
    apiKey: string,
    maxTokens = 12000,
    disableReasoning = true,
    timeoutMs = 32000,
  ): Promise<string> {
    const isFree = modelName.endsWith(':free') || modelName === 'openrouter/free';
    const payload: Record<string, any> = {
      model: modelName,
      temperature: 0,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content }],
    };
    if (disableReasoning) payload.reasoning = { enabled: false };
    if (json && !isFree) payload.response_format = { type: 'json_object' };

    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: ctl.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://ielts-mock-studio.local',
          'X-Title': 'IELTS Mock Studio',
        },
        body: JSON.stringify(payload),
      });
    } catch (err: any) {
      if (ctl.signal.aborted) {
        const e: any = new Error(`Model ${modelName} timed out.`);
        e.status = 408;
        throw e;
      }
      throw new Error(`OpenRouter connection failed: ${err?.message || 'network error'}`);
    } finally {
      clearTimeout(timer);
    }

    const d: any = await res.json().catch(() => ({}));
    if (!res.ok || d.error) {
      const msg = d.error?.message || `HTTP ${res.status}`;
      if (res.status === 400 && disableReasoning && /reasoning/i.test(msg)) {
        return this.callOpenRouterOnce(content, json, modelName, apiKey, maxTokens, false);
      }
      if (res.status === 400 && maxTokens > 4096 && /max_tokens|tokens/i.test(msg)) {
        return this.callOpenRouterOnce(content, json, modelName, apiKey, 4096, disableReasoning);
      }
      const err: any = new Error(`OpenRouter (${modelName}) ${res.status}: ${msg}`);
      err.status = res.status;
      throw err;
    }
    const text = d.choices?.[0]?.message?.content || '';
    if (!text.trim()) {
      const err: any = new Error(`Empty response from ${modelName}`);
      err.status = 502;
      throw err;
    }
    return text;
  }

  async callAi(
    content: AiContentPart[],
    json = false,
    overrideKey?: string,
    overrideModel?: string,
    validate?: (parsed: any) => boolean,
  ): Promise<any> {
    const apiKey = this.getApiKey(overrideKey);
    if (!apiKey) {
      throw new Error('OPENROUTER_API_KEY সেট করা নেই।');
    }

    const hasImages = content.some((c) => c.type === 'image_url');
    const pool = this.getModelPool(hasImages);
    const tryList = overrideModel
      ? [overrideModel, ...pool.filter((m) => m !== overrideModel)]
      : pool;

    let lastErr: any = null;
    for (let i = 0; i < tryList.length; i++) {
      const model = tryList[i];
      try {
        const raw = await this.callOpenRouterOnce(content, json, model, apiKey, 12000, json);
        const parsed = json ? this.parseJsonSafe(raw) : raw;
        if (validate && !validate(parsed)) {
          throw new Error(`Model ${model} returned incomplete or template placeholder JSON.`);
        }
        return parsed;
      } catch (err: any) {
        lastErr = err;
        this.logger.warn(`AI model ${model} failed: ${err?.message}`);
        if (err?.status === 401) {
          throw new Error('OpenRouter API key invalid (401).');
        }
        if (i < tryList.length - 1) {
          await new Promise((r) => setTimeout(r, 300));
        }
      }
    }
    throw lastErr || new Error('AI request failed across all models.');
  }

  parseMarkdownBook(
    rawText: string,
    targetTest: number,
    module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING',
  ) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    let curTest = 0;
    let curSec: 'exam' | 'scripts' | 'keys' | 'other' = 'exam';
    const buckets: Record<'exam' | 'scripts' | 'keys', Record<number, string[]>> = {
      exam: {},
      scripts: {},
      keys: {},
    };

    const pushLine = (sec: 'exam' | 'scripts' | 'keys', tNum: number, ln: string) => {
      const k = tNum || 0;
      buckets[sec][k] = buckets[sec][k] || [];
      buckets[sec][k].push(ln);
    };

    for (const ln of lines) {
      const trimmed = ln.trim();
      const plain = trimmed.replace(/^[#*_`>\-\s]+/, '').replace(/[*_`]+$/g, '').trim();
      const isHeading =
        /^#{1,4}\s+/.test(trimmed) ||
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
      if (curSec !== 'other') pushLine(curSec, curTest, ln);
    }

    let examText = (buckets.exam[targetTest] || []).join('\n');
    if (!examText.trim()) {
      examText = (buckets.exam[0] || Object.values(buckets.exam).flat()).join('\n') || rawText;
    }

    if (module === 'LISTENING') {
      const mRead = examText.search(/^[#*_`>\s]*(?:READING(?:\s+PASSAGE\s*1)?\s*$|READING\s+PASSAGE\s*1\b|SECTION\s*1\s+Questions?\s+1\b)/m);
      if (mRead > 15) examText = examText.slice(0, mRead);
    } else if (module === 'READING') {
      const mRead = examText.search(/^[#*_`>\s]*(?:READING\s*$|#{1,6}\s*READING\b|READING\s+PASSAGE\s*1\b|SECTION\s*1\s+Questions?\s+1\b)/im);
      if (mRead >= 0) {
        let sliced = examText.slice(mRead);
        const mWrite = sliced.search(/^[#*_`>\s]*(?:WRITING\s*$|WRITING\s+TASK\s*1\b|SPEAKING\s*$)/m);
        if (mWrite > 15) sliced = sliced.slice(0, mWrite);
        examText = sliced;
      }
    } else if (module === 'WRITING') {
      const mWrite = examText.search(/^[#*_`>\s]*(?:WRITING\s*$|WRITING\s+TASK\s*1\b)/m);
      if (mWrite >= 0) {
        let sliced = examText.slice(mWrite);
        const mSpeak = sliced.search(/^[#*_`>\s]*SPEAKING\s*$/m);
        if (mSpeak > 15) sliced = sliced.slice(0, mSpeak);
        examText = sliced;
      }
    } else {
      const mSpeak = examText.search(/^[#*_`>\s]*SPEAKING\s*$/m);
      if (mSpeak >= 0) examText = examText.slice(mSpeak);
    }

    const keyText = (buckets.keys[targetTest] || buckets.keys[0] || Object.values(buckets.keys).flat()).join('\n');
    const scriptText = (buckets.scripts[targetTest] || buckets.scripts[0] || Object.values(buckets.scripts).flat()).join('\n');
    return {
      questionsText: examText.slice(0, 60000),
      keyText: keyText.slice(0, 20000),
      scriptText: scriptText.slice(0, 35000),
    };
  }

  private splitMdParts(text: string, module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING') {
    const lines = String(text || '').split('\n');
    const buckets: Record<number, string[]> = {};
    let cur = 0;
    const rx =
      module === 'LISTENING'
        ? /^[#*_`>\s]*(?:PART|SECTION)\s*([1-4])\b/i
        : module === 'READING'
          ? /^[#*_`>\s]*(?:(?:READING\s+)?PASSAGE|SECTION)\s*([1-3])\b/i
          : module === 'SPEAKING'
            ? /^[#*_`>\s]*(?:SPEAKING\s+)?PART\s*([1-3])\b/i
            : /^[#*_`>\s]*(?:WRITING\s+)?TASK\s*([1-2])\b/i;

    for (const ln of lines) {
      const m = ln.trim().match(rx);
      if (m) cur = +m[1];
      if (cur > 0) {
        buckets[cur] = buckets[cur] || [];
        buckets[cur].push(ln);
      }
    }
    const maxN = module === 'LISTENING' ? 4 : module === 'READING' ? 3 : 2;
    if (Object.keys(buckets).length < 2) return null;
    const out: Record<number, string> = {};
    for (let i = 1; i <= maxN; i++) out[i] = (buckets[i] || []).join('\n');
    return out;
  }

  private mdPassageToParagraphs(chunk: string) {
    const lines = String(chunk || '').replace(/\r\n/g, '\n').split('\n');
    const out: Array<{ label: string; text: string; isHeading?: boolean }> = [];
    let inQuestions = false;

    for (const line of lines) {
      const raw = line.trim();
      const isMdHeading = /^#{1,6}\s+/.test(raw);
      const t = raw.replace(/^#{1,6}\s+/, '').trim();
      if (!t || /^(?:READING|Reading|Test\s+\d+|\d{1,3}|[→\-]?\s*p\.\s*\d+|IELTSXpress.*)$/i.test(t) || /^<!--.*-->$/.test(t)) {
        continue;
      }

      if (
        /^(?:SECTION|PASSAGE|READING PASSAGE)\s+\d+/i.test(t) ||
        /^Read the text(?:s)? (?:on pages? .* )?(?:below )?and answer Questions/i.test(t)
      ) {
        inQuestions = false;
        const remainder = t
          .replace(/^(?:SECTION|PASSAGE|READING PASSAGE)\s+\d+(?:\s+Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2})?\s*/i, '')
          .replace(/^Read the text(?:s)? (?:on pages? [\d\s&and,]+ )?(?:below )?and answer Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2}(?:\s+on page \d+)?\.?\s*/i, '')
          .trim();
        if (remainder) out.push({ label: '', text: remainder, isHeading: true });
        continue;
      }

      if (/^Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2}\b/i.test(t)) {
        inQuestions = true;
        continue;
      }

      const startsPassageHeading =
        isMdHeading &&
        !/^(?:Questions?\b|Complete\b|Choose\b|Write\b|Do the\b|Match\b|List of\b|How to\b)/i.test(t);
      const startsLetteredPara = /^[A-H]\s+[A-Z"“].{60,}$/.test(t);

      if (inQuestions && (startsPassageHeading || startsLetteredPara)) {
        inQuestions = false;
      }

      if (inQuestions) continue;

      if (isMdHeading || (t.length <= 72 && !/[.?!,:;]$/.test(t) && !/^[-•*]/.test(t))) {
        out.push({ label: '', text: t, isHeading: true });
        continue;
      }
      const lm = t.replace(/^[-•*]\s+/, '').match(/^([A-H])\s+(.{20,})$/);
      if (lm) {
        out.push({ label: lm[1], text: lm[2] });
      } else {
        out.push({ label: '', text: t.replace(/^[-•*]\s+/, '• ') });
      }
    }
    return out;
  }

  private extractReadingQuestionsOnly(chunk: string): string {
    const lines = String(chunk || '').replace(/\r\n/g, '\n').split('\n');
    const kept: string[] = [];
    let inQuestions = false;

    for (const line of lines) {
      const raw = line.trim();
      const isMdHeading = /^#{1,6}\s+/.test(raw);
      const t = raw.replace(/^#{1,6}\s+/, '').trim();
      if (!t || /^(?:READING|Reading|Test\s+\d+|\d{1,3}|[→\-]?\s*p\.\s*\d+|IELTSXpress.*)$/i.test(t) || /^<!--.*-->$/.test(t)) {
        continue;
      }

      if (/^Questions?\s+\d{1,2}\s*[-–]\s*\d{1,2}\b/i.test(t)) {
        inQuestions = true;
        kept.push(line);
        continue;
      }

      const startsNewReadingText =
        /^(?:SECTION|PASSAGE|READING PASSAGE)\s+\d+/i.test(t) ||
        /^Read the text(?:s)? (?:on pages? .* )?(?:below )?and answer Questions/i.test(t) ||
        (isMdHeading && !/^(?:Questions?\b|Complete\b|Choose\b|Write\b|Do the\b|Match\b|List of\b|How to\b)/i.test(t)) ||
        /^[A-H]\s+[A-Z"“].{60,}$/.test(t);

      if (inQuestions && startsNewReadingText) {
        inQuestions = false;
        continue;
      }
      if (inQuestions) kept.push(line);
    }
    return kept.join('\n').trim() || chunk;
  }

  private isValidExtractedPart(part: any, expectedMinQ: number, expectedMaxQ: number): boolean {
    if (!part || !Array.isArray(part.groups) || part.groups.length === 0) return false;
    const rawStr = JSON.stringify(part);
    if (/Becky|Name of agent/i.test(rawStr)) return false;

    const nums = new Set<number>();
    for (const m of rawStr.matchAll(/\{\{(\d{1,2})\}\}/g)) nums.add(+m[1]);
    for (const g of part.groups) {
      if (Array.isArray(g.nums)) g.nums.forEach((n: any) => +n && nums.add(+n));
      if (Array.isArray(g.questions)) g.questions.forEach((q: any) => +q?.n && nums.add(+q.n));
    }
    const inRange = [...nums].filter((n) => n >= expectedMinQ && n <= expectedMaxQ);
    return inRange.length >= Math.max(2, Math.floor((expectedMaxQ - expectedMinQ + 1) * 0.85));
  }

  async extractFromMarkdown(
    sections: { questionsText: string; keyText: string; scriptText: string },
    module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING',
    testNumber: number,
  ): Promise<{ parts: any[]; answerKey: any | null }> {
    let parts: any[] = [];

    if (module === 'SPEAKING') {
      const prompt =
        `Extract IELTS Speaking Parts 1, 2, and 3 for Test ${testNumber} into ONLY valid JSON:\n` +
        `{"parts":[\n` +
        `  {"part":1,"title":"Part 1: Introduction & Interview","recommendedMin":5,"instruction":"Answer everyday questions naturally with examples.","topics":[{"heading":"Topic title","questions":["Question 1","Question 2"]}]}," ,\n` +
        `  {"part":2,"title":"Part 2: Individual Long Turn","prepSec":60,"speakSec":120,"instruction":"Prepare for 1 minute and speak for 1 to 2 minutes.","cueCard":{"topic":"Describe ...","bullets":["point 1","point 2","point 3","point 4"]}},\n` +
        `  {"part":3,"title":"Part 3: Two-way Discussion","recommendedMin":5,"instruction":"Discuss deeper questions with reasons and comparisons.","questions":["Question 1","Question 2","Question 3"]}\n` +
        `]}\n\nSOURCE:\n${sections.questionsText}`;
      const res = await this.callAi([{ type: 'text', text: prompt }], true);
      parts = Array.isArray(res) ? res : res.parts || [];
      return { parts, answerKey: null };
    }

    if (module === 'WRITING') {
      const prompt =
        `Extract IELTS Writing Task 1 and Task 2 for Test ${testNumber} into ONLY valid JSON:\n` +
        `{"parts":[{"part":1,"title":"Writing Task 1","minWords":150,"recommendedMin":20,"instruction":"...","prompt":"Full Task 1 prompt text","visualDescription":"Any chart/diagram data description if present"},{"part":2,"title":"Writing Task 2","minWords":250,"recommendedMin":40,"instruction":"...","prompt":"Full Task 2 essay prompt"}]}\n\n` +
        `SOURCE:\n${sections.questionsText}`;
      const res = await this.callAi([{ type: 'text', text: prompt }], true);
      parts = Array.isArray(res) ? res : res.parts || [];
      return { parts, answerKey: null };
    }

    const parted = this.splitMdParts(sections.questionsText, module);
    const makeSchema = (rangeDesc: string, isReading: boolean) =>
      `Return ONLY valid JSON: {"parts":[...]}.\n` +
      `Each object in "parts": {"part":<number>,"title":"Part <number>: Questions <start>-<end>"${isReading ? ',"passage_title":"<real title from source>"' : ''},"has_visual":false,"groups":[{"range":"<start>-<end>","instruction":"<real instruction>","type":"${module === 'LISTENING' ? 'notes|table|mcq|multi|matching' : 'tfng|ynng|notes|table|mcq|multi|matching'}","heading":"<group subheading if any>","heading_list":[],"items":[{"text":"<real sentence with {{n}} blank>"}],"headers":[],"rows":[],"questions":[{"n":<number>,"q":"<real question text>","options":["A ...","B ..."]}],"choices":["A","B","C"],"nums":[<n1>,<n2>],"q":"<multi-select stem>","options":[]}]}.\n` +
      `CRITICAL RULES:\n` +
      `1. Extract ONLY real questions from ${rangeDesc}. NEVER invent or copy placeholder text.\n` +
      `2. Every numbered blank MUST use {{n}} inline inside the full sentence (e.g. "... {{15}} ...").\n` +
      `3. Use "tfng" for TRUE/FALSE/NOT GIVEN, "ynng" for YES/NO/NOT GIVEN, "matching" for List of Headings / Opinions / Places (put options in heading_list, choices e.g. ["A","B"...] or ["i","ii"...], rows in questions: [{n, q}] or items: [{text: "... {{n}}"}]), "mcq" for multiple choice (ALWAYS include ALL options A, B, C, D in questions: [{n, q, options}]), "notes" for sentence/summary/note completion.\n` +
      `4. NEVER omit any question number.`;

    if (module === 'READING' && parted) {
      const fallbackRanges = [
        [1, 13],
        [14, 26],
        [27, 40],
      ];
      for (let i = 0; i < 3; i++) {
        const chunk = parted[i + 1];
        if (!chunk?.trim()) continue;
        const rm = chunk.match(/(?:SECTION|PASSAGE)\s*\d+\s+Questions?\s+(\d{1,2})\s*[-–]\s*(\d{1,2})/i);
        const [a, b] = rm ? [+rm[1], +rm[2]] : fallbackRanges[i];
        const qOnly = this.extractReadingQuestionsOnly(chunk);
        const prompt =
          `${makeSchema(`Passage ${i + 1} (Questions ${a}-${b})`, true)}\n\n` +
          `REAL SOURCE QUESTIONS TO PARSE (${a}-${b}):\n${qOnly}`;

        const parsed = await this.callAi(
          [{ type: 'text', text: prompt }],
          true,
          undefined,
          undefined,
          (p) => {
            const cand = (Array.isArray(p) ? p[0] : p?.parts?.[0] || p) || {};
            return this.isValidExtractedPart(cand, a, b);
          },
        );
        const got = (Array.isArray(parsed) ? parsed[0] : parsed.parts?.[0] || parsed) || {};
        got.part = i + 1;
        got.title = `Part ${i + 1}: Questions ${a}-${b}`;
        got.passage_paragraphs = this.mdPassageToParagraphs(chunk);
        parts[i] = got;
      }
    } else if (module === 'LISTENING' && parted && sections.questionsText.length > 2200) {
      for (const nums of [
        [1, 2],
        [3, 4],
      ]) {
        const active = nums.filter((n) => parted[n]?.trim());
        if (!active.length) continue;
        const combined = active.map((n) => parted[n]).join('\n\n');
        const prompt = `${makeSchema(`Parts ${active.join(' and ')}`, false)}\n\nLISTENING PARTS:\n${combined}`;
        const parsed = await this.callAi([{ type: 'text', text: prompt }], true);
        const gotParts = Array.isArray(parsed) ? parsed : parsed.parts || [];
        active.forEach((pNum, idx) => {
          const match = gotParts.find((x: any) => +x.part === pNum) || gotParts[idx];
          if (match) parts[pNum - 1] = match;
        });
      }
    } else {
      const maxP = module === 'LISTENING' ? 4 : 3;
      const prompt = `${makeSchema(`ALL ${maxP} parts (Questions 1-40)`, module === 'READING')}\n\nSOURCE:\n${sections.questionsText}`;
      const parsed = await this.callAi([{ type: 'text', text: prompt }], true);
      const gotParts = Array.isArray(parsed) ? parsed : parsed.parts || [];
      for (let i = 0; i < maxP; i++) {
        const match = gotParts.find((x: any) => +x.part === i + 1) || gotParts[i];
        if (match) {
          if (module === 'READING' && parted?.[i + 1]) {
            match.passage_paragraphs = this.mdPassageToParagraphs(parted[i + 1]);
          }
          parts[i] = match;
        }
      }
    }

    let answerKey: any = null;
    if (sections.keyText.trim()) {
      try {
        answerKey = await this.extractAnswerKeyFromText(sections.keyText, module, testNumber);
      } catch (e) {
        this.logger.warn(`Optional MD key parse skipped: ${(e as Error).message}`);
      }
    }

    return { parts: parts.filter(Boolean), answerKey };
  }

  async extractFromPdfPages(params: {
    module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING';
    testNumber: number;
    partInputs: Array<{ part: number; text?: string; images?: string[] }>;
    keyText?: string;
    keyImages?: string[];
  }): Promise<{ parts: any[]; answerKey: any | null }> {
    const { module, testNumber, partInputs, keyText, keyImages } = params;
    const parts: any[] = [];

    if (module === 'SPEAKING') {
      const content: AiContentPart[] = [
        {
          type: 'text',
          text:
            `Extract IELTS Speaking Parts 1, 2, and 3 for Test ${testNumber} into ONLY JSON:\n` +
            `{"parts":[{"part":1,"title":"Part 1: Introduction & Interview","recommendedMin":5,"instruction":"...","topics":[{"heading":"...","questions":["..."]}]},{"part":2,"title":"Part 2: Individual Long Turn","prepSec":60,"speakSec":120,"instruction":"...","cueCard":{"topic":"Describe ...","bullets":["..."]}},{"part":3,"title":"Part 3: Two-way Discussion","recommendedMin":5,"instruction":"...","questions":["..."]}]}\n` +
            partInputs.map((p) => (p.text ? `--- PART ${p.part} TEXT ---\n${p.text}` : '')).join('\n\n'),
        },
      ];
      partInputs.forEach((p) =>
        (p.images || []).forEach((url) => content.push({ type: 'image_url', image_url: { url } })),
      );
      const parsed = await this.callAi(content, true);
      const got = Array.isArray(parsed) ? parsed : parsed.parts || [];
      return { parts: got, answerKey: null };
    }

    if (module === 'WRITING') {
      const content: AiContentPart[] = [
        {
          type: 'text',
          text:
            `Extract IELTS Writing Task 1 and Task 2 for Test ${testNumber} into ONLY JSON:\n` +
            `{"parts":[{"part":1,"title":"Writing Task 1","minWords":150,"recommendedMin":20,"instruction":"...","prompt":"...","has_visual":true},{"part":2,"title":"Writing Task 2","minWords":250,"recommendedMin":40,"instruction":"...","prompt":"...","has_visual":false}]}\n` +
            partInputs.map((p) => (p.text ? `--- PART ${p.part} TEXT ---\n${p.text}` : '')).join('\n\n'),
        },
      ];
      partInputs.forEach((p) =>
        (p.images || []).forEach((url) => content.push({ type: 'image_url', image_url: { url } })),
      );
      const parsed = await this.callAi(content, true);
      const got = Array.isArray(parsed) ? parsed : parsed.parts || [];
      return { parts: got, answerKey: null };
    }

    if (module === 'LISTENING') {
      const batches = [
        partInputs.filter((p) => p.part <= 2),
        partInputs.filter((p) => p.part >= 3),
      ].filter((b) => b.length > 0);

      for (const batch of batches) {
        const textHint = batch.map((p) => (p.text ? `--- PART ${p.part} TEXT ---\n${p.text}` : '')).join('\n\n');
        const content: AiContentPart[] = [
          {
            type: 'text',
            text:
              `Extract IELTS Listening questions for Test ${testNumber} Parts [${batch.map((b) => b.part).join(', ')}] into ONLY valid JSON: {"parts":[...]}.\n` +
              `Schema per part: {"part":1,"title":"Part 1: Questions 1-10","has_visual":false,"groups":[{"range":"1-10","instruction":"...","type":"notes|table|mcq|multi|matching","heading":"...","items":[{"text":"Name of agent: Becky {{1}}"}],"headers":[],"rows":[],"questions":[{"n":1,"q":"...","options":["A. ..."]}],"choices":["A","B","C"],"nums":[21,22],"q":"...","options":[]}]}.\n` +
              `Rules: Use {{n}} strictly for every blank inside the line. Never split a field label into "sub" and a bare number into "text". Set "has_visual":true if there is a map/diagram.\n${textHint}`,
          },
        ];
        batch.forEach((p) =>
          (p.images || []).forEach((url) => content.push({ type: 'image_url', image_url: { url } })),
        );
        const parsed = await this.callAi(content, true);
        const got = Array.isArray(parsed) ? parsed : parsed.parts || [];
        parts.push(...got);
      }
    } else {
      for (const p of partInputs) {
        const content: AiContentPart[] = [
          {
            type: 'text',
            text:
              `Extract IELTS Reading Passage ${p.part} questions (and clean passage paragraphs if scanned) for Test ${testNumber} into ONLY JSON:\n` +
              `{"part":${p.part},"title":"Passage ${p.part}","passage_title":"...","passage_paragraphs":[{"label":"A","text":"..."}],"has_visual":false,"groups":[...]}.\n` +
              `Use "tfng", "ynng", "notes" (with {{n}}), "table", "mcq", "multi", "matching".\n${p.text || ''}`,
          },
        ];
        (p.images || []).forEach((url) => content.push({ type: 'image_url', image_url: { url } }));
        const parsed = await this.callAi(content, true);
        const got = Array.isArray(parsed) ? parsed[0] : parsed.parts?.[0] || parsed;
        if (got) parts.push(got);
      }
    }

    let answerKey: any = null;
    if (keyText?.trim() || keyImages?.length) {
      try {
        const keyContent: AiContentPart[] = [
          {
            type: 'text',
            text:
              `Read ONLY the ${module} answer key for TEST ${testNumber}. Reply with JSON only: {"answers":{"1":"..."},"either":[[21,22]]}.\n` +
              `Keep "/" for alternatives and "()" for optional words.\n${keyText || ''}`,
          },
        ];
        (keyImages || []).forEach((url) => keyContent.push({ type: 'image_url', image_url: { url } }));
        answerKey = await this.callAi(keyContent, true);
      } catch (e) {
        this.logger.warn(`PDF key parse skipped: ${(e as Error).message}`);
      }
    }

    return { parts, answerKey };
  }

  async extractAnswerKeyFromText(keyText: string, module: string, testNumber: number) {
    const prompt =
      `Read ONLY the ${module} answer key for TEST ${testNumber} from this text.\n` +
      `Reply with JSON only: {"answers":{"1":"..."},"either":[[21,22]]}.\n` +
      `Keep "/" for alternatives and "()" for optional words.\n\n${keyText.slice(0, 25000)}`;
    return this.callAi([{ type: 'text', text: prompt }], true);
  }

  async explainMistakes(params: {
    module: string;
    testNumber: number;
    wrong: Array<{ n: number; mine: string; k: string }>;
    sourceText: string;
    audioscriptText?: string;
  }) {
    const prompt =
      `An IELTS candidate missed these ${params.module} questions in Test ${params.testNumber}: ${JSON.stringify(params.wrong)}.\n` +
      `Using the provided test/audioscript context, return ONLY JSON:\n` +
      `{"explanations":{"7":{"evidence":"Short English quote from passage/audioscript","reason":"Clear concise explanation in English","tip":"1 short actionable tip"}},"summary_tips":["Tip 1","Tip 2","Tip 3"]}\n\n` +
      `TEST CONTEXT:\n${(params.sourceText || '').slice(0, 22000)}\n\n` +
      (params.audioscriptText ? `AUDIOSCRIPT:\n${params.audioscriptText.slice(0, 22000)}` : '');

    return this.callAi([{ type: 'text', text: prompt }], true);
  }

  async evaluateWriting(params: {
    task1Prompt: string;
    task1Essay: string;
    task2Prompt: string;
    task2Essay: string;
  }) {
    const prompt =
      `You are an official IELTS Writing examiner.\n` +
      `Evaluate BOTH Task 1 and Task 2 carefully using official IELTS criteria.\n` +
      `Return ONLY valid JSON:\n` +
      `{\n` +
      `  "overallBand": 6.5,\n` +
      `  "task1": {\n` +
      `    "band": 6.0,\n` +
      `    "criteria": {"TA": 6.0, "CC": 6.0, "LR": 6.0, "GRA": 6.0},\n` +
      `    "feedbackEn": "Detailed constructive examiner feedback in clear English",\n` +
      `    "mistakes": ["Sentence mistake -> corrected version"],\n` +
      `    "sampleUpgrade": "1 short high-band sample paragraph"\n` +
      `  },\n` +
      `  "task2": {\n` +
      `    "band": 6.5,\n` +
      `    "criteria": {"TR": 6.5, "CC": 6.5, "LR": 6.5, "GRA": 6.5},\n` +
      `    "feedbackEn": "Detailed constructive examiner feedback in clear English",\n` +
      `    "mistakes": ["Sentence mistake -> corrected version"],\n` +
      `    "sampleUpgrade": "1 short high-band sample paragraph"\n` +
      `  },\n` +
      `  "summary_tips": ["Tip 1", "Tip 2", "Tip 3"]\n` +
      `}\n\n` +
      `TASK 1 PROMPT:\n${params.task1Prompt || '(No prompt)'}\n\n` +
      `STUDENT TASK 1 ESSAY:\n${params.task1Essay || '(Not answered)'}\n\n` +
      `TASK 2 PROMPT:\n${params.task2Prompt || '(No prompt)'}\n\n` +
      `STUDENT TASK 2 ESSAY:\n${params.task2Essay || '(Not answered)'}`;

    return this.callAi([{ type: 'text', text: prompt }], true);
  }

  async evaluateSpeaking(params: {
    partsSummary: string;
    part1Response: string;
    part2Response: string;
    part3Response: string;
  }) {
    const prompt =
      `You are an IELTS Speaking examiner. Evaluate the candidate's transcribed spoken responses / prepared notes for Parts 1, 2, and 3.\n` +
      `Return ONLY valid JSON:\n` +
      `{\n` +
      `  "overallBand": 6.5,\n` +
      `  "criteria": {"FC": 6.5, "LR": 6.5, "GRA": 6.0, "COH": 6.5},\n` +
      `  "feedbackEn": "Clear, encouraging IELTS examiner assessment covering fluency, vocabulary, grammar accuracy, and idea development.",\n` +
      `  "partFeedback": {"part1": "...", "part2": "...", "part3": "..."},\n` +
      `  "upgrades": ["Original phrasing -> natural Band 7.5+ alternative"],\n` +
      `  "summary_tips": ["Actionable tip 1", "Actionable tip 2", "Actionable tip 3"]\n` +
      `}\n\n` +
      `PROMPTS:\n${params.partsSummary}\n\n` +
      `PART 1 RESPONSE:\n${params.part1Response || '(No transcript/notes submitted)'}\n\n` +
      `PART 2 CUE CARD RESPONSE:\n${params.part2Response || '(No transcript/notes submitted)'}\n\n` +
      `PART 3 DISCUSSION RESPONSE:\n${params.part3Response || '(No transcript/notes submitted)'}`;

    return this.callAi([{ type: 'text', text: prompt }], true);
  }

  async verifyPracticeSentence(params: {
    kind: 'VOCABULARY' | 'PARAPHRASE';
    promptText: string;
    targetText: string;
    banglaMeaning?: string | null;
    synonyms?: string | null;
    sentence: string;
  }): Promise<{ valid: boolean; issue: string; corrected: string }> {
    const prompt =
      `You are a fair, accurate IELTS English grammar & vocabulary teacher.\n` +
      `Evaluate the student's practice sentence carefully.\n` +
      `Practice mode: ${params.kind}\n` +
      (params.kind === 'VOCABULARY'
        ? `Target word: "${params.targetText}"\nAllowed synonyms: ${params.synonyms || '(none)'}\nBangla meaning: ${params.banglaMeaning || '(n/a)'}\n`
        : `Original idea: "${params.promptText}"\nTarget paraphrase: "${params.targetText}"\nBangla meaning: ${params.banglaMeaning || '(n/a)'}\n`) +
      `Student's sentence: "${params.sentence}"\n\n` +
      `Reject ("valid": false) ONLY if there is a REAL error:\n` +
      `1. Spelling mistakes or typos (e.g. "ma" instead of "is", "teh", "improtant").\n` +
      `2. Clear grammar mistakes: missing verb/subject, fragment, wrong tense, wrong subject-verb agreement, wrong article/preposition, or wrong part of speech.\n` +
      `3. Meaningless or clearly broken English.\n` +
      `4. ${params.kind === 'VOCABULARY' ? 'The word (or allowed synonym) is used with the wrong meaning or wrong part of speech.' : 'The sentence is not a valid English sentence.'}\n\n` +
      `Accept ("valid": true) when the sentence is grammatically correct, spelled right, and uses the word accurately — even if it is simple.\n` +
      `CRITICAL: If you mark "valid": false, your "corrected" sentence MUST actually fix the mistake and be DIFFERENT from the student's sentence.\n` +
      `Return ONLY valid JSON:\n` +
      `{"valid": true|false, "issue": "If false: brief clear explanation of the exact mistake in Bangla + simple English (1-2 lines). If true: empty string.", "corrected": "If false: one natural grammatically correct version preserving the student's meaning. If true: empty string."}`;

    const raw = await this.callGroqOrFallback(
      [
        { role: 'system', content: 'You are an accurate IELTS grammar checker. Return ONLY valid JSON.' },
        { role: 'user', content: prompt },
      ],
      true,
      1000,
      0.1,
    );
    const parsed = this.parseJsonSafe(raw);
    if (typeof parsed?.valid === 'boolean') {
      const issue = String(parsed.issue || '').trim();
      const corrected = String(parsed.corrected || '').trim();
      const norm = (s: string) =>
        s
          .toLowerCase()
          .replace(/[^\w\s]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      // Safeguard: if AI returned the exact same sentence as "corrected", it is actually valid!
      if (!parsed.valid && corrected && norm(corrected) === norm(params.sentence)) {
        return { valid: true, issue: '', corrected: '' };
      }
      return {
        valid: parsed.valid,
        issue: parsed.valid ? '' : issue,
        corrected: parsed.valid ? '' : corrected,
      };
    }
    throw new Error('Sentence check failed to return valid JSON');
  }

  async suggestPracticeSentences(params: {
    kind: 'VOCABULARY' | 'PARAPHRASE';
    promptText: string;
    targetText: string;
    banglaMeaning?: string | null;
    synonyms?: string | null;
    exampleNote?: string | null;
  }): Promise<{ suggestions: Array<{ en: string; bn: string }> }> {
    const prompt =
      `Give 3 VERY SHORT, natural, clear example sentences for a student practicing "${params.targetText}".\n` +
      `Mode: ${params.kind}\n` +
      `Meaning (Bangla): ${params.banglaMeaning || '(n/a)'}\n` +
      (params.exampleNote ? `Part of speech / Note: ${params.exampleNote}\n` : '') +
      (params.synonyms ? `Synonyms: ${params.synonyms}\n` : '') +
      `Rules:\n` +
      `- Every sentence MUST literally include the exact word/phrase "${params.targetText}" (natural form).\n` +
      `- STRICTLY 5–8 words per sentence (fits on ONE single line), simple, memorable, and natural.\n` +
      `- Include a very short Bangla translation (4–7 words, ONE single line) for each.\n` +
      `Return ONLY valid JSON: {"suggestions":[{"en":"...","bn":"..."},{"en":"...","bn":"..."},{"en":"...","bn":"..."}]}`;

    try {
      const raw = await this.callGroqOrFallback(
        [
          { role: 'system', content: 'You are a helpful IELTS vocabulary tutor. Return ONLY valid JSON.' },
          { role: 'user', content: prompt },
        ],
        true,
        700,
        0.55,
      );
      const parsed = this.parseJsonSafe(raw);
      if (Array.isArray(parsed?.suggestions) && parsed.suggestions.length > 0) {
        return {
          suggestions: parsed.suggestions
            .slice(0, 3)
            .map((s: any) => ({
              en: String(s?.en || '').trim(),
              bn: String(s?.bn || '').trim(),
            }))
            .filter((s: { en: string; bn: string }) => s.en.length > 0),
        };
      }
    } catch {}

    return {
      suggestions: [
        {
          en: `Good teachers ${params.targetText.toLowerCase()} students every day.`,
          bn: 'ভালো শিক্ষকরা প্রতিদিন শিক্ষার্থীদের সহায়তা করেন।',
        },
        {
          en: `Modern technology can ${params.targetText.toLowerCase()} daily life.`,
          bn: 'আধুনিক প্রযুক্তি দৈনন্দিন জীবন উন্নত করতে পারে।',
        },
      ],
    };
  }

  private async callGroqWhisper(
    buf: Buffer,
    groqKey: string,
    model: 'whisper-large-v3-turbo' | 'whisper-large-v3',
  ): Promise<Array<{ start: number; end: number; text: string }>> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buf)], { type: 'audio/mpeg' }), 'audio.mp3');
    form.append('model', model);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'segment');

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: form,
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      const err: any = new Error(`Groq Whisper (${model}) HTTP ${res.status}: ${errTxt.slice(0, 180)}`);
      err.status = res.status;
      throw err;
    }
    const data: any = await res.json();
    const segs = Array.isArray(data?.segments) ? data.segments : [];
    return segs
      .map((s: any) => ({
        start: Number(s?.start || 0),
        end: Number(s?.end || 0),
        text: String(s?.text || '').trim(),
      }))
      .filter((s: { text: string }) => s.text.length > 0);
  }

  private async transcribeCloudinarySplit(
    audioUrl: string,
    groqKey: string,
    totalDurationSec: number,
  ): Promise<Array<{ start: number; end: number; text: string }>> {
    const total = Math.max(920, Math.ceil(totalDurationSec) + 15);
    const step = Math.ceil(total / 4);
    const windows: Array<{ start: number; end: number; primary: 'whisper-large-v3-turbo' | 'whisper-large-v3' }> = [
      { start: 0, end: step, primary: 'whisper-large-v3-turbo' },
      { start: step, end: step * 2, primary: 'whisper-large-v3-turbo' },
      { start: step * 2, end: step * 3, primary: 'whisper-large-v3' },
      { start: step * 3, end: total, primary: 'whisper-large-v3' },
    ];

    const results = await Promise.allSettled(
      windows.map(async (w) => {
        const url = audioUrl.replace('/video/upload/', `/video/upload/so_${w.start},eo_${w.end},br_48k/`);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Slice ${w.start}-${w.end} HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const alt = w.primary === 'whisper-large-v3-turbo' ? 'whisper-large-v3' : 'whisper-large-v3-turbo';
        const segs = await this.callGroqWhisper(buf, groqKey, w.primary).catch(() =>
          this.callGroqWhisper(buf, groqKey, alt),
        );
        return segs.map((s) => ({
          start: s.start + w.start,
          end: s.end + w.start,
          text: s.text,
        }));
      }),
    );

    const all: Array<{ start: number; end: number; text: string }> = [];
    for (const r of results) {
      if (r.status === 'fulfilled') all.push(...r.value);
    }
    return all.sort((a, b) => a.start - b.start);
  }

  async transcribeAudioWithTimestamps(
    audioUrl: string,
    durationSec?: number | null,
  ): Promise<Array<{ start: number; end: number; text: string }>> {
    const groqKey = this.getGroqKey();
    if (!groqKey) {
      throw new Error('GROQ_API_KEY is required for audio transcription.');
    }

    const isCloudinary = audioUrl.includes('/video/upload/');
    if (isCloudinary && durationSec && durationSec > 900) {
      return this.transcribeCloudinarySplit(audioUrl, groqKey, durationSec);
    }

    let fetchUrl = audioUrl;
    let audioRes = await fetch(fetchUrl);
    if (!audioRes.ok) {
      throw new Error(`Failed to fetch audio (${audioRes.status})`);
    }
    let buf = Buffer.from(await audioRes.arrayBuffer());
    if (buf.length > 22 * 1024 * 1024 && isCloudinary) {
      fetchUrl = audioUrl.replace('/video/upload/', '/video/upload/br_48k/');
      const compRes = await fetch(fetchUrl);
      if (compRes.ok) {
        buf = Buffer.from(await compRes.arrayBuffer());
      }
    }

    try {
      return await this.callGroqWhisper(buf, groqKey, 'whisper-large-v3-turbo');
    } catch (err: any) {
      if (isCloudinary && (err?.status === 429 || err?.status === 413 || /seconds|rate_limit|too large/i.test(String(err?.message)))) {
        const estDuration = durationSec && durationSec > 900 ? durationSec : 1860;
        return this.transcribeCloudinarySplit(audioUrl, groqKey, estDuration);
      }
      return this.callGroqWhisper(buf, groqKey, 'whisper-large-v3');
    }
  }

  private splitSingleTrackByPart(
    segs: Array<{ start: number; end: number; text: string }>,
  ): Record<number, Array<{ start: number; end: number; text: string }>> {
    if (!segs.length) return {};
    const maxEnd = segs[segs.length - 1]?.end || 1800;
    if (maxEnd <= 700) return { 1: segs };

    const findMarker = (re: RegExp, minSec: number, maxSec: number): number | null => {
      const hit = segs.find((s) => s.start >= minSec && s.start <= maxSec && re.test(s.text));
      return hit ? hit.start : null;
    };

    const p2 = findMarker(/\b(part|section)\s+(two|2)\b/i, maxEnd * 0.18, maxEnd * 0.45) ?? maxEnd * 0.25;
    const p3 = findMarker(/\b(part|section)\s+(three|3)\b/i, Math.max(p2 + 120, maxEnd * 0.42), maxEnd * 0.72) ?? maxEnd * 0.5;
    const p4 = findMarker(/\b(part|section)\s+(four|4)\b/i, Math.max(p3 + 120, maxEnd * 0.65), maxEnd * 0.9) ?? maxEnd * 0.75;

    const slice = (from: number, to: number) =>
      segs.filter((s) => s.end >= Math.max(0, from - 60) && s.start <= to + 60);

    return {
      1: slice(0, p2),
      2: slice(p2, p3),
      3: slice(p3, p4),
      4: slice(p4, maxEnd + 30),
    };
  }

  private async analyzeMistakePartBatch(params: {
    module: string;
    testTitle: string;
    lang: 'en' | 'bn';
    missedQuestions: Array<{
      n: number;
      part: number;
      questionText: string;
      mine: string;
      correct: string;
    }>;
    segs?: Array<{ start: number; end: number; text: string }>;
    passageContext?: string;
    includeRoadmap: boolean;
  }): Promise<{
    summary: string;
    actionPlan: string[];
    band7Roadmap: string[];
    items: Array<{
      n: number;
      startSec: number | null;
      endSec: number | null;
      transcript: string;
      whyWrong: string;
    }>;
  }> {
    const isBn = params.lang === 'bn';
    const langRule = isBn
      ? 'Write "summary", "actionPlan", "band7Roadmap", and every "whyWrong" in clear, natural Bengali (বাংলা স্ক্রিপ্ট). Keep "transcript" in original English.'
      : 'Write "summary", "actionPlan", "band7Roadmap", and every "whyWrong" in clear, concise English.';

    const hasAudioSegs = Array.isArray(params.segs) && params.segs.length > 0;
    const segBlock = hasAudioSegs
      ? `=== AUDIO TIMESTAMPED TRANSCRIPT ===\n` +
        params.segs!.map((s) => `[${Math.floor(s.start)}-${Math.ceil(s.end)}s] ${s.text}`).join('\n')
      : '';

    const prompt =
      `You are an expert IELTS ${params.module} coach analyzing a student's missed questions on "${params.testTitle}".\n` +
      `${langRule}\n\n` +
      `MISSED QUESTIONS:\n` +
      params.missedQuestions
        .map(
          (q) =>
            `- Q${q.n} (Part ${q.part}): ${q.questionText || `Question ${q.n}`}\n  Student answered: "${q.mine || '(blank)'}" | Correct answer: "${q.correct}"`,
        )
        .join('\n') +
      `\n\n` +
      (segBlock ? `${segBlock.slice(0, 22000)}\n\n` : '') +
      (params.passageContext ? `PASSAGE / CONTEXT:\n${params.passageContext.slice(0, 8000)}\n\n` : '') +
      `For EACH missed question:\n` +
      `1. Locate the EXACT segment in the audio transcript above where the speaker discusses this specific question.\n` +
      (params.module === 'LISTENING' && hasAudioSegs
        ? `2. Set "startSec" and "endSec" to the EXACT timestamp numbers (in seconds) from the transcript lines above that cover the speaker's distractor + true answer (typically 10-25 seconds long). NEVER invent timestamps outside the transcript.\n`
        : `2. Set "startSec": null, "endSec": null.\n`) +
      `3. Copy the exact spoken/written evidence sentence(s) from the transcript/passage into "transcript".\n` +
      `4. In "whyWrong", explain clearly in 1-2 sentences WHY the student's answer was wrong and why the correct answer is right.\n` +
      (params.includeRoadmap
        ? `5. In "actionPlan", give 3 punchy bullet tips (max 15 words each) on the exact technique & practice needed.\n` +
          `6. In "band7Roadmap", give 3–4 concrete steps to reach Band 7+ (target score per part, daily listening/reading habit, daily drill).\n\n`
        : `5. Return empty arrays [] for "actionPlan" and "band7Roadmap".\n\n`) +
      `Return ONLY valid JSON:\n` +
      `{"summary":"1 crisp sentence summarizing the mistake pattern","actionPlan":["tip 1","tip 2","tip 3"],"band7Roadmap":["step 1","step 2","step 3"],"items":[{"n":9,"startSec":380,"endSec":402,"transcript":"exact quote","whyWrong":"clear explanation"}]}`;

    const raw = await this.callGroqOrFallback(
      [
        { role: 'system', content: 'You are an accurate IELTS mistake analyzer. Return ONLY valid JSON.' },
        { role: 'user', content: prompt },
      ],
      true,
      4000,
      0.15,
    );
    const parsed = this.parseJsonSafe(raw);
    const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
    const actionPlan = Array.isArray(parsed?.actionPlan)
      ? parsed.actionPlan.map((x: any) => String(x || '').trim()).filter(Boolean).slice(0, 4)
      : [];
    const band7Roadmap = Array.isArray(parsed?.band7Roadmap)
      ? parsed.band7Roadmap.map((x: any) => String(x || '').trim()).filter(Boolean).slice(0, 4)
      : [];
    return {
      summary: String(parsed?.summary || '').trim(),
      actionPlan,
      band7Roadmap,
      items: rawItems.map((it: any) => ({
        n: Number(it?.n || 0),
        startSec:
          hasAudioSegs && it?.startSec != null && Number.isFinite(Number(it.startSec))
            ? Math.max(0, Math.floor(Number(it.startSec)) - 2)
            : null,
        endSec:
          hasAudioSegs && it?.endSec != null && Number.isFinite(Number(it.endSec))
            ? Math.ceil(Number(it.endSec)) + 3
            : null,
        transcript: String(it?.transcript || '').trim(),
        whyWrong: String(it?.whyWrong || '').trim(),
      })),
    };
  }

  async analyzeMistakeClips(params: {
    module: string;
    testTitle: string;
    lang: 'en' | 'bn';
    missedQuestions: Array<{
      n: number;
      part: number;
      questionText: string;
      mine: string;
      correct: string;
    }>;
    segmentsByPart?: Record<number, Array<{ start: number; end: number; text: string }>>;
    passageContext?: string;
  }): Promise<{
    summary: string;
    actionPlan: string[];
    band7Roadmap: string[];
    items: Array<{
      n: number;
      startSec: number | null;
      endSec: number | null;
      transcript: string;
      whyWrong: string;
    }>;
  }> {
    let partSegs = params.segmentsByPart || {};
    const keys = Object.keys(partSegs);
    if (params.module === 'LISTENING' && keys.length === 1 && partSegs[1]?.length) {
      partSegs = this.splitSingleTrackByPart(partSegs[1]);
    }

    const byPart = new Map<number, typeof params.missedQuestions>();
    for (const q of params.missedQuestions) {
      const p = q.part || 1;
      if (!byPart.has(p)) byPart.set(p, []);
      byPart.get(p)!.push(q);
    }

    const partNums = [...byPart.keys()].sort((a, b) => a - b);
    if (partNums.length <= 1) {
      const onlyPart = partNums[0] || 1;
      return this.analyzeMistakePartBatch({
        module: params.module,
        testTitle: params.testTitle,
        lang: params.lang,
        missedQuestions: params.missedQuestions,
        segs: partSegs[onlyPart] || partSegs[1],
        passageContext: params.passageContext,
        includeRoadmap: true,
      });
    }

    const batches: Array<Awaited<ReturnType<typeof this.analyzeMistakePartBatch>>> = [];
    for (let idx = 0; idx < partNums.length; idx++) {
      if (idx > 0) await new Promise((r) => setTimeout(r, 400));
      const pNum = partNums[idx];
      const qList = byPart.get(pNum)!;
      try {
        const b = await this.analyzeMistakePartBatch({
          module: params.module,
          testTitle: params.testTitle,
          lang: params.lang,
          missedQuestions: qList,
          segs: partSegs[pNum] || partSegs[1],
          passageContext: params.passageContext,
          includeRoadmap: idx === 0,
        });
        batches.push(b);
      } catch (err: any) {
        console.warn(`analyzeMistakePartBatch part ${pNum} failed:`, err?.message || err);
        batches.push({
          summary: '',
          actionPlan: [],
          band7Roadmap: [],
          items: qList.map((q) => ({
            n: q.n,
            startSec: null,
            endSec: null,
            transcript: '',
            whyWrong: '',
          })),
        });
      }
    }

    const firstWithRoadmap = batches.find((b) => b.actionPlan.length > 0 || b.band7Roadmap.length > 0) || batches[0];
    return {
      summary: firstWithRoadmap?.summary || '',
      actionPlan: firstWithRoadmap?.actionPlan || [],
      band7Roadmap: firstWithRoadmap?.band7Roadmap || [],
      items: batches.flatMap((b) => b.items),
    };
  }

  private getGroqKey(): string {
    return (this.config.get<string>('GROQ_API_KEY') || '').trim();
  }

  private getGroqModels(): string[] {
    const raw = this.config.get<string>('GROQ_MODELS') || '';
    const parsed = raw
      .split(',')
      .map((s) => s.trim())
      .filter((m) => m && !/^llama-3\.(3-70b-versatile|1-8b-instant)$/.test(m));
    const healthy = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
    return Array.from(new Set([...parsed, ...healthy]));
  }

  async callGroqOrFallback(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    json = false,
    maxTokens = 2400,
    temperature = 0.35,
  ): Promise<string> {
    const groqKeys = readKeyPool(this.config, 'GROQ_API_KEYS', 'GROQ_API_KEY');
    if (groqKeys.length) {
      const models = this.getGroqModels();
      for (const model of models) {
        const activeKeys = this.keyPool.orderedKeys('groq', groqKeys, model);
        for (const groqKey of activeKeys) {
          const ctl = new AbortController();
          const timer = setTimeout(() => ctl.abort(), json ? 14000 : 9000);
          try {
            const isGptOss = model.startsWith('openai/gpt-oss');
            const payload: Record<string, any> = {
              model,
              messages,
              temperature: json ? 0.15 : temperature,
              max_tokens: isGptOss ? Math.max(maxTokens, 1200) : maxTokens,
            };
            if (isGptOss) payload.reasoning_effort = 'low';
            if (json) payload.response_format = { type: 'json_object' };
            const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              signal: ctl.signal,
              headers: {
                Authorization: `Bearer ${groqKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            });
            const data: any = await res.json().catch(() => ({}));
            if (res.ok && data?.choices?.[0]?.message?.content) {
              return String(data.choices[0].message.content);
            }
            const errMsg = `${res.status}: ${data?.error?.message || 'unknown'}`;
            this.keyPool.markFailure('groq', groqKey, model, errMsg);
            this.logger.warn(`Groq (${model}) failed (${errMsg})`);
          } catch (err: any) {
            this.keyPool.markFailure('groq', groqKey, model, String(err?.message || ''));
            this.logger.warn(`Groq (${model}) error: ${err?.message}`);
          } finally {
            clearTimeout(timer);
          }
        }
      }
    }

    // Fallback to Gemini (Google AI Studio) & Mistral if configured
    const extraProviders: Array<{
      id: string;
      label: string;
      endpoint: string;
      keys: string[];
      models: string[];
    }> = [
      {
        id: 'gemini',
        label: 'Gemini',
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
        keys: readKeyPool(this.config, 'GEMINI_API_KEYS', 'GEMINI_API_KEY'),
        models: ['gemini-2.5-flash', 'gemini-2.0-flash'],
      },
      {
        id: 'mistral',
        label: 'Mistral',
        endpoint: 'https://api.mistral.ai/v1/chat/completions',
        keys: readKeyPool(this.config, 'MISTRAL_API_KEYS', 'MISTRAL_API_KEY'),
        models: ['mistral-small-latest'],
      },
    ];
    for (const prov of extraProviders) {
      if (!prov.keys.length) continue;
      for (const model of prov.models) {
        const activeKeys = this.keyPool.orderedKeys(prov.id, prov.keys, model);
        for (const k of activeKeys) {
          const ctl = new AbortController();
          const timer = setTimeout(() => ctl.abort(), json ? 16000 : 11000);
          try {
            const payload: Record<string, any> = {
              model,
              messages,
              temperature: json ? 0.15 : temperature,
              max_tokens: maxTokens,
            };
            if (json) payload.response_format = { type: 'json_object' };
            const res = await fetch(prov.endpoint, {
              method: 'POST',
              signal: ctl.signal,
              headers: {
                Authorization: `Bearer ${k}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            });
            const data: any = await res.json().catch(() => ({}));
            if (res.ok && data?.choices?.[0]?.message?.content) {
              return String(data.choices[0].message.content);
            }
            const errMsg = `${res.status}: ${data?.error?.message || 'unknown'}`;
            this.keyPool.markFailure(prov.id, k, model, errMsg);
            this.logger.warn(`${prov.label} (${model}) failed (${errMsg})`);
          } catch (err: any) {
            this.keyPool.markFailure(prov.id, k, model, String(err?.message || ''));
            this.logger.warn(`${prov.label} (${model}) error: ${err?.message}`);
          } finally {
            clearTimeout(timer);
          }
        }
      }
    }

    // Final fallback to OpenRouter (supports OPENROUTER_API_KEYS rotation)
    const orKeys = readKeyPool(this.config, 'OPENROUTER_API_KEYS', 'OPENROUTER_API_KEY');
    if (!orKeys.length) {
      throw new Error('No AI provider API key is configured.');
    }
    const mergedPrompt = messages
      .map((m) => `[${m.role.toUpperCase()}]\n${m.content}`)
      .join('\n\n');
    const pool = this.getModelPool(false);
    let lastErr: any = null;
    for (const model of pool) {
      const activeKeys = this.keyPool.orderedKeys('openrouter', orKeys, model);
      for (const orKey of activeKeys) {
        try {
          return await this.callOpenRouterOnce(
            [{ type: 'text', text: mergedPrompt }],
            json,
            model,
            orKey,
            maxTokens,
            true,
            10000,
          );
        } catch (err: any) {
          this.keyPool.markFailure('openrouter', orKey, model, String(err?.message || ''));
          lastErr = err;
        }
      }
    }
    throw lastErr || new Error('AI request failed across all configured providers.');
  }

  async generateMockCoach(params: {
    studentName: string;
    module: string;
    testTitle: string;
    rawScore?: number | null;
    totalQuestions?: number | null;
    bandScore?: number | null;
    partScores?: any[];
    wrongItems: Array<{ n: number; mine: string; k: string }>;
    subjectiveFeedback?: any;
    dashboardSummary: string;
    lang?: 'en' | 'bn';
  }) {
    const isBn = params.lang === 'bn';
    const langRule = isBn
      ? `LANGUAGE RULE: Write ALL explanations, diagnosis, fixes, routine tasks, reasons, and guidance in clear, natural, standard BANGLA (বাংলা লিপি). Keep exact English IELTS answers, question quotes, and English YouTube search queries in English.\n`
      : `LANGUAGE RULE: Write ALL explanations, diagnosis, fixes, routine tasks, reasons, and guidance in clear, crisp, natural ENGLISH (never use Bangla script).\n`;
    const systemPrompt =
      `You are Nikolas, an English PhD & Senior IELTS Examiner.\n` +
      `Analyze the candidate's JUST-COMPLETED mock test AND their overall dashboard context.\n` +
      langRule +
      `QUALITY & VALUE RULE: Be deeply practical, specific, and consistent. Never give vague generic advice. For every mistake pattern, explain WHY the trap happened and the EXACT rule/technique to prevent it next time. Ground everything in the student's real wrong answers.\n` +
      `Return ONLY valid JSON matching this exact schema:\n` +
      `{\n` +
      `  "headline": "Sharp 1-line diagnosis of this mock",\n` +
      `  "overallDiagnosis": "3-4 concise sentences explaining the exact root causes of lost marks (spelling, distractor traps, plural/grammar, paraphrase gap, time/number) and comparison to their dashboard.",\n` +
      `  "errorBreakdown": [\n` +
      `    { "category": "Mistake category", "severity": "high", "detail": "Exact root cause and prevention technique", "example": "Q7: wrote 'X' instead of 'Y' — why it happened" }\n` +
      `  ],\n` +
      `  "immediateFixes": ["Specific actionable rule 1", "Actionable rule 2", "Actionable rule 3", "Actionable rule 4"],\n` +
      `  "dailyRoutine": [\n` +
      `    { "slot": "Morning · 20m", "task": "SuperMoc Vocabulary Lab (10 words) + audio dictation drill", "target": "Vocab & Spelling" },\n` +
      `    { "slot": "Afternoon · 25m", "task": "Paraphrase Lab (8 drills) + re-listen/re-read missed parts", "target": "Paraphrase & Accuracy" },\n` +
      `    { "slot": "Evening · 15m", "task": "Mistake log review + 10m Live Voice Tutor practice", "target": "Retention & Fluency" }\n` +
      `  ],\n` +
      `  "vocabFocus": ["English word/collocation — meaning & why needed"],\n` +
      `  "paraphraseFocus": ["Question phrase <-> Audio/Passage paraphrase — brief explanation"],\n` +
      `  "videoTopics": [\n` +
      `    { "title": "Specific IELTS video lesson topic", "why": "Fixes this exact weakness", "searchQuery": "concise English YouTube search query for IELTS lesson" }\n` +
      `  ],\n` +
      `  "nextMockStep": "Exact instruction on what to complete before taking the next mock and target band."\n` +
      `}`;

    const userPrompt =
      `CANDIDATE: ${params.studentName}\n` +
      `COMPLETED MOCK: ${params.testTitle} (${params.module})\n` +
      `SCORE: ${params.bandScore != null ? `Band ${params.bandScore} ` : ''}(${params.rawScore ?? 'N/A'}/${params.totalQuestions ?? 'N/A'})\n` +
      `PART SCORES: ${JSON.stringify(params.partScores || [])}\n` +
      `WRONG ANSWERS (${params.wrongItems.length}): ${JSON.stringify(params.wrongItems.slice(0, 25))}\n` +
      (params.subjectiveFeedback ? `WRITING/SPEAKING FEEDBACK: ${JSON.stringify(params.subjectiveFeedback).slice(0, 2500)}\n` : '') +
      `\nDASHBOARD CONTEXT:\n${params.dashboardSummary}`;

    const raw = await this.callGroqOrFallback(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      true,
      2600,
      0.25,
    );
    return this.parseJsonSafe(raw);
  }

  async generateDashboardCoach(params: {
    studentName: string;
    dashboardSummary: string;
    lang?: 'en' | 'bn';
  }) {
    const isBn = params.lang === 'bn';
    const langRule = isBn
      ? `LANGUAGE RULE: Write ALL explanations, diagnosis, fixes, routine tasks, reasons, and roadmap in clear, natural, standard BANGLA (বাংলা লিপি). Keep exact English IELTS answers, quotes, and English YouTube search queries in English.\n`
      : `LANGUAGE RULE: Write ALL explanations, diagnosis, fixes, routine tasks, reasons, and roadmap in clear, crisp, natural ENGLISH (never use Bangla script).\n`;
    const systemPrompt =
      `You are Nikolas, an English PhD & Senior IELTS Examiner.\n` +
      `Review the student's ENTIRE SuperMoc dashboard (all mock scores, recent mistakes across Listening/Reading/Writing/Speaking, and Vocabulary/Paraphrase progress).\n` +
      langRule +
      `QUALITY & VALUE RULE: Give a structured, high-value, consistent Master Plan. Identify their top recurring bottlenecks with real evidence from their attempts, give exact rules to fix them, and provide a concrete measurable daily study routine + next +1.0 Band roadmap.\n` +
      `Return ONLY valid JSON matching this exact schema:\n` +
      `{\n` +
      `  "headline": "Sharp 1-line summary of current IELTS readiness & main bottleneck",\n` +
      `  "overallDiagnosis": "3-4 concise sentences diagnosing cross-module patterns, recurring mistakes, and the key to raising their band.",\n` +
      `  "errorBreakdown": [\n` +
      `    { "category": "Recurring Pattern", "severity": "high", "detail": "Why it happens and how to fix it", "example": "Evidence from their real attempts" }\n` +
      `  ],\n` +
      `  "immediateFixes": ["Priority action 1", "Priority action 2", "Priority action 3", "Priority action 4"],\n` +
      `  "dailyRoutine": [\n` +
      `    { "slot": "Morning · 20m", "task": "SuperMoc Vocabulary Lab (10 words) + spelling dictation", "target": "Vocab & Spelling" },\n` +
      `    { "slot": "Afternoon · 30m", "task": "Paraphrase Lab (8 drills) + re-practice weak section", "target": "Paraphrase & Listening/Reading" },\n` +
      `    { "slot": "Evening · 15m", "task": "Mistake notebook review + Live Voice Tutor", "target": "Fluency & Accuracy" }\n` +
      `  ],\n` +
      `  "vocabFocus": ["English word/collocation — meaning & why important"],\n` +
      `  "paraphraseFocus": ["English idea A <-> paraphrase B — brief note"],\n` +
      `  "videoTopics": [\n` +
      `    { "title": "Specific IELTS video lesson topic", "why": "Which weakness it fixes", "searchQuery": "concise English YouTube search query for IELTS" }\n` +
      `  ],\n` +
      `  "nextMockStep": "Exact 3-5 day roadmap on what to finish before the next mock and target band."\n` +
      `}`;

    const raw = await this.callGroqOrFallback(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `STUDENT: ${params.studentName}\n\n${params.dashboardSummary}` },
      ],
      true,
      2600,
      0.25,
    );
    return this.parseJsonSafe(raw);
  }

  private async callVisionChat(
    systemPrompt: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    message: string,
    imageDataUrl: string,
    maxTokens = 2000,
  ): Promise<string> {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imageDataUrl || '');
    if (!match) {
      return this.callGroqOrFallback(
        [
          { role: 'system', content: systemPrompt },
          ...history.slice(-8),
          { role: 'user', content: message },
        ],
        false,
        maxTokens,
        0.3,
      );
    }
    const [, mimeType, base64Data] = match;

    // 1. Gemini Vision (best multimodal + Bangla accuracy)
    const geminiKeys = readKeyPool(this.config, 'GEMINI_API_KEYS', 'GEMINI_API_KEY');
    for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
      for (const apiKey of this.keyPool.orderedKeys('gemini', geminiKeys, model)) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const historyText = history
            .slice(-6)
            .map((h) => `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${h.content.slice(0, 600)}`)
            .join('\n');
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [
                {
                  role: 'user',
                  parts: [
                    ...(historyText ? [{ text: `Recent conversation:\n${historyText}\n\n` }] : []),
                    { text: message || 'Analyze this image carefully and help the student.' },
                    { inline_data: { mime_type: mimeType, data: base64Data } },
                  ],
                },
              ],
              generationConfig: { temperature: 0.3, maxOutputTokens: maxTokens },
            }),
          });
          if (!res.ok) {
            if (res.status === 429 || res.status === 401 || res.status === 402) {
              this.keyPool.markFailure('gemini', apiKey, model, String(res.status));
            }
            continue;
          }
          const data: any = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text || '').join('').trim();
          if (text) return text;
        } catch (err: any) {
          this.logger.warn(`Gemini Vision (${model}) failed: ${err?.message || err}`);
        }
      }
    }

    // 2. Groq Vision fallback
    const groqKeys = readKeyPool(this.config, 'GROQ_API_KEYS', 'GROQ_API_KEY');
    const groqVisionModel = 'meta-llama/llama-4-scout-17b-16e-instruct';
    for (const apiKey of this.keyPool.orderedKeys('groq', groqKeys, groqVisionModel)) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'meta-llama/llama-4-scout-17b-16e-instruct',
            temperature: 0.3,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: [
                  { type: 'text', text: message || 'Analyze this image carefully and help the student.' },
                  { type: 'image_url', image_url: { url: imageDataUrl } },
                ],
              },
            ],
          }),
        });
        if (!res.ok) {
          if (res.status === 429 || res.status === 401 || res.status === 402) {
            this.keyPool.markFailure('groq', apiKey, groqVisionModel, String(res.status));
          }
          continue;
        }
        const data: any = await res.json();
        const text = String(data?.choices?.[0]?.message?.content || '').trim();
        if (text) return text;
      } catch (err: any) {
        this.logger.warn(`Groq Vision failed: ${err?.message || err}`);
      }
    }

    // 3. OpenRouter Vision fallback
    const openRouterKeys = readKeyPool(this.config, 'OPENROUTER_API_KEYS', 'OPENROUTER_API_KEY');
    const visionModels = this.getModelPool(true);
    for (const model of visionModels) {
      for (const apiKey of this.keyPool.orderedKeys('openrouter', openRouterKeys, model)) {
        try {
          const text = await this.callOpenRouterOnce(
            [
              { type: 'text', text: `${systemPrompt}\n\nStudent request: ${message || 'Analyze this image carefully.'}` },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
            false,
            model,
            apiKey,
            maxTokens,
            true,
            35000,
          );
          if (text?.trim()) return text.trim();
        } catch (err: any) {
          if (err?.status === 429 || err?.status === 401 || err?.status === 402) {
            this.keyPool.markFailure('openrouter', apiKey, model, String(err.status));
          }
        }
      }
    }

    throw new Error('Image analysis is temporarily unavailable. Please try again in a moment.');
  }

  async chatWithNikolas(params: {
    studentName: string;
    dbContext: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    message: string;
    imageDataUrl?: string;
    detailed?: boolean;
  }): Promise<string> {
    const wantsRoutine = /routine|schedule|study\s*plan|time\s*table|রুটিন|সিডিউল|পড়ার\s*প্ল্যান|প্ল্যান\s*দাও|টেবিল/i.test(
      params.message || '',
    );
    const lengthRule = params.detailed || wantsRoutine
      ? `1. Give a THOROUGH, smart, ChatGPT/Gemini-quality response with clean headings, structured steps, and crisp actionable advice.`
      : `1. Be sharp, intelligent, accurate, and genuinely helpful like ChatGPT/Gemini — clear structure, zero fluff or generic filler. Keep simple questions concise (4–8 lines or crisp bullets), and expand clearly when the topic needs depth.`;

    const routineRule = wantsRoutine
      ? `\n5. ROUTINE / TABLE RULE (MANDATORY): Present the study routine as a clean Markdown table with columns ` +
        `| Time / Slot | Task | Target | Duration |\n` +
        `Then, on the very last line ONLY, append a compact machine-readable JSON tag (no code fences around it):\n` +
        `[[ROUTINE_TASKS|[{"label":"Short clear task name","category":"Listening|Reading|Writing|Speaking|Vocabulary|Mock Test","target":"Concrete goal","durationMin":45}]]]\n` +
        `Include 4 to 8 practical daily tasks with realistic durationMin integers (15–180).`
      : '';

    const systemPrompt =
      `You are Nikolas, an expert IELTS tutor & intelligent AI assistant (ChatGPT/Gemini caliber) inside SuperMoc IELTS Studio.\n` +
      `RESPONSE RULES:\n` +
      `${lengthRule}\n` +
      `2. Only reference the student's mock scores or wrong answers when relevant to scores, mistakes, weak areas, or personalized routines.\n` +
      `3. Match the user's language cleanly: ONLY natural English or standard Bangla (বাংলা লিপি). NEVER output Chinese/Japanese/other scripts or robotic filler.\n` +
      `4. If an image is attached, read every visible word, question, table, chart, or handwritten line carefully and give exact, accurate answers/corrections.${routineRule}\n\n` +
      `LIVE STUDENT DATABASE CONTEXT (use only when relevant):\n${params.dbContext}`;

    if (params.imageDataUrl) {
      return this.callVisionChat(systemPrompt, params.history, params.message, params.imageDataUrl, 2200);
    }

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      ...params.history.slice(-10),
      { role: 'user', content: params.message },
    ];

    return this.callGroqOrFallback(messages, false, params.detailed || wantsRoutine ? 2200 : 1400, 0.3);
  }

  async translateCoachReport(report: any, targetLang: 'en' | 'bn') {
    const langInstruction =
      targetLang === 'bn'
        ? `Translate every text value in this JSON into clear, natural, standard BANGLA (বাংলা লিপি). Keep exact English IELTS answer quotes (e.g. 'DAY OFF', 'reference', 'Q2') and "videoTopics[].searchQuery" in English. Do NOT add, remove, or invent points—preserve the exact same meaning and JSON schema.`
        : `Translate every text value in this JSON into clear, crisp, natural ENGLISH. Do NOT add, remove, or invent points—preserve the exact same meaning and JSON schema.`;

    const raw = await this.callGroqOrFallback(
      [
        {
          role: 'system',
          content:
            `You are a precise bilingual IELTS translator. ${langInstruction}\n` +
            `Return ONLY valid JSON with the exact same keys and array lengths.`,
        },
        {
          role: 'user',
          content: JSON.stringify(report),
        },
      ],
      true,
      2400,
      0.1,
    );
    return this.parseJsonSafe(raw);
  }
}
