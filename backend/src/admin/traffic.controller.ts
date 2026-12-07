import { Body, Controller, Get, Post } from '@nestjs/common';
import { AdminService } from './admin.service';

@Controller('traffic')
export class TrafficController {
  constructor(private readonly adminService: AdminService) {}

  @Post()
  track(
    @Body()
    body: {
      eventType?: string;
      path: string;
      userId?: number;
      studentName?: string;
    },
  ) {
    return this.adminService.recordTraffic(body);
  }

  @Get('status')
  publicStatus() {
    return this.adminService.getPublicStatus();
  }
}
