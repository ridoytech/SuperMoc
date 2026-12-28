import type { ConfigService } from '@nestjs/config';

export function readKeyPool(
  config: ConfigService,
  pluralEnv: string,
  singularEnv: string,
): string[] {
  const rawPlural = config.get<string>(pluralEnv) || '';
  const rawSingular = config.get<string>(singularEnv) || '';
  const combined = `${rawPlural},${rawSingular}`
    .split(/[,;\r\n]+/)
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
  return Array.from(new Set(combined));
}

export class KeyCooldownPool {
  private readonly cooldownUntil = new Map<string, number>();
  private readonly cursor = new Map<string, number>();

  private slotId(provider: string, key: string, model: string): string {
    return `${provider}:${key.slice(-8)}:${model}`;
  }

  isCoolingDown(provider: string, key: string, model: string): boolean {
    const id = this.slotId(provider, key, model);
    return (this.cooldownUntil.get(id) || 0) > Date.now();
  }

  markFailure(provider: string, key: string, model: string, errText: string): void {
    const id = this.slotId(provider, key, model);
    if (/\b429\b|rate.?limit|quota|too many/i.test(errText)) {
      this.cooldownUntil.set(id, Date.now() + 5 * 60 * 1000);
    } else if (/\b40[12]\b|invalid.?api.?key|insufficient|credit/i.test(errText)) {
      this.cooldownUntil.set(id, Date.now() + 15 * 60 * 1000);
    }
  }

  /**
   * Returns keys rotated round-robin, placing non-cooling keys first.
   */
  orderedKeys(provider: string, keys: string[], model: string): string[] {
    if (keys.length === 0) return [];
    const start = (this.cursor.get(provider) || 0) % keys.length;
    this.cursor.set(provider, (start + 1) % keys.length);
    const rotated = [...keys.slice(start), ...keys.slice(0, start)];
    return rotated.filter((k) => !this.isCoolingDown(provider, k, model));
  }
}
