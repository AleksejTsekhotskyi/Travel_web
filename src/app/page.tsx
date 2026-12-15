import Link from 'next/link';
import { getTours } from '@/lib/data';
import { getCompanySettings } from '@/lib/company';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [tours, company] = await Promise.all([
    getTours(),
    getCompanySettings(),
  ]);

  return (
    <>
      <header className="site-header">
        <div className="wrap site-header-inner">
          <div className="site-header-top">
            <Link
              href="/"
              className="serif brand"
              aria-label="Atlas Travel — главная"
            >
              ATLAS<span>.</span>
            </Link>
            <nav className="nav desktop-nav" aria-label="Основная навигация">
              <a href="#tours">Направления</a>
              <a href="#about">О нас</a>
              <Link href="/contacts">Контакты</Link>
            </nav>
            <Link className="button header-cta" href="/contacts">
              Связаться с нами <span aria-hidden="true">↗</span>
            </Link>
            <details className="mobile-menu">
              <summary aria-label="Открыть меню">Меню</summary>
              <nav aria-label="Мобильная навигация">
                <a href="#tours">Направления</a>
                <a href="#about">О нас</a>
                <Link href="/contacts">Контакты</Link>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="wrap hero-content">
            <div className="eyebrow hero-eyebrow">{company.hero_kicker}</div>
            <h1 className="serif hero-title">{company.hero_title}</h1>
            <p className="hero-copy">{company.hero_subtitle}</p>
            <a className="button hero-cta" href="#tours">
              Выбрать путешествие <span aria-hidden="true">↘</span>
            </a>
          </div>
        </section>

        <section id="tours" className="wrap tour-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">БЛИЖАЙШИЕ МАРШРУТЫ</div>
              <h2 className="serif">Путешествия</h2>
            </div>
            <span>Все цены — тестовые</span>
          </div>
          <div className="tour-grid">
            {tours.map((tour) => (
              <article className="card" key={tour.slug}>
                <Link href={`/tours/${tour.slug}`}>
                  <div
                    className="tour-image"
                    style={{ backgroundImage: `url(${tour.image})` }}
                  />
                  <div className="tour-card-content">
                    <div className="eyebrow">
                      {tour.country} · {tour.days} ДНЕЙ
                    </div>
                    <h3 className="serif">{tour.title}</h3>
                    <p>{tour.route}</p>
                    <div className="tour-card-footer">
                      <b>
                        от {tour.price} {tour.currency} <small>/ чел.</small>
                      </b>
                      <span>Подробнее ↗</span>
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section id="about" className="about-section">
          <div className="wrap about-grid">
            <div className="eyebrow">ПУТЕШЕСТВУЙТЕ ОСМЫСЛЕННО</div>
            <div className="about-copy">
              <h2 className="serif">{company.about_title}</h2>
              <p>{company.about_text}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="wrap site-footer">
        <span>© 2026 {company.company_name || 'ATLAS TRAVEL'}</span>
        <span>
          Ташкент · <Link href="/contacts">Контакты и связь</Link>
        </span>
        <span>Данные туров демонстрационные</span>
      </footer>
    </>
  );
}
