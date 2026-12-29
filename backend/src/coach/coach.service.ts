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

  async chatWithNikolas(userId: number, rawMessage: string, imageDataUrl?: string) {
    const message = String(rawMessage || '').trim();
    const cleanImg =
      typeof imageDataUrl === 'string' && /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(imageDataUrl)
        ? imageDataUrl
        : undefined;
    if (!userId) throw new BadRequestException('userId is required');
    if (!message && !cleanImg) throw new BadRequestException('Message or image is required.');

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
      data: {
        userId,
        role: 'user',
        content: cleanImg ? `[Image attached]\n${message || 'Analyze this image.'}`.trim() : message,
      },
    });

    const coachSnippet = user.aiDashboardCoachJson
      ? `\nLatest Dashboard Coach Headline: ${(user.aiDashboardCoachJson as any)?.headline || ''}`
      : '';

    const rawReply = await this.ai.chatWithNikolas({
      studentName: user.name,
      dbContext: summary + coachSnippet,
      history,
      message: message || 'Analyze this image carefully and answer accurately.',
      imageDataUrl: cleanImg,
    });

    const { cleanText: reply, tasks: replyTasks } = this.extractRoutineTasksTag(rawReply);

    const wantsApplyRoutine =
      /(add|save|sync|apply|put|set)\b.*\broutine\b|\broutine\b.*\b(add|save|sync|apply|set)\b|রুটিন.*(অ্যাড|যোগ|বস|সেভ|সেট)|অ্যাপে.*(অ্যাড|যোগ|সেভ)|add\s*kore\s*dao|set\s*kore\s*dao/i.test(
        message || '',
      );

    let routineAdded: { count: number; tasks: any[] } | null = null;
    if (wantsApplyRoutine) {
      let candidateTasks = replyTasks;
      if (candidateTasks.length === 0) {
        const lastAssistant = [...history].reverse().find((h) => h.role === 'assistant');
        if (lastAssistant) {
          candidateTasks = this.extractRoutineTasksTag(lastAssistant.content).tasks;
        }
      }
      if (candidateTasks.length > 0) {
        const applied = await this.applyNikolasRoutine(userId, candidateTasks);
        routineAdded = { count: applied.count, tasks: applied.tasks };
      }
    }

    const dbReply =
      replyTasks.length > 0
        ? `${reply}\n\n[[ROUTINE_TASKS|${JSON.stringify(replyTasks)}]]`
        : reply;

    const assistantRow = await this.prisma.nikolasMessage.create({
      data: { userId, role: 'assistant', content: dbReply },
    });

    return {
      reply: dbReply,
      userMessage: userRow,
      assistantMessage: assistantRow,
      routineAdded,
    };
  }

  private extractRoutineTasksTag(raw: string): {
    cleanText: string;
    tasks: Array<{ label: string; category: string; target?: string; durationMin?: number }>;
  } {
    const str = String(raw || '');
    const m = /\[\[ROUTINE_TASKS\|(\[[\s\S]*?\])\]\]/.exec(str);
    let tasks: Array<{ label: string; category: string; target?: string; durationMin?: number }> = [];
    if (m) {
      try {
        const parsed = JSON.parse(m[1]);
        if (Array.isArray(parsed)) {
          tasks = parsed
            .map((t: any) => ({
              label: String(t?.label || '').trim().slice(0, 120),
              category: String(t?.category || 'Study').trim().slice(0, 40),
              target: t?.target ? String(t.target).trim().slice(0, 60) : undefined,
              durationMin:
                t?.durationMin != null && Number.isFinite(Number(t.durationMin)) && Number(t.durationMin) > 0
                  ? Math.min(720, Math.round(Number(t.durationMin)))
                  : 30,
            }))
            .filter((t) => t.label)
            .slice(0, 20);
        }
      } catch {}
    }
    const cleanText = str.replace(/\[\[ROUTINE_TASKS\|[\s\S]*?\]\]/g, '').trim();
    return { cleanText, tasks };
  }

  async applyNikolasRoutine(
    userId: number,
    tasks: Array<{ label: string; category?: string; target?: string; durationMin?: number }>,
  ) {
    if (!userId) throw new BadRequestException('userId is required');
    const cleanTasks = (Array.isArray(tasks) ? tasks : [])
      .map((t, idx) => ({
        id: `nik-${Date.now().toString(36)}-${idx}`,
        label: String(t?.label || '').trim().slice(0, 120),
        category: String(t?.category || 'Study').trim().slice(0, 40),
        ...(t?.target ? { target: String(t.target).trim().slice(0, 60) } : {}),
        ...(t?.durationMin && Number(t.durationMin) > 0
          ? { durationMin: Math.min(720, Math.round(Number(t.durationMin))) }
          : { durationMin: 30 }),
        isDefault: false,
      }))
      .filter((t) => t.label)
      .slice(0, 25);

    if (cleanTasks.length === 0) {
      throw new BadRequestException('No valid routine tasks to save.');
    }

    const existing = await this.getRoutine(userId);
    const todayKey = new Date().toISOString().slice(0, 10);
    const prevEntry = existing.progress.dailyHistory?.[todayKey];
    const nextHistory = {
      ...(existing.progress.dailyHistory || {}),
      [todayKey]: {
        completedIds: prevEntry?.completedIds || [],
        taskSnapshot: cleanTasks.map(({ id, label, category, target, durationMin }) => ({
          id,
          label,
          category,
          target,
          durationMin,
        })),
        updatedAt: new Date().toISOString(),
      },
    };

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        routineEnabled: true,
        routineProgressJson: {
          ...existing.progress,
          dailyTasks: cleanTasks,
          dailyHistory: nextHistory,
        },
      },
    });

    return { ok: true, count: cleanTasks.length, tasks: cleanTasks };
  }

  private getDefaultDailyTasks() {
    return [
      { id: 'shadowing', label: 'Shadowing practice', category: 'Speaking', target: '20–30 min', durationMin: 30, isDefault: true },
      { id: 'vocab-30', label: 'New vocab 30+', category: 'Vocabulary', target: '30+ words', durationMin: 45, isDefault: true },
      { id: 'full-mock', label: '1 full mock', category: 'Mock Test', target: 'Full test', durationMin: 150, isDefault: true },
      { id: 'reading-solution', label: 'Reading solution', category: 'Reading', target: 'Review mistakes', durationMin: 60, isDefault: true },
      { id: 'writing-solution', label: 'Writing solution', category: 'Writing', target: 'Task 1 / Task 2', durationMin: 60, isDefault: true },
      { id: 'speaking', label: 'Speaking', category: 'Speaking', target: 'Cue card + P3', durationMin: 30, isDefault: true },
    ];
  }

  private normalizeDailyTasks(raw: any): Array<{ id: string; label: string; category: string; target?: string; durationMin?: number; isDefault?: boolean }> {
    if (!Array.isArray(raw) || raw.length === 0) return this.getDefaultDailyTasks();
    const cleaned = raw
      .map((t: any) => ({
        id: String(t?.id || '').trim().slice(0, 64),
        label: String(t?.label || '').trim().slice(0, 120),
        category: String(t?.category || 'Study').trim().slice(0, 40),
        target: t?.target ? String(t.target).trim().slice(0, 60) : undefined,
        durationMin:
          t?.durationMin != null && Number.isFinite(Number(t.durationMin)) && Number(t.durationMin) > 0
            ? Math.min(720, Math.round(Number(t.durationMin)))
            : undefined,
        isDefault: Boolean(t?.isDefault),
      }))
      .filter((t) => t.id && t.label);
    return cleaned.length > 0 ? cleaned.slice(0, 40) : this.getDefaultDailyTasks();
  }

  private normalizeDailyHistory(raw: any): Record<string, { completedIds: string[]; taskSnapshot?: Array<{ id: string; label: string; category: string; target?: string; durationMin?: number }>; updatedAt: string }> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, { completedIds: string[]; taskSnapshot?: Array<{ id: string; label: string; category: string; target?: string; durationMin?: number }>; updatedAt: string }> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== 'object') continue;
      const entry = v as any;
      const completedIds: string[] = Array.isArray(entry.completedIds)
        ? Array.from(
            new Set<string>(
              entry.completedIds.map((id: any) => String(id || '').trim()).filter(Boolean),
            ),
          ).slice(0, 60)
        : [];
      const taskSnapshot = Array.isArray(entry.taskSnapshot)
        ? entry.taskSnapshot
            .map((t: any) => ({
              id: String(t?.id || '').trim().slice(0, 64),
              label: String(t?.label || '').trim().slice(0, 120),
              category: String(t?.category || 'Study').trim().slice(0, 40),
              target: t?.target ? String(t.target).trim().slice(0, 60) : undefined,
              durationMin:
                t?.durationMin != null && Number.isFinite(Number(t.durationMin)) && Number(t.durationMin) > 0
                  ? Math.min(720, Math.round(Number(t.durationMin)))
                  : undefined,
            }))
            .filter((t: { id: string; label: string }) => t.id && t.label)
            .slice(0, 40)
        : undefined;
      out[k] = {
        completedIds,
        ...(taskSnapshot && taskSnapshot.length > 0 ? { taskSnapshot } : {}),
        updatedAt: String(entry.updatedAt || new Date().toISOString()),
      };
    }
    // Keep most recent 180 days max
    const keys = Object.keys(out).sort().slice(-180);
    const trimmed: typeof out = {};
    for (const k of keys) trimmed[k] = out[k];
    return trimmed;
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
        dailyTasks: this.normalizeDailyTasks(raw.dailyTasks),
        dailyHistory: this.normalizeDailyHistory(raw.dailyHistory),
      },
    };
  }

  async saveRoutineProgress(userId: number, progress: any) {
    if (!userId) throw new BadRequestException('userId is required');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, routineEnabled: true, routineProgressJson: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const existing = (user.routineProgressJson as any) || {};
    const safe = {
      checked:
        progress?.checked && typeof progress.checked === 'object'
          ? progress.checked
          : existing.checked && typeof existing.checked === 'object'
            ? existing.checked
            : {},
      spelling:
        progress?.spelling && typeof progress.spelling === 'object'
          ? progress.spelling
          : existing.spelling && typeof existing.spelling === 'object'
            ? existing.spelling
            : {},
      errorLogs: Array.isArray(progress?.errorLogs)
        ? progress.errorLogs.slice(0, 100)
        : Array.isArray(existing.errorLogs)
          ? existing.errorLogs.slice(0, 100)
          : [],
      dailyTasks: Array.isArray(progress?.dailyTasks)
        ? this.normalizeDailyTasks(progress.dailyTasks)
        : this.normalizeDailyTasks(existing.dailyTasks),
      dailyHistory:
        progress?.dailyHistory && typeof progress.dailyHistory === 'object'
          ? this.normalizeDailyHistory(progress.dailyHistory)
          : this.normalizeDailyHistory(existing.dailyHistory),
    };
    await this.prisma.user.update({
      where: { id: userId },
      data: { routineProgressJson: safe },
    });
    return { ok: true, progress: safe };
  }

  private formatQuestionTypeLabel(rawType?: string): string {
    const t = String(rawType || '').toLowerCase();
    if (t === 'mcq') return 'Multiple Choice (MCQ)';
    if (t === 'multi') return 'Multi-Select (Choose Two)';
    if (t === 'matching') return 'Matching / Map Labelling';
    if (t === 'table') return 'Table Completion';
    if (t === 'tfng') return 'True / False / Not Given';
    if (t === 'ynng') return 'Yes / No / Not Given';
    if (t === 'summary') return 'Summary Completion';
    return 'Notes / Form Completion';
  }

  private extractQuestionMeta(partsJson: any): Map<number, { part: number; text: string; qType: string }> {
    const map = new Map<number, { part: number; text: string; qType: string }>();
    const parts = Array.isArray(partsJson) ? partsJson : [];
    const cleanBlanks = (s: string) =>
      String(s || '')
        .replace(/\{\{(\d{1,2})\}\}/g, '____ (Q$1)')
        .replace(/\s+/g, ' ')
        .trim();

    for (let pIdx = 0; pIdx < parts.length; pIdx++) {
      const p = parts[pIdx];
      const partNum = Number(p?.part || pIdx + 1);
      const groups = Array.isArray(p?.groups) ? p.groups : [];
      for (const grp of groups) {
        const gType = String(grp?.type || 'notes').toLowerCase();
        const qType = this.formatQuestionTypeLabel(gType);
        const heading = grp?.heading ? String(grp.heading).trim() : '';
        const headingOpts =
          Array.isArray(grp?.heading_list) && grp.heading_list.length > 0
            ? ` [Options: ${grp.heading_list.slice(0, 10).join(' | ')}]`
            : '';

        // 1. Multi-select groups (nums: [21, 22])
        if (gType === 'multi' && Array.isArray(grp?.nums)) {
          const opts = Array.isArray(grp?.options) ? ` (${grp.options.join(' | ')})` : '';
          const txt = `${grp?.q || `Choose ${grp.nums.length} letters`}${opts}`.trim();
          for (const rawN of grp.nums) {
            const n = Number(rawN);
            if (n && !map.has(n)) map.set(n, { part: partNum, text: txt, qType });
          }
        }

        // 2. Explicit questions array (mcq, tfng, ynng, matching)
        const qs = Array.isArray(grp?.questions) ? grp.questions : [];
        for (const q of qs) {
          const n = Number(q?.n);
          if (!n) continue;
          const opts = Array.isArray(q?.options) && q.options.length > 0 ? ` (${q.options.join(' | ')})` : headingOpts;
          const prefix = heading && !String(q?.q || '').includes(heading) ? `${heading}: ` : '';
          const body = cleanBlanks(String(q?.q || ''));
          map.set(n, {
            part: partNum,
            text: `${prefix}${body}${opts}`.trim() || `Question ${n}`,
            qType,
          });
        }

        // 3. Notes / Summary / Matching items
        const items = Array.isArray(grp?.items) ? grp.items : [];
        let lastSub = '';
        for (let idx = 0; idx < items.length; idx++) {
          const it = items[idx];
          if (typeof it === 'object' && it?.sub && !it?.text) {
            lastSub = String(it.sub).trim();
            continue;
          }
          const subPart = typeof it === 'object' && it?.sub ? `${String(it.sub).trim()}: ` : lastSub ? `${lastSub}: ` : '';
          const rawTxt = typeof it === 'string' ? it : String(it?.text || it?.q || '');
          for (const m of rawTxt.matchAll(/\{\{(\d{1,2})\}\}/g)) {
            const n = Number(m[1]);
            if (n && !map.has(n)) {
              const prefix = heading && !subPart.includes(heading) ? `${heading} · ` : '';
              map.set(n, {
                part: partNum,
                text: `${prefix}${subPart}${cleanBlanks(rawTxt)}${gType === 'matching' ? headingOpts : ''}`.trim(),
                qType,
              });
            }
          }
        }

        // 4. Table rows paired with headers
        const headers: string[] = Array.isArray(grp?.headers) ? grp.headers.map((h: any) => String(h || '').trim()) : [];
        const rows = Array.isArray(grp?.rows) ? grp.rows : [];
        for (const row of rows) {
          const cells = Array.isArray(row) ? row : [row];
          const rowLabel = cells
            .map((cell: any, ci: number) => {
              const val = cleanBlanks(String(cell || ''));
              if (!val) return '';
              return headers[ci] ? `${headers[ci]}: ${val}` : val;
            })
            .filter(Boolean)
            .join(' | ');
          const rawRow = cells.map((c: any) => String(c || '')).join(' ');
          for (const m of rawRow.matchAll(/\{\{(\d{1,2})\}\}/g)) {
            const n = Number(m[1]);
            if (n && !map.has(n)) {
              const prefix = heading ? `${heading} · ` : '';
              map.set(n, { part: partNum, text: `${prefix}${rowLabel}`.trim(), qType });
            }
          }
        }
      }
    }
    return map;
  }

  private computeTypeAndPartStats(
    grading: any[],
    qMeta: Map<number, { part: number; text: string; qType: string }>,
    module: string,
  ) {
    const typeMap = new Map<string, { qType: string; total: number; wrong: number; missedQs: number[] }>();
    const partMap = new Map<number, { part: number; total: number; wrong: number; types: Set<string>; missedQs: number[] }>();

    for (const g of grading) {
      const n = Number(g.n);
      const meta = qMeta.get(n);
      const qType = meta?.qType || 'General Questions';
      const part =
        meta?.part ||
        (module === 'LISTENING'
          ? n <= 10
            ? 1
            : n <= 20
              ? 2
              : n <= 30
                ? 3
                : 4
          : n <= 13
            ? 1
            : n <= 26
              ? 2
              : 3);

      const tEntry = typeMap.get(qType) || { qType, total: 0, wrong: 0, missedQs: [] };
      tEntry.total++;
      if (!g.ok) {
        tEntry.wrong++;
        tEntry.missedQs.push(n);
      }
      typeMap.set(qType, tEntry);

      const pEntry = partMap.get(part) || { part, total: 0, wrong: 0, types: new Set<string>(), missedQs: [] };
      pEntry.total++;
      pEntry.types.add(qType);
      if (!g.ok) {
        pEntry.wrong++;
        pEntry.missedQs.push(n);
      }
      partMap.set(part, pEntry);
    }

    const typeBreakdown = [...typeMap.values()]
      .map((t) => ({
        ...t,
        correct: t.total - t.wrong,
        accuracyPct: t.total ? Math.round(((t.total - t.wrong) / t.total) * 100) : 0,
      }))
      .sort((a, b) => b.wrong - a.wrong || a.accuracyPct - b.accuracyPct);

    const partBreakdown = [...partMap.values()]
      .map((p) => ({
        part: p.part,
        total: p.total,
        wrong: p.wrong,
        correct: p.total - p.wrong,
        types: [...p.types],
        missedQs: p.missedQs,
      }))
      .sort((a, b) => a.part - b.part);
    return { typeBreakdown, partBreakdown };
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
    if (!force && cachedAll?.clipsV3?.[lang]) {
      return { clips: cachedAll.clipsV3[lang], cached: true };
    }

    const grading = Array.isArray(attempt.gradingJson) ? (attempt.gradingJson as any[]) : [];
    const qMeta = this.extractQuestionMeta(attempt.mockTest?.partsJson);
    const { typeBreakdown, partBreakdown } = this.computeTypeAndPartStats(grading, qMeta, attempt.module);
    const missed = grading.filter((g) => !g.ok);
    if (!missed.length) {
      return {
        clips: {
          testTitle: attempt.mockTest?.title || `${attempt.module} Mock`,
          rawScore: attempt.rawScore ?? 0,
          totalQuestions: attempt.totalQuestions ?? grading.length,
          bandScore: attempt.bandScore ?? null,
          module: attempt.module,
          lang,
          summary: lang === 'bn' ? 'দারুণ! কোনো ভুল উত্তর নেই।' : 'Great job! No missed questions in this attempt.',
          actionPlan: [],
          band7Roadmap: [],
          typeBreakdown,
          partBreakdown,
          items: [],
        },
        cached: false,
      };
    }

    const tracks = attempt.mockTest?.audioTracks || [];
    const isListening = attempt.module === 'LISTENING' && tracks.length > 0;

    const getPartForQ = (n: number) => {
      const meta = qMeta.get(n);
      if (meta?.part) return meta.part;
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
    const rawScript = attempt.mockTest?.audioscriptText || '';
    const WHISPER_PREFIX = '/*WHISPER_SEGS_V1*/';
    let loadedPersistedSegs = false;
    if (isListening && rawScript.startsWith(WHISPER_PREFIX)) {
      try {
        const parsed = JSON.parse(rawScript.slice(WHISPER_PREFIX.length));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (Array.isArray(v) && v.length > 0) {
              segmentsByPart[Number(k)] = v as any;
              loadedPersistedSegs = true;
            }
          }
        }
      } catch {}
    }

    if (isListening && !loadedPersistedSegs) {
      if (tracks.length === 1) {
        const track = tracks[0];
        if (track?.fileUrl) {
          let segs = this.whisperCache.get(track.id);
          if (!segs) {
            try {
              segs = await this.ai.transcribeAudioWithTimestamps(track.fileUrl, track.durationSec);
              if (segs.length > 0) this.whisperCache.set(track.id, segs);
            } catch {
              segs = [];
            }
          }
          if (segs && segs.length > 0) {
            segmentsByPart[1] = segs;
          }
        }
      } else {
        const neededParts = new Set(missed.map((m) => getPartForQ(Number(m.n))));
        await Promise.all(
          [...neededParts].map(async (partNum) => {
            const track = trackByPart.get(partNum) || tracks[0];
            if (!track?.fileUrl) return;
            let segs = this.whisperCache.get(track.id);
            if (!segs) {
              try {
                segs = await this.ai.transcribeAudioWithTimestamps(track.fileUrl, track.durationSec);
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

      if (Object.keys(segmentsByPart).length > 0 && (!rawScript || rawScript.startsWith(WHISPER_PREFIX))) {
        const segVals = Object.values(segmentsByPart).flat();
        const maxSegEnd = segVals.reduce((m, s) => Math.max(m, s.end || 0), 0);
        const expectedDur = tracks.length === 1 ? tracks[0]?.durationSec || 1200 : 300;
        if (maxSegEnd >= expectedDur * 0.7) {
          await this.prisma.mockTest
            .update({
              where: { id: attempt.mockTestId },
              data: { audioscriptText: WHISPER_PREFIX + JSON.stringify(segmentsByPart) },
            })
            .catch(() => {});
        }
      }
    }

    const passageContext =
      attempt.module === 'READING'
        ? (Array.isArray(attempt.mockTest?.partsJson) ? attempt.mockTest.partsJson : [])
            .map((p: any) => `Passage ${p.part}: ${String(p.passage || '').slice(0, 2600)}`)
            .join('\n\n')
        : rawScript.startsWith(WHISPER_PREFIX)
          ? ''
          : rawScript;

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
      testTitle: attempt.mockTest?.title || `${attempt.module} Mock`,
      rawScore: attempt.rawScore ?? 0,
      totalQuestions: attempt.totalQuestions ?? grading.length,
      bandScore: attempt.bandScore ?? null,
      module: attempt.module,
      lang,
      summary: analyzed.summary,
      actionPlan: analyzed.actionPlan,
      band7Roadmap: analyzed.band7Roadmap,
      typeBreakdown,
      partBreakdown,
      items,
    };

    const hasTimestamps = !isListening || items.some((it) => it.startSec != null);
    if (hasTimestamps) {
      const nextCache = {
        ...cachedAll,
        clipsV3: {
          ...(cachedAll.clipsV3 || {}),
          [lang]: result,
        },
      };
      await this.prisma.testAttempt.update({
        where: { id: attemptId },
        data: { aiExplanationJson: nextCache },
      });
    }

    return { clips: result, cached: false };
  }

  async counselAttemptWithNikolas(userId: number, attemptId: number) {
    if (!userId) throw new BadRequestException('userId is required');
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: { mockTest: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    const { user, summary } = await this.buildStudentDbContext(userId);
    const grading = Array.isArray(attempt.gradingJson) ? (attempt.gradingJson as any[]) : [];
    const qMeta = this.extractQuestionMeta(attempt.mockTest?.partsJson);
    const { typeBreakdown, partBreakdown } = this.computeTypeAndPartStats(grading, qMeta, attempt.module);
    const missed = grading.filter((g) => !g.ok);

    const historyRows = await this.prisma.nikolasMessage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });
    const history = historyRows
      .reverse()
      .map((m) => ({ role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant', content: m.content }));

    const testTitle = attempt.mockTest?.title || `${attempt.module} Mock`;
    const userDisplayMsg = `আমার **${testTitle}** (${attempt.rawScore ?? 0}/${attempt.totalQuestions ?? 0}, Band ${attempt.bandScore ?? '—'}) রেজাল্টের পার্ট-বাই-পার্ট বিশ্লেষণ, সবচেয়ে দুর্বল পার্ট ও ভুলের ধরন, প্র্যাকটিস প্ল্যান এবং **Band 7+** পাওয়ার বিস্তারিত রোডম্যাপ দাও।`;

    const weakestPart = [...partBreakdown].sort((a, b) => b.wrong - a.wrong)[0];

    const promptForNikolas =
      `The student clicked "Counsel with Nikolas" directly from their test result page and wants a DETAILED, structured counseling report.\n` +
      `TEST RESULT:\n` +
      `- Test: ${testTitle} (${attempt.module})\n` +
      `- Total Score: ${attempt.rawScore ?? 0} / ${attempt.totalQuestions ?? 0} (Band ${attempt.bandScore ?? '—'})\n` +
      `- Part-by-Part Breakdown (EXACT DATA):\n${partBreakdown
        .map(
          (p) =>
            `  • Part ${p.part} (${p.types.join(', ') || 'General'}): ${p.correct}/${p.total} correct (${p.wrong} wrong; Missed: ${p.missedQs.map((q) => `Q${q}`).join(', ') || 'none'})`,
        )
        .join('\n')}\n` +
      `- Weakest Part: ${weakestPart ? `Part ${weakestPart.part} (${weakestPart.types.join(', ')}) with ${weakestPart.wrong}/${weakestPart.total} wrong` : 'N/A'}\n` +
      `- Question-Type Breakdown:\n${typeBreakdown
        .map((t) => `  • ${t.qType}: ${t.correct}/${t.total} correct (${t.wrong} wrong; Missed: ${t.missedQs.map((q) => `Q${q}`).join(', ') || 'none'})`)
        .join('\n')}\n` +
      `- Missed Questions (Actual student answers vs correct keys):\n${missed
        .slice(0, 16)
        .map((m) => {
          const meta = qMeta.get(Number(m.n));
          return `  Q${m.n} [Part ${meta?.part || '?'} · ${meta?.qType || 'Question'}]: "${meta?.text?.slice(0, 160) || ''}" | Student answered: "${m.mine || '(blank)'}" vs Correct: "${m.k}"`;
        })
        .join('\n')}\n\n` +
      `MANDATORY OUTPUT FORMAT (Write in clear, natural Bengali with English IELTS terms):\n` +
      `### ১. পার্ট-ভিত্তিক স্কোর বিশ্লেষণ (${attempt.totalQuestions ?? 0}টি প্রশ্নের হিসাব)\n` +
      `- List EVERY part from Part 1 to Part ${partBreakdown.length} with its exact Question Type(s) and exact score (e.g., "**Part 1 (Notes / Form Completion):** ১০টির মধ্যে ৭টি হয়েছে — ৩টি ভুল") using the exact numbers above.\n\n` +
      `### ২. সবচেয়ে বেশি ভুল যে পার্টে এবং কী ধরনের ভুল হয়েছে\n` +
      `- Clearly name the weakest part(s) & question type(s).\n` +
      `- Diagnose the EXACT error patterns from their missed answers (e.g., spelling/non-word typos like writing "afternone", distractor traps where the speaker changes their mind, missing paraphrase/synonyms, or multi-select/matching confusion) citing real question numbers like Q9, Q12, Q22 etc.\n\n` +
      `### ৩. এই ভুলগুলো ঠিক করতে কী কী প্র্যাকটিস করতে হবে\n` +
      `- Give concrete, step-by-step practice drills specifically targeting those weak parts & error types (including exact techniques like prediction before audio, catching signpost words "but/however/actually", and daily 10-15 min targeted drills).\n\n` +
      `### ৪. Band 7+ (৩০+/৪০) পাওয়ার সম্পূর্ণ রোডম্যাপ\n` +
      `- Give a detailed, realistic blueprint to reach Band 7+: exact target score per Part (Part 1, Part 2, Part 3, Part 4), exam-hall strategy, and daily practice routine.`;

    const userRow = await this.prisma.nikolasMessage.create({
      data: { userId, role: 'user', content: userDisplayMsg },
    });

    const reply = await this.ai.chatWithNikolas({
      studentName: user.name,
      dbContext: summary,
      history,
      message: promptForNikolas,
      detailed: true,
    });

    const assistantRow = await this.prisma.nikolasMessage.create({
      data: { userId, role: 'assistant', content: reply },
    });

    return {
      userMessage: userRow,
      assistantMessage: assistantRow,
    };
  }
}
