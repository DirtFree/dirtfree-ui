-- Run in Supabase SQL Editor to enable admin-controlled site colors and seasonal effects.
-- Requires public.admin(user_name, password), as used by the existing admin login.

create table if not exists public.site_settings (
  setting_key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (setting_key, value)
values
  ('site_theme', 'purple'),
  ('seasonal_theme', 'none')
on conflict (setting_key) do nothing;

alter table public.site_settings enable row level security;
revoke all on table public.site_settings from anon, authenticated;
grant select on table public.site_settings to anon, authenticated;

drop policy if exists "Public can read the website theme" on public.site_settings;
create policy "Public can read the website theme"
  on public.site_settings
  for select
  to anon, authenticated
  using (setting_key in ('site_theme', 'seasonal_theme'));

create or replace function public.set_site_theme(
  p_username text,
  p_password text,
  p_theme text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if p_theme not in ('purple', 'green') then
    raise exception 'Unsupported website theme';
  end if;

  if not exists (
    select 1
    from public.admin
    where user_name = p_username
      and password = p_password
  ) then
    raise exception 'Invalid administrator credentials' using errcode = '42501';
  end if;

  insert into public.site_settings (setting_key, value, updated_at)
  values ('site_theme', p_theme, now())
  on conflict (setting_key)
  do update set value = excluded.value, updated_at = excluded.updated_at;

  return p_theme;
end;
$$;

revoke all on function public.set_site_theme(text, text, text) from public;
grant execute on function public.set_site_theme(text, text, text) to anon, authenticated;

create or replace function public.set_seasonal_theme(
  p_username text,
  p_password text,
  p_season text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if p_season is null or p_season not in ('none', 'christmas', 'diwali', 'holi') then
    raise exception 'Unsupported seasonal effects';
  end if;

  if not exists (
    select 1
    from public.admin
    where user_name = p_username
      and password = p_password
  ) then
    raise exception 'Invalid administrator credentials' using errcode = '42501';
  end if;

  insert into public.site_settings (setting_key, value, updated_at)
  values ('seasonal_theme', p_season, now())
  on conflict (setting_key)
  do update set value = excluded.value, updated_at = excluded.updated_at;

  return p_season;
end;
$$;

revoke all on function public.set_seasonal_theme(text, text, text) from public;
grant execute on function public.set_seasonal_theme(text, text, text) to anon, authenticated;
