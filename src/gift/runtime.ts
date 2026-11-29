/**
 * Збирання залежностей для реального запуску (API-маршрут і скрипти):
 * модель Gemini через Chat Completions-форму, ембедер Gemini, індекс із data/index.json.
 * Тести сюди не ходять — вони підставляють підроблену модель і ембедер у adviseGift.
 */
import path from 'node:path';

import { chatCompletionsModel, type Fetch } from '../agent/adapters';
import type { Model } from '../agent/loop';
import { geminiEmbedder, geminiKey, type Embedder } from '../rag/embed';
import { loadIndex, type IndexFile } from '../rag/store';
import { CHAT, CHAT_URL } from './config';

export function geminiChatModel(opts: { key?: string; fetch?: Fetch } = {}): Model {
  const key = opts.key ?? geminiKey();
  return chatCompletionsModel({
    url: CHAT_URL,
    model: CHAT.id,
    headers: { authorization: `Bearer ${key}` },
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
  });
}

let cached: { index: IndexFile; embedder: Embedder } | undefined;

/** Індекс читається один раз на процес (на Vercel — на «теплий» інстанс функції). */
export function loadRuntime(): { index: IndexFile; embedder: Embedder } {
  if (cached === undefined) {
    const embedder = geminiEmbedder();
    const index = loadIndex(path.join(process.cwd(), 'data', 'index.json'), embedder);
    cached = { index, embedder };
  }
  return cached;
}
