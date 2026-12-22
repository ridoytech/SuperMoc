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
    label: 'Tanishaa (Bangla Natural)',
    edgeVoice: 'bn-IN-TanishaaNeural',
    lang: 'bn-IN',
  },
  {
    id: 'bn-male',
    label: 'Bashkar (Bangla Male)',
    edgeVoice: 'bn-IN-BashkarNeural',
    lang: 'bn-IN',
  },
];

@Injectable()
export class EdgeTtsService {
  private readonly logger = new Logger(EdgeTtsService.name);
  private readonly cache = new Map<string, Buffer>();

  listVoices() {
    return EDGE_NEURAL_VOICES.map((v) => ({
      id: v.id,
      label: v.label,
      available: true,
    }));
  }

  async synthesizeMp3(text: string, voiceId = 'us-female'): Promise<Buffer> {
    const cleanText = String(text || '')
      .replace(/[*_`#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) {
      throw new Error('Empty text for speech synthesis');
    }

    const opt = EDGE_NEURAL_VOICES.find((v) => v.id === voiceId) || EDGE_NEURAL_VOICES[0];
    const cacheKey = `${opt.id}:${cleanText}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const tts = new EdgeTTS({
      voice: opt.edgeVoice,
      lang: opt.lang,
      outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
      rate: opt.id.startsWith('bn-') ? '+0%' : '+2%',
      timeout: 5500,
    });

    const chunks: Buffer[] = [];
    for await (const chunk of tts.streamAudio(cleanText)) {
      if (Buffer.isBuffer(chunk) && chunk.length > 0) {
        chunks.push(chunk);
      }
    }

    const buf = Buffer.concat(chunks);
    if (buf.length < 256) {
      throw new Error(`Edge TTS returned empty audio for ${opt.id}`);
    }

    if (this.cache.size >= 100) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, buf);
    return buf;
  }
}
