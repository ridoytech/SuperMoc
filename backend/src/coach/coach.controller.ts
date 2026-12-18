import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CoachService } from './coach.service';

@Controller()
export class CoachController {
  constructor(private readonly coachService: CoachService) {}

  @Get('coach/dashboard')
  getDashboardCoach(@Query('userId') userId?: string) {
    return this.coachService.getDashboardCoach(Number(userId || 0));
  }

  @Post('coach/dashboard')
  generateDashboardCoach(@Body() body: { userId: number }) {
    return this.coachService.generateDashboardCoach(Number(body?.userId || 0));
  }

  @Post('attempts/:id/coach')
  generateAttemptCoach(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: { force?: boolean },
  ) {
    return this.coachService.generateAttemptCoach(id, Boolean(body?.force));
  }

  @Get('nikolas/history')
  getNikolasHistory(@Query('userId') userId?: string) {
    return this.coachService.getNikolasHistory(Number(userId || 0));
  }

  @Post('nikolas/chat')
  chatWithNikolas(@Body() body: { userId: number; message: string }) {
    return this.coachService.chatWithNikolas(Number(body?.userId || 0), body?.message || '');
  }

  @Delete('nikolas/history')
  clearNikolasHistory(@Query('userId') userId?: string) {
    return this.coachService.clearNikolasHistory(Number(userId || 0));
  }
}
