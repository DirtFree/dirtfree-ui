-- Create the city directory used by the homepage, admin dashboard, and city routes.
-- Run this in the Supabase SQL Editor before using city management.

create table if not exists public.cities (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null unique,
  description text,
  latitude double precision not null,
  longitude double precision not null,
  hero_image text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cities_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint cities_latitude_range check (latitude between -90 and 90),
  constraint cities_longitude_range check (longitude between -180 and 180)
);

insert into public.cities (name, slug, description, latitude, longitude, hero_image, active)
values
  ('Ahmedabad', 'ahmedabad', 'Professional home cleaning services across Ahmedabad.', 23.0225, 72.5714, 'Images/Ahm.jpg', true),
  ('Betul', 'betul', 'Professional home cleaning services across Betul.', 21.9108, 77.9007, 'Images/Betul.jpg', true),
  ('Chennai', 'chennai', 'Professional home cleaning services across Chennai.', 13.0827, 80.2707, 'Images/Chennai.jpg', true),
  ('Ghaziabad', 'ghaziabad', 'Professional home cleaning services across Ghaziabad.', 28.6692, 77.4538, 'Images/Ghaziabad.jpg', true),
  ('Indore', 'indore', 'Professional home cleaning services across Indore.', 22.7196, 75.8577, 'Images/Indore.jpg', true)
on conflict (slug) do nothing;
