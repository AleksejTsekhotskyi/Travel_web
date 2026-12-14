create extension if not exists pgcrypto;
create table if not exists public.tours (
 id uuid primary key default gen_random_uuid(), slug text unique not null check(slug ~ '^[a-z0-9-]+$'), title text not null, country text not null, route text not null,
 duration_days int not null check(duration_days > 0), duration_nights int not null check(duration_nights >= 0), price numeric(10,2) not null check(price >= 0), currency text not null default 'USD',
 departure_date date, return_date date, description text not null, gallery jsonb not null default '[]', itinerary jsonb not null default '[]', included jsonb not null default '[]', excluded jsonb not null default '[]',
 status text not null default 'draft' check(status in ('draft','published','archived')), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.bookings (
 id uuid primary key default gen_random_uuid(), tour_slug text not null, customer_name text not null, phone text not null, email text not null,
 travelers int not null check(travelers between 1 and 10), note text not null default '', status text not null default 'new' check(status in ('new','in_progress','confirmed','cancelled')), created_at timestamptz not null default now());
create table if not exists public.booking_status_history (
 id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings(id) on delete cascade, old_status text,
 new_status text not null, actor_telegram_id text, created_at timestamptz not null default now());
create index if not exists bookings_created_at_idx on public.bookings(created_at desc);
create index if not exists bookings_status_idx on public.bookings(status);
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
drop trigger if exists tours_updated_at on public.tours;
create trigger tours_updated_at before update on public.tours for each row execute function public.touch_updated_at();
alter table public.tours enable row level security; alter table public.bookings enable row level security; alter table public.booking_status_history enable row level security;
drop policy if exists "public reads published tours" on public.tours;
create policy "public reads published tours" on public.tours for select to anon, authenticated using(status='published');
revoke all on public.bookings from anon,authenticated; revoke all on public.booking_status_history from anon,authenticated;
grant select on public.tours to anon,authenticated;
insert into public.tours(slug,title,country,route,duration_days,duration_nights,price,departure_date,return_date,description,gallery,itinerary,included,excluded,status) values
('tashkent-istanbul','Путешествие в Стамбул','Турция','Ташкент → Стамбул → Ташкент',7,6,650,'2027-04-15','2027-04-21','История, архитектура и культура Стамбула: прогулки по старому городу, знаковые места и турецкая кухня.','["https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1200&q=85"]','["Прибытие и размещение","Обзорная экскурсия по Стамбулу","Исторические достопримечательности","Прогулка по Босфору","Свободное время","Дополнительные экскурсии","Возвращение в Ташкент"]','["Проживание","Завтраки","Трансфер аэропорт — отель","Экскурсии по программе"]','["Личные расходы","Дополнительные экскурсии","Питание вне программы"]','published'),
('tashkent-tbilisi','Открывая Грузию','Грузия','Ташкент → Тбилиси → Мцхета → Казбеги → Тбилиси → Ташкент',6,5,780,'2027-05-20','2027-05-25','Исторические города, горные пейзажи, национальная кухня и знакомство с грузинскими традициями.','["https://images.unsplash.com/photo-1565008576549-57569a49371d?auto=format&fit=crop&w=1200&q=85"]','["Прибытие в Тбилиси","Старый город","Поездка в Мцхету","Экскурсия в Казбеги","Свободное время и гастрономическая программа","Возвращение в Ташкент"]','["Проживание","Завтраки","Трансферы по программе","Экскурсии"]','["Личные расходы","Дополнительное питание","Дополнительные экскурсии"]','published'),
('tashkent-baku','Выходные в Баку','Азербайджан','Ташкент → Баку → Ташкент',4,3,490,'2027-06-10','2027-06-13','Современная архитектура, исторический центр, набережная Каспийского моря и национальная кухня.','["https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&w=1200&q=85"]','["Прибытие и размещение","Обзорная экскурсия по Баку","Свободное время и дополнительные экскурсии","Возвращение в Ташкент"]','["Проживание","Завтраки","Трансфер","Обзорная экскурсия"]','["Личные расходы","Дополнительные экскурсии","Обеды и ужины"]','published')
on conflict(slug) do update set title=excluded.title,country=excluded.country,route=excluded.route,duration_days=excluded.duration_days,duration_nights=excluded.duration_nights,price=excluded.price,departure_date=excluded.departure_date,return_date=excluded.return_date,description=excluded.description,gallery=excluded.gallery,itinerary=excluded.itinerary,included=excluded.included,excluded=excluded.excluded,status=excluded.status;
