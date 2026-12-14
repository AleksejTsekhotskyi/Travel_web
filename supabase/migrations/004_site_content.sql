alter table public.company_settings add column if not exists hero_kicker text not null default 'ПУТЕШЕСТВИЯ ИЗ ТАШКЕНТА';
alter table public.company_settings add column if not exists hero_title text not null default 'Мир ближе, чем кажется';
alter table public.company_settings add column if not exists hero_subtitle text not null default 'Продуманные маршруты, сильные впечатления и забота на каждом этапе пути.';
alter table public.company_settings add column if not exists about_title text not null default 'Хорошая поездка начинается с правильного человека рядом.';
alter table public.company_settings add column if not exists about_text text not null default 'Мы собираем маршруты так, чтобы вам оставалось только быть в моменте. Личная поддержка, проверенные партнёры и внимание к каждой детали.';
alter table public.company_settings add column if not exists whatsapp_number text not null default '';
