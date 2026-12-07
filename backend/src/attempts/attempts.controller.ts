import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { AttemptsService } from './attempts.service';

@Controller('attempts')
export class AttemptsController {
  constructor(private readonly attemptsService: AttemptsService) {}

  @Get()
  list(@Query('studentName') studentName?: string, @Query('userId') userId?: string) {
    return this.attemptsService.listAttempts(studentName, userId ? Number(userId) : undefined);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.attemptsService.getAttempt(id);
  }

  @Post('submit')
  submit(
    @Body()
    body: {
      mockTestId: number;
      userId?: number;
      studentName?: string;
      answers: Record<string, any>;
      flagged?: number[];
      timeSpentSec?: number;
    },
  ) {
    return this.attemptsService.submitAttempt(body);
  }

  @Post(':id/regrade')
  regrade(@Param('id', ParseIntPipe) id: number, @Body() body: { manualKeyText: string }) {
    return this.attemptsService.regradeWithManualKey(id, body.manualKeyText);
  }

  @Patch(':id/toggle')
  toggle(@Param('id', ParseIntPipe) id: number, @Body() body: { questionNumber: number }) {
    return this.attemptsService.toggleQuestionCorrect(id, Number(body.questionNumber));
  }

  @Post(':id/explain')
  explain(@Param('id', ParseIntPipe) id: number) {
    return this.attemptsService.explainAttemptMistakes(id);
  }
}
