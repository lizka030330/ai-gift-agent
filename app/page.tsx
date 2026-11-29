/**
 * Лендінг. Компонування — за мотивами Start Bootstrap «Landing Page» (MIT,
 * https://startbootstrap.github.io/startbootstrap-landing-page/): шапка з формою,
 * три переваги, «як це працює», підвал. Код і стилі написано заново, без Bootstrap.
 */
import GiftForm from './gift-form';

export const APP_TITLE = 'Що подарувати?';
export const APP_SUBTITLE = 'Опишіть людину й нагоду — агент порадить подарунок і покаже, звідки це знає.';

const FEATURES = [
  { icon: '📚', title: '25 статей про традиції', text: 'Різдво, весілля, Дівалі, Ханука, етикет — агент шукає лише в них, а не вигадує.' },
  { icon: '🔗', title: 'Кожна порада з джерелом', text: 'Під кожною ідеєю — цитата і посилання на статтю Вікіпедії, з якої вона взята.' },
  { icon: '🙅', title: 'Чесне «не знаю»', text: 'Якщо в статтях нічого немає про вашу нагоду, агент так і скаже.' },
] as const;

const STEPS = [
  'Ви пишете, кому і з якої нагоди потрібен подарунок.',
  'Агент сам вирішує, що шукати, і робить 1–3 пошуки в статтях — за словами і за змістом.',
  'Він складає 1–3 ідеї та що дарувати не варто, з посиланнями на фрагменти.',
  'Сервер перевіряє відповідь: формат, і що кожне посилання справді знайшов пошук.',
] as const;

export default function HomePage() {
  return (
    <>
      <nav className="nav">
        <div className="wrap nav-row">
          <span className="brand">🎁 Gift Agent</span>
          <a href="#how">Як це працює</a>
        </div>
      </nav>

      <header className="masthead">
        <div className="wrap masthead-inner">
          <h1>{APP_TITLE}</h1>
          <p className="lead">{APP_SUBTITLE}</p>
          <GiftForm />
        </div>
      </header>

      <section className="features wrap">
        {FEATURES.map((f) => (
          <div className="feature" key={f.title}>
            <div className="feature-icon" aria-hidden>
              {f.icon}
            </div>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <section id="how" className="how">
        <div className="wrap">
          <h2>Як це працює</h2>
          <ol>
            {STEPS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="footer">
        <div className="wrap">
          <p>
            Тексти: статті української Вікіпедії, ліцензія CC BY-SA 4.0. Модель: Gemini. Курсова робота з дисципліни «Агентна
            інженерія», 2026.
          </p>
          <p>Компонування сторінки — за мотивами Start Bootstrap Landing Page (MIT).</p>
        </div>
      </footer>
    </>
  );
}
