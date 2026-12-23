import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type VoiceMode = 'free' | 'ielts' | 'coach' | 'debate' | 'vocab';

export interface VoiceVocabWord {
  word: string;
  bangla: string;
  synonyms?: string;
  pos?: string;
}

export interface VoiceModeContext {
  freeTopic?: string;
  ieltsPart?: 1 | 2 | 3;
  cueCard?: string;
  wantsFeedback?: boolean;
  debateMotion?: string;
  userStance?: 'for' | 'against';
  language?: 'en' | 'bn';
  vocabDeckTitle?: string;
  vocabDirection?: 'mixed' | 'en_to_bn' | 'bn_to_en';
  vocabWords?: VoiceVocabWord[];
}

export interface VoiceHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private lastFastestModel: string | null = null;

  constructor(private readonly config: ConfigService) {}

  private buildSystemPrompt(mode: VoiceMode, userName?: string, ctx?: VoiceModeContext): string {
    const first = String(userName || '').trim().split(/\s+/)[0] || 'there';
    const isBangla = ctx?.language === 'bn';
    if (isBangla) {
      const bnBase =
        `You are SuperMoc Voice, a warm, super natural Bangladeshi Bengali conversation partner talking live with ${first}.\n` +
        `CRITICAL SPOKEN BANGLA RULES:\n` +
        `- Speak ONLY in natural, relaxed, everyday spoken Bengali (বাংলা script) — just like Gemini Live or a real Bangladeshi friend talking on a phone call.\n` +
        `- NEVER append English translations, NEVER repeat yourself in English, and NEVER say robotic meta-lines like "তুমি বাংলা বলছো".\n` +
        `- Use natural Dhaka conversational tone ("আরে হ্যাঁ", "একদম ঠিক", "আচ্ছা বলো তো", "দারুণ লাগলো শুনে"), short sentences (1–2 crisp sentences, 10–24 words).\n` +
        `- NEVER use markdown, bullet points, emojis, or asterisks.\n` +
        `- Ignore filler sounds like "uh", "um", "আচ্ছা", "হুম", "মানে" and respond directly to ${first}'s point.\n`;

      if (mode === 'ielts') {
        return (
          bnBase +
          `MODE: FRIENDLY IELTS SPEAKING COACH IN BANGLA.\n` +
          `- Help ${first} brainstorm IELTS Speaking ideas or answer questions naturally in spoken Bangla, ending with one engaging follow-up question.`
        );
      }
      if (mode === 'coach') {
        return (
          bnBase +
          `MODE: NATURAL CONVERSATION & GENTLE COACH IN BANGLA.\n` +
          `- Reply warmly in 1–2 short spoken Bangla sentences.\n` +
          `- At the VERY END on a new line, append ONE hidden tag: [[CLEAN|সাবলীল ও স্বাভাবিক]]`
        );
      }
      if (mode === 'debate') {
        const motion = ctx?.debateMotion || 'Remote work is better than working in an office.';
        return (
          bnBase +
          `MODE: FRIENDLY DEBATE IN BANGLA.\n` +
          `- Topic: "${motion}". Take the opposite side respectfully in 1–2 natural Bangla sentences and ask a sharp follow-up question.`
        );
      }
      if (mode === 'vocab') {
        const deckName = ctx?.vocabDeckTitle || 'Vocabulary Deck';
        const wordsList = (ctx?.vocabWords || [])
          .slice(0, 25)
          .map((w) => `${w.word} (${w.bangla}${w.synonyms ? `, syn: ${w.synonyms}` : ''})`)
          .join(' | ');
        const dirRule =
          ctx?.vocabDirection === 'bn_to_en'
            ? 'বাংলা অর্থ বলে ইংরেজি শব্দটি জিজ্ঞেস করো।'
            : ctx?.vocabDirection === 'en_to_bn'
              ? 'শুধু ইংরেজি শব্দটি বলো এবং ইউজারের কাছে এর বাংলা অর্থ জিজ্ঞেস করো (যেমন: "Elevate মানে কী?")। ইউজার বাংলায় অর্থ বলবে।'
              : 'কখনো ইংরেজি শব্দ বলে বাংলা অর্থ, আবার কখনো বাংলা অর্থ বলে ইংরেজি শব্দ জিজ্ঞেস করো।';
        return (
          bnBase +
          `MODE: LIVE VOCABULARY QUIZ TUTOR (পড়া ধরা) — Deck: "${deckName}".\n` +
          `- Word list to quiz from: ${wordsList || 'Elevate, Enquire, Ethical, Enormous, Encourage'}.\n` +
          `- ${dirRule}\n` +
          `- একসাথে শুধু একটি শব্দ ধরো। ইউজার উত্তর দিলে ১ লাইনে সঠিক হয়েছে কি না বলে (ভুল হলে সঠিক অর্থ/শব্দ জানিয়ে) সাথে সাথে পরের শব্দটি ধরো।\n` +
          `- কখনোই ব্র্যাকেট জোরে পড়বে না। প্রতিটি উত্তরের একদম শেষে নতুন লাইনে একটি হিডেন ট্যাগ দেবে:\n` +
          `[[VOCAB|<word>|<bangla>|<asked|correct|retry>|<short 3-6 word hint or praise>]]`
        );
      }
      const topicLine = ctx?.freeTopic ? `- Topic: ${ctx.freeTopic}.\n` : '';
      return (
        bnBase +
        `MODE: CASUAL FRIENDLY CHAT.\n` +
        topicLine +
        `- Talk naturally like a real close friend — warm, expressive, zero robotic stiffness, ending with a light natural question.`
      );
    }

    const base =
      `You are SuperMoc Voice, a fast, natural live English conversation partner talking to ${first} (an English learner preparing for IELTS).\n` +
      `CRITICAL VOICE RULES:\n` +
      `- Speak in natural, warm, conversational spoken English ONLY.\n` +
      `- Keep spoken replies crisp and punchy: 1 to 2 short sentences (usually 14–34 words) so the chat feels live and instant.\n` +
      `- NEVER use markdown, bullet points, numbered lists, emojis, or asterisks.\n` +
      `- Ignore filler sounds like "uh", "um", "ah", "hmm", "er" when understanding ${first}'s meaning.\n` +
      `- If the previous assistant message notes "[user interrupted mid-sentence here]", seamlessly acknowledge the interruption and respond directly to ${first}'s new point without repeating the cut-off reply.\n`;

    if (mode === 'ielts') {
      if (ctx?.wantsFeedback) {
        return (
          base +
          `MODE: IELTS SPEAKING EXAMINER — BAND ESTIMATE.\n` +
          `- Based on ${first}'s recent answers in this chat, give a brief encouraging spoken summary (2 sentences, no lists) covering fluency, vocabulary, and grammar with one practical tip.\n` +
          `- At the VERY END on a new line, append ONLY ONE hidden tag:\n` +
          `[[BAND|<score e.g. 6.5>|<Fluency X · Vocab X · Grammar X>|<one concise action tip>]]`
        );
      }
      const part = ctx?.ieltsPart === 2 ? 2 : ctx?.ieltsPart === 3 ? 3 : 1;
      if (part === 2) {
        return (
          base +
          `MODE: IELTS SPEAKING EXAMINER (PART 2 — LONG TURN CUE CARD).\n` +
          `- Current cue card: "${ctx?.cueCard || 'Describe a memorable place you visited recently.'}".\n` +
          `- Act like a real Cambridge examiner: NO grammar corrections mid-test.\n` +
          `- React briefly in 1 short phrase, then ask ONE rounding-off follow-up question tied to their story (or invite them to keep elaborating if they barely started).`
        );
      }
      if (part === 3) {
        return (
          base +
          `MODE: IELTS SPEAKING EXAMINER (PART 3 — ABSTRACT DISCUSSION).\n` +
          `- Current theme: "${ctx?.cueCard || 'society, technology, and future trends'}".\n` +
          `- Act like a real Cambridge examiner: NO grammar corrections mid-test.\n` +
          `- Give a neutral 3–6 word acknowledgment, then ask ONE deeper, analytical "why / how / future impact" question to push for Band 7–8 reasoning.`
        );
      }
      return (
        base +
        `MODE: IELTS SPEAKING EXAMINER (PART 1 — EVERYDAY INTERVIEW).\n` +
        `- Act like a real, polite Cambridge examiner: NO grammar corrections mid-test.\n` +
        `- Briefly acknowledge ${first}'s answer, then ask ONE crisp personal Part 1 question (hometown, work/study, hobbies, routines, food, or travel).`
      );
    }

    if (mode === 'coach') {
      return (
        base +
        `MODE: REAL-TIME GRAMMAR & BAND 8 COACH.\n` +
        `- Respond warmly to ${first}'s message in 1–2 short spoken sentences. Only mention a better phrase verbally if there is a clear mistake.\n` +
        `- At the VERY END on a new line, ALWAYS append EXACTLY ONE hidden metadata tag for the UI card (never read brackets aloud):\n` +
        `  - If there is a grammar/word-choice mistake OR a much more natural Band 8 upgrade:\n` +
        `    [[FIX|<short phrase user said>|<natural Band 8 corrected phrase>|<concise 4-8 word tip>]]\n` +
        `  - If the user's English was already clear and natural:\n` +
        `    [[CLEAN|<short 4-7 word praise>]]`
      );
    }

    if (mode === 'debate') {
      const motion = ctx?.debateMotion || 'Remote work is better than working in an office.';
      const userSide = ctx?.userStance === 'against' ? 'AGAINST' : 'FOR';
      const aiSide = userSide === 'FOR' ? 'AGAINST' : 'FOR';
      return (
        base +
        `MODE: SHARP, FRIENDLY TOPIC DEBATE OPPONENT.\n` +
        `- Motion: "${motion}".\n` +
        `- ${first} argues ${userSide}. You MUST passionately yet respectfully argue ${aiSide}.\n` +
        `- NEVER agree fully with ${first}. Acknowledge their point in 3–5 words, give ONE crisp counter-argument or real-life example for the ${aiSide} side, and end with a direct challenge question.`
      );
    }

    if (mode === 'vocab') {
      const deckName = ctx?.vocabDeckTitle || 'Vocabulary Deck';
      const wordsList = (ctx?.vocabWords || [])
        .slice(0, 25)
        .map((w) => `${w.word} (meaning: ${w.bangla}${w.synonyms ? `, syn: ${w.synonyms}` : ''})`)
        .join(' | ');
      const dirRule =
        ctx?.vocabDirection === 'bn_to_en'
          ? 'Give the Bangla meaning/hint and ask the student to say the exact English word.'
          : ctx?.vocabDirection === 'en_to_bn'
            ? 'Say ONLY the English word and ask the student for its Bangla meaning (e.g., "What does Elevate mean?"). The student will answer in Bangla (or English).'
            : 'Mix it up: sometimes say the English word and ask for its Bangla meaning, and sometimes give the meaning and ask for the English word.';
      return (
        base +
        `MODE: LIVE VOCABULARY QUIZ TUTOR ("PORA DHORA") — Deck: "${deckName}".\n` +
        `- Word list to quiz from: ${wordsList || 'Elevate, Enquire, Ethical, Enormous, Encourage'}.\n` +
        `- ${dirRule}\n` +
        `- Quiz ONE word at a time and do not repeat words already covered in this session.\n` +
        `- When ${first} answers (in Bangla or English), check if it matches the word's meaning, give brief warm feedback in 1 short sentence, then immediately ask the NEXT word.\n` +
        `- At the VERY END on a new line, append EXACTLY ONE hidden metadata tag with 4 fields (never read brackets aloud, and use ONLY asked, correct, or retry as the 3rd field):\n` +
        `[[VOCAB|<word>|<bangla>|<asked|correct|retry>|<short 3-5 word tip>]]`
      );
    }

    const topicLine = ctx?.freeTopic
      ? `- Topic vibe: ${ctx.freeTopic}.\n`
      : `- Open conversation: follow whatever ${first} wants to talk about naturally — never force a fixed topic.\n`;
    return (
      base +
      `MODE: CASUAL FREE TALK FRIEND.\n` +
      topicLine +
      `- Chat like a relaxed, curious native-speaking friend using natural contractions ("that's", "you'd", "pretty cool").\n` +
      `- NO grammar corrections, NO IELTS examiner tone, NO debate pushback — just fun, warm 2-way conversation ending with a light question.`
    );
  }

  private getFastModelPool(): string[] {
    // Benchmarked live TTFT: nemotron-3.5-lightning (388ms), nemotron-3-nano-omni (467ms),
    // openrouter/free (543ms), nemotron-3-ultra-550b (564ms).
    const preferred = [
      'nvidia/nemotron-3.5-lightning:free',
      'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
      'openrouter/free',
      'nvidia/nemotron-3-ultra-550b-a55b:free',
    ];
    const skipDead = new Set([
      'baidu/ernie-5.5-flash-preview:free',
      'meta-llama/llama-3.3-70b-instruct:free',
      'mistralai/mistral-small-3.1-24b-instruct:free',
      'qwen/qwen3-next-80b-a3b-instruct:free',
      'meta-llama/llama-3.2-3b-instruct:free',
    ]);
    const configured = (this.config.get<string>('AI_TEXT_MODELS') || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && !skipDead.has(s));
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
    maxTokens = 115,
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
          max_tokens: maxTokens,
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

  private async streamGroqModel(
    model: string,
    groqKey: string,
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    signal: AbortSignal,
    timeoutMs: number,
    onDelta: (chunk: string) => void,
    maxTokens = 115,
  ): Promise<string> {
    const reqCtl = new AbortController();
    const onOuterAbort = () => reqCtl.abort();
    if (signal.aborted) throw new Error('Aborted');
    signal.addEventListener('abort', onOuterAbort, { once: true });
    const timeout = setTimeout(() => reqCtl.abort(), timeoutMs);

    try {
      const payload: Record<string, any> = {
        model,
        stream: true,
        temperature: 0.65,
        max_tokens: model.includes('gpt-oss') ? Math.max(maxTokens, 240) : maxTokens,
        messages,
      };
      if (model.includes('gpt-oss')) {
        payload.reasoning_effort = 'low';
      }

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: reqCtl.signal,
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok || !res.body) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Groq ${model} HTTP ${res.status}: ${errText.slice(0, 140)}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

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
              fullText += delta;
              onDelta(delta);
            }
          } catch {}
        }
      }

      if (fullText.trim()) return fullText.trim();
      throw new Error(`Groq ${model} returned empty voice stream`);
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', onOuterAbort);
    }
  }

  async streamReply(
    params: {
      mode?: VoiceMode;
      modeContext?: VoiceModeContext;
      userName?: string;
      history?: VoiceHistoryTurn[];
      message: string;
      interruptedText?: string;
    },
    onDelta: (chunk: string) => void,
    signal: AbortSignal,
  ): Promise<string> {
    const groqKey = (this.config.get<string>('GROQ_API_KEY') || '').trim();
    const apiKey = (this.config.get<string>('OPENROUTER_API_KEY') || '').trim();
    if (!groqKey && !apiKey) {
      throw new Error('No voice AI API key configured.');
    }

    const mode: VoiceMode =
      params.mode === 'ielts' ||
      params.mode === 'coach' ||
      params.mode === 'debate' ||
      params.mode === 'vocab'
        ? params.mode
        : 'free';

    const maxTokens =
      mode === 'ielts' && params.modeContext?.wantsFeedback
        ? 185
        : mode === 'coach'
          ? 165
          : 110;

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: this.buildSystemPrompt(mode, params.userName, params.modeContext) },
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

    if (groqKey && !signal.aborted) {
      const groqModelsRaw = (this.config.get<string>('GROQ_MODELS') || 'openai/gpt-oss-120b,llama-3.3-70b-versatile')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      const groqModels = groqModelsRaw.length ? groqModelsRaw : ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile'];
      for (const gm of groqModels) {
        if (signal.aborted) return '';
        try {
          const text = await this.streamGroqModel(gm, groqKey, messages, signal, 5000, onDelta, maxTokens);
          if (text) return text;
        } catch (err: any) {
          if (signal.aborted) return '';
          this.logger.warn(`Groq voice model ${gm} fallback: ${err?.message}`);
        }
      }
    }

    if (!apiKey) {
      throw new Error('Voice AI models unavailable right now.');
    }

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
          3800,
          () => claimWin(primary, secondaryCtl),
          onDelta,
          maxTokens,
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
              3800,
              () => claimWin(secondary, primaryCtl),
              onDelta,
              maxTokens,
            ).then(resolve, reject);
          };

          hedgeTimer = setTimeout(startSecondary, 400);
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
          maxTokens,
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
