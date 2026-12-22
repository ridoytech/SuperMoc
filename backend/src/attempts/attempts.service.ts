import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class AttemptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  private normAns(s: unknown): string {
    return String(s || '')
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/([£$€])\s+/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[.,]+$/g, '')
      .trim();
  }

  private expandVariants(rawAns: unknown, module: string): string[] {
    const raw = String(rawAns || '')
      .split(/\s*\/\s*/)
      .flatMap((v) => [v.replace(/[()]/g, ''), v.replace(/\([^)]*\)/g, '')])
      .map((x) => this.normAns(x))
      .filter(Boolean);

    if (module === 'READING') {
      const extra: string[] = [];
      for (const v of raw) {
        if (v === 'true') extra.push('t');
        else if (v === 't') extra.push('true');
        else if (v === 'false') extra.push('f');
        else if (v === 'f') extra.push('false');
        else if (v === 'not given') extra.push('ng');
        else if (v === 'ng') extra.push('not given');
        else if (v === 'yes') extra.push('y');
        else if (v === 'y') extra.push('yes');
        else if (v === 'no') extra.push('n');
        else if (v === 'n') extra.push('no');
      }
      return [...new Set([...raw, ...extra])];
    }
    return [...new Set(raw)];
  }

  private calcBand(rawScore: number, total: number, module: string): number | null {
    if (total < 10) return null;
    const scaled = Math.round((rawScore / total) * 40);
    const tableL: Array<[number, number]> = [
      [39, 9.0], [37, 8.5], [35, 8.0], [32, 7.5], [30, 7.0],
      [26, 6.5], [23, 6.0], [18, 5.5], [16, 5.0], [13, 4.5],
      [10, 4.0], [8, 3.5], [6, 3.0], [4, 2.5],
    ];
    const tableR: Array<[number, number]> = [
      [39, 9.0], [37, 8.5], [35, 8.0], [33, 7.5], [30, 7.0],
      [27, 6.5], [23, 6.0], [19, 5.5], [15, 5.0], [13, 4.5],
      [10, 4.0], [8, 3.5], [6, 3.0], [4, 2.5],
    ];
    const tbl = module === 'LISTENING' ? tableL : tableR;
    for (const [min, band] of tbl) {
      if (scaled >= min) return band;
    }
    return 2.0;
  }

  private computeGrading(
    answers: Record<string, string>,
    keyObj: { answers?: Record<string, string>; either?: number[][] },
    module: string,
  ) {
    const keyMap = keyObj?.answers || {};
    const eitherGroups = Array.isArray(keyObj?.either) ? keyObj.either : [];
    const used: Record<string, number[]> = {};
    const items: Array<{ n: number; mine: string; k: string; ok: boolean }> = [];

    for (let n = 1; n <= 40; n++) {
      const k = keyMap[n] ?? keyMap[String(n)];
      if (k == null) continue;
      const mine = String(answers[n] ?? answers[String(n)] ?? '');
      const grp = eitherGroups.find((g) => g.map(Number).includes(n));
      let ok = false;
      if (grp) {
        const id = grp.join(',');
        used[id] = used[id] || [];
        const hit = grp.findIndex(
          (m, j) =>
            !used[id].includes(j) &&
            this.expandVariants(keyMap[m] ?? keyMap[String(m)] ?? '', module).includes(this.normAns(mine)),
        );
        ok = hit >= 0;
        if (ok) used[id].push(hit);
      } else {
        ok = this.expandVariants(k, module).includes(this.normAns(mine));
      }
      items.push({ n, mine, k: String(k), ok });
    }

    const rawScore = items.filter((r) => r.ok).length;
    const totalQuestions = items.length;
    const bandScore = this.calcBand(rawScore, totalQuestions, module);

    const ranges =
      module === 'LISTENING'
        ? [[1, 10], [11, 20], [21, 30], [31, 40]]
        : [[1, 13], [14, 26], [27, 40]];

    const partScores = ranges
      .map(([a, b], idx) => {
        const sub = items.filter((r) => r.n >= a && r.n <= b);
        return {
          part: idx + 1,
          correct: sub.filter((r) => r.ok).length,
          total: sub.length,
        };
      })
      .filter((p) => p.total > 0);

    return { items, rawScore, totalQuestions, bandScore, partScores };
  }

  async listAttempts(studentName?: string, userId?: number) {
    const where: any = { status: 'COMPLETED' };
    if (userId) where.userId = userId;
    else if (studentName?.trim()) where.studentName = studentName.trim();

    const attempts = await this.prisma.testAttempt.findMany({
      where,
      orderBy: { completedAt: 'desc' },
      take: 40,
      select: {
        id: true,
        mockTestId: true,
        userId: true,
        studentName: true,
        module: true,
        status: true,
        rawScore: true,
        totalQuestions: true,
        bandScore: true,
        timeSpentSec: true,
        startedAt: true,
        completedAt: true,
        mockTest: {
          select: { id: true, title: true, module: true, testNumber: true, origin: true },
        },
      },
    });

    const stats = {
      totalAttempts: attempts.length,
      avgListeningBand: this.avgBand(attempts, 'LISTENING'),
      avgReadingBand: this.avgBand(attempts, 'READING'),
      avgWritingBand: this.avgBand(attempts, 'WRITING'),
      avgSpeakingBand: this.avgBand(attempts, 'SPEAKING'),
    };

    return { attempts, stats };
  }

  private avgBand(attempts: Array<{ module: string; bandScore: number | null }>, mod: string) {
    const vals = attempts.filter((a) => a.module === mod && a.bandScore != null).map((a) => Number(a.bandScore));
    if (!vals.length) return null;
    const avg = vals.reduce((s, x) => s + x, 0) / vals.length;
    return Math.round(avg * 2) / 2;
  }

  async getAttempt(id: number) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id },
      include: {
        mockTest: {
          include: {
            book: true,
            audioTracks: { orderBy: { sortOrder: 'asc' } },
            assets: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    return attempt;
  }

  async submitAttempt(params: {
    mockTestId: number;
    userId?: number;
    studentName?: string;
    answers: Record<string, any>;
    flagged?: number[];
    timeSpentSec?: number;
  }) {
    const test = await this.prisma.mockTest.findUnique({
      where: { id: params.mockTestId },
    });
    if (!test) throw new NotFoundException('Mock test not found');
    if (!test.isPublic) {
      if (!params.userId) {
        throw new ForbiddenException('10 Minute School access requires an approved account.');
      }
      const u = await this.prisma.user.findUnique({
        where: { id: Number(params.userId) },
        select: { tenMinStatus: true },
      });
      if (u?.tenMinStatus !== 'APPROVED') {
        throw new ForbiddenException('10 Minute School access requires admin approval.');
      }
    }

    if (test.module === 'SPEAKING') {
      const parts = Array.isArray(test.partsJson) ? (test.partsJson as any[]) : [];
      const p1 = String(params.answers?.part1 || '');
      const p2 = String(params.answers?.part2 || '');
      const p3 = String(params.answers?.part3 || '');

      let evalRes: any = null;
      let bandScore: number | null = null;
      if (p1.trim() || p2.trim() || p3.trim()) {
        try {
          evalRes = await this.ai.evaluateSpeaking({
            partsSummary: JSON.stringify(parts).slice(0, 4000),
            part1Response: p1,
            part2Response: p2,
            part3Response: p3,
          });
          bandScore = Number(evalRes?.overallBand) || null;
        } catch (e: any) {
          evalRes = { error: e?.message || 'AI Speaking evaluation failed; you can retry on the review page.' };
        }
      } else {
        evalRes = { error: 'Add notes or transcripts to run AI Speaking evaluation on the review page.' };
      }

      return this.prisma.testAttempt.create({
        data: {
          mockTestId: test.id,
          userId: params.userId || null,
          studentName: params.studentName?.trim() || 'Guest',
          module: 'SPEAKING',
          status: 'COMPLETED',
          answersJson: params.answers || {},
          flaggedJson: params.flagged || [],
          bandScore,
          gradingJson: evalRes,
          timeSpentSec: params.timeSpentSec || 0,
          completedAt: new Date(),
        },
      });
    }

    if (test.module === 'WRITING') {
      const parts = Array.isArray(test.partsJson) ? (test.partsJson as any[]) : [];
      const t1Prompt = parts.find((p) => +p.part === 1)?.prompt || '';
      const t2Prompt = parts.find((p) => +p.part === 2)?.prompt || '';
      const t1Essay = String(params.answers?.task1 || '');
      const t2Essay = String(params.answers?.task2 || '');

      let evalRes: any = null;
      let bandScore: number | null = null;
      try {
        evalRes = await this.ai.evaluateWriting({
          task1Prompt: t1Prompt,
          task1Essay: t1Essay,
          task2Prompt: t2Prompt,
          task2Essay: t2Essay,
        });
        bandScore = Number(evalRes?.overallBand) || null;
      } catch (e: any) {
        evalRes = { error: e?.message || 'AI Writing evaluation failed; you can retry on the review page.' };
      }

      return this.prisma.testAttempt.create({
        data: {
          mockTestId: test.id,
          userId: params.userId || null,
          studentName: params.studentName?.trim() || 'Guest',
          module: 'WRITING',
          status: 'COMPLETED',
          answersJson: params.answers || {},
          flaggedJson: params.flagged || [],
          bandScore,
          gradingJson: evalRes,
          timeSpentSec: params.timeSpentSec || 0,
          completedAt: new Date(),
        },
      });
    }

    // Listening / Reading
    const keyObj = (test.answerKeyJson as any) || null;
    let grading: any = null;
    if (keyObj?.answers && Object.keys(keyObj.answers).length) {
      grading = this.computeGrading(params.answers || {}, keyObj, test.module);
    }

    return this.prisma.testAttempt.create({
      data: {
        mockTestId: test.id,
        userId: params.userId || null,
        studentName: params.studentName?.trim() || 'Guest',
        module: test.module,
        status: 'COMPLETED',
        answersJson: params.answers || {},
        flaggedJson: params.flagged || [],
        rawScore: grading ? grading.rawScore : null,
        totalQuestions: grading ? grading.totalQuestions : null,
        bandScore: grading ? grading.bandScore : null,
        partScoresJson: grading ? grading.partScores : undefined,
        gradingJson: grading ? grading.items : undefined,
        timeSpentSec: params.timeSpentSec || 0,
        completedAt: new Date(),
      },
    });
  }

  async regradeWithManualKey(id: number, manualKeyText: string) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id },
      include: { mockTest: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    const answersMap: Record<string, string> = {};
    String(manualKeyText || '')
      .split('\n')
      .forEach((line) => {
        const m = line.match(/^\s*(\d{1,2})[\s.):-]+(.+)$/);
        if (m && +m[1] >= 1 && +m[1] <= 40) {
          answersMap[String(+m[1])] = m[2].trim();
        }
      });

    if (!Object.keys(answersMap).length) {
      throw new BadRequestException('Could not parse answer key. Format example: "1 library"');
    }

    const existingKey = (attempt.mockTest.answerKeyJson as any) || {};
    const newKeyObj = { answers: answersMap, either: existingKey.either || [] };

    await this.prisma.mockTest.update({
      where: { id: attempt.mockTestId },
      data: { answerKeyJson: newKeyObj },
    });

    const grading = this.computeGrading(
      (attempt.answersJson as Record<string, string>) || {},
      newKeyObj,
      attempt.module,
    );

    return this.prisma.testAttempt.update({
      where: { id },
      data: {
        rawScore: grading.rawScore,
        totalQuestions: grading.totalQuestions,
        bandScore: grading.bandScore,
        partScoresJson: grading.partScores,
        gradingJson: grading.items,
      },
      include: { mockTest: true },
    });
  }

  async toggleQuestionCorrect(id: number, questionNumber: number) {
    const attempt = await this.prisma.testAttempt.findUnique({ where: { id } });
    if (!attempt) throw new NotFoundException('Attempt not found');
    const items = Array.isArray(attempt.gradingJson) ? [...(attempt.gradingJson as any[])] : [];
    const target = items.find((r) => +r.n === questionNumber);
    if (!target) throw new BadRequestException('Question not found in grading');
    target.ok = !target.ok;

    const rawScore = items.filter((r) => r.ok).length;
    const totalQuestions = items.length;
    const bandScore = this.calcBand(rawScore, totalQuestions, attempt.module);
    const ranges =
      attempt.module === 'LISTENING'
        ? [[1, 10], [11, 20], [21, 30], [31, 40]]
        : [[1, 13], [14, 26], [27, 40]];
    const partScores = ranges
      .map(([a, b], idx) => {
        const sub = items.filter((r) => r.n >= a && r.n <= b);
        return { part: idx + 1, correct: sub.filter((r) => r.ok).length, total: sub.length };
      })
      .filter((p) => p.total > 0);

    return this.prisma.testAttempt.update({
      where: { id },
      data: {
        rawScore,
        bandScore,
        partScoresJson: partScores,
        gradingJson: items,
      },
    });
  }

  async explainAttemptMistakes(id: number) {
    const attempt = await this.prisma.testAttempt.findUnique({
      where: { id },
      include: { mockTest: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');

    if (attempt.module === 'SPEAKING') {
      const parts = Array.isArray(attempt.mockTest.partsJson) ? (attempt.mockTest.partsJson as any[]) : [];
      const ansObj = (attempt.answersJson as Record<string, any>) || {};
      const evalRes = await this.ai.evaluateSpeaking({
        partsSummary: JSON.stringify(parts).slice(0, 4000),
        part1Response: String(ansObj.part1 || ''),
        part2Response: String(ansObj.part2 || ''),
        part3Response: String(ansObj.part3 || ''),
      });
      return this.prisma.testAttempt.update({
        where: { id },
        data: {
          bandScore: Number(evalRes?.overallBand) || attempt.bandScore,
          gradingJson: evalRes,
        },
      });
    }

    if (attempt.module === 'WRITING') {
      const parts = Array.isArray(attempt.mockTest.partsJson) ? (attempt.mockTest.partsJson as any[]) : [];
      const ansObj = (attempt.answersJson as Record<string, any>) || {};
      const evalRes = await this.ai.evaluateWriting({
        task1Prompt: parts.find((p) => +p.part === 1)?.prompt || '',
        task1Essay: String(ansObj.task1 || ''),
        task2Prompt: parts.find((p) => +p.part === 2)?.prompt || '',
        task2Essay: String(ansObj.task2 || ''),
      });
      return this.prisma.testAttempt.update({
        where: { id },
        data: {
          bandScore: Number(evalRes?.overallBand) || attempt.bandScore,
          gradingJson: evalRes,
        },
      });
    }

    if (attempt.aiExplanationJson) {
      return attempt;
    }

    const items = Array.isArray(attempt.gradingJson) ? (attempt.gradingJson as any[]) : [];
    const wrong = items.filter((r) => !r.ok).map((r) => ({ n: r.n, mine: r.mine, k: r.k }));
    if (!wrong.length) return attempt;

    const exp = await this.ai.explainMistakes({
      module: attempt.module,
      testNumber: attempt.mockTest.testNumber,
      wrong,
      sourceText: attempt.mockTest.sourceText || JSON.stringify(attempt.mockTest.partsJson),
      audioscriptText: attempt.mockTest.audioscriptText || undefined,
    });

    return this.prisma.testAttempt.update({
      where: { id },
      data: { aiExplanationJson: exp },
    });
  }
}
