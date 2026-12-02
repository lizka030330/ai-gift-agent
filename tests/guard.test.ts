import { describe, expect, it } from 'vitest';

import { clientIp, createGuard, RATE } from '../src/gift/guard';

describe('захист деплою', () => {
  it('вимикач GIFT_AGENT_ENABLED=false → 503 ще до моделі', () => {
    const v = createGuard({ env: { GIFT_AGENT_ENABLED: 'false' } }).check('1.1.1.1');
    expect(v).toMatchObject({ ok: false, status: 503, reason: 'disabled' });
  });

  it('ліміт з однієї IP: після RATE.max запитів — 429, інша IP не страждає, вікно минає', () => {
    let t = 0;
    const g = createGuard({ env: {}, now: () => t });
    for (let i = 0; i < RATE.max; i++) expect(g.check('a').ok).toBe(true);
    expect(g.check('a')).toMatchObject({ ok: false, status: 429 });
    expect(g.check('b').ok).toBe(true);
    t += RATE.windowMs + 1;
    expect(g.check('a').ok).toBe(true);
  });

  it('денна стеля: після витрат ≥ GIFT_DAILY_USD — 503; наступного дня лічильник з нуля', () => {
    let t = Date.parse('2026-12-02T10:00:00Z');
    const g = createGuard({ env: { GIFT_DAILY_USD: '0.01' }, now: () => t });
    g.spend(0.011);
    expect(g.check('a')).toMatchObject({ ok: false, reason: 'daily-cap' });
    t = Date.parse('2026-12-03T10:00:00Z');
    expect(g.check('a').ok).toBe(true);
    expect(g.state().spentTodayUsd).toBe(0);
  });

  it('IP береться з першого x-forwarded-for', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '9.9.9.9, 10.0.0.1' }))).toBe('9.9.9.9');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
