import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class CoachService {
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
}
