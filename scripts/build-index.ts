/**
 * Побудова індексу: corpus/*.md → фрагменти → вектори Gemini → data/index.json.
 * Перенесено з Лаб. 2 (scripts/build-index.ts); зміни: лише Gemini, у documents
 * додано назву й URL статті (для посилань на лендінгу).
 *   npx tsx --env-file=.env.local scripts/build-index.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import { chunkDocument, normalize, RULE } from '../src/rag/chunk';
import { geminiEmbedder } from '../src/rag/embed';
import { round6, saveIndex, sha256, type IndexedChunk, type IndexFile } from '../src/rag/store';

const CORPUS = 'corpus';
const OUT = 'data/index.json';
const NORMALIZATION = 'BOM прибрано, CRLF→LF, пробіли в кінці рядків прибрано';

function front(text: string, key: string): string {
  const m = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(text.split('\n---', 2)[0] ?? '');
  return m?.[1]?.trim() ?? '';
}

const embedder = geminiEmbedder();
const started = performance.now();
const documents: IndexFile['documents'][number][] = [];
const chunks: IndexedChunk[] = [];

const files = readdirSync(CORPUS).filter((f) => /\.md$/i.test(f) && f !== 'README.md').sort();
for (const file of files) {
  const docId = file.replace(/\.md$/i, '');
  const raw = readFileSync(join(CORPUS, file), 'utf8');
  // Службову шапку (id/title/source/license) не індексуємо: інакше вона потрапляє в перший
  // фрагмент і показується людині як «цитата». Метадані йдуть у documents окремо.
  const text = normalize(raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ''));
  const parts = chunkDocument(docId, text, RULE);
  const vectors = await embedder.embedDocuments(parts.map((p) => p.text));
  parts.forEach((part, i) => {
    const vector = vectors[i];
    if (vector === undefined) throw new Error(`${part.id}: немає вектора`);
    chunks.push({ ...part, vector: vector.map(round6) });
  });
  documents.push({
    id: docId,
    path: join(CORPUS, file),
    chars: text.length,
    sha256: sha256(text),
    title: front(raw, 'title') || docId,
    url: decodeURI(front(raw, 'source').split(' ')[0] ?? ''),
  });
  console.log(`  ${docId}: ${text.length} симв. → ${parts.length} фрагм.`);
}

saveIndex(OUT, {
  version: 1,
  builtAt: new Date().toISOString(),
  embedder: embedder.id,
  dimensions: embedder.dimensions,
  rule: RULE,
  normalization: NORMALIZATION,
  documents,
  chunks,
});
console.log(`\n${documents.length} документів, ${chunks.length} фрагментів, ${embedder.id}, ${((performance.now() - started) / 1000).toFixed(1)} с → ${OUT}`);
