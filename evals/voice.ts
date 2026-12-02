/**
 * Оцінка голосового входу (компонент 7): точність транскрипції на власних записах.
 *   npx tsx --env-file=.env.local evals/voice.ts
 * Записи — evals/voice/*.wav|mp3|ogg|flac (m4a з «Диктофона» спершу: afconvert -f WAVE -d LEI16@16000 in.m4a out.wav), очікуваний текст — evals/voice/cases.jsonl
 * ({"file": "v-01.webm", "expected": "подарунок колезі на Різдво"}). Пише evals/voice-report.md.
 * Платно: кілька коротких аудіо (центи).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { priceUsd } from '../src/cost';
import { CHAT } from '../src/gift/config';
import { transcribe, wordAccuracy } from '../src/gift/transcribe';

const MIME: Record<string, string> = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.aac': 'audio/aac' };
const cases = readFileSync('evals/voice/cases.jsonl', 'utf8')
  .split('\n')
  .filter((l) => l.trim() !== '')
  .map((l) => JSON.parse(l) as { file: string; expected: string });

const lines: string[] = [];
let sum = 0;
let usd = 0;
for (const c of cases) {
  const mime = MIME[path.extname(c.file).toLowerCase()] ?? 'application/octet-stream';
  const bytes = new Uint8Array(readFileSync(path.join('evals/voice', c.file)));
  const t0 = Date.now();
  const r = await transcribe(bytes, mime);
  const ms = Date.now() - t0;
  const got = r.status === 'ok' ? r.text : `(${r.status}: ${r.message})`;
  const acc = r.status === 'ok' ? wordAccuracy(c.expected, r.text) : 0;
  if (r.status === 'ok') usd += priceUsd(CHAT, r.usage);
  sum += acc;
  lines.push(`| ${c.file} | ${Math.round(bytes.byteLength / 1024)} КБ | ${c.expected} | ${got} | ${acc} | ${ms} |`);
  console.log(c.file, acc, got);
}
const mean = cases.length === 0 ? 0 : Math.round((sum / cases.length) * 1000) / 1000;
writeFileSync(
  'evals/voice-report.md',
  `# Оцінка голосового входу

Прогін: ${new Date().toISOString()} · модель \`${CHAT.id}\` · записів: ${cases.length}
Середня точність слів (1 − WER): **${mean}** · вартість ≈ $${usd.toFixed(4)} (за текстовою ставкою; аудіо може коштувати інакше — docs/cost.md)

| файл | розмір | очікувано | розпізнано | точність | мс |
|---|---|---|---|---|---|
${lines.join('\n')}
`,
);
console.log(`\nсередня точність слів: ${mean} · $${usd.toFixed(4)}`);
