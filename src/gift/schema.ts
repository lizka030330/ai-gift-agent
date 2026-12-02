/**
 * СТРУКТУРОВАНИЙ ВИВІД: контракт відповіді агента.
 * Агентний цикл приймає фінальну відповідь лише тоді, коли вона проходить цю схему;
 * інакше повертає моделі текст помилки й просить виправити (повтор у межах бюджету).
 */
import { z } from 'zod';

const CHUNK_ID = /^[a-z0-9][a-z0-9-]*#\d{4}$/;

export const Cite = z.array(z.string().regex(CHUNK_ID, 'id фрагмента на кшталт korovai#0003')).min(1);

export const Idea = z.object({
  title: z.string().min(2).max(80).describe('сам подарунок, коротко'),
  why: z.string().min(10).max(400).describe('чому підходить — спираючись на фрагменти'),
  cite: Cite.describe('id фрагментів, на яких тримається порада'),
});

/** Ідея моделі з загальних знань — БЕЗ цитати; на сайті позначена «без джерела». */
export const General = z.object({
  title: z.string().min(2).max(80).describe('конкретна річ, яку можна купити чи зробити'),
  why: z.string().min(10).max(300),
});

export const Avoid = z.object({
  what: z.string().min(2).max(80),
  why: z.string().min(10).max(400),
  cite: Cite,
});

/** Дата свята з живого API (holiday_dates): ref на кшталт UA-2026-12-25. */
export const DateMention = z.object({
  ref: z.string().regex(/^[A-Z]{2}-\d{4}-\d{2}-\d{2}$/, 'ref дати на кшталт UA-2026-12-25'),
  holiday: z.string().min(2).max(80).describe('назва свята українською'),
});

/** Уточнення, коли з запиту неясна нагода: питання і 2–4 варіанти-кнопки. */
export const Clarify = z.object({
  question: z.string().min(5).max(120),
  options: z.array(z.string().min(2).max(40)).min(2).max(4),
});

/** Базова схема — без перевірки «цитата лише з виданих фрагментів» (її додає adviseGift). */
export const GiftAdvice = z
  .object({
    refused: z.boolean().describe('true — у документах немає даних для поради (general при цьому можна заповнити)'),
    summary: z.string().min(5).max(400).describe('одне-два речення: що порадив або чому відмова'),
    ideas: z.array(Idea).max(3),
    avoid: z.array(Avoid).max(3),
    general: z.array(General).max(3).default([]).describe('2–3 конкретні подарунки з загальних знань, без цитат'),
    dates: z.array(DateMention).max(2).default([]).describe('дати свят, які повернув holiday_dates'),
    clarify: Clarify.nullable().default(null).describe('лише якщо з запиту неясна нагода; тоді ideas, avoid, general порожні'),
  })
  .superRefine((v, ctx) => {
    if (v.clarify !== null) {
      if (v.ideas.length + v.avoid.length + v.general.length > 0 || v.refused)
        ctx.addIssue({ code: 'custom', message: 'при clarify відповідь лише питання: ideas, avoid, general порожні, refused=false', path: ['clarify'] });
      return;
    }
    if (v.refused && v.ideas.length > 0) ctx.addIssue({ code: 'custom', message: 'при refused=true ideas має бути порожнім', path: ['ideas'] });
    if (!v.refused && v.ideas.length === 0) ctx.addIssue({ code: 'custom', message: 'потрібна щонайменше одна ідея або refused=true', path: ['ideas'] });
  });

export type GiftAdvice = z.infer<typeof GiftAdvice>;

/** Усі id, на які посилається порада. */
export function citedIds(a: GiftAdvice): string[] {
  return [...a.ideas.flatMap((i) => i.cite), ...a.avoid.flatMap((x) => x.cite)];
}

/**
 * Та сама схема плюс правила: цитувати можна лише те, що інструмент пошуку справді видав,
 * а дату — лише ту, що повернув holiday_dates.
 */
export function adviceSchemaFor(served: ReadonlySet<string>, servedDates: ReadonlySet<string> = new Set()): z.ZodType<GiftAdvice> {
  return GiftAdvice.superRefine((v, ctx) => {
    for (const id of citedIds(v)) {
      if (!served.has(id)) ctx.addIssue({ code: 'custom', message: `цитата ${id}: цього фрагмента пошук не видавав` });
    }
    for (const d of v.dates) {
      if (!servedDates.has(d.ref)) ctx.addIssue({ code: 'custom', message: `дата ${d.ref}: її не повертав holiday_dates` });
    }
  });
}
