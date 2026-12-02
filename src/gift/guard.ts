/**
 * ЗАХИСТ ПУБЛІЧНОГО ДЕПЛОЮ (D9): сайт відкритий, а ключ Gemini платний.
 *   1. вимикач — змінна GIFT_AGENT_ENABLED=false вимикає агента без нового деплою;
 *   2. ліміт запитів з однієї IP — RATE.max за RATE.windowMs;
 *   3. денна стеля витрат — GIFT_DAILY_USD (за замовчуванням $1), рахується з usage кожної відповіді.
 * Чесна межа: лічильники живуть у пам'яті одного інстансу функції. На Vercel інстансів може
 * бути кілька, тож ліміти приблизні; жорстка межа — бюджет у Google Cloud (docs/limits.md).
 */
export const RATE = { max: 8, windowMs: 10 * 60_000 } as const;

export type GuardVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly status: 429 | 503; readonly reason: 'disabled' | 'rate' | 'daily-cap'; readonly message: string };

export interface Guard {
  check(ip: string): GuardVerdict;
  spend(usd: number): void;
  readonly state: () => { readonly enabled: boolean; readonly spentTodayUsd: number; readonly dailyCapUsd: number };
}

export function createGuard(opts: { env?: Record<string, string | undefined>; now?: () => number } = {}): Guard {
  const env = opts.env ?? process.env;
  const now = opts.now ?? Date.now;
  const hits = new Map<string, number[]>();
  let day = '';
  let spent = 0;

  const enabled = (): boolean => env.GIFT_AGENT_ENABLED?.trim().toLowerCase() !== 'false';
  const cap = (): number => {
    const v = Number(env.GIFT_DAILY_USD);
    return Number.isFinite(v) && v > 0 ? v : 1;
  };
  const today = (): string => new Date(now()).toISOString().slice(0, 10);
  const rollDay = (): void => {
    if (day !== today()) {
      day = today();
      spent = 0;
    }
  };

  return {
    check(ip) {
      if (!enabled()) return { ok: false, status: 503, reason: 'disabled', message: 'Агента тимчасово вимкнено. Спробуйте пізніше.' };
      rollDay();
      if (spent >= cap()) return { ok: false, status: 503, reason: 'daily-cap', message: 'Денний ліміт запитів вичерпано. Повертайтеся завтра.' };
      const t = now();
      const recent = (hits.get(ip) ?? []).filter((x) => t - x < RATE.windowMs);
      if (recent.length >= RATE.max) {
        hits.set(ip, recent);
        return { ok: false, status: 429, reason: 'rate', message: 'Забагато запитів поспіль. Зачекайте кілька хвилин.' };
      }
      recent.push(t);
      hits.set(ip, recent);
      return { ok: true };
    },
    spend(usd) {
      rollDay();
      spent += usd;
    },
    state: () => {
      rollDay();
      return { enabled: enabled(), spentTodayUsd: Math.round(spent * 10000) / 10000, dailyCapUsd: cap() };
    },
  };
}

/** Один на процес — для API-маршруту. */
export const guard = createGuard();

/** IP клієнта за проксі Vercel; без заголовка — спільний кошик 'unknown'. */
export function clientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip')?.trim() || 'unknown';
}
