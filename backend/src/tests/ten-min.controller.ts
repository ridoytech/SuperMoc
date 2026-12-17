import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { TestsService } from './tests.service';

@Controller('ten-min')
export class TenMinController {
  constructor(private readonly testsService: TestsService) {}

  @Get('status')
  getStatus(@Query('userId') userId?: string) {
    return this.testsService.getTenMinStatus(Number(userId || 0));
  }

  @Post('request')
  requestAccess(@Body() body: { userId: number }) {
    return this.testsService.requestTenMinAccess(Number(body?.userId || 0));
  }

  @Get('modules')
  getModules(@Query('userId') userId?: string) {
    return this.testsService.getTenMinModules(Number(userId || 0));
  }
}
