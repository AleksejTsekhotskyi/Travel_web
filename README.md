# Atlas Travel

Демонстрационный адаптивный сайт туристической компании с Next.js, TypeScript, Supabase и Telegram CRM. Публичный контент, туры, обращения и настройки компании управляются через Telegram-бота; сами секреты хранятся только в `.env.local` и переменных окружения хостинга.

## Стек

- Next.js App Router, React, TypeScript
- Supabase PostgreSQL и RLS
- Telegram Bot API: webhook, роли, inline-меню и CRM
- Развёртывание: Vercel

## Локальный запуск

1. Установите Node.js 20 или новее.
2. Установите зависимости: `npm ci`.
3. Скопируйте `.env.example` в `.env.local` и заполните собственными значениями.
4. В SQL Editor Supabase выполните миграции `001_initial.sql` — `005_booking_rate_limit.sql` по порядку.
5. Запустите `npm run dev`.

Без Supabase сайт использует демонстрационные туры, но заявки и CRM требуют рабочей базы.

## Переменные окружения

Список переменных находится в `.env.example`. Для разработки заполните `.env.local`; для production задайте те же переменные в Vercel → Project Settings → Environment Variables. Не публикуйте `.env.local`, Supabase `service_role`/secret keys, Telegram bot token или webhook secret. Публичные `NEXT_PUBLIC_*` значения доступны браузеру; service key и bot token используются только на сервере.

## Supabase

Создайте отдельный Supabase project и выполните SQL-файлы в `supabase/migrations` в порядке нумерации. Таблица заявок должна оставаться закрытой от публичного доступа; серверные операции выполняются с service role key. Не используйте production токены в публичном репозитории.

## Telegram CRM

1. Создайте бота в `@BotFather` и задайте его токен через переменную `TELEGRAM_BOT_TOKEN`.
2. Укажите Telegram ID администраторов и менеджеров в `TELEGRAM_ADMIN_IDS`, `TELEGRAM_MANAGER_IDS` и `TELEGRAM_CONTENT_MANAGER_IDS`.
3. Разверните приложение на HTTPS и задайте `NEXT_PUBLIC_SITE_URL` и `TELEGRAM_WEBHOOK_SECRET`.
4. Установите webhook: `npm run telegram:set-webhook`.
5. Откройте бота и отправьте `/start`.

Администратор управляет турами, текстами сайта, контактами и точками продаж. Менеджер работает с заявками в соответствии с ролью. Команда поиска: `/search <номер, имя, телефон, email или тур>`.

## Vercel

Импортируйте репозиторий в Vercel, добавьте environment variables из `.env.example`, примените Supabase миграции, затем разверните приложение. После production deployment проверьте форму, Telegram webhook и права CRM ролей.

## Проверки

```bash
npm run lint
npm run build
```

Демо тексты и предложения необходимо заменить на подтверждённую информацию владельца бизнеса перед коммерческим запуском.
