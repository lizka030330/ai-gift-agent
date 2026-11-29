/**
 * Наскрізний сценарій однією командою (те саме, що робить сайт):
 *   npx tsx --env-file=.env.local scripts/ask.ts "подарунок колезі на Різдво"
 * Друкує пораду, джерела, кроки, токени й вартість; трасу дописує в docs/traces/ask.jsonl.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

import { priceUsd } from '../src/cost';
import { adviseGift } from '../src/gift/advise';
import { CHAT } from '../src/gift/config';
import { geminiChatModel, loadRuntime } from '../src/gift/runtime';

const request = process.argv.slice(2).join(' ').trim();
if (request === '') {
  console.error('Використання: npx tsx --env-file=.env.local scripts/ask.ts "<кому і з якої нагоди подарунок>"');
  process.exit(2);
}

const { index, embedder } = loadRuntime();
const t0 = performance.now();
const r = await adviseGift(request, { model: geminiChatModel(), index, embedder, session: `ask-${Date.now()}` });
const ms = Math.round(performance.now() - t0);

console.log(JSON.stringify(r, null, 2));
if (r.status === 'ok' || r.status === 'budget') {
  const usd = priceUsd(CHAT, r.usage);
  console.log(`\nстатус: ${r.status} · кроків: ${r.steps} · пошуки: ${r.searches.join(' | ')} · токени: вх ${r.usage.inputTokens} (кеш ${r.usage.cachedTokens}), вих ${r.usage.outputTokens} · $${usd.toFixed(5)} · ${ms} мс`);
  mkdirSync('docs/traces', { recursive: true });
  appendFileSync(
    'docs/traces/ask.jsonl',
    `${JSON.stringify({ at: new Date().toISOString(), request, status: r.status, steps: r.steps, searches: r.searches, usage: r.usage, usd: Number(usd.toFixed(6)), ms, model: CHAT.id })}\n`,
  );
}
