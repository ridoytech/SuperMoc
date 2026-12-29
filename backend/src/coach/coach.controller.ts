import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CoachService } from './coach.service';

@Controller()
export class CoachController {
  constructor(private readonly coachService: CoachService) {}

  @Get('coach/dashboard')
  getDashboardCoach(@Query('userId') userId?: string, @Query('lang') lang?: string) {
    return this.coachService.getDashboardCoach(Number(userId || 0), lang === 'bn' ? 'bn' : 'en');
  }

  @Post('coach/dashboard')
  generateDashboardCoach(@Body() body: { userId: number; lang?: 'en' | 'bn' }) {
    return this.coachService.generateDashboardCoach(
      Number(body?.userId || 0),
      body?.lang === 'bn' ? 'bn' : 'en',
    );
  }

  @Post('attempts/:id/coach')
  generateAttemptCoach(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: { force?: boolean; lang?: 'en' | 'bn' },
  ) {
    return this.coachService.generateAttemptCoach(
      id,
      Boolean(body?.force),
      body?.lang === 'bn' ? 'bn' : 'en',
    );
  }

  @Post('attempts/:id/mistake-clips')
  getMistakeClips(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: { force?: boolean; lang?: 'en' | 'bn' },
  ) {
    return this.coachService.getAttemptMistakeClips(
      id,
      Boolean(body?.force),
      body?.lang === 'bn' ? 'bn' : 'en',
    );
  }

  @Get('nikolas/history')
  getNikolasHistory(@Query('userId') userId?: string) {
    return this.coachService.getNikolasHistory(Number(userId || 0));
  }

  @Post('nikolas/chat')
  chatWithNikolas(@Body() body: { userId: number; message: string; imageDataUrl?: string }) {
    return this.coachService.chatWithNikolas(
      Number(body?.userId || 0),
      body?.message || '',
      body?.imageDataUrl,
    );
  }

  @Post('nikolas/apply-routine')
  applyNikolasRoutine(@Body() body: { userId: number; tasks: any[] }) {
    return this.coachService.applyNikolasRoutine(
      Number(body?.userId || 0),
      Array.isArray(body?.tasks) ? body.tasks : [],
    );
  }

  @Post('nikolas/counsel-attempt')
  counselAttempt(@Body() body: { userId: number; attemptId: number }) {
    return this.coachService.counselAttemptWithNikolas(
      Number(body?.userId || 0),
      Number(body?.attemptId || 0),
    );
  }

  @Delete('nikolas/history')
  clearNikolasHistory(@Query('userId') userId?: string) {
    return this.coachService.clearNikolasHistory(Number(userId || 0));
  }

  @Get('routine')
  getRoutine(@Query('userId') userId?: string) {
    return this.coachService.getRoutine(Number(userId || 0));
  }

  @Post('routine/progress')
  saveRoutineProgress(@Body() body: { userId: number; progress: any }) {
    return this.coachService.saveRoutineProgress(Number(body?.userId || 0), body?.progress || {});
  }
}
