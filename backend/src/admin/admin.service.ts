import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenMinAccessStatus, TestOrigin } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private getSigningSecret(): string {
    const envSecret = (this.config.get<string>('ADMIN_JWT_SECRET') || '').trim();
    if (envSecret) return envSecret;
    const dbUrl = this.config.get<string>('DATABASE_URL') || 'supermoc-local-secret';
    return crypto.createHash('sha256').update(`supermoc-admin:${dbUrl}`).digest('hex');
  }

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, expected] = String(stored || '').split(':');
    if (!salt || !expected) return false;
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(expected, 'hex'));
  }

  private signToken(payload: { adminId: number; username: string }): string {
    const body = Buffer.from(
      JSON.stringify({
        adminId: payload.adminId,
        username: payload.username,
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      }),
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(body)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  async verifyToken(token: string) {
    const [body, sig] = String(token || '').split('.');
    if (!body || !sig) throw new UnauthorizedException('Invalid admin token');
    const expected = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(body)
      .digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      throw new UnauthorizedException('Invalid admin signature');
    }
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed?.adminId || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      throw new UnauthorizedException('Admin session expired');
    }
    const admin = await this.prisma.admin.findUnique({
      where: { id: Number(parsed.adminId) },
      select: { id: true, name: true, username: true, lastLoginAt: true, createdAt: true },
    });
    if (!admin) throw new UnauthorizedException('Admin account no longer exists');
    return admin;
  }

  async login(params: { username: string; password: string }) {
    const username = String(params.username || '').trim().toLowerCase();
    const password = String(params.password || '');
    if (!username || !password) {
      throw new BadRequestException('Username and password are required.');
    }

    const admin = await this.prisma.admin.findUnique({ where: { username } });
    if (!admin || !this.verifyPassword(password, admin.passwordHash)) {
      throw new UnauthorizedException('Invalid admin username or password.');
    }

    const updated = await this.prisma.admin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
      select: { id: true, name: true, username: true, lastLoginAt: true, createdAt: true },
    });

    const token = this.signToken({ adminId: admin.id, username: admin.username });
    return { token, admin: updated };
  }

  async listAdmins() {
    return this.prisma.admin.findMany({
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, username: true, lastLoginAt: true, createdAt: true },
    });
  }

  async createAdmin(params: { name: string; username: string; password: string }) {
    const name = String(params.name || '').trim();
    const username = String(params.username || '').trim().toLowerCase();
    const password = String(params.password || '');
    if (name.length < 2) throw new BadRequestException('Admin name must be at least 2 characters.');
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      throw new BadRequestException('Username must be 3–40 letters, numbers, dots, or underscores.');
    }
    if (password.length < 6) throw new BadRequestException('Admin password must be at least 6 characters.');

    const existing = await this.prisma.admin.findUnique({ where: { username } });
    if (existing) throw new ConflictException('Admin username already exists.');

    return this.prisma.admin.create({
      data: {
        name,
        username,
        passwordHash: this.hashPassword(password),
      },
      select: { id: true, name: true, username: true, lastLoginAt: true, createdAt: true },
    });
  }

  async changePassword(adminId: number, params: { currentPassword: string; newPassword: string }) {
    const admin = await this.prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) throw new NotFoundException('Admin not found');
    if (!this.verifyPassword(params.currentPassword, admin.passwordHash)) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    if (String(params.newPassword || '').length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }
    await this.prisma.admin.update({
      where: { id: adminId },
      data: { passwordHash: this.hashPassword(params.newPassword) },
    });
    return { updated: true };
  }

  async getPublicStatus() {
    const [totalTests, totalBooks] = await Promise.all([
      this.prisma.mockTest.count({ where: { isPublic: true } }),
      this.prisma.book.count({ where: { isPublished: true } }),
    ]);
    const apiKey = (this.config.get<string>('OPENROUTER_API_KEY') || '').trim();
    const primaryModel = (
      this.config.get<string>('AI_TEXT_MODELS') || 'baidu/ernie-5.5-flash-preview:free'
    )
      .split(',')[0]
      ?.trim();
    return {
      dbConnected: true,
      totalTests,
      totalBooks,
      aiConfigured: Boolean(apiKey),
      primaryModel,
    };
  }

  async recordTraffic(params: {
    eventType?: string;
    path: string;
    userId?: number;
    studentName?: string;
  }) {
    return this.prisma.trafficEvent.create({
      data: {
        eventType: String(params.eventType || 'PAGE_VIEW').slice(0, 40),
        path: String(params.path || '/').slice(0, 255),
        userId: params.userId ? Number(params.userId) : null,
        studentName: params.studentName ? String(params.studentName).slice(0, 120) : null,
      },
    });
  }

  async getOverview() {
    const now = Date.now();
    const since24h = new Date(now - 24 * 60 * 60 * 1000);
    const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);

    const [
      totalBooks,
      tests,
      totalUsers,
      attempts,
      events7d,
      totalEvents,
      totalAudioTracks,
      totalAssets,
    ] = await Promise.all([
      this.prisma.book.count(),
      this.prisma.mockTest.findMany({
        select: {
          id: true,
          title: true,
          module: true,
          origin: true,
          isPublic: true,
          answerKeyJson: true,
          _count: { select: { attempts: true } },
        },
      }),
      this.prisma.user.count(),
      this.prisma.testAttempt.findMany({
        where: { status: 'COMPLETED' },
        select: { id: true, mockTestId: true, module: true, bandScore: true, rawScore: true, totalQuestions: true },
      }),
      this.prisma.trafficEvent.findMany({
        where: { createdAt: { gte: since7d } },
        select: { eventType: true, path: true, userId: true, createdAt: true },
      }),
      this.prisma.trafficEvent.count(),
      this.prisma.audioTrack.count(),
      this.prisma.testAsset.count(),
    ]);

    const events24h = events7d.filter((e) => e.createdAt >= since24h);

    const byModule = {
      LISTENING: tests.filter((t) => t.module === 'LISTENING').length,
      READING: tests.filter((t) => t.module === 'READING').length,
      WRITING: tests.filter((t) => t.module === 'WRITING').length,
      SPEAKING: tests.filter((t) => t.module === 'SPEAKING').length,
    };

    const moduleStats = (['LISTENING', 'READING', 'WRITING', 'SPEAKING'] as const).map((mod) => {
      const modAttempts = attempts.filter((a) => a.module === mod);
      const bands = modAttempts.filter((a) => a.bandScore != null).map((a) => Number(a.bandScore));
      const avgBand = bands.length
        ? Math.round((bands.reduce((s, x) => s + x, 0) / bands.length) * 2) / 2
        : null;
      return {
        module: mod,
        papers: byModule[mod],
        attempts: modAttempts.length,
        avgBand,
      };
    });

    // 7-day daily traffic buckets
    const trafficSeries7d: Array<{ label: string; hits: number; examStarts: number; signIns: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      dayStart.setDate(dayStart.getDate() - i);
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      const slice = events7d.filter((e) => e.createdAt >= dayStart && e.createdAt < dayEnd);
      trafficSeries7d.push({
        label: dayStart.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }),
        hits: slice.length,
        examStarts: slice.filter((e) => e.eventType === 'EXAM_START').length,
        signIns: slice.filter((e) => e.eventType.startsWith('USER_')).length,
      });
    }

    // 24-hour 8x3h traffic buckets
    const trafficHourly24h: Array<{ label: string; hits: number; examStarts: number }> = [];
    for (let b = 7; b >= 0; b--) {
      const endMs = now - b * 3 * 60 * 60 * 1000;
      const startMs = endMs - 3 * 60 * 60 * 1000;
      const slice = events24h.filter((e) => {
        const ms = e.createdAt.getTime();
        return ms >= startMs && ms < endMs;
      });
      const dt = new Date(endMs);
      trafficHourly24h.push({
        label: `${String(dt.getHours()).padStart(2, '0')}:00`,
        hits: slice.length,
        examStarts: slice.filter((e) => e.eventType === 'EXAM_START').length,
      });
    }

    const objectiveTests = tests.filter((t) => t.module === 'LISTENING' || t.module === 'READING');
    const keyedCount = objectiveTests.filter((t) => {
      const ans = (t.answerKeyJson as any)?.answers;
      return ans && Object.keys(ans).length > 0;
    }).length;
    const keyCoveragePct = objectiveTests.length
      ? Math.round((keyedCount / objectiveTests.length) * 100)
      : 100;

    const topTests = [...tests]
      .sort((a, b) => (b._count?.attempts || 0) - (a._count?.attempts || 0))
      .slice(0, 5)
      .map((t) => {
        const tAttempts = attempts.filter((a) => a.mockTestId === t.id);
        const bands = tAttempts.filter((a) => a.bandScore != null).map((a) => Number(a.bandScore));
        const avgBand = bands.length
          ? Math.round((bands.reduce((s, x) => s + x, 0) / bands.length) * 2) / 2
          : null;
        const ans = (t.answerKeyJson as any)?.answers;
        return {
          id: t.id,
          title: t.title,
          module: t.module,
          origin: t.origin,
          attempts: t._count?.attempts || 0,
          avgBand,
          hasKey: Boolean(ans && Object.keys(ans).length > 0),
        };
      });

    const uniqueVisitors24h = new Set(
      events24h.filter((e) => e.userId).map((e) => e.userId),
    ).size;

    const apiKey = (this.config.get<string>('OPENROUTER_API_KEY') || '').trim();
    const textModels = (
      this.config.get<string>('AI_TEXT_MODELS') ||
      'baidu/ernie-5.5-flash-preview:free,nvidia/nemotron-3.5-lightning:free'
    )
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      counts: {
        totalBooks,
        totalTests: tests.length,
        libraryTests: tests.filter((t) => t.origin === 'LIBRARY').length,
        customTests: tests.filter((t) => t.origin === 'CUSTOM').length,
        totalUsers,
        totalAttempts: attempts.length,
      },
      traffic: {
        totalEvents,
        events24h: events24h.length,
        uniqueVisitors24h,
        examStarts24h: events24h.filter((e) => e.eventType === 'EXAM_START').length,
        pageViews24h: events24h.filter((e) => e.eventType === 'PAGE_VIEW').length,
        trafficSeries7d,
        trafficHourly24h,
      },
      byModule,
      moduleStats,
      topTests,
      health: {
        totalAudioTracks,
        totalAssets,
        keyCoveragePct,
      },
      ai: {
        configured: Boolean(apiKey),
        textModels,
      },
    };
  }

  async getTrafficLog() {
    const events = await this.prisma.trafficEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const pathCounts: Record<string, number> = {};
    for (const ev of events) {
      pathCounts[ev.path] = (pathCounts[ev.path] || 0) + 1;
    }
    const topPaths = Object.entries(pathCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([path, hits]) => ({ path, hits }));

    return { events, topPaths };
  }

  async listUsers() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        tenMinStatus: true,
        tenMinOfferedAt: true,
        tenMinRequestedAt: true,
        tenMinApprovedAt: true,
        routineEnabled: true,
        createdAt: true,
        _count: { select: { attempts: true } },
      },
    });
  }

  async updateUserTenMinStatus(
    userId: number,
    action: 'OFFER' | 'APPROVE' | 'REJECT' | 'REVOKE',
  ) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundException('User not found');

    const now = new Date();
    let data: {
      tenMinStatus: TenMinAccessStatus;
      tenMinOfferedAt?: Date | null;
      tenMinRequestedAt?: Date | null;
      tenMinApprovedAt?: Date | null;
    };

    if (action === 'OFFER') {
      data = {
        tenMinStatus: TenMinAccessStatus.OFFERED,
        tenMinOfferedAt: now,
        tenMinRequestedAt: null,
        tenMinApprovedAt: null,
      };
    } else if (action === 'APPROVE') {
      data = {
        tenMinStatus: TenMinAccessStatus.APPROVED,
        tenMinOfferedAt: existing.tenMinOfferedAt || now,
        tenMinApprovedAt: now,
      };
    } else if (action === 'REJECT') {
      data = {
        tenMinStatus: TenMinAccessStatus.REJECTED,
        tenMinApprovedAt: null,
      };
    } else {
      data = {
        tenMinStatus: TenMinAccessStatus.NONE,
        tenMinOfferedAt: null,
        tenMinRequestedAt: null,
        tenMinApprovedAt: null,
      };
    }

    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        tenMinStatus: true,
        tenMinOfferedAt: true,
        tenMinRequestedAt: true,
        tenMinApprovedAt: true,
        routineEnabled: true,
        createdAt: true,
        _count: { select: { attempts: true } },
      },
    });
  }

  async toggleUserRoutine(userId: number, enabled?: boolean) {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, routineEnabled: true },
    });
    if (!existing) throw new NotFoundException('User not found');
    const nextEnabled = typeof enabled === 'boolean' ? enabled : !existing.routineEnabled;
    return this.prisma.user.update({
      where: { id: userId },
      data: { routineEnabled: nextEnabled },
      select: { id: true, name: true, routineEnabled: true },
    });
  }

  async listAllTests() {
    const rows = await this.prisma.mockTest.findMany({
      orderBy: [{ isPublic: 'desc' }, { origin: 'asc' }, { createdAt: 'desc' }],
      include: {
        book: { select: { id: true, title: true, slug: true, isPublished: true } },
        audioTracks: { orderBy: { sortOrder: 'asc' } },
        assets: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { attempts: true } },
      },
    });

    return rows.map(({ answerKeyJson, ...rest }) => {
      const answers = (answerKeyJson as any)?.answers;
      return {
        ...rest,
        hasAnswerKey: Boolean(answers && Object.keys(answers).length > 0),
      };
    });
  }

  async listRecentAttempts() {
    return this.prisma.testAttempt.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      take: 60,
      include: {
        mockTest: {
          select: { id: true, title: true, module: true, origin: true },
        },
      },
    });
  }

  async getFullTest(id: number) {
    const test = await this.prisma.mockTest.findUnique({
      where: { id },
      include: {
        book: true,
        audioTracks: { orderBy: { sortOrder: 'asc' } },
        assets: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!test) throw new NotFoundException('Mock test not found');
    return test;
  }

  async updateTest(
    id: number,
    body: {
      title?: string;
      testNumber?: number;
      origin?: 'LIBRARY' | 'CUSTOM';
      isPublic?: boolean;
      durationSec?: number;
      reviewSec?: number;
      manualKeyText?: string;
    },
  ) {
    const existing = await this.prisma.mockTest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Mock test not found');

    const data: any = {};
    if (typeof body.title === 'string' && body.title.trim()) {
      data.title = body.title.trim();
    }
    if (body.testNumber !== undefined && Number(body.testNumber) > 0) {
      data.testNumber = Number(body.testNumber);
    }
    if (body.origin === 'LIBRARY' || body.origin === 'CUSTOM') {
      data.origin = body.origin as TestOrigin;
      data.isPublic = body.origin === 'LIBRARY';
    }
    if (typeof body.isPublic === 'boolean') {
      data.isPublic = body.isPublic;
    }
    if (body.durationSec !== undefined && Number(body.durationSec) >= 60) {
      data.durationSec = Number(body.durationSec);
    }
    if (body.reviewSec !== undefined && Number(body.reviewSec) >= 0) {
      data.reviewSec = Number(body.reviewSec);
    }

    if (typeof body.manualKeyText === 'string' && body.manualKeyText.trim()) {
      const answersMap: Record<string, string> = {};
      body.manualKeyText.split('\n').forEach((line) => {
        const m = line.match(/^\s*(\d{1,2})[\s.):-]+(.+)$/);
        if (m && +m[1] >= 1 && +m[1] <= 40) {
          answersMap[String(+m[1])] = m[2].trim();
        }
      });
      if (!Object.keys(answersMap).length) {
        throw new BadRequestException('Could not parse answer key lines. Example: "1 Jamieson"');
      }
      const prevKey = (existing.answerKeyJson as any) || {};
      data.answerKeyJson = { answers: answersMap, either: prevKey.either || [] };
    }

    return this.prisma.mockTest.update({
      where: { id },
      data,
      include: { book: true },
    });
  }

  async deleteBook(id: number, cascade = false) {
    const existing = await this.prisma.book.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Book not found');

    if (cascade) {
      await this.prisma.mockTest.deleteMany({ where: { bookId: id } });
    }
    await this.prisma.book.delete({ where: { id } });
    return { deleted: true, id };
  }

  async deleteUser(id: number) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');

    await this.prisma.user.delete({ where: { id } });
    return { deleted: true, id, name: existing.name };
  }
}
