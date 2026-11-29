/**
 * ВИКЛИК ІНСТРУМЕНТА: агент сам вирішує, що шукати, і може шукати кілька разів
 * (наприклад, окремо «Китайський новий рік» і «етикет подарунків»).
 * Інструмент читає зовнішні дані (індекс) і записує, що саме видав, —
 * за цим списком adviseGift відхиляє цитати на невидані фрагменти.
 */
import { z } from 'zod';

import { defineTool, type AgentTool } from '../agent/tools';
import { renderContext } from '../rag/cite';
import type { Embedder } from '../rag/embed';
import { bm25From, hybridSearch, type Hit } from '../rag/search';
import type { IndexFile } from '../rag/store';
import { TOP_K } from './config';

export const SearchArgs = z
  .object({ query: z.string().min(2).max(200).describe('що шукати в статтях про традиції подарунків') })
  .strict();

export interface SearchTool {
  readonly tool: AgentTool;
  /** Id усіх фрагментів, які інструмент видав за цей запит користувача. */
  readonly served: Set<string>;
  /** Усі влучання по порядку — для трас і для UI (цитати з текстом). */
  readonly hits: Hit[];
}

export function createSearchTool(index: IndexFile, embedder: Embedder): SearchTool {
  const words = bm25From(index);
  const served = new Set<string>();
  const hits: Hit[] = [];
  const tool = defineTool(
    'search_traditions',
    'Гібридний пошук у 25 статтях Вікіпедії про традиції й етикет подарунків. Повертає до 5 фрагментів з id для цитування.',
    SearchArgs,
    async ({ query }) => {
      const found = await hybridSearch(index, words, embedder, query, TOP_K);
      for (const h of found) {
        if (!served.has(h.chunk.id)) hits.push(h);
        served.add(h.chunk.id);
      }
      return found.length === 0 ? 'Нічого не знайдено.' : renderContext(found.map((h) => h.chunk));
    },
  );
  return { tool, served, hits };
}
