-- S.mart backend schema — run in Supabase Dashboard > SQL Editor.
-- Re-runnable: uses IF NOT EXISTS / DROP POLICY IF EXISTS / CREATE OR REPLACE.
-- IMPORTANT: do not add a service_role key to any website file.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  name text not null check (char_length(name) between 1 and 120),
  category text not null check (category in ('Individual Cards','Booster Packs','Card Collection','Handmade Products')),
  price integer not null check (price >= 0),
  unit text not null default '',
  image_url text not null default 'assets/image-placeholder.svg',
  description text not null default '',
  auth text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add any columns that may be missing when upgrading an older S.mart table.
alter table public.products add column if not exists slug text;
alter table public.products add column if not exists unit text not null default '';
alter table public.products add column if not exists image_url text not null default 'assets/image-placeholder.svg';
alter table public.products add column if not exists description text not null default '';
alter table public.products add column if not exists auth text not null default '';
alter table public.products add column if not exists sort_order integer not null default 0;
alter table public.products add column if not exists is_active boolean not null default true;
alter table public.products add column if not exists updated_at timestamptz not null default now();
create unique index if not exists products_slug_unique_idx on public.products(slug);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  class_name text null check (class_name is null or char_length(class_name) <= 30),
  contact text null check (contact is null or char_length(contact) <= 30),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 10),
  total_amount integer not null check (total_amount >= 0),
  status text not null default 'Pending' check (status in ('Pending','Confirmed','Completed','Cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value text not null default ''
);

-- The browser must call this RPC instead of selecting from admin_users directly.
-- SECURITY DEFINER lets the function safely check the private allowlist under RLS.
create or replace function public.is_smart_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.admin_users as au
    where au.user_id = (select auth.uid())
  );
$function$;
revoke all on function public.is_smart_admin() from public;
grant execute on function public.is_smart_admin() to anon, authenticated;

-- Enable Row Level Security.
alter table public.admin_users enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.site_settings enable row level security;

-- Remove policies from earlier S.mart package versions before recreating the current set.
drop policy if exists "Public read active products" on public.products;
drop policy if exists "Admins manage products" on public.products;
drop policy if exists "Public submit order requests" on public.orders;
drop policy if exists "Admins manage orders" on public.orders;
drop policy if exists "Public read site settings" on public.site_settings;
drop policy if exists "Admins manage site settings" on public.site_settings;
drop policy if exists "Admins can view admin list" on public.admin_users;

create policy "Public read active products"
on public.products for select to anon, authenticated
using (is_active = true or public.is_smart_admin());

create policy "Admins manage products"
on public.products for all to authenticated
using (public.is_smart_admin())
with check (public.is_smart_admin());

create policy "Public submit order requests"
on public.orders for insert to anon, authenticated
with check (
  status = 'Pending'
  and char_length(customer_name) between 1 and 80
  and total_amount >= 0
  and jsonb_typeof(items) = 'array'
  and jsonb_array_length(items) between 1 and 10
);

create policy "Admins manage orders"
on public.orders for all to authenticated
using (public.is_smart_admin())
with check (public.is_smart_admin());

create policy "Public read site settings"
on public.site_settings for select to anon, authenticated
using (true);

create policy "Admins manage site settings"
on public.site_settings for all to authenticated
using (public.is_smart_admin())
with check (public.is_smart_admin());

-- admin_users intentionally has no browser SELECT / INSERT policy.
-- Only the project owner adds user IDs through the SQL Editor.

-- Explicit table privileges; RLS policies still determine which rows are available.
grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant insert on public.orders to anon, authenticated;
grant select, update, delete on public.orders to authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

-- Public image bucket; only allowlisted admins can upload/update/delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = true, file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Public view product images" on storage.objects;
drop policy if exists "Admins upload product images" on storage.objects;
drop policy if exists "Admins update product images" on storage.objects;
drop policy if exists "Admins delete product images" on storage.objects;

create policy "Public view product images"
on storage.objects for select to anon, authenticated
using (bucket_id = 'product-images');

create policy "Admins upload product images"
on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and public.is_smart_admin());

create policy "Admins update product images"
on storage.objects for update to authenticated
using (bucket_id = 'product-images' and public.is_smart_admin())
with check (bucket_id = 'product-images' and public.is_smart_admin());

create policy "Admins delete product images"
on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and public.is_smart_admin());

-- Default website content. Existing custom settings are preserved.
insert into public.site_settings(key, value) values
('hero_title', 'Your next card starts here.'),
('hero_subtitle', 'Pokémon cards, booster packs, and handmade accessories. Clear selling prices and simple order requests.'),
('founder_name', 'Shuvro M Roy'),
('whatsapp_number', ''),
('store_notice', 'For the RCESC community. Please follow school rules and involve a parent or guardian before ordering.'),
('schedule_text', 'Friday & Saturday: CLOSED'),
('authenticity_text', 'Each listing should clearly state whether an item is genuine, unofficial, or handmade. Please check the product note before ordering.')
on conflict (key) do nothing;
