import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import { TestsService, UploadedAudioMeta } from './tests.service';
import { CloudStorageService } from '../storage/cloud-storage.service';

const ensureDir = (dir: string) => {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const uploadStorage = diskStorage({
  destination: (_req, file, cb) => {
    const sub = file.fieldname === 'audioFiles' ? 'audio' : file.fieldname === 'visualFiles' ? 'assets' : 'sources';
    cb(null, ensureDir(path.join(process.cwd(), 'uploads', sub)));
  },
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]+/g, '_');
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${safe}`);
  },
});

@Controller('tests')
export class TestsController {
  constructor(
    private readonly testsService: TestsService,
    private readonly cloudStorage: CloudStorageService,
  ) {}

  @Get('books')
  listBooks() {
    return this.testsService.listBooks();
  }

  @Get('books/:id/markdown')
  getBookMarkdown(@Param('id', ParseIntPipe) id: number) {
    return this.testsService.getBookMarkdown(id);
  }

  @Get()
  listTests(
    @Query('origin') origin?: string,
    @Query('module') module?: string,
    @Query('bookId') bookId?: string,
    @Query('q') q?: string,
  ) {
    return this.testsService.listTests({
      origin,
      module,
      bookId: bookId ? Number(bookId) : undefined,
      q,
    });
  }

  @Get(':id')
  getTest(
    @Param('id', ParseIntPipe) id: number,
    @Query('includeKey') includeKey?: string,
    @Query('userId') userId?: string,
  ) {
    return this.testsService.getTestById(
      id,
      includeKey === 'true',
      userId ? Number(userId) : undefined,
    );
  }

  @Post('prepare-markdown')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'mdFile', maxCount: 1 },
        { name: 'audioFiles', maxCount: 16 },
        { name: 'visualFiles', maxCount: 10 },
      ],
      { storage: uploadStorage, limits: { fileSize: 100 * 1024 * 1024 } },
    ),
  )
  async prepareMarkdown(
    @UploadedFiles()
    files: {
      mdFile?: Express.Multer.File[];
      audioFiles?: Express.Multer.File[];
      visualFiles?: Express.Multer.File[];
    },
    @Body() body: any,
  ) {
    let mdText = String(body.mdText || '');
    let sourceFileUrl: string | undefined;
    let resolvedBookTitle = body.bookTitle;
    if (files?.mdFile?.[0]) {
      mdText = fs.readFileSync(files.mdFile[0].path, 'utf8');
      sourceFileUrl = await this.cloudStorage.persistMulterFile(files.mdFile[0], 'sources');
    } else if (body.sourceBookId && Number(body.sourceBookId) > 0) {
      const saved = await this.testsService.resolveSavedMarkdownForPrepare(Number(body.sourceBookId));
      mdText = saved.mdText;
      sourceFileUrl = saved.sourceFileUrl;
      if (!String(resolvedBookTitle || '').trim()) {
        resolvedBookTitle = saved.bookTitle;
      }
    } else if (mdText.trim() && String(resolvedBookTitle || '').trim()) {
      const slugName = String(resolvedBookTitle)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'book';
      const fname = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${slugName}.md`;
      sourceFileUrl = await this.cloudStorage.persistBuffer(
        Buffer.from(mdText, 'utf8'),
        'sources',
        fname,
        'text/markdown',
      );
    }

    const durations: number[] = body.audioDurations ? JSON.parse(body.audioDurations) : [];
    const rawAudios = [...(files?.audioFiles || [])];
    const audioTracks: UploadedAudioMeta[] = await Promise.all(
      rawAudios.map(async (f, idx) => ({
        title: f.originalname,
        fileUrl: await this.cloudStorage.persistMulterFile(f, 'audio'),
        durationSec: Number(durations[idx] || 0),
        partNumber: idx + 1,
        sortOrder: idx,
      })),
    );

    let visualPartsArr: number[] = [];
    try {
      if (body.visualParts) visualPartsArr = JSON.parse(body.visualParts);
    } catch {}

    const assets = await Promise.all(
      (files?.visualFiles || []).map(async (f, idx) => ({
        partNumber: Number(visualPartsArr[idx] || body.visualPart || idx + 1),
        kind: body.module === 'WRITING' ? 'chart' : 'map',
        fileUrl: await this.cloudStorage.persistMulterFile(f, 'assets'),
        caption: f.originalname,
      })),
    );

    return this.testsService.prepareFromMarkdown({
      mdText,
      bookTitle: resolvedBookTitle,
      testTitle: body.testTitle,
      testNumber: Number(body.testNumber || 1),
      module: (body.module || 'LISTENING').toUpperCase(),
      origin: (body.origin || 'CUSTOM').toUpperCase(),
      reviewSec: body.reviewSec !== undefined ? Number(body.reviewSec) : 120,
      audioTracks,
      assets,
      sourceFileUrl,
      skipAi: body.skipAi === 'true',
    });
  }

  @Post('prepare-pdf')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'audioFiles', maxCount: 16 }], {
      storage: uploadStorage,
      limits: { fileSize: 100 * 1024 * 1024 },
    }),
  )
  async preparePdf(
    @UploadedFiles() files: { audioFiles?: Express.Multer.File[] },
    @Body() body: any,
  ) {
    const durations: number[] = body.audioDurations ? JSON.parse(body.audioDurations) : [];
    const audioTracks: UploadedAudioMeta[] = await Promise.all(
      (files?.audioFiles || []).map(async (f, idx) => ({
        title: f.originalname,
        fileUrl: await this.cloudStorage.persistMulterFile(f, 'audio'),
        durationSec: Number(durations[idx] || 0),
        partNumber: idx + 1,
        sortOrder: idx,
      })),
    );

    const partInputs = body.partInputs ? JSON.parse(body.partInputs) : [];
    const keyImages = body.keyImages ? JSON.parse(body.keyImages) : [];

    return this.testsService.prepareFromPdf({
      bookTitle: body.bookTitle,
      testTitle: body.testTitle,
      testNumber: Number(body.testNumber || 1),
      module: (body.module || 'LISTENING').toUpperCase(),
      origin: (body.origin || 'CUSTOM').toUpperCase(),
      reviewSec: body.reviewSec !== undefined ? Number(body.reviewSec) : 120,
      partInputs,
      keyText: body.keyText,
      keyImages,
      audioscriptText: body.audioscriptText,
      audioTracks,
      skipAi: body.skipAi === 'true',
    });
  }

  @Post('writing')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'visualFiles', maxCount: 3 }], {
      storage: uploadStorage,
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  async createWriting(
    @UploadedFiles() files: { visualFiles?: Express.Multer.File[] },
    @Body() body: any,
  ) {
    const chart = files?.visualFiles?.[0];
    const task1ImageUrl = chart ? await this.cloudStorage.persistMulterFile(chart, 'assets') : undefined;
    return this.testsService.createWritingTest({
      bookTitle: body.bookTitle,
      testTitle: body.testTitle,
      testNumber: Number(body.testNumber || 1),
      origin: (body.origin || 'LIBRARY').toUpperCase(),
      task1Instruction: body.task1Instruction,
      task1Prompt: body.task1Prompt || '',
      task2Instruction: body.task2Instruction,
      task2Prompt: body.task2Prompt || '',
      task1ImageUrl,
    });
  }

  @Post('speaking')
  createSpeaking(
    @Body()
    body: {
      bookTitle?: string;
      testTitle?: string;
      testNumber?: number;
      origin?: string;
      part1Heading?: string;
      part1Questions?: string[];
      part2Topic: string;
      part2Bullets?: string[];
      part3Questions?: string[];
    },
  ) {
    return this.testsService.createSpeakingTest({
      bookTitle: body.bookTitle,
      testTitle: body.testTitle,
      testNumber: Number(body.testNumber || 1),
      origin: ((body.origin || 'CUSTOM').toUpperCase() === 'LIBRARY' ? 'LIBRARY' : 'CUSTOM'),
      part1Heading: body.part1Heading,
      part1Questions: Array.isArray(body.part1Questions) ? body.part1Questions : [],
      part2Topic: body.part2Topic || '',
      part2Bullets: Array.isArray(body.part2Bullets) ? body.part2Bullets : [],
      part3Questions: Array.isArray(body.part3Questions) ? body.part3Questions : [],
    });
  }

  @Post(':id/publish')
  publish(@Param('id', ParseIntPipe) id: number, @Body() body: { bookTitle?: string }) {
    return this.testsService.publishToLibrary(id, body?.bookTitle);
  }

  @Patch(':id/answer-key')
  updateKey(@Param('id', ParseIntPipe) id: number, @Body() body: { answerKey: any }) {
    return this.testsService.updateAnswerKey(id, body.answerKey);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.testsService.deleteTest(id);
  }
}
