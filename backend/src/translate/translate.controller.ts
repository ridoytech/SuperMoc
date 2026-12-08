import { Body, Controller, Post } from '@nestjs/common';
import { TranslateLang, TranslateService } from './translate.service';

@Controller('translate')
export class TranslateController {
  constructor(private readonly translateService: TranslateService) {}

  @Post()
  translate(
    @Body()
    body: {
      text?: string;
      sourceLang?: TranslateLang;
      targetLang?: 'en' | 'bn';
    },
  ) {
    return this.translateService.translate({
      text: body?.text || '',
      sourceLang: body?.sourceLang,
      targetLang: body?.targetLang,
    });
  }

  @Post('relations')
  wordRelations(@Body() body: { word?: string }) {
    return this.translateService.getWordRelations(body?.word || '');
  }
}
