import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { AiModule } from './ai/ai.module';
import { TestsModule } from './tests/tests.module';
import { AttemptsModule } from './attempts/attempts.module';
import { PracticeModule } from './practice/practice.module';
import { VoiceModule } from './voice/voice.module';
import { TranslateModule } from './translate/translate.module';
import { CoachModule } from './coach/coach.module';
import { BooksModule } from './books/books.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    StorageModule,
    AuthModule,
    AdminModule,
    AiModule,
    TestsModule,
    AttemptsModule,
    PracticeModule,
    VoiceModule,
    TranslateModule,
    CoachModule,
    BooksModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
