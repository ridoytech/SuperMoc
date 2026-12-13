import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizePhone(phone: string): string {
    return String(phone || '').replace(/[\s\-()]+/g, '').trim();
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

  async register(params: { name: string; phone: string; password: string }) {
    const name = String(params.name || '').trim();
    const phone = this.normalizePhone(params.phone);
    const password = String(params.password || '');

    if (!name || name.length < 2) throw new BadRequestException('Please enter your full name.');
    if (!phone || phone.length < 6) throw new BadRequestException('Please enter a valid phone number.');
    if (password.length < 4) throw new BadRequestException('Password must be at least 4 characters.');

    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) {
      throw new ConflictException('An account with this phone number already exists. Sign in instead.');
    }

    const user = await this.prisma.user.create({
      data: {
        name,
        phone,
        passwordHash: this.hashPassword(password),
      },
    });

    return { id: user.id, name: user.name, phone: user.phone };
  }

  async login(params: { phone: string; password: string }) {
    const phone = this.normalizePhone(params.phone);
    const password = String(params.password || '');

    if (!phone || !password) {
      throw new BadRequestException('Phone number and password are required.');
    }

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user || !user.passwordHash || !this.verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Incorrect phone number or password.');
    }

    await this.prisma.trafficEvent.create({
      data: { eventType: 'USER_SIGNIN', path: '/', userId: user.id, studentName: user.name },
    });

    return { id: user.id, name: user.name, phone: user.phone, email: user.email };
  }

  /** Signs in an existing account by phone+password, or creates one if the phone is new. */
  async enter(params: { name: string; phone: string; password: string }) {
    const name = String(params.name || '').trim();
    const phone = this.normalizePhone(params.phone);
    const password = String(params.password || '');

    if (!phone || phone.length < 6) throw new BadRequestException('Please enter a valid phone number.');
    if (password.length < 4) throw new BadRequestException('Password must be at least 4 characters.');

    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) {
      if (!existing.passwordHash || !this.verifyPassword(password, existing.passwordHash)) {
        throw new UnauthorizedException('Incorrect password for this phone number.');
      }
      let outName = existing.name;
      if (name.length >= 2 && existing.name !== name) {
        const updated = await this.prisma.user.update({
          where: { id: existing.id },
          data: { name },
        });
        outName = updated.name;
      }
      await this.prisma.trafficEvent.create({
        data: { eventType: 'USER_SIGNIN', path: '/', userId: existing.id, studentName: outName },
      });
      return { id: existing.id, name: outName, phone: existing.phone, email: existing.email };
    }

    if (!name || name.length < 2) throw new BadRequestException('Please enter your name.');
    const user = await this.prisma.user.create({
      data: {
        name,
        phone,
        passwordHash: this.hashPassword(password),
      },
    });
    await this.prisma.trafficEvent.create({
      data: { eventType: 'USER_REGISTER', path: '/', userId: user.id, studentName: user.name },
    });
    return { id: user.id, name: user.name, phone: user.phone, email: user.email };
  }

  async googleLogin(params: { credential: string }) {
    const credential = String(params?.credential || '').trim();
    if (!credential) {
      throw new BadRequestException('Google credential token is required.');
    }

    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!res.ok) {
      throw new UnauthorizedException('Invalid or expired Google sign-in token.');
    }

    const payload = (await res.json()) as {
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      aud?: string;
    };

    const expectedAud = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (expectedAud && payload.aud !== expectedAud) {
      throw new UnauthorizedException('Google token audience mismatch.');
    }
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    const googleId = String(payload.sub || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    if (!googleId || !email || !emailVerified) {
      throw new UnauthorizedException('Google account email is not verified.');
    }

    const displayName = String(payload.name || email.split('@')[0] || 'Student').trim().slice(0, 120);

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId }, { email }],
      },
    });

    if (user) {
      if (!user.googleId || !user.email) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: user.googleId || googleId,
            email: user.email || email,
          },
        });
      }
      await this.prisma.trafficEvent.create({
        data: { eventType: 'USER_SIGNIN', path: '/', userId: user.id, studentName: user.name },
      });
      return { id: user.id, name: user.name, phone: user.phone, email: user.email };
    }

    user = await this.prisma.user.create({
      data: {
        name: displayName,
        email,
        googleId,
      },
    });
    await this.prisma.trafficEvent.create({
      data: { eventType: 'USER_REGISTER', path: '/', userId: user.id, studentName: user.name },
    });
    return { id: user.id, name: user.name, phone: user.phone, email: user.email };
  }

  async updateProfile(params: { userId: number; name: string }) {
    const cleanName = String(params.name || '').trim();
    if (cleanName.length < 2) {
      throw new BadRequestException('Name must be at least 2 characters.');
    }
    const updated = await this.prisma.user.update({
      where: { id: Number(params.userId) },
      data: { name: cleanName },
    });
    return { id: updated.id, name: updated.name, phone: updated.phone, email: updated.email };
  }
}
