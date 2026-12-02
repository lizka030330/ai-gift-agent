/**
 * Оцінка агента проти базового варіанта на evals/queries.jsonl.
 *   npx tsx --env-file=.env.local evals/run.ts            # усі 30 запитів (платно)
 *   npx tsx --env-file=.env.local evals/run.ts a-01 q-21  # лише вибрані id
 * Пише evals/report.md і сирі рядки в evals/runs/<час>.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

import { addUsage, priceUsd, ZERO_USAGE, type Usage } from '../src/cost';
import { adviseGift } from '../src/gift/advise';
import { CHAT } from '../src/gift/config';
import { citedDocsOf, clarifyStats, scoreRow, summarize, type EvalRow, type Summary } from '../src/gift/eval';
import { geminiChatModel, loadRuntime } from '../src/gift/runtime';
import { baselineRows, readQueries } from './baseline';

const only = new Set(process.argv.slice(2));
const queries = readQueries().filter((q) => only.size === 0 || only.has(q.id));
const { index, embedder } = loadRuntime();
const model = geminiChatModel();

const rows: (EvalRow & { datesShown: number; steps: number; searches: string[]; rejections: number; ms: number; usd: number })[] = [];
let usage: Usage = ZERO_USAGE;
for (const q of queries) {
  const t0 = performance.now();
  const r = await adviseGift(q.query, { model, index, embedder, session: `eval-${q.id}` });
  const ms = Math.round(performance.now() - t0);
  const u = r.status === 'ok' || r.status === 'budget' ? r.usage : ZERO_USAGE;
  usage = addUsage(usage, u);
  const refused = r.status === 'ok' && r.advice.refused;
  const clarified = r.status === 'ok' && r.advice.clarify !== null;
  const datesShown = r.status === 'ok' ? r.dates.length : 0;
  const searches = 'searches' in r ? r.searches : [];
  const rejections = 'rejections' in r ? r.rejections : 0;
  const row = { ...scoreRow(q, r.status, refused, citedDocsOf(r), clarified), datesShown, steps: 'steps' in r ? r.steps : 0, searches, rejections, ms, usd: priceUsd(CHAT, u) };
  rows.push(row);
  console.log(`${q.id} ${row.hit ? '✓' : '✗'} ${r.status}${refused ? ' (відмова)' : ''}${clarified ? ' (уточнення)' : ''}${datesShown ? ` (дат: ${datesShown})` : ''} [${row.citedDocs.join(',')}] ${ms} мс · пошук: ${searches.join(' | ')}`);
}

const agent = summarize(rows);
const clar = clarifyStats(rows);
const base = summarize(baselineRows(index, queries));
const sorted = rows.map((r) => r.ms).sort((a, b) => a - b);
const p50 = sorted[Math.floor(sorted.length / 2)] ?? 0;
const usd = priceUsd(CHAT, usage);
const at = new Date().toISOString();

// числа окремих компонентів
const done = rows.filter((r) => r.status === 'ok');
const firstTry = done.filter((r) => r.rejections === 0).length;
const totalRejections = rows.reduce((a, r) => a + r.rejections, 0);
const avg = (xs: number[]): number => (xs.length === 0 ? 0 : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100);
const components = {
  structuredFirstTry: done.length === 0 ? 0 : Math.round((firstTry / done.length) * 1000) / 1000,
  schemaRejections: totalRejections,
  avgSteps: avg(rows.map((r) => r.steps)),
  maxSteps: Math.max(0, ...rows.map((r) => r.steps)),
  avgSearches: avg(rows.map((r) => r.searches.length)),
  budgetStops: rows.filter((r) => r.status === 'budget').length,
  withDates: rows.filter((r) => r.datesShown > 0).length,
};

const line = (name: string, s: Summary): string =>
  `| ${name} | ${s.citeHitRate} (${s.answerable}) | ${s.correctRefusalRate} (${s.unanswerable}) | ${s.falseRefusals} | ${s.failures} |`;

const report = `# Звіт оцінки

Прогін: ${at} · модель \`${CHAT.id}\` · індекс \`${index.embedder}\` · запитів: ${queries.length}

| Варіант | Влучання цитат (n) | Правильні відмови (n) | Хибні відмови | Збої |
|---|---|---|---|---|
${line('Агент (гібридний RAG + цикл + схема)', agent)}
${line('Базовий (BM25, топ-3 документи)', base)}

Затримка агента p50: ${p50} мс · токени: вх ${usage.inputTokens}, вих ${usage.outputTokens} · вартість чату: $${usd.toFixed(4)}
(ембединги запитів не враховано — див. docs/cost.md).

## Числа компонентів

| Компонент | Метрика | Значення |
|---|---|---|
| Структурований вивід | частка відповідей, прийнятих схемою з першої спроби | ${components.structuredFirstTry} (${firstTry} з ${done.length}) |
| Структурований вивід | відхилень схемою за прогін (кожне → новий крок) | ${components.schemaRejections} |
| Агентний цикл | кроків на запит: середнє / максимум (ліміт 6) | ${components.avgSteps} / ${components.maxSteps} |
| Агентний цикл | викликів пошуку на запит, середнє | ${components.avgSearches} |
| Агентний цикл | зупинок за лімітом кроків чи токенів | ${components.budgetStops} |
| Виклик інструмента | відповідей із датою свята з живого API (holiday_dates) | ${components.withDates} з ${rows.length} |
| Уточнення | правильні уточнення на розмитих запитах / зайві на решті | ${clar.clarifyRate} (${clar.clarify}) / ${clar.unneededClarify} |
| Гібридний RAG | recall@5 без моделі | див. \`evals/retrieval-report.md\` |

Влучання — усі документи з \`must_cite\` серед процитованих. Набір: 25 запитів золотого
набору Лаб. 2 (\`origin: lab2-golden@3fe506f\`) + запити-поради курсової + розмиті запити з теґом \`clarify\`
(для них влучання — уточнення; у «відмови» вони не входять).

## Рядки

| id | влучання | статус | відмова/уточнення | процитовано | дат | пошуки | кроків | відхилень | мс |
|---|---|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.id} | ${r.hit ? '✓' : '✗'} | ${r.status} | ${r.refused ? 'відмова' : r.clarified ? 'уточнення' : ''} | ${r.citedDocs.join(', ')} | ${r.datesShown || ''} | ${r.searches.join(' · ')} | ${r.steps} | ${r.rejections} | ${r.ms} |`).join('\n')}
`;

writeFileSync('evals/report.md', report);
mkdirSync('evals/runs', { recursive: true });
writeFileSync(`evals/runs/${at.replace(/[:.]/g, '-')}.json`, JSON.stringify({ at, model: CHAT.id, agent, baseline: base, components, clarify: clar, usage, usd, p50, rows }, null, 2));
console.log(`\nагент: ${JSON.stringify(agent)}\nуточнення: ${JSON.stringify(clar)}\nбазовий: ${JSON.stringify(base)}\nкомпоненти: ${JSON.stringify(components)}\n$${usd.toFixed(4)} · p50 ${p50} мс`);
