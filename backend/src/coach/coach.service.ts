import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class CoachService {
  private readonly whisperCache = new Map<number, Array<{ start: number; end: number; text: string }>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  private hasBangla(payload: any): boolean {
    if (!payload) return false;
    try {
      return /[\u0980-\u09FF]/.test(JSON.stringify(payload));
    } catch {
      return false;
    }
  }

  async buildStudentDbContext(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        dailyVocabTarget: true,
        dailyParaTarget: true,
        tenMinStatus: true,
        aiDashboardCoachJson: true,
        aiDashboardCoachAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const [attempts, vocabCleared, paraCleared, totalVocab, totalPara] = await Promise.all([
      this.prisma.testAttempt.findMany({
        where: { userId, status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
        take: 12,
        include: {
          mockTest: { select: { id: true, title: true, module: true, testNumber: true } },
        },
      }),
      this.prisma.userPracticeProgress.count({
        where: { userId, item: { deck: { kind: 'VOCABULARY' } } },
      }),
      this.prisma.userPracticeProgress.count({
        where: { userId, item: { deck: { kind: 'PARAPHRASE' } } },
      }),
      this.prisma.practiceItem.count({ where: { deck: { kind: 'VOCABULARY' } } }),
      this.prisma.practiceItem.count({ where: { deck: { kind: 'PARAPHRASE' } } }),
    ]);

    const avgBand = (mod: string) => {
      const vals = attempts
        .filter((a) => a.module === mod && a.bandScore != null)
        .map((a) => Number(a.bandScore));
      if (!vals.length) return null;
      return Math.round((vals.reduce((s, x) => s + x, 0) / vals.length) * 2) / 2;
    };

    const recentLines = attempts.slice(0, 6).map((a) => {
      const score =
        a.bandScore != null
          ? `Band ${a.bandScore}`
          : a.rawScore != null
            ? `${a.rawScore}/${a.totalQuestions}`
            : 'Saved';
      let mistakes = '';
      if ((a.module === 'LISTENING' || a.module === 'READING') && Array.isArray(a.gradingJson)) {
        const wrong = (a.gradingJson as any[])
          .filter((r) => !r.ok)
          .slice(0, 8)
          .map((r) => `Q${r.n}: "${r.mine || '(blank)'}" vs "${r.k}"`);
        if (wrong.length) mistakes = ` | Wrong: ${wrong.join('; ')}`;
      } else if ((a.module === 'WRITING' || a.module === 'SPEAKING') && a.gradingJson) {
        const fb = (a.gradingJson as any)?.feedbackEn || (a.gradingJson as any)?.task2?.feedbackEn || '';
        if (fb) mistakes = ` | Feedback: ${String(fb).slice(0, 220)}`;
      }
      return `- [${a.module}] ${a.mockTest?.title || `Test #${a.mockTestId}`}: ${score}${mistakes}`;
    });

    const summary = [
      `Student: ${user.name} (ID #${user.id})`,
      `Completed Mocks: ${attempts.length}`,
      `Module Averages -> Listening: ${avgBand('LISTENING') ?? 'N/A'}, Reading: ${avgBand('READING') ?? 'N/A'}, Writing: ${avgBand('WRITING') ?? 'N/A'}, Speaking: ${avgBand('SPEAKING') ?? 'N/A'}`,
      `Vocabulary Lab Progress: ${vocabCleared}/${totalVocab} cleared (Daily Target: ${user.dailyVocabTarget})`,
      `Paraphrase Lab Progress: ${paraCleared}/${totalPara} cleared (Daily Target: ${user.dailyParaTarget})`,
      `10 Minute School Private Access: ${user.tenMinStatus}`,
      recentLines.length ? `Recent Mock Attempts & Exact Mistakes:\n${recentLines.join('\n')}` : 'Recent Mock Attempts: None yet.',
    ].join('\n');

    return { user, attempts, summary };
  }

  private extractBilingual(raw: any): { en?: any; bn?: any } {
    if (!raw || typeof raw !== 'object') return {};
    if ('en' in raw || 'bn' in raw) {
      return { en: raw.en, bn: raw.bn };
    }
    // Legacy flat CoachReport object
    return this.hasBangla(raw) ? { bn: raw } : { en: raw };
  }

  async getDashboardCoach(userId: number, lang: 'en' | 'bn' = 'en') {
    if (!userId) throw new BadRequestException('userId is required');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { aiDashboardCoachJson: true, aiDashboardCoachAt: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const bag = this.extractBilingual(user.aiDashboardCoachJson);
    if (bag[lang]) {
      return { coach: bag[lang], updatedAt: user.aiDashboardCoachAt || null };
    }

    const otherLang: 'en' | 'bn' = lang === 'bn' ? 'en' : 'bn';
    if (bag[otherLang]) {
      const translated = await this.ai.translateCoachReport(bag[otherLang], lang);
      const updatedBag = { ...bag, [lang]: translated };
      await this.prisma.user.update({
        where: { id: userId },
        data: { aiDashboardCoachJson: updatedBag },
      });
      return { coach: translated, updatedAt: user.aiDashboardCoachAt || null };
    }

    return { coach: null, updatedAt: null };
  }

  async generateDashboardCoach(userId: number, lang: 'en' | 'bn' = 'en') {
    if (!userId) throw new BadRequestException('userId is required');
    const { user, summary } = await this.buildStudentDbContext(userId);
    const coach = await this.ai.generateDashboardCoach({
      studentName: user.name,
      dashboardSummary: summary,
      lang,
    });
    const now = new Date();
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        aiDashboardCoachJson: { [lang]: coach },
        aiDashboardCoachAt: now,
      },
    });
    return { coach, updatedAt: now };
  }

  async generateAttemptCoach(attemptId: number, force = false, lang: 'en' | 'bn' = 'en') {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        mockTest: { select: { id: true, title: true, module: true } },
        user: { select: { id: true, name: true } },
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    const bag = this.extractBilingual(attempt.aiCoachJson);
    if (!force) {
      if (bag[lang]) {
        return { coach: bag[lang] };
      }
      const otherLang: 'en' | 'bn' = lang === 'bn' ? 'en' : 'bn';
      if (bag[otherLang]) {
        const translated = await this.ai.translateCoachReport(bag[otherLang], lang);
        await this.prisma.testAttempt.update({
          where: { id: attempt.id },
          data: { aiCoachJson: { ...bag, [lang]: translated } },
        });
        return { coach: translated };
      }
    }

    let dashboardSummary = 'Guest student (no saved dashboard history).';
    if (attempt.userId) {
      try {
        const ctx = await this.buildStudentDbContext(attempt.userId);
        dashboardSummary = ctx.summary;
      } catch {}
    }

    const wrongItems: Array<{ n: number; mine: string; k: string }> =
      (attempt.module === 'LISTENING' || attempt.module === 'READING') && Array.isArray(attempt.gradingJson)
        ? (attempt.gradingJson as any[])
            .filter((r) => !r.ok)
            .map((r) => ({ n: +r.n, mine: String(r.mine || ''), k: String(r.k || '') }))
        : [];

    const coach = await this.ai.generateMockCoach({
      studentName: attempt.user?.name || attempt.studentName || 'Student',
      module: attempt.module,
      testTitle: attempt.mockTest?.title || `Test #${attempt.mockTestId}`,
      rawScore: attempt.rawScore,
      totalQuestions: attempt.totalQuestions,
      bandScore: attempt.bandScore,
      partScores: Array.isArray(attempt.partScoresJson) ? (attempt.partScoresJson as any[]) : [],
      wrongItems,
      subjectiveFeedback:
        attempt.module === 'WRITING' || attempt.module === 'SPEAKING' ? attempt.gradingJson : undefined,
      dashboardSummary,
      lang,
    });

    await this.prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { aiCoachJson: { [lang]: coach } },
    });

    return { coach };
  }

  async getNikolasHistory(userId: number) {
    if (!userId) throw new BadRequestException('userId is required');
    const messages = await this.prisma.nikolasMessage.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      take: 60,
    });
    return { messages };
  }

  async clearNikolasHistory(userId: number) {
    if (!userId) throw new BadRequestException('userId is required');
    await this.prisma.nikolasMessage.deleteMany({ where: { userId } });
    return { cleared: true };
  }

  async chatWithNikolas(userId: number, rawMessage: string) {
    const message = String(rawMessage || '').trim();
    if (!userId) throw new BadRequestException('userId is required');
    if (!message) throw new BadRequestException('Message cannot be empty.');

    const { user, summary } = await this.buildStudentDbContext(userId);
    const prev = await this.prisma.nikolasMessage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 14,
    });
    const history = prev
      .reverse()
      .map((m) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: m.content,
      }));

    const userRow = await this.prisma.nikolasMessage.create({
      data: { userId, role: 'user', content: message },
    });

    const coachSnippet = user.aiDashboardCoachJson
      ? `\nLatest Dashboard Coach Headline: ${(user.aiDashboardCoachJson as any)?.headline || ''}`
      : '';

    const reply = await this.ai.chatWithNikolas({
      studentName: user.name,
      dbContext: summary + coachSnippet,
      history,
      message,
    });

    const assistantRow = await this.prisma.nikolasMessage.create({
      data: { userId, role: 'assistant', content: reply },
    });

    return {
      reply,
      userMessage: userRow,
      assistantMessage: assistantRow,
    };
  }

  async getRoutine(userId: number) {
    if (!userId) throw new BadRequestException('userId is required');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        routineEnabled: true,
        routineProgressJson: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    const raw = (user.routineProgressJson as any) || {};
    return {
      enabled: Boolean(user.routineEnabled),
      userName: user.name,
      progress: {
        checked: raw.checked && typeof raw.checked === 'object' ? raw.checked : {},
        spelling: raw.spelling && typeof raw.spelling === 'object' ? raw.spelling : {},
        errorLogs: Array.isArray(raw.errorLogs) ? raw.errorLogs : [],
      },
    };
  }

  async saveRoutineProgress(userId: number, progress: any) {
    if (!userId) throw new BadRequestException('userId is required');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, routineEnabled: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const safe = {
      checked: progress?.checked && typeof progress.checked === 'object' ? progress.checked : {},
      spelling: progress?.spelling && typeof progress.spelling === 'object' ? progress.spelling : {},
      errorLogs: Array.isArray(progress?.errorLogs) ? progress.errorLogs.slice(0, 100) : [],
    };
    await this.prisma.user.update({
      where: { id: userId },
      data: { routineProgressJson: safe },
    });
    return { ok: true, progress: safe };
  }

  private extractQuestionMeta(partsJson: any): Map<number, { part: number; text: string }> {
    const map = new Map<number, { part: number; text: string }>();
    const parts = Array.isArray(partsJson) ? partsJson : [];
    for (const p of parts) {
      const partNum = Number(p?.part || 1);
      const groups = Array.isArray(p?.groups) ? p.groups : [];
      for (const grp of groups) {
        const qs = Array.isArray(grp?.questions) ? grp.questions : [];
        for (const q of qs) {
          const n = Number(q?.n);
          if (!n) continue;
          const opts = Array.isArray(q?.options) ? ` (${q.options.join(' | ')})` : '';
          map.set(n, { part: partNum, text: `${String(q?.q || '')}${opts}`.trim() });
        }
        const items = Array.isArray(grp?.items) ? grp.items : [];
        for (const it of items) {
          const txt = typeof it === 'string' ? it : String(it?.text || '');
          for (const m of txt.matchAll(/\{\{(\d{1,2})\}\}/g)) {
            const n = Number(m[1]);
            if (n && !map.has(n)) {
              map.set(n, { part: partNum, text: txt.replace(/\s+/g, ' ').trim() });
            }
          }
        }
        const rows = Array.isArray(grp?.rows) ? grp.rows : [];
        for (const row of rows) {
          const line = (Array.isArray(row) ? row : [row]).join(' · ');
          for (const m of line.matchAll(/\{\{(\d{1,2})\}\}/g)) {
            const n = Number(m[1]);
            if (n && !map.has(n)) {
              map.set(n, { part: partNum, text: line.replace(/\s+/g, ' ').trim() });
            }
          }
        }
      }
    }
    return map;
  }

  async getAttemptMistakeClips(attemptId: number, force = false, lang: 'en' | 'bn' = 'en') {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        mockTest: {
          include: {
            audioTracks: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    const cachedAll =
      attempt.aiExplanationJson && typeof attempt.aiExplanationJson === 'object'
        ? (attempt.aiExplanationJson as any)
        : {};
    if (!force && cachedAll?.clips?.[lang]) {
      return { clips: cachedAll.clips[lang], cached: true };
    }

    const grading = Array.isArray(attempt.gradingJson) ? (attempt.gradingJson as any[]) : [];
    const missed = grading.filter((g) => !g.ok);
    if (!missed.length) {
      return {
        clips: {
          module: attempt.module,
          lang,
          summary: lang === 'bn' ? 'দারুণ! কোনো ভুল উত্তর নেই।' : 'Great job! No missed questions in this attempt.',
          items: [],
        },
        cached: false,
      };
    }

    const qMeta = this.extractQuestionMeta(attempt.mockTest?.partsJson);
    const tracks = attempt.mockTest?.audioTracks || [];
    const isListening = attempt.module === 'LISTENING' && tracks.length > 0;

    const getPartForQ = (n: number) => {
      if (tracks.length <= 1) return tracks[0]?.partNumber || 1;
      if (n <= 10) return 1;
      if (n <= 20) return 2;
      if (n <= 30) return 3;
      return 4;
    };

    const trackByPart = new Map<number, (typeof tracks)[number]>();
    for (const t of tracks) {
      trackByPart.set(t.partNumber || 1, t);
    }

    const segmentsByPart: Record<number, Array<{ start: number; end: number; text: string }>> = {};
    if (isListening) {
      const neededParts = new Set(missed.map((m) => getPartForQ(Number(m.n))));
      await Promise.all(
        [...neededParts].map(async (partNum) => {
          const track = trackByPart.get(partNum) || tracks[0];
          if (!track?.fileUrl) return;
          let segs = this.whisperCache.get(track.id);
          if (!segs) {
            try {
              segs = await this.ai.transcribeAudioWithTimestamps(track.fileUrl);
              if (segs.length > 0) this.whisperCache.set(track.id, segs);
            } catch {
              segs = [];
            }
          }
          if (segs && segs.length > 0) {
            segmentsByPart[partNum] = segs;
          }
        }),
      );
    }

    const passageContext =
      attempt.module === 'READING'
        ? (Array.isArray(attempt.mockTest?.partsJson) ? attempt.mockTest.partsJson : [])
            .map((p: any) => `Passage ${p.part}: ${String(p.passage || '').slice(0, 2600)}`)
            .join('\n\n')
        : attempt.mockTest?.audioscriptText || '';

    const missedQuestions = missed.map((m) => {
      const n = Number(m.n);
      const meta = qMeta.get(n);
      return {
        n,
        part: isListening ? getPartForQ(n) : meta?.part || 1,
        questionText: meta?.text || `Question ${n}`,
        mine: String(m.mine || ''),
        correct: String(m.k || ''),
      };
    });

    const analyzed = await this.ai.analyzeMistakeClips({
      module: attempt.module,
      testTitle: attempt.mockTest?.title || 'IELTS Mock',
      lang,
      missedQuestions,
      segmentsByPart: Object.keys(segmentsByPart).length > 0 ? segmentsByPart : undefined,
      passageContext: passageContext || undefined,
    });

    const byN = new Map(analyzed.items.map((it) => [it.n, it]));
    const items = missedQuestions.map((q) => {
      const found = byN.get(q.n);
      const track = isListening ? trackByPart.get(q.part) || tracks[0] : null;
      return {
        n: q.n,
        part: q.part,
        questionText: q.questionText,
        mine: q.mine,
        correct: q.correct,
        audioUrl: track?.fileUrl || null,
        audioDurationSec: track?.durationSec || null,
        startSec: found?.startSec ?? null,
        endSec: found?.endSec ?? null,
        transcript: found?.transcript || '',
        whyWrong: found?.whyWrong || '',
      };
    });

    const result = {
      module: attempt.module,
      lang,
      summary: analyzed.summary,
      items,
    };

    const nextCache = {
      ...cachedAll,
      clips: {
        ...(cachedAll.clips || {}),
        [lang]: result,
      },
    };
    await this.prisma.testAttempt.update({
      where: { id: attemptId },
      data: { aiExplanationJson: nextCache },
    });

    return { clips: result, cached: false };
  }
}
