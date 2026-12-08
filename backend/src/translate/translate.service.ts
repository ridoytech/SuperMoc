import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service';

export type TranslateLang = 'en' | 'bn' | 'auto';

export interface TranslateResult {
  translatedText: string;
  sourceLang: 'en' | 'bn';
  targetLang: 'en' | 'bn';
  alternatives: string[];
  provider: 'google' | 'mymemory' | 'ai';
}

export interface WordRelationsResult {
  word: string;
  synonyms: string[];
  antonyms: string[];
}

const BENGALI_SCRIPT_RE = /[\u0980-\u09FF]/;

@Injectable()
export class TranslateService {
  private readonly logger = new Logger(TranslateService.name);
  private readonly cache = new Map<string, TranslateResult>();
  private readonly relationsCache = new Map<string, WordRelationsResult>();

  constructor(private readonly ai: AiService) {}

  async translate(params: {
    text: string;
    sourceLang?: TranslateLang;
    targetLang?: 'en' | 'bn';
  }): Promise<TranslateResult> {
    const cleanText = String(params?.text || '').trim();
    if (!cleanText) {
      throw new BadRequestException('অনুবাদ করার জন্য টেক্সট লিখুন।');
    }
    if (cleanText.length > 5000) {
      throw new BadRequestException('একসাথে সর্বোচ্চ ৫০০০ অক্ষর অনুবাদ করা যাবে।');
    }

    const { sl, tl } = this.resolveLangPair(cleanText, params.sourceLang, params.targetLang);
    const cacheKey = `${sl}:${tl}:${cleanText}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const remember = (result: TranslateResult): TranslateResult => {
      if (this.cache.size >= 400) {
        const oldest = this.cache.keys().next().value;
        if (oldest) this.cache.delete(oldest);
      }
      this.cache.set(cacheKey, result);
      return result;
    };

    try {
      return remember(
        await Promise.any([
          this.translateWithGoogle(cleanText, sl, tl),
          this.translateWithGoogleClients5(cleanText, sl, tl),
        ]),
      );
    } catch {
      this.logger.warn('Google translate mirrors failed, trying MyMemory...');
    }

    try {
      return remember(await this.translateWithMyMemory(cleanText, sl, tl));
    } catch (err: any) {
      this.logger.warn(`MyMemory translate failed: ${err?.message || err}`);
    }

    return remember(await this.translateWithAi(cleanText, sl, tl));
  }

  private resolveLangPair(
    text: string,
    sourceLang?: TranslateLang,
    targetLang?: 'en' | 'bn',
  ): { sl: 'en' | 'bn'; tl: 'en' | 'bn' } {
    const hasBengali = BENGALI_SCRIPT_RE.test(text);
    let sl: 'en' | 'bn' =
      sourceLang === 'en' || sourceLang === 'bn' ? sourceLang : hasBengali ? 'bn' : 'en';
    let tl: 'en' | 'bn' =
      targetLang === 'en' || targetLang === 'bn' ? targetLang : sl === 'bn' ? 'en' : 'bn';
    if (sl === tl) {
      tl = sl === 'bn' ? 'en' : 'bn';
    }
    return { sl, tl };
  }

  private async fetchWithTimeout(url: string, timeoutMs = 2800): Promise<Response> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      return await fetch(url, {
        signal: ctl.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async translateWithGoogle(
    text: string,
    sl: 'en' | 'bn',
    tl: 'en' | 'bn',
  ): Promise<TranslateResult> {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx` +
      `&sl=${sl}&tl=${tl}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
    const res = await this.fetchWithTimeout(url, 7000);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data: any = await res.json();
    const segments: any[] = Array.isArray(data?.[0]) ? data[0] : [];
    const translatedText = segments
      .map((seg) => (Array.isArray(seg) ? String(seg[0] || '') : ''))
      .join('')
      .trim();
    if (!translatedText) {
      throw new Error('Empty Google translation');
    }

    const alternatives: string[] = [];
    const dictBlocks: any[] = Array.isArray(data?.[1]) ? data[1] : [];
    for (const block of dictBlocks) {
      const terms: any[] = Array.isArray(block?.[1]) ? block[1] : [];
      for (const term of terms) {
        const clean = String(term || '').trim();
        if (clean && clean.toLowerCase() !== translatedText.toLowerCase() && !alternatives.includes(clean)) {
          alternatives.push(clean);
          if (alternatives.length >= 6) break;
        }
      }
      if (alternatives.length >= 6) break;
    }

    const detected = data?.[2] === 'bn' || data?.[2] === 'en' ? data[2] : sl;
    return {
      translatedText,
      sourceLang: detected,
      targetLang: tl,
      alternatives,
      provider: 'google',
    };
  }

  private async translateWithGoogleClients5(
    text: string,
    sl: 'en' | 'bn',
    tl: 'en' | 'bn',
  ): Promise<TranslateResult> {
    const url =
      `https://clients5.google.com/translate_a/t?client=dict-chrome-ex` +
      `&sl=${sl}&tl=${tl}&q=${encodeURIComponent(text)}`;
    const res = await this.fetchWithTimeout(url, 7000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: any = await res.json();
    const first = Array.isArray(data) ? data[0] : data;
    const translatedText = Array.isArray(first)
      ? String(first[0] || '').trim()
      : String(first || '').trim();
    if (!translatedText) throw new Error('Empty clients5 translation');
    return {
      translatedText,
      sourceLang: sl,
      targetLang: tl,
      alternatives: [],
      provider: 'google',
    };
  }

  private async translateWithMyMemory(
    text: string,
    sl: 'en' | 'bn',
    tl: 'en' | 'bn',
  ): Promise<TranslateResult> {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 500))}&langpair=${sl}|${tl}`;
    const res = await this.fetchWithTimeout(url, 7000);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data: any = await res.json();
    const translatedText = String(data?.responseData?.translatedText || '').trim();
    if (!translatedText || /MYMEMORY WARNING/i.test(translatedText)) {
      throw new Error('MyMemory empty or throttled');
    }
    return {
      translatedText,
      sourceLang: sl,
      targetLang: tl,
      alternatives: [],
      provider: 'mymemory',
    };
  }

  private async translateWithAi(
    text: string,
    sl: 'en' | 'bn',
    tl: 'en' | 'bn',
  ): Promise<TranslateResult> {
    const srcLabel = sl === 'bn' ? 'Bengali' : 'English';
    const tgtLabel = tl === 'bn' ? 'Bengali' : 'English';
    const raw = await this.ai.callAi(
      [
        {
          type: 'text',
          text:
            `Translate the following ${srcLabel} text naturally and accurately into ${tgtLabel}. ` +
            `Return ONLY the translated text with no quotes, markdown, or extra commentary.\n\n${text}`,
        },
      ],
      false,
    );
    return {
      translatedText: String(raw || '').trim(),
      sourceLang: sl,
      targetLang: tl,
      alternatives: [],
      provider: 'ai',
    };
  }

  async getWordRelations(rawWord: string): Promise<WordRelationsResult> {
    const clean = String(rawWord || '')
      .trim()
      .toLowerCase()
      .replace(/^[^a-z]+|[^a-z-]+$/g, '');
    if (!clean || clean.length > 48 || /\s{2,}/.test(clean)) {
      return { word: clean, synonyms: [], antonyms: [] };
    }

    const cached = this.relationsCache.get(clean);
    if (cached) return cached;

    const synSet = new Set<string>();
    const antSet = new Set<string>();
    const addTerms = (target: Set<string>, items: unknown[]) => {
      for (const item of items) {
        const w = String(item || '').trim().toLowerCase();
        if (!w || w === clean || w.includes('(') || w.length > 28) continue;
        target.add(w);
        if (target.size >= 4) break;
      }
    };

    const [dmSynRes, dmAntRes, dictRes] = await Promise.allSettled([
      this.fetchWithTimeout(
        `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(clean)}&max=8`,
        2600,
      ).then((r) => (r.ok ? r.json() : [])),
      this.fetchWithTimeout(
        `https://api.datamuse.com/words?rel_ant=${encodeURIComponent(clean)}&max=8`,
        2600,
      ).then((r) => (r.ok ? r.json() : [])),
      this.fetchWithTimeout(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
        2600,
      ).then((r) => (r.ok ? r.json() : [])),
    ]);

    if (dictRes.status === 'fulfilled' && Array.isArray(dictRes.value)) {
      const dSyns: string[] = [];
      const dAnts: string[] = [];
      for (const entry of dictRes.value) {
        for (const m of entry?.meanings || []) {
          if (Array.isArray(m?.synonyms)) dSyns.push(...m.synonyms);
          if (Array.isArray(m?.antonyms)) dAnts.push(...m.antonyms);
          for (const def of m?.definitions || []) {
            if (Array.isArray(def?.synonyms)) dSyns.push(...def.synonyms);
            if (Array.isArray(def?.antonyms)) dAnts.push(...def.antonyms);
          }
        }
      }
      addTerms(synSet, dSyns);
      addTerms(antSet, dAnts);
    }

    if (dmSynRes.status === 'fulfilled' && Array.isArray(dmSynRes.value)) {
      addTerms(synSet, dmSynRes.value.map((x: any) => x?.word));
    }
    if (dmAntRes.status === 'fulfilled' && Array.isArray(dmAntRes.value)) {
      addTerms(antSet, dmAntRes.value.map((x: any) => x?.word));
    }

    if (synSet.size < 4 || antSet.size < 4) {
      try {
        const parsed = await this.ai.callAi(
          [
            {
              type: 'text',
              text:
                `For the English word "${clean}", provide 4 accurate, common English synonyms and 4 accurate, common English antonyms (prefer IELTS academic/clear words). ` +
                `Return ONLY valid JSON: {"synonyms":["w1","w2","w3","w4"],"antonyms":["a1","a2","a3","a4"]}.`,
            },
          ],
          true,
        );
        if (Array.isArray(parsed?.synonyms)) addTerms(synSet, parsed.synonyms);
        if (Array.isArray(parsed?.antonyms)) addTerms(antSet, parsed.antonyms);
      } catch (err: any) {
        this.logger.warn(`AI word relations top-up failed for "${clean}": ${err?.message || err}`);
      }
    }

    const result: WordRelationsResult = {
      word: clean,
      synonyms: [...synSet].slice(0, 4),
      antonyms: [...antSet].slice(0, 4),
    };
    if (this.relationsCache.size >= 400) {
      const oldest = this.relationsCache.keys().next().value;
      if (oldest) this.relationsCache.delete(oldest);
    }
    this.relationsCache.set(clean, result);
    return result;
  }
}
