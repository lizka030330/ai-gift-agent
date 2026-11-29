'use client';

import { useState, type FormEvent } from 'react';

interface Idea {
  title: string;
  why: string;
  cite: string[];
}
interface Avoid {
  what: string;
  why: string;
  cite: string[];
}
interface Source {
  id: string;
  title: string;
  heading: string;
  url: string;
  excerpt: string;
}
type Result =
  | { status: 'ok'; advice: { refused: boolean; summary: string; ideas: Idea[]; avoid: Avoid[]; general?: { title: string; why: string }[] }; sources: Source[]; steps: number }
  | { status: 'budget' | 'bad_input' | 'error'; message?: string };

const EXAMPLES = ['Подарунок колезі на Різдво', 'Що подарувати на 25 років весілля?', 'Подарунок другу з Китаю на Новий рік'];

export default function GiftForm() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch('/api/gift', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: text }) });
      setResult((await res.json()) as Result);
    } catch {
      setResult({ status: 'error', message: 'Сервер не відповів. Спробуйте ще раз.' });
    } finally {
      setBusy(false);
    }
  }

  const sourceOf = (id: string, sources: Source[]) => sources.find((s) => s.id === id);

  return (
    <div className="gift">
      <form className="ask" onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Наприклад: подарунок мамі на 8 Березня"
          maxLength={500}
          aria-label="Кому і з якої нагоди подарунок"
        />
        <button type="submit" disabled={busy || text.trim().length < 5}>
          {busy ? 'Шукаю…' : 'Порадити'}
        </button>
      </form>
      <div className="examples">
        {EXAMPLES.map((x) => (
          <button key={x} type="button" onClick={() => setText(x)}>
            {x}
          </button>
        ))}
      </div>

      {result !== null && result.status !== 'ok' && (
        <div className="card warn">
          {result.status === 'budget'
            ? 'Агент не вклався в ліміт кроків — спробуйте сформулювати простіше.'
            : result.status === 'bad_input'
              ? (result.message ?? 'Опишіть людину й нагоду трохи детальніше.')
              : 'Модель зараз недоступна. Спробуйте за хвилину.'}
        </div>
      )}

      {result !== null && result.status === 'ok' && (
        <div className="answer">
          <p className="summary">{result.advice.summary}</p>
          {result.advice.ideas.map((i) => (
            <div className="card" key={i.title}>
              <h3>🎁 {i.title}</h3>
              <p>{i.why}</p>
              <Cites ids={i.cite} find={(id) => sourceOf(id, result.sources)} />
            </div>
          ))}
          {(result.advice.general ?? []).length > 0 && (
            <div className="card general">
              <h3>💡 Ще ідеї</h3>
              <p className="note">Загальні ідеї моделі — без джерела у статтях.</p>
              <ul>
                {(result.advice.general ?? []).map((g) => (
                  <li key={g.title}>
                    <b>{g.title}</b> — {g.why}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.advice.avoid.length > 0 && (
            <div className="card avoid">
              <h3>Краще не дарувати</h3>
              {result.advice.avoid.map((a) => (
                <div key={a.what}>
                  <p>
                    <b>{a.what}</b> — {a.why}
                  </p>
                  <Cites ids={a.cite} find={(id) => sourceOf(id, result.sources)} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Cites({ ids, find }: { ids: string[]; find: (id: string) => Source | undefined }) {
  return (
    <ul className="cites">
      {ids.map((id) => {
        const s = find(id);
        return (
          <li key={id}>
            {s?.url ? (
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
                {s.heading ? ` › ${s.heading}` : ''}
              </a>
            ) : (
              id
            )}
            {s ? <q>{s.excerpt}</q> : null}
          </li>
        );
      })}
    </ul>
  );
}
