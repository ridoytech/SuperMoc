import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { TranslateController } from './translate.controller';
import { TranslateService } from './translate.service';

@Module({
  imports: [AiModule],
  controllers: [TranslateController],
  providers: [TranslateService],
})
export class TranslateModule {}
