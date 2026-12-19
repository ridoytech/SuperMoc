import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DeckOrigin } from '@prisma/client';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { PracticeService } from '../practice/practice.service';

@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly practiceService: PracticeService,
  ) {}

  @Post('login')
  login(@Body() body: { username: string; password: string }) {
    return this.adminService.login(body);
  }

  @UseGuards(AdminGuard)
  @Get('me')
  me(@Req() req: any) {
    return req.adminUser;
  }

  @UseGuards(AdminGuard)
  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  @UseGuards(AdminGuard)
  @Get('traffic')
  getTraffic() {
    return this.adminService.getTrafficLog();
  }

  @UseGuards(AdminGuard)
  @Get('users')
  listUsers() {
    return this.adminService.listUsers();
  }

  @UseGuards(AdminGuard)
  @Post('users/:id/ten-min/offer')
  offerTenMin(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.updateUserTenMinStatus(id, 'OFFER');
  }

  @UseGuards(AdminGuard)
  @Post('users/:id/ten-min/approve')
  approveTenMin(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.updateUserTenMinStatus(id, 'APPROVE');
  }

  @UseGuards(AdminGuard)
  @Post('users/:id/ten-min/reject')
  rejectTenMin(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.updateUserTenMinStatus(id, 'REJECT');
  }

  @UseGuards(AdminGuard)
  @Post('users/:id/ten-min/revoke')
  revokeTenMin(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.updateUserTenMinStatus(id, 'REVOKE');
  }

  @UseGuards(AdminGuard)
  @Post('users/:id/routine/toggle')
  toggleUserRoutine(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: { enabled?: boolean },
  ) {
    return this.adminService.toggleUserRoutine(id, body?.enabled);
  }

  @UseGuards(AdminGuard)
  @Get('tests')
  listAllTests() {
    return this.adminService.listAllTests();
  }

  @UseGuards(AdminGuard)
  @Get('attempts')
  listAttempts() {
    return this.adminService.listRecentAttempts();
  }

  @UseGuards(AdminGuard)
  @Get('admins')
  listAdmins() {
    return this.adminService.listAdmins();
  }

  @UseGuards(AdminGuard)
  @Post('admins')
  createAdmin(@Body() body: { name: string; username: string; password: string }) {
    return this.adminService.createAdmin(body);
  }

  @UseGuards(AdminGuard)
  @Patch('password')
  changePassword(
    @Req() req: any,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    return this.adminService.changePassword(req.adminUser.id, body);
  }

  @UseGuards(AdminGuard)
  @Get('tests/:id')
  getFullTest(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.getFullTest(id);
  }

  @UseGuards(AdminGuard)
  @Patch('tests/:id')
  updateTest(
    @Param('id', ParseIntPipe) id: number,
    @Body()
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
    return this.adminService.updateTest(id, body);
  }

  @UseGuards(AdminGuard)
  @Delete('books/:id')
  deleteBook(@Param('id', ParseIntPipe) id: number, @Query('cascade') cascade?: string) {
    return this.adminService.deleteBook(id, cascade === 'true');
  }

  @UseGuards(AdminGuard)
  @Delete('users/:id')
  deleteUser(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteUser(id);
  }

  @UseGuards(AdminGuard)
  @Get('practice/decks')
  listPracticeDecks(@Query('kind') kind?: string) {
    return this.practiceService.listAllDecksForAdmin(kind);
  }

  @UseGuards(AdminGuard)
  @Post('practice/decks/upload-md')
  @UseInterceptors(FileInterceptor('file'))
  adminUploadPracticeMarkdown(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body()
    body: {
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
      origin: DeckOrigin.ADMIN,
      userId: null,
      title: body.title || file?.originalname?.replace(/\.md$/i, '') || 'Shared Studio Deck',
      description: body.description,
      markdown,
    });
  }

  @UseGuards(AdminGuard)
  @Post('practice/decks/manual')
  adminAddPracticeItem(
    @Body()
    body: {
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
      origin: DeckOrigin.ADMIN,
      userId: null,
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

  @UseGuards(AdminGuard)
  @Delete('practice/decks/:id')
  adminDeletePracticeDeck(@Param('id', ParseIntPipe) id: number) {
    return this.practiceService.adminDeleteDeck(id);
  }
}
