import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface LocalVoiceOption {
  id: 'us-female' | 'uk-female' | 'us-male';
  label: string;
  fileName: string;
}

export const LOCAL_VOICES: LocalVoiceOption[] = [
  { id: 'us-female', label: 'Aria (US Natural)', fileName: 'en_US-lessac-medium.onnx' },
  { id: 'uk-female', label: 'Cori (UK British)', fileName: 'en_GB-cori-medium.onnx' },
  { id: 'us-male', label: 'Ryan (US Male)', fileName: 'en_US-ryan-medium.onnx' },
];

interface PiperWorker {
  proc: ChildProcessWithoutNullStreams;
  queue: Promise<void>;
  pendingResolve: ((filePath: string) => void) | null;
  pendingReject: ((err: Error) => void) | null;
  stdoutBuf: string;
}

@Injectable()
export class PiperTtsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PiperTtsService.name);
  private readonly workers = new Map<string, PiperWorker>();

  private getExePath(): string {
    if (process.env.PIPER_BIN) return process.env.PIPER_BIN;
    const binName = process.platform === 'win32' ? 'piper.exe' : 'piper';
    return path.resolve(process.cwd(), 'piper', 'piper', binName);
  }

  private getModelPath(fileName: string): string {
    const dir = process.env.PIPER_VOICES_DIR || path.resolve(process.cwd(), 'piper', 'voices');
    return path.resolve(dir, fileName);
  }

  listAvailableVoices() {
    const exeExists = fs.existsSync(this.getExePath());
    return LOCAL_VOICES.map((v) => ({
      id: v.id,
      label: v.label,
      available: exeExists && fs.existsSync(this.getModelPath(v.fileName)),
    }));
  }

  onModuleInit() {
    // Warm up default US Female voice in background so first sentence responds in ~160ms
    try {
      if (fs.existsSync(this.getExePath()) && fs.existsSync(this.getModelPath(LOCAL_VOICES[0].fileName))) {
        this.ensureWorker('us-female');
        this.logger.log('Pre-warmed Piper local neural TTS worker (us-female)');
      }
    } catch (err: any) {
      this.logger.warn(`Could not pre-warm Piper TTS: ${err?.message}`);
    }
  }

  onModuleDestroy() {
    for (const worker of this.workers.values()) {
      try {
        worker.proc.kill();
      } catch {}
    }
    this.workers.clear();
  }

  private ensureWorker(voiceId: string): PiperWorker {
    const existing = this.workers.get(voiceId);
    if (existing && !existing.proc.killed && existing.proc.exitCode === null) {
      return existing;
    }

    const opt = LOCAL_VOICES.find((v) => v.id === voiceId) || LOCAL_VOICES[0];
    const exe = this.getExePath();
    const model = this.getModelPath(opt.fileName);
    if (!fs.existsSync(exe) || !fs.existsSync(model)) {
      throw new Error(`Local Piper voice "${opt.label}" is not installed on disk.`);
    }

    // Keep at most 1 ONNX worker loaded in memory so 512MB Render Free instances never OOM
    for (const [otherId, otherWorker] of this.workers.entries()) {
      if (otherId !== opt.id) {
        try {
          otherWorker.proc.kill();
        } catch {}
        this.workers.delete(otherId);
      }
    }

    const exeDir = path.dirname(exe);
    const proc = spawn(exe, ['--model', model, '--json-input', '--length_scale', '0.95'], {
      cwd: exeDir,
      env: {
        ...process.env,
        LD_LIBRARY_PATH: exeDir + (process.env.LD_LIBRARY_PATH ? `:${process.env.LD_LIBRARY_PATH}` : ''),
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const worker: PiperWorker = {
      proc,
      queue: Promise.resolve(),
      pendingResolve: null,
      pendingReject: null,
      stdoutBuf: '',
    };

    proc.stdout.on('data', (chunk: Buffer) => {
      worker.stdoutBuf += chunk.toString('utf8');
      const lines = worker.stdoutBuf.split(/\r?\n/);
      worker.stdoutBuf = lines.pop() || '';
      for (const ln of lines) {
        const clean = ln.trim();
        if (!clean) continue;
        if (worker.pendingResolve) {
          const resolve = worker.pendingResolve;
          worker.pendingResolve = null;
          worker.pendingReject = null;
          resolve(clean);
        }
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf8');
      if (/error|exception|failed/i.test(msg)) {
        this.logger.warn(`Piper (${opt.id}): ${msg.trim()}`);
      }
    });

    proc.on('exit', (code) => {
      this.workers.delete(voiceId);
      if (worker.pendingReject) {
        worker.pendingReject(new Error(`Piper worker exited (${code})`));
        worker.pendingResolve = null;
        worker.pendingReject = null;
      }
    });

    this.workers.set(voiceId, worker);
    return worker;
  }

  async synthesizeWav(text: string, voiceId = 'us-female'): Promise<Buffer> {
    const cleanText = String(text || '')
      .replace(/[*_`#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) {
      throw new Error('Empty text for synthesis');
    }

    const opt = LOCAL_VOICES.find((v) => v.id === voiceId) || LOCAL_VOICES[0];
    const worker = this.ensureWorker(opt.id);

    const runJob = () =>
      new Promise<Buffer>((resolve, reject) => {
        const tmpFile = path.join(
          os.tmpdir(),
          `supermoc-piper-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`,
        );

        const timer = setTimeout(() => {
          if (worker.pendingReject) {
            worker.pendingResolve = null;
            worker.pendingReject = null;
          }
          try {
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
          } catch {}
          // Kill stalled Piper process so delayed stdout never desyncs subsequent jobs
          try {
            this.workers.delete(opt.id);
            worker.proc.kill();
          } catch {}
          reject(new Error('Piper synthesis timed out'));
        }, 28000);

        worker.pendingResolve = () => {
          clearTimeout(timer);
          try {
            const buf = fs.readFileSync(tmpFile);
            fs.unlinkSync(tmpFile);
            resolve(buf);
          } catch (err: any) {
            reject(err);
          }
        };
        worker.pendingReject = (err: Error) => {
          clearTimeout(timer);
          try {
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
          } catch {}
          reject(err);
        };

        worker.proc.stdin.write(JSON.stringify({ text: cleanText, output_file: tmpFile }) + '\n');
      });

    const resultPromise = worker.queue.then(runJob, runJob);
    worker.queue = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  }
}
