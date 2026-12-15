import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTour } from '@/lib/data';
export const dynamic = 'force-dynamic';
export default async function TourPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTour(slug);
  if (!t) notFound();
  return (
    <main className="wrap" style={{ padding: '32px 0 80px' }}>
      <Link href="/" style={{ color: 'var(--green)' }}>
        ← Atlas
      </Link>
      <div
        className="tour-detail-image"
        style={{ backgroundImage: `url(${t.image})` }}
      />
      <div className="tour-detail-layout">
        <article>
          <div className="eyebrow">
            {t.country} · {t.days} ДНЕЙ / {t.nights} НОЧЕЙ
          </div>
          <h1 className="serif tour-detail-title">{t.title}</h1>
          <p style={{ lineHeight: 1.8, color: 'var(--muted)' }}>
            {t.description}
          </p>
          <h2 className="serif">Маршрут</h2>
          <p>{t.route}</p>
          <h2 className="serif">Программа по дням</h2>
          {t.program.map((p, i) => (
            <p
              key={p}
              style={{
                padding: '10px 0',
                borderBottom: '1px solid var(--line)',
              }}
            >
              <b>День {i + 1}.</b> {p}
            </p>
          ))}
          <h2 className="serif">В стоимость входит</h2>
          <p>{t.included.join(' · ')}</p>
          <h2 className="serif">Не входит</h2>
          <p>{t.excluded.join(' · ')}</p>
        </article>
        <aside className="card tour-detail-booking">
          <div className="eyebrow">ДАТЫ ПОЕЗДКИ</div>
          <p>
            {t.start} — {t.end}
          </p>
          <h2 className="serif">
            {t.price} {t.currency}{' '}
            <small style={{ fontSize: 14, fontFamily: 'Arial' }}>
              {' '}
              / человек
            </small>
          </h2>
          <Link
            href={`/book?tour=${t.slug}`}
            className="button"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Оставить заявку
          </Link>
          <p style={{ fontSize: 12, color: 'var(--muted)' }}>
            Тестовое предложение, не является публичной офертой.
          </p>
        </aside>
      </div>
    </main>
  );
}
