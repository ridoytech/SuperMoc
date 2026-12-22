import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface LibraryBookMeta {
  slug: string;
  title: string;
  author: string;
  category: string;
  coverColor: string;
  accentBg: string;
  description: string;
  pdfUrl: string;
  coverImageUrl?: string;
  sizeLabel: string;
}

export const BOOKS_CATALOG: LibraryBookMeta[] = [
  {
    slug: 'animal-farm',
    title: 'Animal Farm',
    author: 'George Orwell',
    category: 'Classic Fiction',
    coverColor: '#dc2626',
    accentBg: 'linear-gradient(145deg, #991b1b 0%, #ef4444 100%)',
    description: 'A sharp allegorical novella on power, language, and society — great for IELTS reading stamina and vocabulary.',
    pdfUrl: 'https://res.cloudinary.com/dfzhgjtcb/raw/upload/v1797946541/supermoc/books/animal-farm.pdf',
    coverImageUrl: 'https://res.cloudinary.com/dfzhgjtcb/image/upload/v1797950943/supermoc/book-covers/animal-farm_cover.jpg',
    sizeLabel: '119 KB',
  },
  {
    slug: 'sherlock-holmes',
    title: 'The Adventures of Sherlock Holmes',
    author: 'Arthur Conan Doyle',
    category: 'Mystery & Detective',
    coverColor: '#2563eb',
    accentBg: 'linear-gradient(145deg, #1e3a8a 0%, #3b82f6 100%)',
    description: 'Twelve classic detective stories rich in formal British phrasing, deduction, and narrative detail.',
    pdfUrl: 'https://res.cloudinary.com/dfzhgjtcb/raw/upload/v1797946542/supermoc/books/sherlock-holmes.pdf',
    coverImageUrl: 'https://res.cloudinary.com/dfzhgjtcb/image/upload/v1797950951/supermoc/book-covers/sherlock-holmes_cover.jpg',
    sizeLabel: '1.1 MB',
  },
  {
    slug: 'tom-sawyer',
    title: 'The Adventures of Tom Sawyer',
    author: 'Mark Twain',
    category: 'Classic Adventure',
    coverColor: '#d97706',
    accentBg: 'linear-gradient(145deg, #92400e 0%, #f59e0b 100%)',
    description: 'Mark Twain’s timeless coming-of-age novel full of lively dialogue and descriptive storytelling.',
    pdfUrl: 'https://res.cloudinary.com/dfzhgjtcb/raw/upload/v1797946544/supermoc/books/tom-sawyer.pdf',
    coverImageUrl: 'https://res.cloudinary.com/dfzhgjtcb/image/upload/v1797950960/supermoc/book-covers/tom-sawyer_cover.jpg',
    sizeLabel: '882 KB',
  },
  {
    slug: 'the-time-machine',
    title: 'The Time Machine',
    author: 'H. G. Wells',
    category: 'Science Fiction Novella',
    coverColor: '#7c3aed',
    accentBg: 'linear-gradient(145deg, #4c1d95 0%, #8b5cf6 100%)',
    description: 'H. G. Wells’s pioneering sci-fi novella exploring evolution, time, and human civilization.',
    pdfUrl: 'https://res.cloudinary.com/dfzhgjtcb/raw/upload/v1797946545/supermoc/books/the-time-machine.pdf',
    coverImageUrl: 'https://res.cloudinary.com/dfzhgjtcb/image/upload/v1797950970/supermoc/book-covers/the-time-machine_cover.jpg',
    sizeLabel: '387 KB',
  },
  {
    slug: 'sep-dec-26-first-version',
    title: "Sep–Dec '26 First Version",
    author: 'IELTS Study Material',
    category: 'Exam Prep & Notes',
    coverColor: '#059669',
    accentBg: 'linear-gradient(145deg, #065f46 0%, #10b981 100%)',
    description: "Sep–Dec '26 First Version study PDF — read, highlight key points, draw notes, and bookmark pages.",
    pdfUrl: 'https://res.cloudinary.com/dfzhgjtcb/raw/upload/v1797946549/supermoc/books/sep-dec-26-first-version.pdf',
    sizeLabel: '5.5 MB',
  },
];

@Injectable()
export class BooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async listBooks(userId?: number) {
    const states = userId
      ? await this.prisma.userBookState.findMany({ where: { userId: Number(userId) } })
      : [];
    const stateMap = new Map(states.map((s) => [s.bookSlug, s]));

    return BOOKS_CATALOG.map((book) => {
      const st = stateMap.get(book.slug);
      const bookmarks = Array.isArray(st?.bookmarksJson) ? (st!.bookmarksJson as any[]) : [];
      const marks = Array.isArray(st?.marksJson) ? (st!.marksJson as any[]) : [];
      const pen = Array.isArray(st?.penJson) ? (st!.penJson as any[]) : [];
      return {
        ...book,
        lastPage: st?.lastPage || 1,
        totalPages: st?.totalPages || 0,
        bookmarksCount: bookmarks.length,
        marksCount: marks.length + pen.length,
        updatedAt: st?.updatedAt || null,
      };
    });
  }

  async getBook(slug: string, userId?: number) {
    const book = BOOKS_CATALOG.find((b) => b.slug === slug);
    if (!book) throw new NotFoundException('Book not found');

    const st = userId
      ? await this.prisma.userBookState.findUnique({
          where: { userId_bookSlug: { userId: Number(userId), bookSlug: slug } },
        })
      : null;

    return {
      ...book,
      lastPage: st?.lastPage || 1,
      totalPages: st?.totalPages || 0,
      bookmarks: Array.isArray(st?.bookmarksJson) ? st!.bookmarksJson : [],
      marks: Array.isArray(st?.marksJson) ? st!.marksJson : [],
      penStrokes: Array.isArray(st?.penJson) ? st!.penJson : [],
    };
  }

  async saveBookState(
    slug: string,
    body: {
      userId: number;
      lastPage?: number;
      totalPages?: number;
      bookmarks?: any[];
      marks?: any[];
      penStrokes?: any[];
    },
  ) {
    const book = BOOKS_CATALOG.find((b) => b.slug === slug);
    if (!book) throw new NotFoundException('Book not found');
    const userId = Number(body.userId);
    if (!userId || Number.isNaN(userId)) {
      return { ok: false };
    }

    const saved = await this.prisma.userBookState.upsert({
      where: { userId_bookSlug: { userId, bookSlug: slug } },
      create: {
        userId,
        bookSlug: slug,
        lastPage: Math.max(1, Number(body.lastPage) || 1),
        totalPages: Math.max(0, Number(body.totalPages) || 0),
        bookmarksJson: Array.isArray(body.bookmarks) ? body.bookmarks : [],
        marksJson: Array.isArray(body.marks) ? body.marks : [],
        penJson: Array.isArray(body.penStrokes) ? body.penStrokes : [],
      },
      update: {
        ...(body.lastPage != null ? { lastPage: Math.max(1, Number(body.lastPage) || 1) } : {}),
        ...(body.totalPages != null ? { totalPages: Math.max(0, Number(body.totalPages) || 0) } : {}),
        ...(Array.isArray(body.bookmarks) ? { bookmarksJson: body.bookmarks } : {}),
        ...(Array.isArray(body.marks) ? { marksJson: body.marks } : {}),
        ...(Array.isArray(body.penStrokes) ? { penJson: body.penStrokes } : {}),
      },
    });

    return { ok: true, lastPage: saved.lastPage, totalPages: saved.totalPages };
  }

  async fetchSignedPdf(slug: string): Promise<{ buffer: Buffer; filename: string }> {
    const book = BOOKS_CATALOG.find((b) => b.slug === slug);
    if (!book) throw new NotFoundException('Book not found');

    const cloudName = String(this.config.get<string>('CLOUDINARY_CLOUD_NAME') || 'dfzhgjtcb').trim();
    const apiKey = String(this.config.get<string>('CLOUDINARY_API_KEY') || '').trim();
    const apiSecret = String(this.config.get<string>('CLOUDINARY_API_SECRET') || '').trim();

    if (!apiKey || !apiSecret) {
      const directRes = await fetch(book.pdfUrl);
      if (!directRes.ok) {
        throw new NotFoundException(`Could not fetch PDF (${directRes.status})`);
      }
      return {
        buffer: Buffer.from(await directRes.arrayBuffer()),
        filename: `${book.slug}.pdf`,
      };
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `supermoc/books/${book.slug}.pdf`;
    const toSign = `attachment=false&public_id=${publicId}&timestamp=${timestamp}&type=upload`;
    const signature = crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
    const signedUrl = `https://api.cloudinary.com/v1_1/${cloudName}/raw/download?api_key=${apiKey}&attachment=false&public_id=${encodeURIComponent(publicId)}&timestamp=${timestamp}&type=upload&signature=${signature}`;

    const res = await fetch(signedUrl);
    if (!res.ok) {
      throw new NotFoundException(`Cloudinary PDF fetch failed (${res.status})`);
    }
    return {
      buffer: Buffer.from(await res.arrayBuffer()),
      filename: `${book.slug}.pdf`,
    };
  }
}
