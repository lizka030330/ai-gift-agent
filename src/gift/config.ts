/**
 * Налаштування продукту: які моделі, ліміти й бюджет.
 *
 * Модель чату береться з реєстру src/models.ts (CATALOG), а ембедер описано тут:
 * у реєстрі шаблону є тест «вихід дорожчий за вхід», а в моделі ембедингів вихід
 * безкоштовний — тому вона живе окремо (рішення D3 у docs/decisions.md).
 *
 * Шлях платний (ключ Gemini Tier 1) — свідомий відхід від правила курсу «$0»,
 * пояснення в docs/decisions.md (D2) і в записці.
 */
import { CATALOG, type ModelSpec } from '../models';

/** Модель, яка веде агентний цикл і пише поради. */
export const CHAT: ModelSpec = CATALOG['gemini-3.5-flash-lite'];

/**
 * Ембедер для пошуку за змістом. Ціна $0,20 за 1M вхідних токенів —
 * звірено 2026-11-29 (developersdigest.tech, getmaxim.ai; офіційна сторінка
 * https://ai.google.dev/gemini-api/docs/pricing). Перед поданням звірити ще раз.
 */
export const EMBED = {
  id: 'gemini-embedding-2',
  dimensions: 768,
  inputPerMTok: 0.2,
  pricingUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
} as const;

export const CHAT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';

/** Бюджет одного запиту користувача: агент зупиняється сам, навіть якщо модель «зациклилась». */
export const BUDGET = {
  /** Кроків циклу (виклик моделі = крок). Типовий сценарій: пошук, ще пошук, відповідь = 3;
   *  з датою свята — ще +1. Ліміт 6 (було 5 до D8: другий інструмент додає крок). */
  maxSteps: 6,
  /** Вхідні + вихідні токени на один запит. Типовий прогін — ~8–15 тис. */
  tokenBudget: 40_000,
} as const;

/** Скільки фрагментів повертає один виклик інструмента пошуку. */
export const TOP_K = 5;

/** Межі вхідного тексту з форми: довше — відмова ще до моделі. */
export const INPUT_LIMITS = { minChars: 5, maxChars: 500 } as const;
