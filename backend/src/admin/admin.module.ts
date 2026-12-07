import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { TrafficController } from './traffic.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { PracticeModule } from '../practice/practice.module';

@Module({
  imports: [PracticeModule],
  controllers: [AdminController, TrafficController],
  providers: [AdminService, AdminGuard],
  exports: [AdminService],
})
export class AdminModule {}
