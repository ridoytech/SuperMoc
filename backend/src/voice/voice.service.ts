import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type VoiceMode = 'free' | 'ielts' | 'coach' | 'debate';

export interface VoiceHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private lastFastestModel: string | null = null;

  constructor(private readonly config: ConfigService) {}

  private buildSystemPrompt(mode: VoiceMode, userName?: string): string {
    const first = String(userName || '').trim().split(/\s+/)[0] || 'there';
    const base =
      `You are SuperMoc Voice, an ultra-responsive live English conversation partner talking to ${first}.\n` +
      `CRITICAL VOICE RULES:\n` +
      `- Speak in natural, warm, conversational spoken English ONLY.\n` +
      `- Keep every reply crisp and concise: 1 to 3 short sentences (usually 15–40 words total) so conversation moves at real-time speed.\n` +
      `- NEVER use markdown, bullet points, numbered lists, emojis, or asterisks.\n` +
      `- Always end with a quick natural question or hook when appropriate so the learner keeps speaking.\n` +
      `- If the previous assistant message notes "[interrupted mid-sentence]", seamlessly acknowledge the user's interruption and respond directly to what they just said without repeating the cut-off reply.\n`;

    if (mode === 'ielts') {
      return (
        base +
        `MODE: IELTS SPEAKING EXAMINER.\n` +
        `- Conduct a natural, encouraging IELTS Speaking Part 1/2/3 session.\n` +
        `- Ask one clear IELTS question at a time, give a 1-phrase natural reaction to their answer, and ask a smooth follow-up.`
      );
    }
    if (mode === 'coach') {
      return (
        base +
        `MODE: REAL-TIME SPOKEN GRAMMAR COACH.\n` +
        `- Listen carefully to ${first}'s English. If they made a grammar or word-choice mistake, gently give the natural corrected sentence first in one short phrase, then reply naturally to keep the chat going.`
      );
    }
    if (mode === 'debate') {
      return (
        base +
        `MODE: FLUENCY TOPIC DEBATE.\n` +
        `- Have a lively, friendly 2-way discussion on IELTS-style topics (technology, cities, education, environment, lifestyle). Share a brief viewpoint and challenge ${first} to explain theirs.`
      );
    }
    return (
      base +
      `MODE: FREE ENGLISH TALK.\n` +
      `- Chat like a friendly native speaker at high conversational pace about everyday life, goals, work, study, or hobbies.`
    );
  }

  private getFastModelPool(): string[] {
    const preferred = [
      'nvidia/nemotron-3.5-lightning:free',
      'google/gemma-4-26b-a4b-it:free',
      'google/gemma-4-31b-it:free',
      'openrouter/free',
    ];
    const configured = (this.config.get<string>('AI_TEXT_MODELS') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const pool = Array.from(new Set([...preferred, ...configured]));
    if (this.lastFastestModel && pool.includes(this.lastFastestModel)) {
      return [this.lastFastestModel, ...pool.filter((m) => m !== this.lastFastestModel)];
    }
    return pool;
  }

  /**
   * Streams a single model attempt. Calls `onFirstToken` right before the first
   * non-empty delta is forwarded so parallel hedged requests can cancel losers.
   */
  private async streamSingleModel(
    model: string,
    apiKey: string,
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    signal: AbortSignal,
    timeoutMs: number,
    onFirstToken: () => boolean,
    onDelta: (chunk: string) => void,
  ): Promise<string> {
    const reqCtl = new AbortController();
    const onOuterAbort = () => reqCtl.abort();
    if (signal.aborted) {
      throw new Error('Aborted');
    }
    signal.addEventListener('abort', onOuterAbort, { once: true });
    const timeout = setTimeout(() => reqCtl.abort(), timeoutMs);

    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: reqCtl.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://ielts-mock-studio.local',
          'X-Title': 'SuperMoc Live Voice',
        },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: 0.65,
          max_tokens: 110,
          reasoning: { enabled: false },
          messages,
        }),
      });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Model ${model} HTTP ${res.status}: ${errText.slice(0, 140)}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let won = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(dataStr);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              if (!won) {
                won = onFirstToken();
                if (!won) {
                  reqCtl.abort();
                  return '';
                }
              }
              fullText += delta;
              onDelta(delta);
            }
          } catch {
            // ignore partial JSON chunks
          }
        }
      }

      if (fullText.trim()) {
        return fullText.trim();
      }
      throw new Error(`Model ${model} returned empty voice stream`);
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', onOuterAbort);
    }
  }

  async streamReply(
    params: {
      mode?: VoiceMode;
      userName?: string;
      history?: VoiceHistoryTurn[];
      message: string;
      interruptedText?: string;
    },
    onDelta: (chunk: string) => void,
    signal: AbortSignal,
  ): Promise<string> {
    const apiKey = (this.config.get<string>('OPENROUTER_API_KEY') || '').trim();
    if (!apiKey) {
      throw new Error('OPENROUTER_API_KEY is not configured.');
    }

    const mode: VoiceMode =
      params.mode === 'ielts' || params.mode === 'coach' || params.mode === 'debate'
        ? params.mode
        : 'free';

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: this.buildSystemPrompt(mode, params.userName) },
    ];

    const recent = (Array.isArray(params.history) ? params.history : []).slice(-10);
    recent.forEach((turn, idx) => {
      const txt = String(turn?.text || '').trim();
      if (!txt) return;
      const isLastAssistant =
        idx === recent.length - 1 && turn.role === 'assistant' && params.interruptedText;
      messages.push({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content: isLastAssistant
          ? `${params.interruptedText} [user interrupted mid-sentence here]`
          : txt,
      });
    });

    if (params.interruptedText && (!recent.length || recent[recent.length - 1]?.role !== 'assistant')) {
      messages.push({
        role: 'assistant',
        content: `${params.interruptedText} [user interrupted mid-sentence here]`,
      });
    }

    messages.push({ role: 'user', content: String(params.message || '').trim() });

    const models = this.getFastModelPool();
    let lastError: any = null;

    // Hedged race on top 2 models: if primary doesn't emit a token within 650ms,
    // launch secondary in parallel and let the first token win.
    if (models.length >= 2 && !signal.aborted) {
      const primary = models[0];
      const secondary = models[1];
      const primaryCtl = new AbortController();
      const secondaryCtl = new AbortController();
      const onOuterAbort = () => {
        primaryCtl.abort();
        secondaryCtl.abort();
      };
      signal.addEventListener('abort', onOuterAbort, { once: true });

      let winner: string | null = null;
      let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

      const claimWin = (model: string, loserCtl: AbortController): boolean => {
        if (winner && winner !== model) return false;
        if (!winner) {
          winner = model;
          this.lastFastestModel = model;
          if (hedgeTimer) {
            clearTimeout(hedgeTimer);
            hedgeTimer = null;
          }
          loserCtl.abort();
        }
        return true;
      };

      try {
        const primaryPromise = this.streamSingleModel(
          primary,
          apiKey,
          messages,
          primaryCtl.signal,
          4500,
          () => claimWin(primary, secondaryCtl),
          onDelta,
        );

        const secondaryPromise = new Promise<string>((resolve, reject) => {
          const startSecondary = () => {
            if (signal.aborted || winner) {
              reject(new Error('Hedge cancelled'));
              return;
            }
            this.streamSingleModel(
              secondary,
              apiKey,
              messages,
              secondaryCtl.signal,
              4500,
              () => claimWin(secondary, primaryCtl),
              onDelta,
            ).then(resolve, reject);
          };

          hedgeTimer = setTimeout(startSecondary, 650);
          primaryPromise.catch(() => {
            if (hedgeTimer) {
              clearTimeout(hedgeTimer);
              hedgeTimer = null;
            }
            startSecondary();
          });
        });

        const result = await Promise.any([primaryPromise, secondaryPromise]);
        if (result && result.trim()) {
          return result.trim();
        }
      } catch (aggErr: any) {
        if (signal.aborted) return '';
        const errs = Array.isArray(aggErr?.errors) ? aggErr.errors : [aggErr];
        lastError = errs[errs.length - 1] || aggErr;
        this.logger.warn(`Hedged voice models (${primary}, ${secondary}) failed: ${lastError?.message}`);
      } finally {
        if (hedgeTimer) clearTimeout(hedgeTimer);
        signal.removeEventListener('abort', onOuterAbort);
      }
    }

    const remaining = models.length >= 2 ? models.slice(2) : models;
    for (const model of remaining) {
      if (signal.aborted) break;
      try {
        const text = await this.streamSingleModel(
          model,
          apiKey,
          messages,
          signal,
          4500,
          () => {
            this.lastFastestModel = model;
            return true;
          },
          onDelta,
        );
        if (text) return text;
      } catch (err: any) {
        if (signal.aborted) return '';
        lastError = err;
        this.logger.warn(`Voice model ${model} fallback: ${err?.message}`);
      }
    }

    throw lastError || new Error('Voice AI models unavailable right now.');
  }
}
