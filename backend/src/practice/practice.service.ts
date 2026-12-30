import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeckOrigin, PracticeKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { parsePracticeMarkdown } from './md-parser';

function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizePhrase(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[.,!?;:'"“”‘’()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sentenceUsesWordOrSynonym(
  sentence: string,
  targetText: string,
  synonyms?: string | null,
): boolean {
  const normalizedSent = normalizePhrase(sentence);
  if (!normalizedSent) return false;

  const candidates = [
    targetText,
    ...String(synonyms || '')
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  ];

  return candidates.some((raw) => {
    const clean = normalizePhrase(raw);
    if (!clean) return false;
    if (normalizedSent.includes(clean)) return true;
    const words = clean.split(' ').filter(Boolean);
    if (words.length !== 1) return false;
    const token = words[0];
    const stem = token.length >= 5 ? token.slice(0, Math.max(4, token.length - 2)) : token;
    const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|\\s)${escaped}`).test(normalizedSent);
  });
}

@Injectable()
export class PracticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  private normalizeKind(raw: string): PracticeKind {
    const up = String(raw || '').trim().toUpperCase();
    if (up === 'VOCABULARY' || up === 'VOCAB') return PracticeKind.VOCABULARY;
    if (up === 'PARAPHRASE' || up === 'PARA') return PracticeKind.PARAPHRASE;
    throw new BadRequestException('Invalid practice kind. Use VOCABULARY or PARAPHRASE.');
  }

  private build7DaySeries(
    records: Array<{ clearedDate: string; kind: PracticeKind }>,
  ) {
    const days: Array<{
      date: string;
      label: string;
      vocab: number;
      paraphrase: number;
      total: number;
    }> = [];
    const dayMap = new Map<string, { vocab: number; paraphrase: number }>();

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ymd = formatLocalYmd(d);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      dayMap.set(ymd, { vocab: 0, paraphrase: 0 });
      days.push({ date: ymd, label, vocab: 0, paraphrase: 0, total: 0 });
    }

    for (const r of records) {
      const bucket = dayMap.get(r.clearedDate);
      if (!bucket) continue;
      if (r.kind === PracticeKind.VOCABULARY) bucket.vocab += 1;
      else bucket.paraphrase += 1;
    }

    for (const d of days) {
      const b = dayMap.get(d.date)!;
      d.vocab = b.vocab;
      d.paraphrase = b.paraphrase;
      d.total = b.vocab + b.paraphrase;
    }

    return days;
  }

  async getUserOverview(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, dailyVocabTarget: true, dailyParaTarget: true },
    });
    if (!user) throw new NotFoundException('Student user not found');

    const [vocabItemsTotal, paraItemsTotal, progressRows] = await Promise.all([
      this.prisma.practiceItem.count({
        where: {
          deck: {
            kind: PracticeKind.VOCABULARY,
            OR: [{ origin: DeckOrigin.ADMIN }, { userId }],
          },
        },
      }),
      this.prisma.practiceItem.count({
        where: {
          deck: {
            kind: PracticeKind.PARAPHRASE,
            OR: [{ origin: DeckOrigin.ADMIN }, { userId }],
          },
        },
      }),
      this.prisma.userPracticeProgress.findMany({
        where: { userId },
        include: {
          item: {
            include: {
              deck: { select: { kind: true } },
            },
          },
        },
      }),
    ]);

    const today = formatLocalYmd(new Date());
    let vocabCompleted = 0;
    let paraCompleted = 0;
    let vocabToday = 0;
    let paraToday = 0;

    const chartSource = progressRows.map((p) => {
      const kind = p.item.deck.kind;
      if (kind === PracticeKind.VOCABULARY) {
        vocabCompleted += 1;
        if (p.clearedDate === today) vocabToday += 1;
      } else {
        paraCompleted += 1;
        if (p.clearedDate === today) paraToday += 1;
      }
      return { clearedDate: p.clearedDate, kind };
    });

    return {
      today,
      vocab: {
        totalItems: vocabItemsTotal,
        completed: vocabCompleted,
        todayCleared: vocabToday,
        dailyTarget: user.dailyVocabTarget || 10,
      },
      paraphrase: {
        totalItems: paraItemsTotal,
        completed: paraCompleted,
        todayCleared: paraToday,
        dailyTarget: user.dailyParaTarget || 10,
      },
      series7d: this.build7DaySeries(chartSource),
    };
  }

  async getWorkspaceData(params: { kindRaw: string; userId: number; deckId?: number }) {
    const kind = this.normalizeKind(params.kindRaw);
    const user = await this.prisma.user.findUnique({
      where: { id: params.userId },
      select: { id: true, dailyVocabTarget: true, dailyParaTarget: true },
    });
    if (!user) throw new NotFoundException('Student user not found');

    const decks = await this.prisma.practiceDeck.findMany({
      where: {
        kind,
        OR: [{ origin: DeckOrigin.ADMIN }, { userId: params.userId }],
      },
      orderBy: [{ origin: 'asc' }, { createdAt: 'asc' }],
      include: {
        items: {
          orderBy: { serialNumber: 'asc' },
          include: {
            progress: {
              where: { userId: params.userId },
              take: 1,
            },
          },
        },
      },
    });

    const filteredDecks = params.deckId
      ? decks.filter((d) => d.id === params.deckId)
      : decks;

    // Flatten strictly in serial deck + item order (1..N)
    let serialCounter = 1;
    const flatItems = filteredDecks.flatMap((d) =>
      d.items.map((it) => {
        const prog = it.progress[0] || null;
        return {
          id: it.id,
          deckId: d.id,
          deckTitle: d.title,
          deckOrigin: d.origin,
          serialNumber: serialCounter++,
          deckSerialNumber: it.serialNumber,
          promptText: it.promptText,
          targetText: it.targetText,
          banglaMeaning: it.banglaMeaning,
          synonyms: it.synonyms,
          antonyms: it.antonyms,
          exampleNote: it.exampleNote,
          completed: Boolean(prog),
          typedWord: prog?.typedWord || '',
          writtenSentence: prog?.writtenSentence || '',
          clearedDate: prog?.clearedDate || null,
          completedAt: prog?.completedAt || null,
        };
      }),
    );

    const allProgressForKind = await this.prisma.userPracticeProgress.findMany({
      where: {
        userId: params.userId,
        item: { deck: { kind } },
      },
      select: { clearedDate: true, itemId: true },
    });

    const today = formatLocalYmd(new Date());
    const todayCleared = allProgressForKind.filter((r) => r.clearedDate === today).length;
    const dailyTarget =
      kind === PracticeKind.VOCABULARY
        ? user.dailyVocabTarget || 10
        : user.dailyParaTarget || 10;

    return {
      kind,
      today,
      dailyTarget,
      todayCleared,
      totalCompleted: flatItems.filter((i) => i.completed).length,
      totalItems: flatItems.length,
      decks: decks.map((d) => ({
        id: d.id,
        title: d.title,
        description: d.description,
        origin: d.origin,
        kind: d.kind,
        itemCount: d.items.length,
        completedCount: d.items.filter((it) => it.progress.length > 0).length,
        createdAt: d.createdAt,
      })),
      items: flatItems,
      series7d: this.build7DaySeries(
        allProgressForKind.map((r) => ({ clearedDate: r.clearedDate, kind })),
      ),
    };
  }

  async updateDailyTarget(params: { userId: number; kindRaw: string; target: number }) {
    const kind = this.normalizeKind(params.kindRaw);
    const target = Math.min(50, Math.max(1, Math.round(Number(params.target) || 10)));
    await this.prisma.user.update({
      where: { id: params.userId },
      data:
        kind === PracticeKind.VOCABULARY
          ? { dailyVocabTarget: target }
          : { dailyParaTarget: target },
    });
    return { kind, dailyTarget: target };
  }

  async createDeckFromMarkdown(params: {
    kindRaw: string;
    origin: DeckOrigin;
    userId?: number | null;
    title: string;
    description?: string;
    markdown: string;
  }) {
    const kind = this.normalizeKind(params.kindRaw);
    const title = String(params.title || '').trim();
    if (!title) throw new BadRequestException('Deck title is required.');

    const parsed = parsePracticeMarkdown(params.markdown, kind);
    if (!parsed.length) {
      throw new BadRequestException(
        'Could not parse any items from the Markdown file. Please check the format guide.',
      );
    }

    const created = await this.prisma.practiceDeck.create({
      data: {
        kind,
        origin: params.origin,
        userId: params.origin === DeckOrigin.CUSTOM ? Number(params.userId) : null,
        title,
        description: params.description?.trim() || null,
        sourceMarkdown: params.markdown,
        items: {
          create: parsed.map((entry) => ({
            serialNumber: entry.serialNumber,
            promptText: entry.promptText,
            targetText: entry.targetText,
            banglaMeaning: entry.banglaMeaning,
            synonyms: entry.synonyms,
            antonyms: entry.antonyms,
            exampleNote: entry.exampleNote,
          })),
        },
      },
      include: { items: true },
    });

    return {
      deck: created,
      importedCount: created.items.length,
    };
  }

  async addManualItem(params: {
    kindRaw: string;
    origin: DeckOrigin;
    userId?: number | null;
    deckId?: number;
    deckTitle?: string;
    promptText: string;
    targetText?: string;
    banglaMeaning: string;
    synonyms?: string;
    antonyms?: string;
    exampleNote?: string;
  }) {
    const kind = this.normalizeKind(params.kindRaw);
    const promptText = String(params.promptText || '').trim();
    const targetText = String(params.targetText || promptText).trim();
    const banglaMeaning = String(params.banglaMeaning || '').trim();

    if (!promptText) throw new BadRequestException('Word / original phrase is required.');
    if (kind === PracticeKind.PARAPHRASE && !targetText) {
      throw new BadRequestException('Paraphrase version is required.');
    }
    if (!banglaMeaning) throw new BadRequestException('Bangla meaning is required.');

    let deckId = params.deckId ? Number(params.deckId) : undefined;
    if (deckId) {
      const existingDeck = await this.prisma.practiceDeck.findUnique({ where: { id: deckId } });
      if (!existingDeck) throw new NotFoundException('Target deck not found.');
      if (existingDeck.kind !== kind) throw new BadRequestException('Deck type mismatch.');
      if (params.origin === DeckOrigin.CUSTOM && (existingDeck.origin !== DeckOrigin.CUSTOM || existingDeck.userId !== params.userId)) {
        throw new ForbiddenException('You can only add items to your own custom decks.');
      }
    } else {
      const defaultTitle =
        String(params.deckTitle || '').trim() ||
        (params.origin === DeckOrigin.ADMIN
          ? `Admin ${kind === PracticeKind.VOCABULARY ? 'Vocabulary' : 'Paraphrase'} Bank`
          : `My Custom ${kind === PracticeKind.VOCABULARY ? 'Vocabulary' : 'Paraphrase'}`);

      const foundDefault = await this.prisma.practiceDeck.findFirst({
        where: {
          kind,
          origin: params.origin,
          userId: params.origin === DeckOrigin.CUSTOM ? Number(params.userId) : null,
          title: defaultTitle,
        },
      });

      if (foundDefault) {
        deckId = foundDefault.id;
      } else {
        const createdDeck = await this.prisma.practiceDeck.create({
          data: {
            kind,
            origin: params.origin,
            userId: params.origin === DeckOrigin.CUSTOM ? Number(params.userId) : null,
            title: defaultTitle,
          },
        });
        deckId = createdDeck.id;
      }
    }

    const lastItem = await this.prisma.practiceItem.findFirst({
      where: { deckId },
      orderBy: { serialNumber: 'desc' },
    });
    const nextSerial = (lastItem?.serialNumber || 0) + 1;

    const item = await this.prisma.practiceItem.create({
      data: {
        deckId,
        serialNumber: nextSerial,
        promptText,
        targetText,
        banglaMeaning,
        synonyms: params.synonyms?.trim() || null,
        antonyms: params.antonyms?.trim() || null,
        exampleNote: params.exampleNote?.trim() || null,
      },
    });

    return { item, deckId };
  }

  private async runSentenceValidation(item: any, sentenceRaw: string): Promise<{
    valid: boolean;
    issue: string;
    corrected: string;
  }> {
    const sentence = String(sentenceRaw || '').trim();
    const alphaWords = (sentence.toLowerCase().match(/[a-z]+/g) || []).filter(Boolean);
    const uniqueWords = new Set(alphaWords);

    if (alphaWords.length < 3 || uniqueWords.size < 3) {
      return {
        valid: false,
        issue: 'কমপক্ষে ৩টি ভিন্ন অর্থপূর্ণ ইংরেজি শব্দ দিয়ে একটি পূর্ণাঙ্গ বাক্য লিখুন।',
        corrected: '',
      };
    }

    if (item.deck.kind === PracticeKind.VOCABULARY) {
      if (!sentenceUsesWordOrSynonym(sentence, item.targetText, item.synonyms)) {
        return {
          valid: false,
          issue: item.synonyms
            ? `আপনার বাক্যে "${item.targetText}" অথবা এর যেকোনো একটি synonym (${item.synonyms}) ব্যবহার করুন।`
            : `আপনার বাক্যে "${item.targetText}" শব্দটি ব্যবহার করুন।`,
          corrected: '',
        };
      }
    }

    try {
      const aiRes = await this.ai.verifyPracticeSentence({
        kind: item.deck.kind,
        promptText: item.promptText,
        targetText: item.targetText,
        banglaMeaning: item.banglaMeaning,
        synonyms: item.synonyms,
        sentence,
      });
      return aiRes;
    } catch {
      // Offline / rate-limit deterministic fallback so broken grammar/typos still do not pass unchecked
      const commonTypos = /\b(ma|teh|becuase|recieve|seperate|definately|occured|untill|wich|alot|improtant)\b/i;
      const hasBasicVerb =
        /\b(is|am|are|was|were|be|been|being|has|have|had|do|does|did|can|could|will|would|shall|should|may|might|must|seem|seems|seemed|become|becomes|became|remain|remains|remained|make|makes|made|need|needs|needed|play|plays|played|help|helps|helped|improve|improves|improved|reduce|reduces|reduced|increase|increases|increased|cause|causes|caused|create|creates|created|feel|feels|felt|look|looks|looked|think|thinks|thought|believe|believes|believed|know|knows|knew|use|uses|used|show|shows|showed|give|gives|gave|take|takes|took|get|gets|got|work|works|worked|go|goes|went|come|comes|came|say|says|said|stay|stays|stayed|affect|affects|affected|allow|allows|allowed|require|requires|required)\b/i.test(
          sentence,
        );
      if (commonTypos.test(sentence)) {
        return {
          valid: false,
          issue: 'বাক্যে বানান ভুল বা টাইপো আছে — অনুগ্রহ করে বানান ঠিক করে আবার লিখুন।',
          corrected: '',
        };
      }
      if (!hasBasicVerb) {
        return {
          valid: false,
          issue: 'বাক্যটি অসম্পূর্ণ মনে হচ্ছে (সঠিক verb বা গঠন নেই) — একটি সম্পূর্ণ ও সঠিক ইংরেজি বাক্য লিখুন।',
          corrected: '',
        };
      }
      return { valid: true, issue: '', corrected: '' };
    }
  }

  async checkPracticeSentence(params: {
    itemId: number;
    userId: number;
    writtenSentence: string;
  }) {
    const item = await this.prisma.practiceItem.findUnique({
      where: { id: params.itemId },
      include: { deck: true },
    });
    if (!item) throw new NotFoundException('Practice item not found');
    if (item.deck.origin === DeckOrigin.CUSTOM && item.deck.userId !== params.userId) {
      throw new ForbiddenException('Not authorized for this custom item');
    }
    return this.runSentenceValidation(item, params.writtenSentence);
  }

  async suggestSentences(itemId: number) {
    const item = await this.prisma.practiceItem.findUnique({
      where: { id: itemId },
      include: { deck: true },
    });
    if (!item) throw new NotFoundException('Practice item not found');
    return this.ai.suggestPracticeSentences({
      kind: item.deck.kind,
      promptText: item.promptText,
      targetText: item.targetText,
      banglaMeaning: item.banglaMeaning,
      synonyms: item.synonyms,
      exampleNote: item.exampleNote,
    });
  }

  async completePracticeItem(params: {
    itemId: number;
    userId: number;
    typedWord: string;
    writtenSentence: string;
    clearedDate?: string;
  }) {
    const item = await this.prisma.practiceItem.findUnique({
      where: { id: params.itemId },
      include: { deck: true },
    });
    if (!item) throw new NotFoundException('Practice item not found');
    if (item.deck.origin === DeckOrigin.CUSTOM && item.deck.userId !== params.userId) {
      throw new ForbiddenException('Not authorized for this custom item');
    }

    const typedClean = normalizePhrase(params.typedWord);
    const expectedClean = normalizePhrase(item.targetText);
    if (!typedClean || typedClean !== expectedClean) {
      throw new BadRequestException(
        item.deck.kind === PracticeKind.VOCABULARY
          ? `Please type "${item.targetText}" accurately in the practice word box.`
          : `Please type the target paraphrase accurately before saving.`,
      );
    }

    const sentence = String(params.writtenSentence || '').trim();
    const check = sentence
      ? await this.runSentenceValidation(item, sentence)
      : { valid: true, issue: '', corrected: '' };
    if (!check.valid) {
      return {
        saved: false,
        check,
      };
    }

    const dateStr =
      params.clearedDate && /^\d{4}-\d{2}-\d{2}$/.test(params.clearedDate)
        ? params.clearedDate
        : formatLocalYmd(new Date());

    const saved = await this.prisma.userPracticeProgress.upsert({
      where: {
        userId_itemId: { userId: params.userId, itemId: item.id },
      },
      update: {
        typedWord: params.typedWord.trim(),
        writtenSentence: sentence,
        clearedDate: dateStr,
        completedAt: new Date(),
      },
      create: {
        userId: params.userId,
        itemId: item.id,
        typedWord: params.typedWord.trim(),
        writtenSentence: sentence,
        clearedDate: dateStr,
      },
    });

    return { saved: true, progress: saved, check };
  }

  async deleteUserCustomDeck(deckId: number, userId: number) {
    const deck = await this.prisma.practiceDeck.findUnique({ where: { id: deckId } });
    if (!deck) throw new NotFoundException('Deck not found');
    if (deck.origin !== DeckOrigin.CUSTOM || deck.userId !== userId) {
      throw new ForbiddenException('You can only delete your own custom decks.');
    }
    await this.prisma.practiceDeck.delete({ where: { id: deckId } });
    return { deleted: true, id: deckId };
  }

  async listAllDecksForAdmin(kindRaw?: string) {
    const where = kindRaw ? { kind: this.normalizeKind(kindRaw) } : {};
    const decks = await this.prisma.practiceDeck.findMany({
      where,
      orderBy: [{ origin: 'asc' }, { createdAt: 'desc' }],
      include: {
        user: { select: { id: true, name: true, phone: true } },
        _count: { select: { items: true } },
        items: {
          orderBy: { serialNumber: 'asc' },
          take: 5,
          select: { id: true, serialNumber: true, promptText: true, targetText: true, banglaMeaning: true },
        },
      },
    });

    const totalCompletions = await this.prisma.userPracticeProgress.count();
    return { decks, totalCompletions };
  }

  async adminDeleteDeck(deckId: number) {
    const deck = await this.prisma.practiceDeck.findUnique({ where: { id: deckId } });
    if (!deck) throw new NotFoundException('Deck not found');
    await this.prisma.practiceDeck.delete({ where: { id: deckId } });
    return { deleted: true, id: deckId };
  }
}
