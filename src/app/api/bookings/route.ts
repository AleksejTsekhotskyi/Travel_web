import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabase } from '@/lib/supabase';
import { getPublishedTour } from '@/lib/data';
import type { Tour } from '@/lib/tours';
const schema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z
    .string()
    .trim()
    .regex(
      /^(?:\+?998)?\d{9}$/,
      'Введите 9 цифр местного номера или номер с кодом Узбекистана +998',
    ),
  email: z.string().email().max(254),
  travelers: z.coerce.number().int().min(1).max(10),
  note: z.string().max(1000).optional().default(''),
  tourSlug: z.string().min(1).max(100),
  consent: z.literal('on'),
});

// Notifications are best-effort: a Telegram outage must not undo a saved booking.
async function notifyTelegram(text: string, bookingId: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  const targets = [
    process.env.TELEGRAM_NOTIFICATION_CHAT_ID,
    ...(process.env.TELEGRAM_MANAGER_IDS || '').split(','),
  ]
    .map((x) => x?.trim())
    .filter((x): x is string => Boolean(x));
  if (!targets.length) return false;
  const keyboard = {
    inline_keyboard: [
      [
        {
          text: '🔄 В обработку',
          callback_data: `status:${bookingId}:in_progress`,
        },
        {
          text: '📞 Ждёт звонка',
          callback_data: `status:${bookingId}:waiting_call`,
        },
      ],
      [
        {
          text: '✅ Подтвердить',
          callback_data: `status:${bookingId}:confirmed`,
        },
        { text: '❌ Отменить', callback_data: `status:${bookingId}:cancelled` },
      ],
      [{ text: '📋 Открыть CRM', callback_data: 'menu:applications' }],
    ],
  };
  const results = await Promise.all(
    targets.map(async (chat) => {
      try {
        const r = await fetch(
          `https://api.telegram.org/bot${token}/sendMessage`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              chat_id: chat,
              text,
              reply_markup: keyboard,
            }),
            signal: AbortSignal.timeout(5000),
          },
        );
        return r.ok;
      } catch {
        return false;
      }
    }),
  );
  return results.some(Boolean);
}
export async function POST(req: NextRequest) {
  const db = getSupabase();
  if (!db)
    return NextResponse.json(
      {
        error:
          'Приём заявок не подключён: настройте Supabase и примените миграции базы данных.',
      },
      { status: 503 },
    );
  // Store only a hash so the shared rate-limit table does not retain raw IPs.
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const clientKey = createHash('sha256').update(ip).digest('hex');
  const { data: allowed, error: limitError } = await db.rpc(
    'consume_booking_rate_limit',
    { p_client_key: clientKey, p_window_seconds: 60, p_max_requests: 5 },
  );
  if (limitError) {
    console.error('booking_rate_limit_failed', limitError.code);
    return NextResponse.json(
      { error: 'Не удалось проверить лимит заявок. Попробуйте позже.' },
      { status: 503 },
    );
  }
  if (!allowed)
    return NextResponse.json(
      { error: 'Слишком много заявок. Попробуйте позже.' },
      { status: 429 },
    );
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const phoneIssue = parsed.error.issues.find((i) => i.path[0] === 'phone');
    return NextResponse.json(
      {
        error: phoneIssue
          ? 'Введите 9 цифр местного номера или полный номер Узбекистана, например +998901234567.'
          : 'Проверьте заполнение формы.',
      },
      { status: 400 },
    );
  }
  let tour: Tour | undefined;
  try {
    tour = await getPublishedTour(parsed.data.tourSlug);
  } catch (error) {
    console.error(
      'published_tour_read_failed',
      error instanceof Error ? error.name : 'unknown',
    );
    return NextResponse.json(
      { error: 'Не удалось проверить тур. Попробуйте позже.' },
      { status: 503 },
    );
  }
  if (!tour)
    return NextResponse.json(
      { error: 'Опубликованный тур не найден.' },
      { status: 404 },
    );
  const snapshot = {
    title: tour.title,
    route: tour.route,
    price: tour.price,
    currency: tour.currency,
    departure_date: tour.start,
    return_date: tour.end,
  };
  // Persist first; Telegram is an external side effect and can fail independently.
  const { data, error } = await db
    .from('bookings')
    .insert({
      tour_slug: tour.slug,
      tour_snapshot: snapshot,
      customer_name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      travelers: parsed.data.travelers,
      note: parsed.data.note,
      status: 'new',
    })
    .select('id,booking_number')
    .single();
  if (error || !data?.booking_number) {
    console.error(
      'booking_insert_failed',
      error?.code || 'booking_number_missing',
    );
    return NextResponse.json(
      {
        error:
          'Не удалось сохранить заявку в базе. Проверьте миграции Supabase.',
      },
      { status: 503 },
    );
  }
  const text = `НОВАЯ ЗАЯВКА №${data.booking_number}\n\nТур: ${tour.title}\nМаршрут: ${tour.route}\nКлиент: ${parsed.data.name}\nТелефон: ${parsed.data.phone}\nEmail: ${parsed.data.email}\nТуристов: ${parsed.data.travelers}\nСтатус: НОВАЯ`;
  const sent = await notifyTelegram(text, data.id);
  if (!sent) {
    console.error('booking_notification_failed', data.id);
    return NextResponse.json(
      {
        ok: true,
        persisted: true,
        bookingNumber: data.booking_number,
        message: `Заявка №${data.booking_number} сохранена. Уведомление Telegram не отправилось; проверьте настройки бота.`,
      },
      { status: 201 },
    );
  }
  return NextResponse.json(
    {
      ok: true,
      persisted: true,
      bookingNumber: data.booking_number,
      message: `Заявка №${data.booking_number} успешно принята. Менеджер свяжется с вами.`,
    },
    { status: 201 },
  );
}
