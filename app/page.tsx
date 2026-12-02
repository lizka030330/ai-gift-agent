/**
 * Лендінг. Початкове компонування — за мотивами Start Bootstrap «Landing Page» (MIT);
 * у D10 перероблено: темна шапка з формою, два джерела даних, «як працює агент».
 * Стилі — власні (app/globals.css), без сторонніх бібліотек і шрифтів з мережі.
 */
import GiftForm from './gift-form';

export const APP_TITLE = 'Що подарувати?';
export const APP_SUBTITLE = 'Опишіть людину й нагоду — агент знайде традиції, назве дату свята і покаже, звідки все це знає.';

const SOURCES = [
  {
    tag: 'RAG · 464 фрагменти',
    title: '25 статей Вікіпедії',
    text: 'Різдво, Ханука, Дівалі, весілля, писанка, етикет. Гібридний пошук: за словами (BM25) і за змістом (вектори), злиті через RRF.',
  },
  {
    tag: 'живий API',
    title: 'Офіційні дати свят',
    text: 'Nager.Date — державні свята будь-якої країни на рік. Агент сам вирішує, коли його кликати, і показує лише ту дату, яку API справді повернув.',
  },
] as const;

const STEPS = [
  { n: '01', title: 'Розбирає запит', text: 'Якщо нагода незрозуміла — не вгадує, а питає кнопками.' },
  { n: '02', title: 'Шукає сам', text: '1–3 пошуки в статтях і, для свят, — дата з календаря країни.' },
  { n: '03', title: 'Пише пораду', text: 'Ідеї та «краще не дарувати» з посиланнями на фрагменти.' },
  { n: '04', title: 'Перевіряє себе', text: 'Сервер відхиляє цитату чи дату, якої інструменти не видавали.' },
] as const;

export default function HomePage() {
  return (
    <>
      <header className="hero">
        <div className="aurora" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <nav className="wrap nav">
          <span className="brand">
            <span className="brand-mark" aria-hidden>
              ✦
            </span>
            Gift Agent
          </span>
          <div className="nav-links">
            <a href="#sources">Джерела</a>
            <a href="#how">Як це працює</a>
          </div>
        </nav>
        <div className="wrap hero-inner">
          <p className="eyebrow">Агент-порадник · традиції дарування</p>
          <h1>{APP_TITLE}</h1>
          <p className="lead">{APP_SUBTITLE}</p>
          <GiftForm />
        </div>
      </header>

      <main>
        <section id="sources" className="wrap section">
          <h2 className="section-title">
            Два джерела, <em>жодної вигадки</em>
          </h2>
          <div className="sources">
            {SOURCES.map((s) => (
              <article className="source-card" key={s.title}>
                <span className="pill">{s.tag}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </article>
            ))}
          </div>
          <p className="fine">
            Окремо агент дає 2–3 ідеї із загальних знань моделі — вони завжди позначені «без джерела».
          </p>
        </section>

        <section id="how" className="wrap section">
          <h2 className="section-title">
            Як працює <em>агент</em>
          </h2>
          <ol className="steps">
            {STEPS.map((s) => (
              <li key={s.n}>
                <span className="step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap">
          <p>
            Тексти — українська Вікіпедія, CC BY-SA 4.0. Дати свят — Nager.Date (date.nager.at). Модель — Gemini. Курсова
            робота з дисципліни «Агентна інженерія», 2026.
          </p>
        </div>
      </footer>
    </>
  );
}
