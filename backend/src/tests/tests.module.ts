import { Module } from '@nestjs/common';
import { TestsController } from './tests.controller';
import { TenMinController } from './ten-min.controller';
import { TestsService } from './tests.service';

@Module({
  controllers: [TestsController, TenMinController],
  providers: [TestsService],
  exports: [TestsService],
})
export class TestsModule {}
