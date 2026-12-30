import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { CloudStorageService } from '../storage/cloud-storage.service';
import { TestModule, TestOrigin } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

export interface UploadedAudioMeta {
  title: string;
  fileUrl: string;
  durationSec: number;
  partNumber: number;
  sortOrder: number;
}

@Injectable()
export class TestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly cloudStorage: CloudStorageService,
  ) {}

  private slugify(text: string): string {
    return (
      String(text || 'book')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) || 'book'
    );
  }

  private async resolveOrCreateBook(bookTitle?: string, sourceKind: 'PDF' | 'MARKDOWN' = 'MARKDOWN', sourceFile?: string) {
    const clean = String(bookTitle || '').trim();
    if (!clean) return null;
    const baseSlug = this.slugify(clean);
    const existing = await this.prisma.book.findUnique({ where: { slug: baseSlug } });
    if (existing) {
      if (sourceFile && sourceFile !== existing.sourceFile) {
        return this.prisma.book.update({
          where: { id: existing.id },
          data: { sourceFile, sourceKind },
        });
      }
      return existing;
    }
    return this.prisma.book.create({
      data: {
        title: clean,
        slug: baseSlug,
        sourceKind,
        sourceFile: sourceFile || null,
        isPublished: true,
      },
    });
  }

  private async readBookMarkdownFile(sourceFile?: string | null): Promise<{ mdText: string; fileName: string }> {
    if (!sourceFile) {
      throw new NotFoundException('No saved Markdown file found for this book.');
    }
    if (sourceFile.startsWith('http://') || sourceFile.startsWith('https://')) {
      const res = await fetch(sourceFile);
      if (!res.ok) {
        throw new NotFoundException('Saved Markdown file could not be downloaded from cloud storage.');
      }
      const mdText = await res.text();
      const rawName = decodeURIComponent(path.basename(new URL(sourceFile).pathname));
      const cleanName = rawName.replace(/^\d+-[a-z0-9]+-/, '') || rawName || 'book.md';
      return { mdText, fileName: cleanName };
    }
    const sourcesRoot = path.resolve(process.cwd(), 'uploads', 'sources');
    const rel = String(sourceFile).replace(/^\/+/, '');
    const resolved = path.resolve(process.cwd(), rel);
    if (!resolved.startsWith(sourcesRoot + path.sep) || !fs.existsSync(resolved)) {
      throw new NotFoundException('Saved Markdown file is missing on disk.');
    }
    const rawName = path.basename(resolved);
    const cleanName = rawName.replace(/^\d+-[a-z0-9]+-/, '') || rawName;
    return {
      mdText: fs.readFileSync(resolved, 'utf8'),
      fileName: cleanName,
    };
  }

  async getBookMarkdown(bookId: number) {
    const book = await this.prisma.book.findUnique({
      where: { id: bookId },
      include: {
        tests: {
          select: { id: true, testNumber: true, module: true, title: true },
          orderBy: [{ testNumber: 'asc' }, { module: 'asc' }],
        },
      },
    });
    if (!book) throw new NotFoundException('Book not found');
    const { mdText, fileName } = await this.readBookMarkdownFile(book.sourceFile);
    return {
      bookId: book.id,
      bookTitle: book.title,
      sourceFile: book.sourceFile,
      fileName,
      byteLength: Buffer.byteLength(mdText, 'utf8'),
      mdText,
      existingTests: book.tests,
    };
  }

  async resolveSavedMarkdownForPrepare(sourceBookId: number) {
    const book = await this.prisma.book.findUnique({ where: { id: sourceBookId } });
    if (!book) throw new NotFoundException('Selected book not found');
    const { mdText } = await this.readBookMarkdownFile(book.sourceFile);
    return {
      mdText,
      bookTitle: book.title,
      sourceFileUrl: book.sourceFile || undefined,
    };
  }

  async listBooks() {
    return this.prisma.book.findMany({
      where: { isPublished: true },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        tests: {
          where: { isPublic: true },
          select: {
            id: true,
            title: true,
            testNumber: true,
            module: true,
            origin: true,
            durationSec: true,
            createdAt: true,
          },
          orderBy: [{ testNumber: 'asc' }, { module: 'asc' }],
        },
      },
    });
  }

  async listTests(filter: { origin?: string; module?: string; bookId?: number; q?: string; includePrivate?: boolean }) {
    const where: any = {};
    if (!filter.includePrivate) {
      where.isPublic = true;
    }
    if (filter.origin === 'LIBRARY' || filter.origin === 'CUSTOM') {
      where.origin = filter.origin as TestOrigin;
    }
    if (
      filter.module === 'LISTENING' ||
      filter.module === 'READING' ||
      filter.module === 'WRITING' ||
      filter.module === 'SPEAKING'
    ) {
      where.module = filter.module as TestModule;
    }
    if (filter.bookId) where.bookId = Number(filter.bookId);
    if (filter.q) {
      where.title = { contains: filter.q };
    }

    const rows = await this.prisma.mockTest.findMany({
      where,
      orderBy: [{ origin: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        bookId: true,
        testNumber: true,
        module: true,
        title: true,
        origin: true,
        isPublic: true,
        durationSec: true,
        reviewSec: true,
        createdAt: true,
        updatedAt: true,
        book: { select: { id: true, title: true, slug: true } },
        audioTracks: { select: { id: true, partNumber: true, durationSec: true }, orderBy: { sortOrder: 'asc' } },
        assets: { select: { id: true, partNumber: true, kind: true }, orderBy: { sortOrder: 'asc' } },
        _count: { select: { attempts: true } },
      },
    });

    return rows.map((rest) => ({
      ...rest,
      hasAnswerKey: true,
    }));
  }

  async getTestById(id: number, includeKey = false, userId?: number) {
    const test = await this.prisma.mockTest.findUnique({
      where: { id },
      include: {
        book: true,
        audioTracks: { orderBy: { sortOrder: 'asc' } },
        assets: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!test) throw new NotFoundException('Mock test not found');
    if (!test.isPublic) {
      if (!userId) {
        throw new ForbiddenException('This 10 Minute School content is private. Please request access from your dashboard.');
      }
      const user = await this.prisma.user.findUnique({
        where: { id: Number(userId) },
        select: { tenMinStatus: true },
      });
      if (user?.tenMinStatus !== 'APPROVED') {
        throw new ForbiddenException('Your 10 Minute School access has not been approved yet.');
      }
    }
    if (!includeKey) {
      const { answerKeyJson: _hidden, ...safe } = test;
      return { ...safe, hasAnswerKey: !!test.answerKeyJson };
    }
    return { ...test, hasAnswerKey: !!test.answerKeyJson };
  }

  async getTenMinStatus(userId: number) {
    if (!userId || Number.isNaN(Number(userId))) {
      return { status: 'NONE', offeredAt: null, requestedAt: null, approvedAt: null };
    }
    const user = await this.prisma.user.findUnique({
      where: { id: Number(userId) },
      select: {
        id: true,
        tenMinStatus: true,
        tenMinOfferedAt: true,
        tenMinRequestedAt: true,
        tenMinApprovedAt: true,
      },
    });
    if (!user) {
      return { status: 'NONE', offeredAt: null, requestedAt: null, approvedAt: null };
    }
    return {
      status: user.tenMinStatus,
      offeredAt: user.tenMinOfferedAt,
      requestedAt: user.tenMinRequestedAt,
      approvedAt: user.tenMinApprovedAt,
    };
  }

  async requestTenMinAccess(userId: number) {
    if (!userId || Number.isNaN(Number(userId))) {
      throw new BadRequestException('Valid userId is required.');
    }
    const user = await this.prisma.user.findUnique({ where: { id: Number(userId) } });
    if (!user) throw new NotFoundException('User account not found.');
    if (user.tenMinStatus === 'NONE') {
      throw new ForbiddenException('10 Minute School access has not been offered to this account yet.');
    }
    if (user.tenMinStatus === 'APPROVED') {
      return {
        status: user.tenMinStatus,
        offeredAt: user.tenMinOfferedAt,
        requestedAt: user.tenMinRequestedAt,
        approvedAt: user.tenMinApprovedAt,
      };
    }
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        tenMinStatus: 'REQUESTED',
        tenMinRequestedAt: new Date(),
      },
    });
    await this.prisma.trafficEvent.create({
      data: {
        eventType: 'TEN_MIN_REQUEST',
        path: '/hub',
        userId: user.id,
        studentName: user.name,
      },
    });
    return {
      status: updated.tenMinStatus,
      offeredAt: updated.tenMinOfferedAt,
      requestedAt: updated.tenMinRequestedAt,
      approvedAt: updated.tenMinApprovedAt,
    };
  }

  async getTenMinModules(userId: number) {
    if (!userId || Number.isNaN(Number(userId))) {
      throw new ForbiddenException('Sign in required to access 10 Minute School modules.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: Number(userId) },
      select: { id: true, name: true, tenMinStatus: true },
    });
    if (!user || user.tenMinStatus !== 'APPROVED') {
      throw new ForbiddenException('10 Minute School modules require admin approval.');
    }

    const books = await this.prisma.book.findMany({
      where: { slug: { startsWith: '10ms-' } },
      orderBy: { slug: 'asc' },
      include: {
        tests: {
          orderBy: [{ testNumber: 'asc' }, { id: 'asc' }],
          include: {
            audioTracks: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });

    const attempts = await this.prisma.testAttempt.findMany({
      where: {
        userId: Number(userId),
        status: 'COMPLETED',
        mockTest: { book: { slug: { startsWith: '10ms-' } } },
      },
      orderBy: { completedAt: 'desc' },
      select: {
        id: true,
        mockTestId: true,
        rawScore: true,
        totalQuestions: true,
        completedAt: true,
      },
    });

    const latestByTest = new Map<number, (typeof attempts)[number]>();
    for (const a of attempts) {
      if (!latestByTest.has(a.mockTestId)) latestByTest.set(a.mockTestId, a);
    }

    const mapTests = (testsList: any[]) =>
      testsList.map(({ answerKeyJson, ...rest }) => {
        const answers = (answerKeyJson as any)?.answers || {};
        const qCount = Object.keys(answers).length;
        const latest = latestByTest.get(rest.id) || null;
        return {
          ...rest,
          questionCount: qCount,
          hasAnswerKey: qCount > 0,
          latestAttempt: latest,
        };
      });

    const bySlug = new Map(books.map((b) => [b.slug, b]));
    const l2Main = bySlug.get('10ms-lecture-2');
    const l2Comp = bySlug.get('10ms-lecture-2-completion');
    const l3Main = bySlug.get('10ms-lecture-3');
    const l4Main = bySlug.get('10ms-lecture-4');
    const l5Main = bySlug.get('10ms-lecture-5');
    const l5Extra = bySlug.get('10ms-lecture-5-extra');
    const l6Main = bySlug.get('10ms-lecture-6');
    const l7Main = bySlug.get('10ms-lecture-7');
    const l7Extra = bySlug.get('10ms-lecture-7-extra');
    const l8Main = bySlug.get('10ms-lecture-8');

    const lectures = [
      {
        id: 'lecture-2',
        number: 2,
        title: 'Lecture 2 · Listening Part 1',
        topic: 'Form & Note Completion',
        subtitle: 'Class practice dialogues plus extra Listening Completion drills',
        categories: [
          {
            id: 'l2-practice',
            label: 'Class Practice',
            badge: 'Form Completion',
            description: 'Lecture 2 Part 1 guided form & note completion sets',
            tests: l2Main ? mapTests(l2Main.tests) : [],
          },
          {
            id: 'l2-completion',
            label: 'Listening Completion',
            badge: 'Extra Practice',
            description: 'Additional Listening Completion homework drills with matched audio',
            tests: l2Comp ? mapTests(l2Comp.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
      {
        id: 'lecture-3',
        number: 3,
        title: 'Lecture 3 · Table Completion',
        topic: 'Listening Table Completion',
        subtitle: 'Structured table & mixed note completion practices across Listening Parts 1–3',
        categories: [
          {
            id: 'l3-practice',
            label: 'Class Practice',
            badge: 'Table Completion',
            description: 'Lecture 3 table completion practice sets',
            tests: l3Main ? mapTests(l3Main.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
      {
        id: 'lecture-4',
        number: 4,
        title: 'Lecture 4 · Sentence, Summary & Gap Fill',
        topic: 'Sentence, Summary & Gap Fill',
        subtitle: 'Short answer, sentence completion, summary completion & table note practices',
        categories: [
          {
            id: 'l4-practice',
            label: 'Class Practice',
            badge: 'Gap Fill & Summary',
            description: 'Lecture 4 sentence, summary, short-answer & gap fill practice sets',
            tests: l4Main ? mapTests(l4Main.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
      {
        id: 'lecture-5',
        number: 5,
        title: 'Lecture 5 · MCQ',
        topic: 'Multiple Choice Questions',
        subtitle: 'Class MCQ practices plus extra MCQ, multi-select & matching drills',
        categories: [
          {
            id: 'l5-practice',
            label: 'Class Practice',
            badge: 'MCQ',
            description: 'Lecture 5 multiple choice question class practice sets (IV–XIII)',
            tests: l5Main ? mapTests(l5Main.tests) : [],
          },
          {
            id: 'l5-extra',
            label: 'Extra MCQ Practice',
            badge: 'Extra Practice',
            description: 'Additional MCQ, multi-select & matching drills with matched audio',
            tests: l5Extra ? mapTests(l5Extra.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
      {
        id: 'lecture-6',
        number: 6,
        title: 'Lecture 6 · Map & Diagram',
        topic: 'Map & Plan Labelling',
        subtitle: 'Listening map, floor plan & diagram labelling practice sets with audio',
        categories: [
          {
            id: 'l6-practice',
            label: 'Map & Diagram Practice',
            badge: 'Map Labelling',
            description: 'Lecture 6 map, floor plan & station layout labelling sets (1–5)',
            tests: l6Main ? mapTests(l6Main.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
      {
        id: 'lecture-7',
        number: 7,
        title: 'Lecture 7 · Matching Information',
        topic: 'Matching Information',
        subtitle: 'Class matching practices (1–5) plus extra Matching Information drills (6–10)',
        categories: [
          {
            id: 'l7-practice',
            label: 'Class Practice',
            badge: 'Matching Info',
            description: 'Lecture 7 matching information & multi-select sets (1–5)',
            tests: l7Main ? mapTests(l7Main.tests) : [],
          },
          {
            id: 'l7-extra',
            label: 'Extra Matching Practice',
            badge: 'Extra Practice',
            description: 'Additional Matching Information listening drills (6–10) with matched audio',
            tests: l7Extra ? mapTests(l7Extra.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
      {
        id: 'lecture-8',
        number: 8,
        title: 'Lecture 8 · Flowchart Completion',
        topic: 'Flowchart Completion',
        subtitle: 'Listening flowchart completion practice sets (1–5) with QR audio & vector flowcharts',
        categories: [
          {
            id: 'l8-practice',
            label: 'Class Practice',
            badge: 'Flowchart',
            description: 'Lecture 8 flowchart completion listening sets (1–5) with matched audio',
            tests: l8Main ? mapTests(l8Main.tests) : [],
          },
        ].filter((c) => c.tests.length > 0),
      },
    ].filter((l) => l.categories.length > 0);

    return {
      status: user.tenMinStatus,
      lectures,
    };
  }

  async prepareFromMarkdown(params: {
    mdText: string;
    bookTitle?: string;
    testTitle?: string;
    testNumber: number;
    module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING';
    origin: 'LIBRARY' | 'CUSTOM';
    reviewSec?: number;
    audioTracks: UploadedAudioMeta[];
    assets?: Array<{ partNumber: number; kind: string; fileUrl: string; caption?: string }>;
    sourceFileUrl?: string;
    skipAi?: boolean;
  }) {
    if (!params.mdText?.trim()) {
      throw new BadRequestException('Markdown text or file content cannot be empty.');
    }

    const sections = this.ai.parseMarkdownBook(params.mdText, params.testNumber, params.module);
    let parts: any[] = [];
    let answerKey: any = null;

    if (!params.skipAi) {
      const extracted = await this.ai.extractFromMarkdown(sections, params.module, params.testNumber);
      parts = extracted.parts;
      answerKey = extracted.answerKey;
    } else if (params.module === 'WRITING') {
      parts = [
        { part: 1, title: 'Writing Task 1', minWords: 150, recommendedMin: 20, prompt: sections.questionsText },
        { part: 2, title: 'Writing Task 2', minWords: 250, recommendedMin: 40, prompt: '' },
      ];
    } else if (params.module === 'SPEAKING') {
      parts = [
        {
          part: 1,
          title: 'Part 1: Introduction & Interview',
          recommendedMin: 5,
          topics: [{ heading: 'General', questions: [sections.questionsText] }],
        },
        {
          part: 2,
          title: 'Part 2: Individual Long Turn',
          prepSec: 60,
          speakSec: 120,
          cueCard: { topic: 'Describe a topic from your notes.', bullets: [] },
        },
        { part: 3, title: 'Part 3: Two-way Discussion', recommendedMin: 5, questions: [] },
      ];
    }

    const book = params.bookTitle
      ? await this.resolveOrCreateBook(params.bookTitle, 'MARKDOWN', params.sourceFileUrl)
      : null;

    const totalAudioSec = Math.ceil(params.audioTracks.reduce((s, t) => s + (t.durationSec || 0), 0));
    const revSec = params.module === 'LISTENING' ? (params.reviewSec ?? 120) : 0;
    const durationSec =
      params.module === 'LISTENING'
        ? Math.max(60, totalAudioSec + revSec)
        : params.module === 'SPEAKING'
          ? 900
          : 3600;

    const defaultTitle =
      params.testTitle?.trim() ||
      `${params.bookTitle?.trim() || 'Mock Studio'} · Test ${params.testNumber} · ${params.module[0] + params.module.slice(1).toLowerCase()}`;

    const created = await this.prisma.mockTest.create({
      data: {
        bookId: book?.id || null,
        testNumber: params.testNumber,
        module: params.module as TestModule,
        title: defaultTitle,
        origin: params.origin as TestOrigin,
        isPublic: params.origin === 'LIBRARY',
        durationSec,
        reviewSec: revSec,
        sourceText: sections.questionsText,
        audioscriptText: sections.scriptText || null,
        partsJson: parts,
        answerKeyJson: answerKey ?? undefined,
        audioTracks: {
          create: params.audioTracks.map((t, idx) => ({
            partNumber: t.partNumber || idx + 1,
            title: t.title,
            fileUrl: t.fileUrl,
            durationSec: t.durationSec || 0,
            sortOrder: t.sortOrder ?? idx,
          })),
        },
        assets: params.assets?.length
          ? {
              create: params.assets.map((a, idx) => ({
                partNumber: a.partNumber || 1,
                kind: a.kind || 'chart',
                fileUrl: a.fileUrl,
                caption: a.caption || null,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
      include: {
        book: true,
        audioTracks: { orderBy: { sortOrder: 'asc' } },
        assets: { orderBy: { sortOrder: 'asc' } },
      },
    });

    return created;
  }

  async prepareFromPdf(params: {
    bookTitle?: string;
    testTitle?: string;
    testNumber: number;
    module: 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING';
    origin: 'LIBRARY' | 'CUSTOM';
    reviewSec?: number;
    partInputs: Array<{ part: number; text?: string; images?: string[]; pageDataUrls?: string[] }>;
    keyText?: string;
    keyImages?: string[];
    audioscriptText?: string;
    audioTracks: UploadedAudioMeta[];
    skipAi?: boolean;
  }) {
    let parts: any[] = [];
    let answerKey: any = null;

    if (!params.skipAi && params.partInputs.some((p) => p.text || p.images?.length)) {
      const extracted = await this.ai.extractFromPdfPages({
        module: params.module,
        testNumber: params.testNumber,
        partInputs: params.partInputs.map((p) => ({
          part: p.part,
          text: p.text,
          images: p.images,
        })),
        keyText: params.keyText,
        keyImages: params.keyImages,
      });
      parts = extracted.parts;
      answerKey = extracted.answerKey;
    }

    // Persist rendered PDF page assets (Cloudinary in cloud or uploads/assets locally)
    const savedAssets: Array<{ partNumber: number; kind: string; fileUrl: string; caption?: string }> = [];

    for (const pi of params.partInputs) {
      const imgs = pi.pageDataUrls || pi.images || [];
      for (let idx = 0; idx < imgs.length; idx++) {
        const m = String(imgs[idx]).match(/^data:image\/(\w+);base64,(.+)$/);
        if (!m) continue;
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
        const fname = `pdf-${Date.now()}-p${pi.part}-${idx}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const buf = Buffer.from(m[2], 'base64');
        const fileUrl = await this.cloudStorage.persistBuffer(buf, 'assets', fname, `image/${ext}`);
        savedAssets.push({
          partNumber: pi.part,
          kind: 'pdf_page',
          fileUrl,
          caption: `Part ${pi.part} Page ${idx + 1}`,
        });
      }
    }

    const book = params.bookTitle
      ? await this.resolveOrCreateBook(params.bookTitle, 'PDF')
      : null;

    const totalAudioSec = Math.ceil(params.audioTracks.reduce((s, t) => s + (t.durationSec || 0), 0));
    const revSec = params.module === 'LISTENING' ? (params.reviewSec ?? 120) : 0;
    const durationSec =
      params.module === 'LISTENING'
        ? Math.max(60, totalAudioSec + revSec)
        : params.module === 'SPEAKING'
          ? 900
          : 3600;

    const defaultTitle =
      params.testTitle?.trim() ||
      `${params.bookTitle?.trim() || 'Cambridge PDF'} · Test ${params.testNumber} · ${params.module[0] + params.module.slice(1).toLowerCase()}`;

    const sourceText = params.partInputs.map((p) => p.text || '').filter(Boolean).join('\n\n');

    return this.prisma.mockTest.create({
      data: {
        bookId: book?.id || null,
        testNumber: params.testNumber,
        module: params.module as TestModule,
        title: defaultTitle,
        origin: params.origin as TestOrigin,
        isPublic: params.origin === 'LIBRARY',
        durationSec,
        reviewSec: revSec,
        sourceText: sourceText || null,
        audioscriptText: params.audioscriptText || null,
        partsJson: parts,
        answerKeyJson: answerKey ?? undefined,
        audioTracks: {
          create: params.audioTracks.map((t, idx) => ({
            partNumber: t.partNumber || idx + 1,
            title: t.title,
            fileUrl: t.fileUrl,
            durationSec: t.durationSec || 0,
            sortOrder: t.sortOrder ?? idx,
          })),
        },
        assets: savedAssets.length
          ? {
              create: savedAssets.map((a, idx) => ({
                partNumber: a.partNumber,
                kind: a.kind,
                fileUrl: a.fileUrl,
                caption: a.caption || null,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
      include: {
        book: true,
        audioTracks: { orderBy: { sortOrder: 'asc' } },
        assets: { orderBy: { sortOrder: 'asc' } },
      },
    });
  }

  async createWritingTest(params: {
    bookTitle?: string;
    testTitle?: string;
    testNumber: number;
    origin: 'LIBRARY' | 'CUSTOM';
    task1Instruction?: string;
    task1Prompt: string;
    task2Instruction?: string;
    task2Prompt: string;
    task1ImageUrl?: string;
  }) {
    const book = params.bookTitle
      ? await this.resolveOrCreateBook(params.bookTitle, 'MARKDOWN')
      : null;

    const parts = [
      {
        part: 1,
        title: 'Writing Task 1',
        minWords: 150,
        recommendedMin: 20,
        instruction: params.task1Instruction || 'You should spend about 20 minutes on this task. Write at least 150 words.',
        prompt: params.task1Prompt,
        has_visual: !!params.task1ImageUrl,
      },
      {
        part: 2,
        title: 'Writing Task 2',
        minWords: 250,
        recommendedMin: 40,
        instruction: params.task2Instruction || 'You should spend about 40 minutes on this task. Write at least 250 words.',
        prompt: params.task2Prompt,
        has_visual: false,
      },
    ];

    return this.prisma.mockTest.create({
      data: {
        bookId: book?.id || null,
        testNumber: params.testNumber,
        module: 'WRITING',
        title: params.testTitle?.trim() || `${params.bookTitle?.trim() || 'Writing'} · Test ${params.testNumber}`,
        origin: params.origin as TestOrigin,
        isPublic: params.origin === 'LIBRARY',
        durationSec: 3600,
        reviewSec: 0,
        partsJson: parts,
        assets: params.task1ImageUrl
          ? {
              create: [
                {
                  partNumber: 1,
                  kind: 'chart',
                  fileUrl: params.task1ImageUrl,
                  caption: 'Task 1 Visual / Chart',
                  sortOrder: 0,
                },
              ],
            }
          : undefined,
      },
      include: {
        book: true,
        assets: true,
      },
    });
  }

  async createSpeakingTest(params: {
    bookTitle?: string;
    testTitle?: string;
    testNumber: number;
    origin: 'LIBRARY' | 'CUSTOM';
    part1Heading?: string;
    part1Questions: string[];
    part2Topic: string;
    part2Bullets: string[];
    part3Questions: string[];
  }) {
    const book = params.bookTitle
      ? await this.resolveOrCreateBook(params.bookTitle, 'MARKDOWN')
      : null;

    const parts = [
      {
        part: 1,
        title: 'Part 1: Introduction & Interview',
        recommendedMin: 5,
        instruction: 'Answer everyday questions clearly with brief reasons and natural examples.',
        topics: [
          {
            heading: params.part1Heading?.trim() || 'Everyday Topics',
            questions: params.part1Questions.filter(Boolean),
          },
        ],
      },
      {
        part: 2,
        title: 'Part 2: Individual Long Turn',
        prepSec: 60,
        speakSec: 120,
        instruction: 'Take 1 minute to prepare notes, then speak for 1 to 2 minutes covering the points below.',
        cueCard: {
          topic: params.part2Topic.trim(),
          bullets: params.part2Bullets.filter(Boolean),
        },
      },
      {
        part: 3,
        title: 'Part 3: Two-way Discussion',
        recommendedMin: 5,
        instruction: 'Develop deeper viewpoints with comparisons and supporting examples.',
        questions: params.part3Questions.filter(Boolean),
      },
    ];

    return this.prisma.mockTest.create({
      data: {
        bookId: book?.id || null,
        testNumber: params.testNumber,
        module: 'SPEAKING',
        title: params.testTitle?.trim() || `${params.bookTitle?.trim() || 'Speaking'} · Test ${params.testNumber}`,
        origin: params.origin as TestOrigin,
        isPublic: params.origin === 'LIBRARY',
        durationSec: 900,
        reviewSec: 0,
        partsJson: parts,
      },
      include: { book: true },
    });
  }

  async publishToLibrary(id: number, bookTitle?: string) {
    const existing = await this.prisma.mockTest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Mock test not found');
    const book = bookTitle ? await this.resolveOrCreateBook(bookTitle, 'MARKDOWN') : null;
    return this.prisma.mockTest.update({
      where: { id },
      data: {
        origin: 'LIBRARY',
        isPublic: true,
        ...(book ? { bookId: book.id } : {}),
      },
    });
  }

  async updateAnswerKey(id: number, answerKey: any) {
    return this.prisma.mockTest.update({
      where: { id },
      data: { answerKeyJson: answerKey },
    });
  }

  async deleteTest(id: number) {
    await this.prisma.mockTest.delete({ where: { id } });
    return { deleted: true, id };
  }
}
