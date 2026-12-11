import { Module } from '@nestjs/common';
import { VoiceController } from './voice.controller';
import { VoiceService } from './voice.service';
import { PiperTtsService } from './piper-tts.service';
import { EdgeTtsService } from './edge-tts.service';

@Module({
  controllers: [VoiceController],
  providers: [VoiceService, EdgeTtsService, PiperTtsService],
})
export class VoiceModule {}
