import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
type Status =
  'new' | 'in_progress' | 'waiting_call' | 'confirmed' | 'cancelled';
type Update = {
  message?: {
    from?: { id: number; first_name?: string };
    chat?: { id: number; type?: string };
    text?: string;
  };
  callback_query?: {
    id: string;
    from: { id: number };
    message?: { chat: { id: number; type?: string }; message_id: number };
    data?: string;
  };
};
type Session = { step: number; values: Record<string, string> };
const fields = [
  ['title', 'Название тура'],
  ['country', 'Страна'],
  ['departure_city', 'Город отправления'],
  ['destination_city', 'Город назначения'],
  ['route', 'Полный маршрут'],
  ['slug', 'Slug латиницей'],
  ['duration_days', 'Количество дней'],
  ['duration_nights', 'Количество ночей'],
  ['departure_date', 'Дата отправления (ГГГГ-ММ-ДД)'],
  ['return_date', 'Дата возвращения (ГГГГ-ММ-ДД)'],
  ['price', 'Цена числом'],
  ['currency', 'Валюта (USD/EUR/UZS)'],
  ['short_description', 'Краткое описание'],
  ['description', 'Полное описание'],
  ['itinerary', 'Программа: по одному пункту в строке'],
  ['included', 'Что входит: по одному пункту в строке'],
  ['excluded', 'Что не входит: по одному пункту в строке'],
  ['additional_info', 'Дополнительные условия'],
  ['cover_image', 'URL главного изображения'],
  ['available_places', 'Количество мест (число или -)'],
] as const;
const help = `🧭 ПАНЕЛЬ ATLAS TRAVEL\n📩 /applications — заявки по статусам\n🔎 /search <номер, имя, телефон, email или тур> — поиск\n🔄 /status <номер или UUID> <статус> — сменить статус\n👤 /assign <номер> <Telegram ID> — назначить менеджера\n📝 /comment <номер> <текст> — внутренний комментарий\n🧾 /history <номер> — журнал изменений\n🌍 /tours — список туров\n➕ /addtour — добавить тур\n✏️ /edit <slug> <поле> <значение> — изменить тур\n📢 /publish <slug> — опубликовать тур\n📦 /archive <slug> — архивировать тур\n🏢 /company — настройки компании\n⚙️ /setcompany <поле> <текст> — изменить данные компании\n📍 /sales — точки продаж\n➕ /salesadd <название> | <адрес> | <телефон> | <график> — добавить точку\n🗑 /salesremove <UUID> — архивировать точку\n❌ /cancel — отменить ввод`;
const statuses: Status[] = [
  'new',
  'in_progress',
  'waiting_call',
  'confirmed',
  'cancelled',
];
const statusLabel: Record<Status, string> = {
  new: 'Новая',
  in_progress: 'В обработке',
  waiting_call: 'Ожидает звонка',
  confirmed: 'Подтверждена',
  cancelled: 'Отменена',
};
function mainMenuFor(role: string) {
  const rows: Array<Array<{ text: string; callback_data: string }>> = [];
  if (role === 'administrator' || role === 'manager')
    rows.push([
      { text: '📩 Заявки', callback_data: 'menu:applications' },
      { text: '🔎 Найти заявку', callback_data: 'menu:search' },
    ]);
  if (role === 'administrator' || role === 'content_manager')
    rows.push([
      { text: '🌍 Туры', callback_data: 'menu:tours' },
      { text: '➕ Добавить тур', callback_data: 'menu:addtour' },
    ]);
  if (role === 'administrator')
    rows.push(
      [
        { text: '🏢 Компания', callback_data: 'menu:company' },
        { text: '📍 Точки продаж', callback_data: 'menu:sales' },
      ],
      [{ text: '⚙️ Настройки', callback_data: 'menu:settings' }],
    );
  return rows;
}
const homeKeyboard = [
  [{ text: '🏠 Главное меню', callback_data: 'menu:home' }],
];
const applicationFilterKeyboard = [
  [
    { text: '📥 Все заявки', callback_data: 'apps:all:0' },
    { text: '🆕 Новые', callback_data: 'apps:new:0' },
  ],
  [
    { text: '🔄 В обработке', callback_data: 'apps:in_progress:0' },
    { text: '📞 Ждут звонка', callback_data: 'apps:waiting_call:0' },
  ],
  [
    { text: '✅ Подтверждены', callback_data: 'apps:confirmed:0' },
    { text: '❌ Отменены', callback_data: 'apps:cancelled:0' },
  ],
  ...homeKeyboard,
];
async function tg(
  token: string,
  method: string,
  payload: Record<string, unknown>,
) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    if (!j.ok) console.error('telegram_api_error', method, j.description);
    return j;
  } catch (error) {
    console.error(
      'telegram_request_failed',
      method,
      error instanceof Error ? error.name : 'unknown',
    );
    return { ok: false };
  }
}
async function answer(token: string, id: string, text = '') {
  await tg(token, 'answerCallbackQuery', { callback_query_id: id, text });
}
async function reply(
  token: string,
  chat: number,
  text: string,
  keyboard?: unknown[][],
) {
  return tg(token, 'sendMessage', {
    chat_id: chat,
    text,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}
function log(
  db: SupabaseClient,
  actor: string,
  action: string,
  type: string,
  id?: string,
  metadata: Record<string, unknown> = {},
) {
  return db.from('admin_action_history').insert({
    telegram_user_id: actor,
    action,
    entity_type: type,
    entity_id: id || null,
    metadata,
  });
}
function parseList(s: string) {
  return s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
}
// Keep inline-button actions separate from slash commands; each branch checks its own role.
async function handleCallback(
  token: string,
  chat: number,
  actor: string,
  role: string,
  db: SupabaseClient,
  cb: NonNullable<Update['callback_query']>,
): Promise<NextResponse> {
  // Inline callbacks bypass the text parser, so their actions need role checks here too.
  const canTours = role === 'administrator' || role === 'content_manager';
  const canBookings = role === 'administrator' || role === 'manager';
  const data = cb.data || '';
  if (data.startsWith('menu:')) {
    const menu = data.slice(5);
    if (menu === 'home')
      await reply(
        token,
        chat,
        '🧭 ATLAS TRAVEL CRM\nВыберите раздел:',
        mainMenuFor(role),
      );
    else if (menu === 'applications')
      await reply(
        token,
        chat,
        '📩 Выберите заявки для просмотра:',
        applicationFilterKeyboard,
      );
    else if (menu === 'tours') {
      const { data: tours } = await db
        .from('tours')
        .select('id,slug,title,status,deleted_at')
        .order('title');
      const rows = (tours || []).map((t) => [
        {
          text: `${t.deleted_at ? '♻️' : t.status === 'published' ? '🟢' : '📝'} ${t.title}`,
          callback_data: `tour:${t.id}`,
        },
      ]);
      await reply(
        token,
        chat,
        tours?.length
          ? '🌍 ТУРЫ — выберите тур для управления:'
          : 'Туры не найдены.',
        [
          [{ text: '➕ Добавить тур', callback_data: 'menu:addtour' }],
          ...rows,
          ...homeKeyboard,
        ],
      );
    } else if (menu === 'addtour') {
      await db
        .from('bot_sessions')
        .upsert({ telegram_user_id: actor, state: { step: 0, values: {} } });
      await reply(
        token,
        chat,
        `➕ ДОБАВЛЕНИЕ ТУРА (шаг 1/${fields.length})\nДля отмены отправьте /cancel.\n${fields[0][1]}`,
        homeKeyboard,
      );
    } else if (menu === 'search')
      await reply(
        token,
        chat,
        '🔎 Для поиска отправьте команду:\n/search <номер, имя, телефон или email>',
        homeKeyboard,
      );
    else if (menu === 'company') {
      const { data: c } = await db
        .from('company_settings')
        .select('*')
        .eq('id', true)
        .maybeSingle();
      const text = c
        ? `🏢 КОМПАНИЯ\n${Object.entries(c)
            .filter(([k]) => !['id', 'updated_at'].includes(k))
            .map(([k, v]) => `${k}: ${v || '—'}`)
            .join('\n')}`
        : 'Настройки компании не заданы.';
      await reply(token, chat, text, [
        [{ text: '✏️ Редактировать сайт', callback_data: 'company:edit' }],
        ...homeKeyboard,
      ]);
    } else if (menu === 'sales') {
      const { data: points } = await db
        .from('sales_points')
        .select('id,name,address,phone,working_hours')
        .eq('is_active', true);
      const text = points?.length
        ? '📍 ТОЧКИ ПРОДАЖ — выберите точку для удаления:'
        : 'Точки продаж пока не добавлены.';
      const rows = (points || []).map((x) => [
        {
          text: `🗑 ${x.name} · ${x.address}`,
          callback_data: `salespoint:delete:${x.id}`,
        },
      ]);
      await reply(token, chat, text, [
        [
          {
            text: '➕ Добавить точку продаж',
            callback_data: 'salespoint:add',
          },
        ],
        ...rows,
        ...homeKeyboard,
      ]);
    } else if (menu === 'settings')
      await reply(
        token,
        chat,
        `⚙️ НАСТРОЙКИ ДОСТУПА\nВаша роль: ${role}.\nПрава доступа назначает администратор.\n\n${help}`,
        homeKeyboard,
      );
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  if (data === 'salespoint:add') {
    if (role !== 'administrator') {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    await db
      .from('bot_sessions')
      .upsert({ telegram_user_id: actor, state: { mode: 'sales_add' } });
    await reply(
      token,
      chat,
      'Отправьте данные точки одной строкой: Название | Адрес | Телефон | График. Для отмены /cancel.',
      homeKeyboard,
    );
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('salespoint:delete:')) {
    if (role !== 'administrator') {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const id = data.slice('salespoint:delete:'.length);
    const { error } = await db
      .from('sales_points')
      .update({ is_active: false })
      .eq('id', id);
    if (!error) await log(db, actor, 'sales_point_archived', 'sales_point', id);
    await answer(
      token,
      cb.id,
      error ? 'Не удалось удалить' : 'Точка продаж удалена',
    );
    return NextResponse.json({ ok: true });
  }
  if (data === 'company:edit') {
    if (role !== 'administrator') {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const keys = [
      ['company_name', 'Название компании'],
      ['description', 'Краткое описание'],
      ['phone', 'Телефон'],
      ['email', 'Email'],
      ['address', 'Адрес'],
      ['website', 'Сайт'],
      ['telegram', 'Telegram ссылка'],
      ['instagram', 'Instagram ссылка'],
      ['working_hours', 'График работы'],
      ['hero_kicker', 'Заголовок над главным экраном'],
      ['hero_title', 'Заголовок главного экрана'],
      ['hero_subtitle', 'Подзаголовок главного экрана'],
      ['about_title', 'Заголовок блока о компании'],
      ['about_text', 'Текст блока о компании'],
    ];
    await reply(
      token,
      chat,
      '🏢 Выберите содержимое сайта для редактирования:',
      [
        ...keys.map(([k, label]) => [
          { text: `✏️ ${label}`, callback_data: `companyfield:${k}` },
        ]),
        ...homeKeyboard,
      ],
    );
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('companyfield:')) {
    if (role !== 'administrator') {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const field = data.slice(13);
    await db.from('bot_sessions').upsert({
      telegram_user_id: actor,
      state: { mode: 'company_edit', field },
    });
    await reply(
      token,
      chat,
      `Отправьте новое значение для ${field}. Для отмены /cancel.`,
      homeKeyboard,
    );
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('tour:')) {
    if (!canTours) {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const id = data.slice(5);
    const { data: t } = await db
      .from('tours')
      .select('id,slug,title,status,deleted_at')
      .eq('id', id)
      .maybeSingle();
    if (!t) {
      await answer(token, cb.id, 'Тур не найден');
      return NextResponse.json({ ok: true });
    }
    const fields = [
      ['title', 'Название'],
      ['country', 'Страна'],
      ['departure_city', 'Город вылета'],
      ['destination_city', 'Город назначения'],
      ['route', 'Маршрут'],
      ['duration_days', 'Дней'],
      ['duration_nights', 'Ночей'],
      ['departure_date', 'Дата выезда'],
      ['return_date', 'Дата возврата'],
      ['price', 'Цена'],
      ['currency', 'Валюта'],
      ['short_description', 'Краткое описание'],
      ['description', 'Описание'],
      ['gallery', 'Фотографии (URL, по одному в строке)'],
      ['itinerary', 'Программа'],
      ['included', 'Включено'],
      ['excluded', 'Не включено'],
      ['additional_info', 'Доп. условия'],
      ['available_places', 'Свободные места'],
      ['is_featured', 'Показывать как рекомендуемый (true/false)'],
    ];
    const buttons = fields.map(([f, label]) => [
      { text: `✏️ ${label}`, callback_data: `tourfield:${id}:${f}` },
    ]);
    buttons.unshift([
      {
        text: t.deleted_at
          ? '♻️ Восстановить'
          : t.status === 'published'
            ? '📦 Снять с публикации'
            : '📢 Опубликовать',
        callback_data: `tourstatus:${id}:${t.deleted_at ? 'published' : t.status === 'published' ? 'archived' : 'published'}`,
      },
      { text: '🗑 Удалить', callback_data: `tourdelete:${id}` },
    ]);
    buttons.push([{ text: '↩️ К списку туров', callback_data: 'menu:tours' }]);
    await reply(
      token,
      chat,
      `🌍 ${t.title}\nSlug: ${t.slug}\nСтатус: ${t.status}\nВыберите действие:`,
      buttons,
    );
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('tourfield:')) {
    if (!canTours) {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const [, id, field] = data.split(':');
    await db.from('bot_sessions').upsert({
      telegram_user_id: actor,
      state: { mode: 'tour_edit', tourId: id, field },
    });
    await reply(
      token,
      chat,
      `Отправьте новое значение «${field}». Списки — по одному пункту или URL в строке. Для доступных мест отправьте - чтобы убрать ограничение. /cancel отменяет.`,
      homeKeyboard,
    );
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('tourstatus:')) {
    if (!canTours) {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const [, id, status] = data.split(':');
    const patch =
      status === 'published' ? { status, deleted_at: null } : { status };
    const { error } = await db.from('tours').update(patch).eq('id', id);
    await answer(
      token,
      cb.id,
      error ? 'Не удалось изменить статус' : 'Статус обновлён',
    );
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('tourdelete:')) {
    if (role !== 'administrator') {
      await answer(token, cb.id, 'Удалять может администратор');
      return NextResponse.json({ ok: true });
    }
    const id = data.slice(11);
    const { data: t } = await db
      .from('tours')
      .update({ deleted_at: new Date().toISOString(), status: 'archived' })
      .eq('id', id)
      .select('slug')
      .maybeSingle();
    if (t) await log(db, actor, 'tour_deleted', 'tour', t.slug);
    await answer(token, cb.id, t ? 'Тур удалён' : 'Не удалось удалить');
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('publish:')) {
    if (!canTours) {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const slug = data.slice(8);
    const { error } = await db
      .from('tours')
      .update({ status: 'published' })
      .eq('slug', slug);
    await answer(token, cb.id, error ? 'Ошибка публикации' : 'Тур опубликован');
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('status:')) {
    if (!canBookings) {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const [, id, status] = data.split(':');
    if (!statuses.includes(status as Status)) {
      await answer(token, cb.id, 'Неизвестный статус');
      return NextResponse.json({ ok: true });
    }
    const { data: old } = await db
      .from('bookings')
      .select('status,booking_number')
      .eq('id', id)
      .maybeSingle();
    if (!old) {
      await answer(token, cb.id, 'Заявка не найдена');
      return NextResponse.json({ ok: true });
    }
    const { error } = await db
      .from('bookings')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (!error) {
      await db.from('booking_status_history').insert({
        booking_id: id,
        old_status: old.status,
        new_status: status,
        changed_by: actor,
        actor_telegram_id: actor,
      });
      await log(db, actor, 'booking_status_changed', 'booking', id, {
        from: old.status,
        to: status,
      });
    }
    await answer(
      token,
      cb.id,
      error ? 'Ошибка обновления' : `Статус: ${statusLabel[status as Status]}`,
    );
    return NextResponse.json({ ok: true });
  }
  if (data.startsWith('apps:')) {
    const [, filter, offsetRaw] = data.split(':'),
      offset = Math.max(0, Number(offsetRaw) || 0);
    if (!canBookings) {
      await answer(token, cb.id, 'Нет доступа');
      return NextResponse.json({ ok: true });
    }
    const query = db
      .from('bookings')
      .select(
        'id,booking_number,customer_name,phone,email,tour_slug,travelers,status,created_at,assigned_manager_id',
      )
      .order('created_at', { ascending: false })
      .range(offset, offset + 4);
    const { data: rows, error } =
      filter === 'all' ? await query : await query.eq('status', filter);
    if (error) {
      await answer(token, cb.id, 'Ошибка базы');
      return NextResponse.json({ ok: true });
    }
    if (!rows?.length) {
      await reply(token, chat, 'Заявок в этом разделе пока нет.', homeKeyboard);
      await answer(token, cb.id);
      return NextResponse.json({ ok: true });
    }
    const first = rows[0];
    const text = `${rows.map((x) => `📩 Заявка №${x.booking_number} · ${statusLabel[x.status as Status] || x.status}\n🌍 ${x.tour_slug} · ${x.customer_name}\n☎️ ${x.phone}\n✉️ ${x.email}\n👥 ${x.travelers} турист(ов)${x.assigned_manager_id ? ` · менеджер ${x.assigned_manager_id}` : ''}`).join('\n\n')}`;
    await tg(token, 'sendMessage', {
      chat_id: chat,
      text,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '🔄 В обработку',
              callback_data: `status:${first.id}:in_progress`,
            },
            {
              text: '📞 Ждёт звонка',
              callback_data: `status:${first.id}:waiting_call`,
            },
          ],
          [
            {
              text: '✅ Подтвердить',
              callback_data: `status:${first.id}:confirmed`,
            },
            {
              text: '❌ Отменить',
              callback_data: `status:${first.id}:cancelled`,
            },
          ],
          [
            {
              text: '◀️ Предыдущие',
              callback_data: `apps:${filter}:${Math.max(0, offset - 5)}`,
            },
            {
              text: 'Следующие ▶️',
              callback_data: `apps:${filter}:${offset + 5}`,
            },
          ],
          ...homeKeyboard,
        ],
      },
    });
    await answer(token, cb.id);
    return NextResponse.json({ ok: true });
  }
  await answer(token, cb.id, 'Команда не распознана');
  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  // The webhook secret is the first gate; per-role checks below are still required.
  if (!secret || req.headers.get('x-telegram-bot-api-secret-token') !== secret)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const update = (await req.json().catch(() => null)) as Update | null;
  if (!update) return NextResponse.json({ ok: true });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token)
    return NextResponse.json({ error: 'Bot not configured' }, { status: 503 });
  const msg = update.message,
    cb = update.callback_query,
    actor = String(msg?.from?.id ?? cb?.from.id ?? '');
  const chatInfo = msg?.chat ?? cb?.message?.chat,
    chat = chatInfo?.id;
  if (!actor || !chat) return NextResponse.json({ ok: true });
  // CRM replies include customer details, so only process one-to-one chats.
  if (chatInfo?.type !== 'private') return NextResponse.json({ ok: true });
  const adminIds = (process.env.TELEGRAM_ADMIN_IDS || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    contentIds = (process.env.TELEGRAM_CONTENT_MANAGER_IDS || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    managerIds = (process.env.TELEGRAM_MANAGER_IDS || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  const role = adminIds.includes(actor)
    ? 'administrator'
    : contentIds.includes(actor)
      ? 'content_manager'
      : managerIds.includes(actor)
        ? 'manager'
        : null;
  if (!role) {
    await reply(
      token,
      chat,
      'Доступ закрыт. Запросите добавление вашего Telegram ID у администратора.',
    );
    return NextResponse.json({ ok: true });
  }
  const db = getSupabase();
  if (!db) {
    if (msg?.text && ['/start', '/menu', '/help'].includes(msg.text.trim())) {
      await reply(
        token,
        chat,
        '🧭 ATLAS TRAVEL CRM\nВыберите раздел:',
        mainMenuFor(role),
      );
      return NextResponse.json({ ok: true });
    }
    if (cb) {
      await answer(
        token,
        cb.id,
        'Подключите Supabase и выполните миграции для работы CRM.',
      );
      return NextResponse.json({ ok: true });
    }
    if (msg?.text)
      await reply(
        token,
        chat,
        'Админ-бот доступен, но CRM-команды заработают после подключения Supabase и миграций.',
      );
    return NextResponse.json({ ok: true });
  }
  if (cb) return handleCallback(token, chat, actor, role, db, cb);
  if (msg) return handleTextUpdate(token, chat, actor, role, db, msg);
  return NextResponse.json({ ok: true });
}

// Handles chat commands and the multi-message forms stored in bot_sessions.
async function handleTextUpdate(
  token: string,
  chat: number,
  actor: string,
  role: string,
  db: SupabaseClient,
  msg: NonNullable<Update['message']>,
): Promise<NextResponse> {
  const canTours = role === 'administrator' || role === 'content_manager';
  const canBookings = role === 'administrator' || role === 'manager';
  const text = msg?.text?.trim() || '',
    [cmd, ...args] = text.split(/\s+/);
  let out = '';
  let replyKeyboard: unknown[][] | undefined;
  if (cmd === '/start' || cmd === '/menu') {
    await reply(
      token,
      chat,
      '🧭 ATLAS TRAVEL CRM\nВыберите раздел:',
      mainMenuFor(role),
    );
    out = '';
  } else if (cmd === '/help') out = help;
  else if (cmd === '/applications' || cmd === '/bookings') {
    if (!canBookings) out = 'Недостаточно прав.';
    else {
      await reply(
        token,
        chat,
        '📩 Выберите заявки для просмотра:',
        applicationFilterKeyboard,
      );
      out = '';
    }
  } else if (cmd === '/search') {
    if (!canBookings && !canTours) out = 'Недостаточно прав.';
    else {
      const q = args.join(' ');
      if (!q) out = 'Формат: /search <номер, имя, телефон или slug тура>';
      else {
        const escaped = q.replace(/[,%_]/g, '');
        const base = db
          .from('bookings')
          .select(
            'id,booking_number,customer_name,phone,email,tour_slug,travelers,status',
          )
          .order('created_at', { ascending: false })
          .limit(10);
        const { data, error } = canBookings
          ? /^\d+$/.test(q)
            ? await base.eq('booking_number', Number(q))
            : await base.or(
                `customer_name.ilike.%${escaped}%,phone.ilike.%${escaped}%,email.ilike.%${escaped}%,tour_slug.ilike.%${escaped}%`,
              )
          : { data: [], error: null };
        out = error
          ? 'Ошибка поиска.'
          : data?.length
            ? data
                .map(
                  (b) =>
                    `📩 №${b.booking_number} ${statusLabel[b.status as Status]} · ${b.tour_slug}\n${b.customer_name} · ${b.phone} · ${b.email} · ${b.travelers} чел.\nUUID ${b.id}`,
                )
                .join('\n\n')
            : '';
        if (canTours) {
          const { data: ts } = await db
            .from('tours')
            .select('id,slug,title,country,route,status')
            .or(
              `title.ilike.%${escaped}%,slug.ilike.%${escaped}%,country.ilike.%${escaped}%,route.ilike.%${escaped}%`,
            )
            .limit(10);
          if (ts?.length) {
            out +=
              (out ? '\n\n' : '') +
              '🌍 ТУРЫ\n' +
              ts
                .map(
                  (t) => `${t.title} · ${t.country} · ${t.slug} · ${t.status}`,
                )
                .join('\n');
            replyKeyboard = ts.map((t) => [
              {
                text: `✏️ Управлять: ${t.title}`,
                callback_data: `tour:${t.id}`,
              },
            ]);
          }
        }
        if (!out) out = 'Ничего не найдено.';
      }
    }
  } else if (cmd === '/status') {
    if (!canBookings) out = 'Недостаточно прав.';
    else {
      const [key, status] = args;
      if (!key || !statuses.includes(status as Status))
        out =
          'Формат: /status <номер или UUID> <new|in_progress|waiting_call|confirmed|cancelled>';
      else {
        let q = db.from('bookings').select('id,booking_number,status');
        q = key.match(/^[0-9a-f-]{36}$/i)
          ? q.eq('id', key)
          : q.eq('booking_number', Number(key));
        const { data: b } = await q.maybeSingle();
        if (!b) out = 'Заявка не найдена.';
        else {
          const { error } = await db
            .from('bookings')
            .update({ status, updated_at: new Date().toISOString() })
            .eq('id', b.id);
          if (!error) {
            await db.from('booking_status_history').insert({
              booking_id: b.id,
              old_status: b.status,
              new_status: status,
              changed_by: actor,
              actor_telegram_id: actor,
            });
            await log(db, actor, 'booking_status_changed', 'booking', b.id, {
              from: b.status,
              to: status,
            });
          }
          out = error
            ? 'Не удалось обновить статус.'
            : `Заявка №${b.booking_number}: ${statusLabel[status as Status]}`;
        }
      }
    }
  } else if (cmd === '/assign') {
    if (!canBookings) out = 'Недостаточно прав.';
    else {
      const [num, manager] = args;
      if (!num || !manager)
        out = 'Формат: /assign <номер заявки> <Telegram ID менеджера>';
      else {
        const { data: b } = await db
          .from('bookings')
          .update({
            assigned_manager_id: manager,
            updated_at: new Date().toISOString(),
          })
          .eq('booking_number', Number(num))
          .select('id,booking_number')
          .maybeSingle();
        out = b
          ? `Заявка №${b.booking_number} назначена ${manager}`
          : 'Заявка не найдена';
        if (b) {
          await log(db, actor, 'booking_assigned', 'booking', b.id, {
            manager,
          });
          await reply(
            token,
            Number(manager),
            `Вам назначена заявка №${b.booking_number}. Используйте /search ${b.booking_number}`,
          );
        }
      }
    }
  } else if (cmd === '/history') {
    if (!canBookings) out = 'Недостаточно прав.';
    else {
      const num = Number(args[0]);
      if (!num) out = 'Формат: /history <номер заявки>';
      else {
        const { data: b } = await db
          .from('bookings')
          .select('id,booking_number')
          .eq('booking_number', num)
          .maybeSingle();
        if (!b) out = 'Заявка не найдена.';
        else {
          const { data: events, error } = await db
            .from('booking_status_history')
            .select('old_status,new_status,changed_by,comment,created_at')
            .eq('booking_id', b.id)
            .order('created_at', { ascending: true });
          out = error
            ? 'Не удалось загрузить историю.'
            : events?.length
              ? events
                  .map(
                    (x) =>
                      `${x.created_at} · ${x.old_status || '—'} → ${x.new_status} · ${x.changed_by || ''}${x.comment ? `\n${x.comment}` : ''}`,
                  )
                  .join('\n')
              : 'История пока пуста.';
        }
      }
    }
  } else if (cmd === '/comment') {
    if (!canBookings) out = 'Недостаточно прав.';
    else {
      const [num, ...parts] = args,
        comment = parts.join(' ');
      if (!num || !comment) out = 'Формат: /comment <номер заявки> <текст>';
      else {
        const { data: b } = await db
          .from('bookings')
          .select('id,booking_number')
          .eq('booking_number', Number(num))
          .maybeSingle();
        if (!b) out = 'Заявка не найдена.';
        else {
          const { error } = await db.from('booking_status_history').insert({
            booking_id: b.id,
            old_status: null,
            new_status: 'comment',
            changed_by: actor,
            actor_telegram_id: actor,
            comment,
          });
          out = error
            ? 'Не удалось сохранить комментарий.'
            : 'Комментарий сохранён.';
          await log(db, actor, 'booking_commented', 'booking', b.id);
        }
      }
    }
  } else if (cmd === '/tours') {
    if (!canTours) out = 'Недостаточно прав.';
    else {
      const { data, error } = await db
        .from('tours')
        .select('slug,title,status,price,currency,available_places')
        .is('deleted_at', null)
        .order('title');
      out = error
        ? 'Ошибка загрузки.'
        : data?.length
          ? data
              .map(
                (t) =>
                  `${t.slug} · ${t.title} · ${t.price} ${t.currency} · ${t.status}${t.available_places === null ? '' : ` · мест ${t.available_places}`}`,
              )
              .join('\n')
          : 'Туров нет.';
    }
  } else if (cmd === '/addtour') {
    if (!canTours) out = 'Недостаточно прав.';
    else {
      const state: Session = { step: 0, values: {} };
      await db.from('bot_sessions').upsert({ telegram_user_id: actor, state });
      out = `Добавление тура (шаг 1/${fields.length}). Для отмены /cancel.\n${fields[0][1]}`;
    }
  } else if (cmd === '/cancel') {
    await db.from('bot_sessions').delete().eq('telegram_user_id', actor);
    out = 'Текущий ввод отменён.';
  } else if (cmd === '/publish' || cmd === '/archive' || cmd === '/delete') {
    if (!canTours) out = 'Недостаточно прав.';
    else {
      const slug = args[0];
      if (!slug) out = `Формат: ${cmd} <slug>`;
      else {
        const patch =
          cmd === '/publish'
            ? { status: 'published' }
            : cmd === '/archive'
              ? { status: 'archived' }
              : { status: 'archived', deleted_at: new Date().toISOString() };
        const { data, error } = await db
          .from('tours')
          .update(patch)
          .eq('slug', slug)
          .is('deleted_at', null)
          .select('slug,status')
          .maybeSingle();
        out = error
          ? 'Ошибка изменения тура.'
          : data
            ? `Тур ${data.slug}: ${data.status}`
            : 'Тур не найден.';
        if (data) await log(db, actor, cmd.slice(1), 'tour', slug);
      }
    }
  } else if (cmd === '/edit') {
    if (!canTours) out = 'Недостаточно прав.';
    else {
      const [slug, field, ...rest] = args,
        value = rest.join(' ');
      const columns: Record<string, string> = {
        title: 'title',
        country: 'country',
        route: 'route',
        price: 'price',
        description: 'description',
        short_description: 'short_description',
        departure_date: 'departure_date',
        return_date: 'return_date',
        duration_days: 'duration_days',
        duration_nights: 'duration_nights',
        available_places: 'available_places',
        currency: 'currency',
        cover_image: 'gallery',
      };
      if (!slug || !columns[field] || !value)
        out =
          'Формат: /edit <slug> <title|country|route|price|description|short_description|departure_date|return_date|duration_days|duration_nights|available_places|currency|cover_image> <значение>';
      else {
        const v =
          field === 'cover_image'
            ? [value]
            : [
                  'price',
                  'duration_days',
                  'duration_nights',
                  'available_places',
                ].includes(field)
              ? Number(value)
              : value;
        if (typeof v === 'number' && (!Number.isFinite(v) || v < 0))
          out = 'Укажите неотрицательное число.';
        else {
          const { data, error } = await db
            .from('tours')
            .update({ [columns[field]]: v })
            .eq('slug', slug)
            .select('slug')
            .maybeSingle();
          out = error
            ? 'Не удалось сохранить изменения.'
            : data
              ? 'Изменения сохранены.'
              : 'Тур не найден.';
          if (data)
            await log(db, actor, 'tour_updated', 'tour', slug, { field });
        }
      }
    }
  } else if (cmd === '/setcompany') {
    if (role !== 'administrator')
      out = 'Только администратор может менять настройки компании.';
    else {
      const [field, ...parts] = args,
        value = parts.join(' '),
        fieldsOk = [
          'company_name',
          'description',
          'phone',
          'email',
          'address',
          'website',
          'telegram',
          'instagram',
          'working_hours',
        ];
      if (!fieldsOk.includes(field) || !value)
        out = `Формат: /setcompany <${fieldsOk.join('|')}> <текст>`;
      else {
        const { error } = await db.from('company_settings').upsert({
          id: true,
          [field]: value,
          updated_at: new Date().toISOString(),
        });
        out = error
          ? 'Не удалось сохранить.'
          : 'Информация компании обновлена.';
        if (!error)
          await log(db, actor, 'company_setting_updated', 'company', field);
      }
    }
  } else if (cmd === '/company') {
    const { data, error } = await db
      .from('company_settings')
      .select('*')
      .eq('id', true)
      .maybeSingle();
    out = error
      ? 'Не удалось загрузить настройки.'
      : data
        ? Object.entries(data)
            .filter(([k]) => !['id', 'updated_at'].includes(k))
            .map(([k, v]) => `${k}: ${v || '—'}`)
            .join('\n')
        : 'Настройки ещё не заданы.';
  } else if (cmd === '/sales') {
    const { data, error } = await db
      .from('sales_points')
      .select('id,name,address,phone,working_hours,is_active')
      .eq('is_active', true)
      .order('name');
    out = error
      ? 'Не удалось загрузить точки продаж.'
      : data?.length
        ? data
            .map(
              (p) =>
                `${p.name}\n${p.address}\n${p.phone} · ${p.working_hours}\nID ${p.id}`,
            )
            .join('\n\n')
        : 'Точки продаж не добавлены.';
  } else if (cmd === '/salesremove') {
    if (role !== 'administrator')
      out = 'Только администратор может менять точки продаж.';
    else {
      const id = args[0];
      if (!id) out = 'Формат: /salesremove <UUID точки>';
      else {
        const { error } = await db
          .from('sales_points')
          .update({ is_active: false })
          .eq('id', id);
        out = error
          ? 'Не удалось архивировать точку.'
          : 'Точка продаж архивирована.';
        if (!error)
          await log(db, actor, 'sales_point_archived', 'sales_point', id);
      }
    }
  } else if (cmd === '/salesadd') {
    if (role !== 'administrator')
      out = 'Только администратор может менять точки продаж.';
    else {
      const parts = args
        .join(' ')
        .split('|')
        .map((x) => x.trim());
      if (parts.length < 4)
        out = 'Формат: /salesadd Название | Адрес | Телефон | Часы работы';
      else {
        const { data, error } = await db
          .from('sales_points')
          .insert({
            name: parts[0],
            address: parts[1],
            phone: parts[2],
            working_hours: parts[3],
          })
          .select('id')
          .single();
        out = error
          ? 'Не удалось добавить точку.'
          : `Точка продаж добавлена: ${data.id}`;
        if (data)
          await log(db, actor, 'sales_point_added', 'sales_point', data.id);
      }
    }
  } else out = help;
  // Persist the multi-step tour wizard in Postgres, not process memory (Vercel functions are ephemeral).
  if (!cmd.startsWith('/') && canTours) {
    const { data: session } = await db
      .from('bot_sessions')
      .select('state')
      .eq('telegram_user_id', actor)
      .maybeSingle();
    if (session?.state) {
      const state = session.state as Session & {
        mode?: string;
        tourId?: string;
        field?: string;
      };
      if (state.mode === 'sales_add') {
        const parts = text.split('|').map((x) => x.trim());
        await db.from('bot_sessions').delete().eq('telegram_user_id', actor);
        if (parts.length < 4 || parts.slice(0, 4).some((x) => !x)) {
          out = '❌ Формат: Название | Адрес | Телефон | График.';
        } else {
          const { data, error } = await db
            .from('sales_points')
            .insert({
              name: parts[0],
              address: parts[1],
              phone: parts[2],
              working_hours: parts[3],
            })
            .select('id')
            .single();
          out = error
            ? '❌ Не удалось сохранить точку продаж.'
            : '✅ Точка продаж добавлена.';
          if (data)
            await log(db, actor, 'sales_point_added', 'sales_point', data.id);
        }
      } else if (state.mode === 'company_edit') {
        const { error } = await db.from('company_settings').upsert({
          id: true,
          [state.field!]: text,
          updated_at: new Date().toISOString(),
        });
        await db.from('bot_sessions').delete().eq('telegram_user_id', actor);
        out = error
          ? 'Не удалось сохранить настройку.'
          : '✅ Настройка сайта сохранена.';
        if (!error)
          await log(
            db,
            actor,
            'company_setting_updated',
            'company',
            state.field!,
          );
      } else if (state.mode === 'tour_edit') {
        const field = state.field!;
        let value: unknown = text;
        if (['gallery', 'itinerary', 'included', 'excluded'].includes(field))
          value = parseList(text);
        if (
          [
            'price',
            'duration_days',
            'duration_nights',
            'available_places',
          ].includes(field)
        ) {
          if (field === 'available_places' && text === '-') value = null;
          else value = Number(text);
        }
        if (field === 'is_featured') value = text.toLowerCase() === 'true';
        const { data: t } = await db
          .from('tours')
          .update({ [field]: value, updated_at: new Date().toISOString() })
          .eq('id', state.tourId)
          .select('slug')
          .maybeSingle();
        await db.from('bot_sessions').delete().eq('telegram_user_id', actor);
        out = t
          ? '✅ Изменение тура сохранено.'
          : '❌ Не удалось сохранить. Проверьте формат значения.';
        if (t) await log(db, actor, 'tour_updated', 'tour', t.slug, { field });
      } else {
        state.values[fields[state.step][0]] = text;
        if (state.step < fields.length - 1) {
          state.step++;
          await db
            .from('bot_sessions')
            .update({ state, updated_at: new Date().toISOString() })
            .eq('telegram_user_id', actor);
          out = `Шаг ${state.step + 1}/${fields.length}. ${fields[state.step][1]}`;
        } else {
          await db.from('bot_sessions').delete().eq('telegram_user_id', actor);
          const v = state.values;
          const slug = v.slug
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-|-$/g, '');
          const numeric = ['duration_days', 'duration_nights', 'price'].every(
            (k) => Number.isFinite(Number(v[k])),
          );
          if (!slug || !numeric)
            out =
              'Не удалось создать: проверьте slug и числовые значения, затем запустите /addtour заново.';
          else {
            const row = {
              slug,
              title: v.title,
              country: v.country,
              departure_city: v.departure_city,
              destination_city: v.destination_city,
              route: v.route,
              duration_days: Number(v.duration_days),
              duration_nights: Number(v.duration_nights),
              departure_date: v.departure_date,
              return_date: v.return_date,
              price: Number(v.price),
              currency: v.currency,
              short_description: v.short_description,
              description: v.description,
              itinerary: parseList(v.itinerary),
              included: parseList(v.included),
              excluded: parseList(v.excluded),
              additional_info: v.additional_info,
              gallery: [v.cover_image, ...parseList(v.cover_image)].filter(
                Boolean,
              ),
              available_places:
                v.available_places === '-' ? null : Number(v.available_places),
              status: 'draft',
            };
            const { data, error } = await db
              .from('tours')
              .insert(row)
              .select('slug,title,price,currency')
              .single();
            out = error
              ? 'Не удалось сохранить тур. Проверьте данные и уникальность slug.'
              : `Черновик «${data.title}» сохранён (${data.slug}, ${data.price} ${data.currency}).`;
            if (data)
              await reply(
                token,
                chat,
                `Предпросмотр: ${data.title} · ${data.price} ${data.currency}\nSlug: ${data.slug}`,
                [
                  [
                    {
                      text: 'Опубликовать',
                      callback_data: `publish:${data.slug}`,
                    },
                  ],
                  [
                    {
                      text: 'Оставить черновиком',
                      callback_data: 'menu:tours',
                    },
                  ],
                ],
              );
            if (data) await log(db, actor, 'tour_created', 'tour', data.slug);
          }
        }
      }
    }
  }
  if (out) await reply(token, chat, out, replyKeyboard);
  return NextResponse.json({ ok: true });
}
