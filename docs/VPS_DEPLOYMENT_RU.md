# Перенос Atlas Travel на VPS и подключение домена

Инструкция переносит Next.js-приложение и Telegram webhook на Ubuntu VPS. Supabase на первом этапе остаётся облачной базой, чтобы сохранить действующие заявки, туры и настройки.

## 1. Защитите доступы

Telegram bot token и секретный ключ Supabase уже передавались в переписке. До публичного запуска отзовите токен через `@BotFather`, выпустите новый секретный ключ Supabase и обновите значения в настройках Vercel и на сервере. Не публикуйте секреты в GitHub.

## 2. Купите домен и VPS

В PC Cloud зарегистрируйте домен и VPS со следующими параметрами:

- Ubuntu 24.04 LTS;
- минимум 2 vCPU и 4 GB RAM;
- публичный IPv4 и SSH-доступ;
- резервные копии или snapshots, если доступны.

Сохраните IP-адрес VPS. Зарегистрируйте домен на владельца сайта и включите его продление.

## 3. Настройте DNS домена

В DNS-панели домена создайте записи:

| Тип | Имя | Значение |
| --- | --- | --- |
| A | `@` | публичный IPv4 VPS |
| CNAME | `www` | корневой домен, например `example.uz` |

Если DNS-панель не разрешает CNAME для `www`, создайте для `www` запись A с тем же IP. Удалите неиспользуемую AAAA-запись, если IPv6 не настроен.

Проверьте DNS с компьютера:

```bash
dig +short example.uz
dig +short www.example.uz
```

## 4. Подготовьте сервер

Подключитесь к VPS по SSH-ключу. Установите Node.js 22, Git, Nginx и Certbot. Настройте firewall, оставив доступными SSH (22), HTTP (80) и HTTPS (443). Порт приложения 3000 не открывайте для интернета.

## 5. Разверните приложение

```bash
git clone https://github.com/AleksejTsekhotskyi/Travel_web.git
cd Travel_web
npm ci
```

Создайте в корне сервера `.env.local` по шаблону `.env.example`; впишите production-значения и закройте файл от других пользователей:

```bash
chmod 600 .env.local
```

Заполните все переменные из шаблона. В частности:

- `NEXT_PUBLIC_SITE_URL=https://example.uz`;
- контактные телефон, email, WhatsApp и Telegram;
- `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY`;
- `SUPABASE_SERVICE_ROLE_KEY`;
- `TELEGRAM_BOT_TOKEN` и `TELEGRAM_WEBHOOK_SECRET`;
- Telegram ID для `TELEGRAM_ADMIN_IDS`, `TELEGRAM_CONTENT_MANAGER_IDS` и `TELEGRAM_MANAGER_IDS`;
- при необходимости `TELEGRAM_NOTIFICATION_CHAT_ID`.

`NEXT_PUBLIC_*` значения попадают в клиентскую сборку, поэтому задайте домен и контакты перед сборкой. Настоящий `.env.local` не коммитьте.

В Supabase проверьте миграции из `supabase/migrations`. Для новой базы выполните SQL-файлы `001`–`004` по порядку. Для действующей базы убедитесь, что применена `004_site_content.sql`.

```bash
npm run build
```

## 6. Запустите Next.js и настройте HTTPS

Установите PM2 и запустите приложение локально на порту 3000:

```bash
sudo npm install -g pm2
pm2 start "npm run start -- --hostname 127.0.0.1 --port 3000" --name atlas-travel
pm2 save
pm2 startup
```

Выполните команду, которую выведет `pm2 startup`, чтобы включить запуск приложения после перезагрузки.

Настройте Nginx как reverse proxy для `example.uz` и `www.example.uz`, направив запросы на `127.0.0.1:3000`. После того как домен открывается по HTTP, установите HTTPS-сертификат:

```bash
sudo certbot --nginx -d example.uz -d www.example.uz
```

## 7. Включите Telegram webhook и проверьте сайт

Скрипт в этом репозитории читает переменные из `.env.local`. Когда сайт доступен по HTTPS и файл заполнен, выполните:

```bash
npm run telegram:set-webhook
```

Проверьте главную, контакты, мобильное отображение туров, отправку тестовой заявки, меню бота, поиск и редактирование тура. Оставьте Vercel доступным до окончания проверки VPS, чтобы при необходимости вернуться к прежнему хостингу.

## База данных и хранение секретов

На первом этапе сайт и Telegram webhook работают на VPS, а PostgreSQL и хранилище Supabase остаются в Supabase. Полный перенос базы требует отдельного экспорта и импорта данных, переноса политик RLS и проверки файлового хранилища.

Не храните реальные `.env.local`, bot token, Supabase service role key или webhook secret в публичном репозитории. В GitHub коммитьте только `.env.example` с пустыми значениями.
