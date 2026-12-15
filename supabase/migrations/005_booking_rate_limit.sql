create table if not exists public.booking_rate_limits (
  client_key text primary key check (client_key ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

create index if not exists booking_rate_limits_window_idx
  on public.booking_rate_limits (window_started_at);

alter table public.booking_rate_limits enable row level security;
revoke all on public.booking_rate_limits from anon, authenticated;
grant all privileges on public.booking_rate_limits to service_role;

create or replace function public.consume_booking_rate_limit(
  p_client_key text,
  p_window_seconds integer,
  p_max_requests integer
) returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_count integer;
  current_window timestamptz := clock_timestamp();
begin
  if p_client_key !~ '^[a-f0-9]{64}$' or p_window_seconds < 1 or p_max_requests < 1 then
    raise exception 'invalid rate limit arguments';
  end if;

  if random() < 0.01 then
    delete from public.booking_rate_limits
    where window_started_at < current_window - interval '1 day';
  end if;

  -- The upsert serializes concurrent requests for one client key across app instances.
  insert into public.booking_rate_limits (client_key, window_started_at, request_count)
  values (p_client_key, current_window, 1)
  on conflict (client_key) do update
    set window_started_at = case
          when public.booking_rate_limits.window_started_at <= current_window - make_interval(secs => p_window_seconds)
            then current_window
          else public.booking_rate_limits.window_started_at
        end,
        request_count = case
          when public.booking_rate_limits.window_started_at <= current_window - make_interval(secs => p_window_seconds)
            then 1
          else public.booking_rate_limits.request_count + 1
        end
  returning request_count into current_count;

  return current_count <= p_max_requests;
end;
$$;

revoke all on function public.consume_booking_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_booking_rate_limit(text, integer, integer) to service_role;
