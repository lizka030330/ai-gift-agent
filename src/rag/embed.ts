/**
 * ЕМБЕДЕР. У Лаб. 2 вектори рахувала локальна Ollama, але на Vercel її немає,
 * тому тут — Gemini через REST (без SDK: видно, що саме йде «дротом»).
 * fetch передається параметром: тести підставляють підробку й не ходять у мережу.
 *
 *   документи → batchEmbedContents, taskType RETRIEVAL_DOCUMENT
 *   запит     → embedContent,       taskType RETRIEVAL_QUERY
 */
import { EMBED } from '../gift/config';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface Embedder {
  /** Те, що піде в заголовок індексу: 'google:gemini-embedding-2@768'. */
  readonly id: string;
  readonly dimensions: number;
  embedDocuments(texts: readonly string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

const API = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Ключ: GEMINI_API_KEY (шаблон курсу) або GOOGLE_GENERATIVE_AI_API_KEY (як у лабах). */
export function geminiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!key) throw new Error('немає ключа: задайте GEMINI_API_KEY у .env.local або в змінних Vercel');
  return key;
}

async function post(send: Fetch, url: string, key: string, body: unknown): Promise<unknown> {
  const res = await send(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

export function geminiEmbedder(opts: { key?: string; fetch?: Fetch; dimensions?: number } = {}): Embedder {
  const dimensions = opts.dimensions ?? EMBED.dimensions;
  const model = EMBED.id;
  const send = opts.fetch ?? fetch;
  const key = (): string => opts.key ?? geminiKey();
  return {
    id: `google:${model}@${dimensions}`,
    dimensions,
    async embedDocuments(texts) {
      const out: number[][] = [];
      // батчами по 50: так менше запитів і менше шансів упертися в ліміт за хвилину
      for (let i = 0; i < texts.length; i += 50) {
        const data = (await post(send, `${API}/${model}:batchEmbedContents`, key(), {
          requests: texts.slice(i, i + 50).map((text) => ({
            model: `models/${model}`,
            content: { parts: [{ text }] },
            taskType: 'RETRIEVAL_DOCUMENT',
            outputDimensionality: dimensions,
          })),
        })) as { embeddings?: { values?: number[] }[] };
        for (const e of data.embeddings ?? []) {
          if (!e.values) throw new Error('у відповіді немає embeddings[].values');
          out.push(e.values);
        }
      }
      return out;
    },
    async embedQuery(text) {
      const data = (await post(send, `${API}/${model}:embedContent`, key(), {
        content: { parts: [{ text }] },
        taskType: 'RETRIEVAL_QUERY',
        outputDimensionality: dimensions,
      })) as { embedding?: { values?: number[] } };
      if (!data.embedding?.values) throw new Error('у відповіді немає embedding.values');
      return data.embedding.values;
    },
  };
}

/**
 * Підробний ембедер для тестів: вектор — частоти букв алфавіту.
 * Тексти з однаковими словами отримують близькі вектори; мережі немає.
 */
export function fakeEmbedder(dimensions = 33): Embedder {
  const letters = 'абвгґдеєжзиіїйклмнопрстуфхцчшщьюя';
  const vec = (t: string): number[] => {
    const v = new Array<number>(dimensions).fill(0);
    for (const ch of t.toLowerCase()) {
      const i = letters.indexOf(ch);
      if (i >= 0 && i < dimensions) v[i] = (v[i] ?? 0) + 1;
    }
    return v;
  };
  return {
    id: `fake@${dimensions}`,
    dimensions,
    embedDocuments: async (texts) => texts.map(vec),
    embedQuery: async (text) => vec(text),
  };
}
