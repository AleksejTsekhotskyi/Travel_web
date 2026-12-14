import type { Metadata } from 'next';
import Link from 'next/link';
import { getCompanySettings } from '@/lib/company';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Контакты — Atlas Travel',
  description: 'Свяжитесь с Atlas Travel по телефону, email, WhatsApp или Telegram.',
};

export default async function Contacts() {
  const company = await getCompanySettings();
  const phone = company.phone || process.env.NEXT_PUBLIC_CONTACT_PHONE || '';
  const telephoneLink = phone ? `tel:${phone.replace(/[^+\d]/g, '')}` : '';
  const whatsappNumber = (company.whatsapp_number || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || phone).replace(/\D/g, '');
  const telegramUrl = company.telegram || process.env.NEXT_PUBLIC_TELEGRAM_URL || 'https://t.me/travel_web_test_dev_bot';
  const email = company.email || process.env.NEXT_PUBLIC_CONTACT_EMAIL || '';

  return (
    <main className="wrap contacts-page">
      <Link href="/" className="back-link">← На главную</Link>
      <div className="eyebrow">МЫ НА СВЯЗИ</div>
      <h1 className="serif">Давайте спланируем<br className="desktop-break" /> ваше путешествие</h1>
      <p className="contacts-lead">
        Расскажите, куда хотите отправиться. Подберём маршрут и ответим на вопросы.
      </p>

      <div className="contacts-grid">
        <section className="contact-card">
          <span>ТЕЛЕФОН</span>
          {phone ? <a className="contact-value" href={telephoneLink}>{phone}</a> : <p className="contact-value">Телефон будет добавлен</p>}
          <p>{company.working_hours || 'Ежедневно, 09:00–20:00'}</p>
          {phone && <a className="button" href={telephoneLink}>Позвонить</a>}
        </section>

        <section className="contact-card">
          <span>EMAIL</span>
          {email ? <a className="contact-value contact-email" href={`mailto:${email}`}>{email}</a> : <p className="contact-value">Email будет добавлен</p>}
          <p>Напишите нам в любое время</p>
          {email && <a className="button" href={`mailto:${email}`}>Написать email</a>}
        </section>

        <section className="contact-card">
          <span>WHATSAPP</span>
          {whatsappNumber ? <a className="contact-value" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">Написать в WhatsApp ↗</a> : <p className="contact-value">WhatsApp будет добавлен</p>}
          <p>Ответим в удобном для вас чате</p>
          {whatsappNumber && <a className="button" href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer">Открыть WhatsApp</a>}
        </section>

        <section className="contact-card">
          <span>TELEGRAM</span>
          <a className="contact-value" href={telegramUrl} target="_blank" rel="noreferrer">Написать в Telegram ↗</a>
          <p>Свяжитесь с менеджером через Telegram</p>
          <a className="button" href={telegramUrl} target="_blank" rel="noreferrer">Открыть Telegram</a>
        </section>
      </div>
    </main>
  );
}
