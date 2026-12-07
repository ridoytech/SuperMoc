import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get()
  rootHealth() {
    return {
      ok: true,
      service: 'SuperMoc IELTS Studio API',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health')
  apiHealth() {
    return {
      ok: true,
      service: 'SuperMoc IELTS Studio API',
      timestamp: new Date().toISOString(),
    };
  }
}
