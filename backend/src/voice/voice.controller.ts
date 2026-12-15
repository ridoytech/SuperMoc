import { BadRequestException, Body, Controller, Get, Logger, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { VoiceHistoryTurn, VoiceMode, VoiceModeContext, VoiceService } from './voice.service';
import { PiperTtsService } from './piper-tts.service';
import { EdgeTtsService } from './edge-tts.service';

@Controller('voice')
export class VoiceController {
  private readonly logger = new Logger(VoiceController.name);

  constructor(
    private readonly voiceService: VoiceService,
    private readonly edgeTts: EdgeTtsService,
    private readonly piperTts: PiperTtsService,
  ) {}

  @Get('voices')
  listVoices() {
    return this.edgeTts.listVoices();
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
    const voiceId = body?.voiceId || 'us-female';

    try {
      const mp3 = await this.edgeTts.synthesizeMp3(text, voiceId);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(mp3.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(mp3);
      return;
    } catch (err: any) {
      this.logger.warn(`Edge TTS fallback to Piper (${voiceId}): ${err?.message || err}`);
    }

    const piperFallbackId =
      voiceId === 'uk-female' ? 'uk-female' : voiceId === 'us-male' || voiceId === 'uk-male' ? 'us-male' : 'us-female';
    const wav = await this.piperTts.synthesizeWav(text, piperFallbackId);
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
      modeContext?: VoiceModeContext;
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
          modeContext: body.modeContext,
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
