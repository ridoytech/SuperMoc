import { BadRequestException, Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { VoiceHistoryTurn, VoiceMode, VoiceService } from './voice.service';
import { PiperTtsService } from './piper-tts.service';

@Controller('voice')
export class VoiceController {
  constructor(
    private readonly voiceService: VoiceService,
    private readonly piperTts: PiperTtsService,
  ) {}

  @Get('voices')
  listVoices() {
    return this.piperTts.listAvailableVoices();
  }

  @Post('tts')
  async synthesizeSpeech(
    @Body() body: { text?: string; voiceId?: string },
    @Res() res: Response,
  ) {
    const text = String(body?.text || '').trim();
    if (!text) {
      throw new BadRequestException('Text is required for TTS.');
    }
    const wav = await this.piperTts.synthesizeWav(text, body?.voiceId || 'us-female');
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wav.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(wav);
  }

  @Post('stream')
  async streamVoice(
    @Body()
    body: {
      mode?: VoiceMode;
      userName?: string;
      history?: VoiceHistoryTurn[];
      message?: string;
      interruptedText?: string;
    },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const message = String(body?.message || '').trim();
    if (!message) {
      throw new BadRequestException('Message text is required.');
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const ctl = new AbortController();
    req.on('close', () => {
      ctl.abort();
    });

    const writeEvent = (event: string, data: any) => {
      if (res.writableEnded || ctl.signal.aborted) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const fullText = await this.voiceService.streamReply(
        {
          mode: body.mode,
          userName: body.userName,
          history: body.history,
          message,
          interruptedText: body.interruptedText,
        },
        (delta) => writeEvent('delta', { text: delta }),
        ctl.signal,
      );

      if (!ctl.signal.aborted) {
        writeEvent('done', { fullText });
      }
    } catch (err: any) {
      if (!ctl.signal.aborted) {
        writeEvent('error', { message: err?.message || 'Voice response failed.' });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
}
