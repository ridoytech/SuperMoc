import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DeckOrigin } from '@prisma/client';
import { PracticeService } from './practice.service';

@Controller('practice')
export class PracticeController {
  constructor(private readonly practiceService: PracticeService) {}

  @Get('overview')
  getOverview(@Query('userId', ParseIntPipe) userId: number) {
    return this.practiceService.getUserOverview(userId);
  }

  @Get('decks')
  getWorkspace(
    @Query('kind') kind: string,
    @Query('userId', ParseIntPipe) userId: number,
    @Query('deckId') deckId?: string,
  ) {
    return this.practiceService.getWorkspaceData({
      kindRaw: kind,
      userId,
      deckId: deckId ? Number(deckId) : undefined,
    });
  }

  @Post('target')
  setTarget(
    @Body() body: { userId: number; kind: string; target: number },
  ) {
    return this.practiceService.updateDailyTarget({
      userId: Number(body.userId),
      kindRaw: body.kind,
      target: Number(body.target),
    });
  }

  @Post('decks/upload-md')
  @UseInterceptors(FileInterceptor('file'))
  uploadMarkdown(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body()
    body: {
      userId: string | number;
      kind: string;
      title: string;
      description?: string;
      markdownText?: string;
    },
  ) {
    const markdown = file
      ? file.buffer.toString('utf8')
      : String(body.markdownText || '');
    if (!markdown.trim()) {
      throw new BadRequestException('Please attach a .md file or paste Markdown content.');
    }
    return this.practiceService.createDeckFromMarkdown({
      kindRaw: body.kind,
      origin: DeckOrigin.CUSTOM,
      userId: Number(body.userId),
      title: body.title || file?.originalname?.replace(/\.md$/i, '') || 'Custom Deck',
      description: body.description,
      markdown,
    });
  }

  @Post('decks/manual')
  addManualItem(
    @Body()
    body: {
      userId: number;
      kind: string;
      deckId?: number;
      deckTitle?: string;
      promptText: string;
      targetText?: string;
      banglaMeaning: string;
      synonyms?: string;
      antonyms?: string;
      exampleNote?: string;
    },
  ) {
    return this.practiceService.addManualItem({
      kindRaw: body.kind,
      origin: DeckOrigin.CUSTOM,
      userId: Number(body.userId),
      deckId: body.deckId ? Number(body.deckId) : undefined,
      deckTitle: body.deckTitle,
      promptText: body.promptText,
      targetText: body.targetText,
      banglaMeaning: body.banglaMeaning,
      synonyms: body.synonyms,
      antonyms: body.antonyms,
      exampleNote: body.exampleNote,
    });
  }

  @Post('items/:id/check')
  checkSentence(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { userId: number; writtenSentence: string },
  ) {
    return this.practiceService.checkPracticeSentence({
      itemId: id,
      userId: Number(body.userId),
      writtenSentence: body.writtenSentence,
    });
  }

  @Post('items/:id/suggest')
  suggestSentences(@Param('id', ParseIntPipe) id: number) {
    return this.practiceService.suggestSentences(id);
  }

  @Post('items/:id/complete')
  completeItem(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: {
      userId: number;
      typedWord: string;
      writtenSentence: string;
      clearedDate?: string;
    },
  ) {
    return this.practiceService.completePracticeItem({
      itemId: id,
      userId: Number(body.userId),
      typedWord: body.typedWord,
      writtenSentence: body.writtenSentence,
      clearedDate: body.clearedDate,
    });
  }

  @Delete('decks/:id')
  deleteCustomDeck(
    @Param('id', ParseIntPipe) id: number,
    @Query('userId', ParseIntPipe) userId: number,
  ) {
    return this.practiceService.deleteUserCustomDeck(id, userId);
  }
}
