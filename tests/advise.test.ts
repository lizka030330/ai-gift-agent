/**
 * Наскрізний сценарій без мережі: підроблена модель + підроблений ембедер + маленький індекс.
 * Перевіряє: успіх із цитатами, повтор після невалідної схеми, цитату на невиданий фрагмент,
 * зупинку за лімітом кроків і бюджетом токенів, відмову на завеликий вхід, помилку моделі.
 */
import { describe, expect, it } from 'vitest';

import type { Model, ModelTurn } from '../src/agent/loop';
import { adviseGift } from '../src/gift/advise';
import { fakeEmbedder } from '../src/rag/embed';
import type { IndexFile } from '../src/rag/store';

const embedder = fakeEmbedder();

async function makeIndex(): Promise<IndexFile> {
  const texts = [
    { id: 'christmas#0000', docId: 'christmas', text: 'На Різдво дарують подарунки під ялинку: іграшки, солодощі.' },
    { id: 'wedding#0001', docId: 'wedding', text: 'На весілля гості дарують молодятам гроші або посуд.' },
    { id: 'chinese-new-year#0002', docId: 'chinese-new-year', text: 'Годинник китайцям не дарують: це погана прикмета.' },
  ];
  const vectors = await embedder.embedDocuments(texts.map((t) => t.text));
  return {
    version: 1,
    builtAt: '2026-11-29T00:00:00Z',
    embedder: embedder.id,
    dimensions: embedder.dimensions,
    rule: { maxChars: 1200, minChars: 200, overlapChars: 150 },
    normalization: 'test',
    documents: texts.map((t) => ({ id: t.docId, path: `corpus/${t.docId}.md`, chars: t.text.length, sha256: 'x', title: t.docId, url: `https://uk.wikipedia.org/wiki/${t.docId}` })),
    chunks: texts.map((t, i) => ({ ...t, heading: '', start: 0, end: t.text.length, vector: vectors[i] ?? [] })),
  };
}

const usage = { inputTokens: 1000, cachedTokens: 0, outputTokens: 100 };

/** Модель, що відповідає заготовленими ходами по черзі. */
function scripted(turns: ModelTurn[]): Model & { calls: number } {
  let i = 0;
  const m = (async () => {
    m.calls += 1;
    const t = turns[Math.min(i++, turns.length - 1)];
    if (t === undefined) throw new Error('немає ходу');
    return t;
  }) as unknown as Model & { calls: number };
  m.calls = 0;
  return m;
}

const searchTurn = (query: string): ModelTurn => ({
  text: '',
  calls: [{ id: 'c1', name: 'search_traditions', input: { query } }],
  usage,
});
const answerTurn = (obj: unknown): ModelTurn => ({ text: JSON.stringify(obj), calls: [], usage });

const GOOD = {
  refused: false,
  summary: 'На Різдво доречні подарунки під ялинку.',
  ideas: [{ title: 'Солодощі під ялинку', why: 'На Різдво дарують подарунки під ялинку, зокрема солодощі.', cite: ['christmas#0000'] }],
  avoid: [],
};

describe('adviseGift — наскрізний сценарій', () => {
  it('пошук → відповідь за схемою → джерела з посиланнями', async () => {
    const r = await adviseGift('подарунок колезі на Різдво', { model: scripted([searchTurn('Різдво подарунки'), answerTurn(GOOD)]), index: await makeIndex(), embedder });
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.advice.ideas[0]?.cite).toEqual(['christmas#0000']);
    expect(r.sources[0]?.url).toContain('wikipedia.org');
    expect(r.searches).toEqual(['Різдво подарунки']);
    expect(r.steps).toBe(2);
    expect(r.rejections).toBe(0);
  });

  it('відповідь без пошуку не приймається: модель мусить спершу шукати', async () => {
    const model = scripted([answerTurn(GOOD), searchTurn('Різдво'), answerTurn(GOOD)]);
    const r = await adviseGift('подарунок на Різдво', { model, index: await makeIndex(), embedder });
    expect(r.status).toBe('ok');
    expect(model.calls).toBe(3);
  });

  it('цитата на фрагмент, якого пошук не видавав, — повтор, а не прийнята відповідь', async () => {
    const unseen = { ...GOOD, ideas: [{ ...GOOD.ideas[0], cite: ['birthday#0009'] }] };
    const model = scripted([searchTurn('Різдво ялинка'), answerTurn(unseen), answerTurn(GOOD)]);
    const r = await adviseGift('подарунок на Різдво', { model, index: await makeIndex(), embedder });
    expect(r.status).toBe('ok');
    expect(model.calls).toBe(3);
    if (r.status === 'ok') expect(r.rejections).toBe(1);
  });

  it('невалідний JSON → повтор; не виправилась у межах кроків → зупинка за лімітом', async () => {
    const model = scripted([searchTurn('Різдво'), { text: 'ось ідея: солодощі', calls: [], usage }]);
    const r = await adviseGift('подарунок на Різдво', { model, index: await makeIndex(), embedder, budget: { maxSteps: 4, tokenBudget: 1_000_000 } });
    expect(r.status).toBe('budget');
    if (r.status === 'budget') expect(r.stop).toBe('max-steps');
    if (r.status === 'budget') expect(r.rejections).toBe(3);
    expect(model.calls).toBe(4);
  });

  it('бюджет токенів зупиняє прогін ще до наступного виклику моделі', async () => {
    const model = scripted([searchTurn('Різдво'), searchTurn('ще'), searchTurn('ще')]);
    const r = await adviseGift('подарунок на Різдво', { model, index: await makeIndex(), embedder, budget: { maxSteps: 10, tokenBudget: 2000 } });
    expect(r.status).toBe('budget');
    if (r.status === 'budget') expect(r.stop).toBe('token-budget');
    expect(model.calls).toBe(2);
  });

  it('чесна відмова проходить схему без ідей', async () => {
    const refusal = { refused: true, summary: 'У документах немає даних про подарунки на випускний.', ideas: [], avoid: [] };
    const r = await adviseGift('що подарувати вчителю на випускний', { model: scripted([searchTurn('випускний'), answerTurn(refusal)]), index: await makeIndex(), embedder });
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.advice.refused).toBe(true);
  });

  it('завеликий або порожній вхід — відмова ще до моделі', async () => {
    const model = scripted([answerTurn(GOOD)]);
    expect((await adviseGift('x'.repeat(501), { model, index: await makeIndex(), embedder })).status).toBe('bad_input');
    expect((await adviseGift('  ', { model, index: await makeIndex(), embedder })).status).toBe('bad_input');
    expect(model.calls).toBe(0);
  });

  it('модель недоступна (HTTP 429/503) — статус error, а не виняток', async () => {
    const down: Model = async () => {
      throw new Error('HTTP 429: quota');
    };
    const r = await adviseGift('подарунок на Різдво', { model: down, index: await makeIndex(), embedder });
    expect(r.status).toBe('error');
  });

  it('невідомий інструмент і невалідні аргументи повертаються моделі як результат, цикл не падає', async () => {
    const model = scripted([
      { text: '', calls: [{ id: 'x', name: 'delete_all', input: {} }], usage },
      { text: '', calls: [{ id: 'y', name: 'search_traditions', input: { q: 1 } }], usage },
      searchTurn('Різдво'),
      answerTurn(GOOD),
    ]);
    const r = await adviseGift('подарунок на Різдво', { model, index: await makeIndex(), embedder });
    expect(r.status).toBe('ok');
  });

  it('розмитий запит → уточнення без пошуку; сайт отримує подію кроку', async () => {
    const ask = { refused: false, summary: 'Уточніть нагоду.', ideas: [], avoid: [], clarify: { question: 'З якої нагоди подарунок?', options: ['День народження', 'Різдво', 'Просто так'] } };
    const events: string[] = [];
    const r = await adviseGift('подарунок мамі', { model: scripted([answerTurn(ask)]), index: await makeIndex(), embedder, onEvent: (e) => events.push(e.kind) });
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.advice.clarify?.options).toHaveLength(3);
    expect(events).toEqual(['think']);
  });

  it('пошук + дата свята з другого інструмента → дата у відповіді з джерелом', async () => {
    const holidayFetch = async () => new Response(JSON.stringify([{ date: '2026-12-25', localName: 'Різдво Христове', name: 'Christmas Day' }]), { status: 200 });
    const datesTurn: ModelTurn = { text: '', calls: [{ id: 'd1', name: 'holiday_dates', input: { country: 'UA', year: 2026 } }], usage };
    const withDate = { ...GOOD, dates: [{ ref: 'UA-2026-12-25', holiday: 'Різдво' }] };
    const events: string[] = [];
    const r = await adviseGift('подарунок колезі на Різдво', {
      model: scripted([searchTurn('Різдво подарунки'), datesTurn, answerTurn(withDate)]),
      index: await makeIndex(),
      embedder,
      holidayFetch,
      onEvent: (e) => events.push(e.kind),
    });
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.dates[0]).toMatchObject({ date: '2026-12-25', officialName: 'Різдво Христове' });
    expect(r.dates[0]?.source).toContain('date.nager.at');
    expect(events).toEqual(['think', 'search', 'think', 'dates', 'think']);
  });
});
