'use client';

/**
 * Форма і відповідь агента. Запит іде з stream: true — сервер шле живі кроки (NDJSON),
 * тож людина бачить, що агент робить: шукає в статтях, дивиться календар, перевіряє цитати.
 */
import { useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { toWav } from './wav';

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
interface HolidayDate {
  ref: string;
  holiday: string;
  date: string;
  officialName: string;
  source: string;
}
interface Advice {
  refused: boolean;
  summary: string;
  ideas: Idea[];
  avoid: Avoid[];
  general?: { title: string; why: string }[];
  clarify?: { question: string; options: string[] } | null;
}
type Result =
  | { status: 'ok'; advice: Advice; sources: Source[]; dates?: HolidayDate[]; steps: number; searches: string[] }
  | { status: 'budget' | 'bad_input' | 'error' | 'limited'; message?: string };

type AgentEvent = { kind: 'think'; step: number } | { kind: 'search'; query: string } | { kind: 'dates'; country: string } | { kind: 'tool-error'; tool: string };

interface Line {
  icon: string;
  text: string;
}

const EXAMPLES = ['Колезі на Різдво', 'Батькам на 25 років шлюбу', 'Дітям на Хануку', 'Подарунок мамі'];
const BUDGETS = ['Будь-який', 'до 500 грн', '500–1500 грн', 'понад 1500 грн'] as const;

function lineOf(e: AgentEvent, searched: boolean): Line {
  switch (e.kind) {
    case 'think':
      return e.step === 1 ? { icon: '◌', text: 'Розбираю запит…' } : { icon: '◌', text: searched ? 'Читаю знайдене й складаю пораду…' : 'Думаю далі…' };
    case 'search':
      return { icon: '⌕', text: `Шукаю в статтях: «${e.query}»` };
    case 'dates':
      return { icon: '▦', text: `Дивлюсь календар свят: ${e.country}` };
    case 'tool-error':
      return { icon: '!', text: 'Джерело не відповіло — продовжую без нього' };
  }
}

function daysUntil(iso: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}

/** Текст для озвучки: підсумок, ідеї, чого не дарувати. */
function speechOf(a: Advice): string {
  const parts = [a.summary, ...a.ideas.map((i) => `${i.title}. ${i.why}`), ...(a.general ?? []).map((g) => g.title)];
  if (a.avoid.length > 0) parts.push(`Краще не дарувати: ${a.avoid.map((x) => x.what).join(', ')}.`);
  return parts.join(' ');
}

const MAX_RECORD_MS = 30_000;
const noSubscribe = (): (() => void) => () => {};

function pickMime(): string {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']) if (MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

const fmtDate = (iso: string): string => new Date(`${iso}T00:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });

export default function GiftForm() {
  const [text, setText] = useState('');
  const [budget, setBudget] = useState<(typeof BUDGETS)[number]>('Будь-який');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  // кнопки показуються лише там, де браузер це вміє (на сервері — ні, щоб не було розбіжності розмітки)
  const canRecord = useSyncExternalStore(noSubscribe, () => 'MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia), () => false);
  const canSpeak = useSyncExternalStore(noSubscribe, () => 'speechSynthesis' in window, () => false);
  const [recording, setRecording] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);

  async function toggleRecord() {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    setVoiceError(null);
    setHeard(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const recorded = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
        setBusy(true);
        setLines([{ icon: '◌', text: 'Розпізнаю голос…' }]);
        try {
          const blob = await toWav(recorded); // Gemini не приймає webm/mp4 — шлемо WAV 16 кГц
          const res = await fetch('/api/transcribe', { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: blob });
          const data = (await res.json()) as { status: string; text?: string; message?: string };
          if (data.status === 'ok' && data.text) {
            setHeard(data.text);
            setText(data.text);
            setLines([{ icon: '✓', text: `Ви сказали: «${data.text}»` }]);
          } else {
            setVoiceError(data.message ?? 'Не вдалося розпізнати.');
            setLines([]);
          }
        } catch {
          setVoiceError('Не вдалося обробити запис або сервер не відповів.');
          setLines([]);
        } finally {
          setBusy(false);
        }
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      setTimeout(() => {
        if (rec.state === 'recording') rec.stop();
      }, MAX_RECORD_MS);
    } catch {
      setVoiceError('Немає доступу до мікрофона — дозвольте його в браузері.');
    }
  }

  function toggleSpeak(a: Advice) {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(speechOf(a));
    u.lang = 'uk-UA';
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('uk'));
    if (voice) u.voice = voice;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(u);
    setSpeaking(true);
  }

  async function ask(request: string) {
    const full = budget === 'Будь-який' ? request : `${request}. Бюджет: ${budget}`;
    setBusy(true);
    setResult(null);
    setLines([]);
    let searched = false;
    try {
      const res = await fetch('/api/gift', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ request: full, stream: true }) });
      if (!(res.headers.get('content-type') ?? '').includes('ndjson') || res.body === null) {
        setResult((await res.json()) as Result);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const raw = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (raw === '') continue;
          const msg = JSON.parse(raw) as { type: 'event'; event: AgentEvent } | { type: 'result'; result: Result };
          if (msg.type === 'event') {
            if (msg.event.kind === 'search') searched = true;
            const l = lineOf(msg.event, searched);
            setLines((prev) => [...prev, l]);
          } else {
            setResult(msg.result);
            if (msg.result.status === 'ok' && msg.result.advice.clarify == null)
              setLines((prev) => [...prev, { icon: '✓', text: 'Сервер перевірив: кожна цитата й дата — з виданого інструментами' }]);
          }
        }
      }
    } catch {
      setResult({ status: 'error', message: 'Сервер не відповів. Спробуйте ще раз.' });
    } finally {
      setBusy(false);
      setTimeout(() => answerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(text.trim());
  }

  function pickOption(option: string) {
    const next = `${text.trim()} — ${option}`;
    setText(next);
    void ask(next);
  }

  const sourceOf = (id: string, sources: Source[]) => sources.find((s) => s.id === id);

  return (
    <div className="gift">
      <form className="ask glass" onSubmit={submit}>
        <div className="ask-row">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Наприклад: подарунок колезі на Різдво"
            maxLength={460}
            aria-label="Кому і з якої нагоди подарунок"
          />
          {canRecord && (
            <button
              type="button"
              className={`mic ${recording ? 'rec' : ''}`}
              onClick={() => void toggleRecord()}
              disabled={busy && !recording}
              aria-label={recording ? 'Зупинити запис' : 'Сказати запит голосом'}
              title={recording ? 'Зупинити (до 30 с)' : 'Сказати голосом'}
            >
              {recording ? '■' : '🎤'}
            </button>
          )}
          <button type="submit" className="go" disabled={busy || text.trim().length < 5}>
            {busy ? <span className="spinner" aria-label="Агент працює" /> : 'Порадити'}
          </button>
        </div>
        {(recording || voiceError !== null || heard !== null) && (
          <p className={`voice-note ${voiceError ? 'err' : ''}`}>
            {recording ? '● Записую… натисніть ■, щоб зупинити (до 30 с)' : voiceError ?? `Розпізнано голосом — перевірте текст і натисніть «Порадити»`}
          </p>
        )}
        <div className="ask-meta">
          <div className="segmented" role="radiogroup" aria-label="Бюджет">
            {BUDGETS.map((b) => (
              <button key={b} type="button" role="radio" aria-checked={budget === b} className={budget === b ? 'on' : ''} onClick={() => setBudget(b)}>
                {b}
              </button>
            ))}
          </div>
          <div className="chips">
            {EXAMPLES.map((x) => (
              <button key={x} type="button" className="chip" onClick={() => setText(x)}>
                {x}
              </button>
            ))}
          </div>
        </div>
      </form>

      {(busy || lines.length > 0) && (
        <ol className={`trace ${busy ? 'live' : 'done'}`} aria-live="polite">
          {lines.map((l, i) => (
            <li key={i} className={busy && i === lines.length - 1 ? 'now' : ''}>
              <span className="trace-icon">{l.icon}</span>
              {l.text}
            </li>
          ))}
        </ol>
      )}

      <div ref={answerRef}>
        {result !== null && result.status !== 'ok' && (
          <div className="card warn">
            {result.status === 'budget'
              ? 'Агент не вклався в ліміт кроків — спробуйте сформулювати простіше.'
              : result.status === 'bad_input' || result.status === 'limited'
                ? (result.message ?? 'Опишіть людину й нагоду трохи детальніше.')
                : 'Модель зараз недоступна. Спробуйте за хвилину.'}
          </div>
        )}

        {result !== null && result.status === 'ok' && result.advice.clarify != null && (
          <div className="card clarify">
            <p className="clarify-q">{result.advice.clarify.question}</p>
            <div className="chips">
              {result.advice.clarify.options.map((o) => (
                <button key={o} type="button" className="chip big" disabled={busy} onClick={() => pickOption(o)}>
                  {o}
                </button>
              ))}
            </div>
          </div>
        )}

        {result !== null && result.status === 'ok' && result.advice.clarify == null && (
          <div className="answer">
            <div className="answer-head">
              <p className="summary">{result.advice.summary}</p>
              {(result.dates ?? []).map((d) => {
                const n = daysUntil(d.date);
                return (
                  <div className="date-badge" key={d.ref} title={`${d.officialName} · ${d.source}`}>
                    <span className="date-n">{n > 0 ? n : n === 0 ? '✦' : '—'}</span>
                    <span>
                      <b>{d.holiday}</b> — {fmtDate(d.date)}
                      <small>{n > 0 ? `через ${n} дн. · ` : n === 0 ? 'сьогодні · ' : 'вже минуло · '}джерело: date.nager.at</small>
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid">
              {result.advice.ideas.map((i) => (
                <article className="card idea" key={i.title}>
                  <span className="tag ok">з джерелом</span>
                  <h3>{i.title}</h3>
                  <p>{i.why}</p>
                  <Cites ids={i.cite} find={(id) => sourceOf(id, result.sources)} />
                </article>
              ))}
              {(result.advice.general ?? []).map((g) => (
                <article className="card general" key={g.title}>
                  <span className="tag soft">ідея моделі · без джерела</span>
                  <h3>{g.title}</h3>
                  <p>{g.why}</p>
                </article>
              ))}
            </div>

            {result.advice.avoid.length > 0 && (
              <div className="card avoid">
                <span className="tag warn">краще не дарувати</span>
                {result.advice.avoid.map((a) => (
                  <div key={a.what} className="avoid-item">
                    <h3>{a.what}</h3>
                    <p>{a.why}</p>
                    <Cites ids={a.cite} find={(id) => sourceOf(id, result.sources)} />
                  </div>
                ))}
              </div>
            )}

            {canSpeak && (
              <button type="button" className="speak" onClick={() => toggleSpeak(result.advice)}>
                {speaking ? '■ Зупинити' : '🔊 Озвучити пораду'}
              </button>
            )}
            <p className="meta">
              Кроків агента: {result.steps} · пошуків: {result.searches.length}
              {result.searches.length > 0 ? ` (${result.searches.join(' · ')})` : ''}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Cites({ ids, find }: { ids: string[]; find: (id: string) => Source | undefined }) {
  return (
    <div className="cites">
      {ids.map((id) => {
        const s = find(id);
        return (
          <details key={id}>
            <summary>
              <span className="cite-dot" aria-hidden />
              {s ? `${s.title}${s.heading ? ` › ${s.heading}` : ''}` : id}
            </summary>
            {s ? (
              <>
                <q>{s.excerpt}</q>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer">
                    Відкрити статтю ↗
                  </a>
                ) : null}
              </>
            ) : null}
          </details>
        );
      })}
    </div>
  );
}
