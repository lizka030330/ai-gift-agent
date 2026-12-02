/**
 * Стійкість: зводить кілька прогонів evals/run.ts одного й того самого коду.
 *   npx tsx evals/stability.ts evals/runs/A.json evals/runs/B.json evals/runs/C.json
 * Без аргументів бере 3 останні прогони з однаковим набором (34 запити) і без файлів -d13.
 * Мережі й моделі не потребує — лише читає файли. Пише evals/stability-report.md.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { passK, perQuery, spread, type RunRow } from '../src/gift/stability';

interface RunFile {
  at: string;
  agent: { citeHitRate: number; correctRefusalRate: number; falseRefusals: number };
  clarify?: { clarifyRate: number; unneededClarify: number };
  components: { structuredFirstTry: number; avgSteps: number };
  usd: number;
  rows: RunRow[];
}

const EXCLUDE = new Set(['2026-12-02T21-32-55-335Z.json']); // експеримент D13 — інший індекс
const args = process.argv.slice(2);
const files =
  args.length > 0
    ? args
    : readdirSync('evals/runs')
        .filter((f) => f.endsWith('.json') && !EXCLUDE.has(f))
        .sort()
        .map((f) => `evals/runs/${f}`)
        .filter((f) => (JSON.parse(readFileSync(f, 'utf8')) as RunFile).rows.length === 34)
        .slice(-3);
if (files.length < 2) throw new Error(`потрібно щонайменше 2 прогони, знайдено ${files.length}`);
const runs = files.map((f) => JSON.parse(readFileSync(f, 'utf8')) as RunFile);

const s = {
  cite: spread(runs.map((r) => r.agent.citeHitRate)),
  refusal: spread(runs.map((r) => r.agent.correctRefusalRate)),
  falseRef: spread(runs.map((r) => r.agent.falseRefusals)),
  clarify: spread(runs.map((r) => r.clarify?.clarifyRate ?? 0)),
  firstTry: spread(runs.map((r) => r.components.structuredFirstTry)),
  steps: spread(runs.map((r) => r.components.avgSteps)),
  usd: spread(runs.map((r) => r.usd)),
};
const pq = perQuery(runs.map((r) => r.rows));
const k = runs.length;
const pa = passK(pq, 'answerable');
const pu = passK(pq, 'unanswerable');
const pc = passK(pq, 'clarify');
const fmt = (x: { mean: number; sd: number; min: number; max: number }): string => `${x.mean} ± ${x.sd} (${x.min}–${x.max})`;
const unstable = pq.filter((q) => q.passes > 0 && q.passes < q.runs);
const always = pq.filter((q) => q.passes === 0);

const report = `# Стійкість оцінки (${k} прогони одного коду)

Прогони: ${runs.map((r) => r.at).join(' · ')}
Файли: ${files.map((f) => `\`${f}\``).join(', ')}

| Метрика | середнє ± sd (мін–макс) |
|---|---|
| Влучання цитат (26) | ${fmt(s.cite)} |
| Правильні відмови (5) | ${fmt(s.refusal)} |
| Хибні відмови (шт.) | ${fmt(s.falseRef)} |
| Правильні уточнення (3) | ${fmt(s.clarify)} |
| Схема з першої спроби | ${fmt(s.firstTry)} |
| Кроків на запит | ${fmt(s.steps)} |
| Вартість прогону, $ | ${fmt(s.usd)} |

| Тип запитів | n | pass@${k} (хоч раз) | pass^${k} (щоразу) |
|---|---|---|---|
| з відповіддю в корпусі | ${pa.n} | ${pa.passAtK} | ${pa.passAllK} |
| без відповіді (відмова) | ${pu.n} | ${pu.passAtK} | ${pu.passAllK} |
| розмиті (уточнення) | ${pc.n} | ${pc.passAtK} | ${pc.passAllK} |

**Нестабільні** (то проходять, то ні): ${unstable.length === 0 ? 'немає' : unstable.map((q) => `${q.id} ${q.marks}`).join(', ')}
**Не пройшли жодного разу:** ${always.length === 0 ? 'немає' : always.map((q) => `${q.id} ${q.marks}`).join(', ')}

## По запитах

| id | тип | проходи | ${runs.map((_, i) => `#${i + 1}`).join(' | ')} |
|---|---|---|${runs.map(() => '---').join('|')}|
${pq.map((q) => `| ${q.id} | ${q.kind} | ${q.passes}/${q.runs} | ${[...q.marks].join(' | ')} |`).join('\n')}
`;
writeFileSync('evals/stability-report.md', report);
console.log(report.split('## По запитах')[0]);
