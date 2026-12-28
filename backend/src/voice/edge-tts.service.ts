import { Injectable, Logger } from '@nestjs/common';
import { EdgeTTS } from 'node-edge-tts';

export interface EdgeVoiceOption {
  id: 'us-female' | 'uk-female' | 'us-male' | 'uk-male' | 'bn-female' | 'bn-male';
  label: string;
  edgeVoice: string;
  lang: string;
}

export const EDGE_NEURAL_VOICES: EdgeVoiceOption[] = [
  {
    id: 'us-female',
    label: 'Ava (US Natural Human)',
    edgeVoice: 'en-US-AvaMultilingualNeural',
    lang: 'en-US',
  },
  {
    id: 'uk-female',
    label: 'Sonia (UK IELTS Examiner)',
    edgeVoice: 'en-GB-SoniaNeural',
    lang: 'en-GB',
  },
  {
    id: 'us-male',
    label: 'Andrew (US Warm Male)',
    edgeVoice: 'en-US-AndrewMultilingualNeural',
    lang: 'en-US',
  },
  {
    id: 'uk-male',
    label: 'Ryan (UK British Male)',
    edgeVoice: 'en-GB-RyanNeural',
    lang: 'en-GB',
  },
  {
    id: 'bn-female',
    label: 'Nabanita (BD Bangla Natural)',
    edgeVoice: 'bn-BD-NabanitaNeural',
    lang: 'bn-BD',
  },
  {
    id: 'bn-male',
    label: 'Pradeep (BD Bangla Male)',
    edgeVoice: 'bn-BD-PradeepNeural',
    lang: 'bn-BD',
  },
];

@Injectable()
export class EdgeTtsService {
  private readonly logger = new Logger(EdgeTtsService.name);
  private readonly cache = new Map<string, Buffer>();
  private wsChain: Promise<void> = Promise.resolve();

  private runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.wsChain;
    let release!: () => void;
    this.wsChain = new Promise<void>((r) => {
      release = r;
    });
    return prev.then(fn).finally(() => release());
  }

  listVoices() {
    return EDGE_NEURAL_VOICES.map((v) => ({
      id: v.id,
      label: v.label,
      available: true,
    }));
  }

  private splitByScript(text: string): Array<{ lang: 'en' | 'bn'; text: string }> {
    const cleaned = text.replace(/\[\[[^\]]*\]\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return [];
    const hasBn = /[\u0980-\u09FF]/.test(cleaned);
    const hasEn = /[A-Za-z]/.test(cleaned);
    if (!hasBn) return [{ lang: 'en', text: cleaned }];
    if (!hasEn) return [{ lang: 'bn', text: cleaned }];

    const tokens = cleaned.match(/[\u0980-\u09FF]+(?:\s+[\u0980-\u09FF]+)*|[^\u0980-\u09FF]+/g) || [cleaned];
    const segments: Array<{ lang: 'en' | 'bn'; text: string }> = [];
    for (const raw of tokens) {
      const t = raw.replace(/^[\s.,;:!?।\-–—()"']+/, '').replace(/[\s,;:\-–—()"']+$/, '').trim();
      if (!t || !/[\u0980-\u09FFA-Za-z0-9]/.test(t)) continue;
      const lang: 'en' | 'bn' = /[\u0980-\u09FF]/.test(t) ? 'bn' : 'en';
      const prev = segments[segments.length - 1];
      if (prev && prev.lang === lang) {
        prev.text = `${prev.text} ${t}`;
      } else {
        segments.push({ lang, text: t });
      }
    }
    return segments.length > 0 ? segments : [{ lang: hasBn ? 'bn' : 'en', text: cleaned }];
  }

  private stripId3(buf: Buffer): Buffer {
    if (buf.length >= 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
      const size =
        ((buf[6] & 0x7f) << 21) |
        ((buf[7] & 0x7f) << 14) |
        ((buf[8] & 0x7f) << 7) |
        (buf[9] & 0x7f);
      const offset = 10 + size;
      if (offset < buf.length) return buf.subarray(offset);
    }
    return buf;
  }

  private async synthOneEdge(text: string, opt: EdgeVoiceOption): Promise<Buffer> {
    let lastErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const buf = await this.runExclusive(async () => {
          const tts = new EdgeTTS({
            voice: opt.edgeVoice,
            lang: opt.lang,
            outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
            rate: opt.id.startsWith('bn-') ? '+0%' : '+2%',
            timeout: 5500,
          });

          const chunks: Buffer[] = [];
          for await (const chunk of tts.streamAudio(text)) {
            if (Buffer.isBuffer(chunk) && chunk.length > 0) {
              chunks.push(chunk);
            }
          }
          return Buffer.concat(chunks);
        });

        if (buf.length >= 256) return buf;
        lastErr = new Error(`Edge TTS returned empty audio for ${opt.id}`);
      } catch (err) {
        lastErr = err;
        this.logger.warn(`Edge TTS attempt ${attempt + 1} failed (${opt.id}): ${(err as any)?.message || err}`);
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
    }
    throw lastErr || new Error(`Edge TTS failed for ${opt.id}`);
  }

  async synthesizeMp3(text: string, voiceId = 'us-female'): Promise<Buffer> {
    const cleanText = String(text || '')
      .replace(/\[\[[^\]]*\]\]/g, ' ')
      .replace(/[*_`#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) {
      throw new Error('Empty text for speech synthesis');
    }

    const primaryOpt = EDGE_NEURAL_VOICES.find((v) => v.id === voiceId) || EDGE_NEURAL_VOICES[0];
    const cacheKey = `${primaryOpt.id}:${cleanText}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const isMale = primaryOpt.id.endsWith('-male');
    const enOpt = primaryOpt.id.startsWith('bn-')
      ? EDGE_NEURAL_VOICES.find((v) => v.id === (isMale ? 'us-male' : 'us-female')) || EDGE_NEURAL_VOICES[0]
      : primaryOpt;
    const bnOpt = primaryOpt.id.startsWith('bn-')
      ? primaryOpt
      : EDGE_NEURAL_VOICES.find((v) => v.id === (isMale ? 'bn-male' : 'bn-female')) || EDGE_NEURAL_VOICES[4];

    const segments = this.splitByScript(cleanText);
    let buf: Buffer;
    if (segments.length <= 1) {
      const seg = segments[0] || { lang: 'en' as const, text: cleanText };
      const targetOpt = seg.lang === 'bn' ? bnOpt : enOpt;
      buf = await this.synthOneEdge(seg.text, targetOpt);
    } else {
      const parts: Buffer[] = [];
      for (const seg of segments) {
        const p = await this.synthOneEdge(seg.text, seg.lang === 'bn' ? bnOpt : enOpt);
        parts.push(parts.length === 0 ? p : this.stripId3(p));
      }
      buf = Buffer.concat(parts);
    }

    if (buf.length < 256) {
      throw new Error(`Edge TTS returned empty audio for ${primaryOpt.id}`);
    }

    if (this.cache.size >= 100) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, buf);
    return buf;
  }
}
