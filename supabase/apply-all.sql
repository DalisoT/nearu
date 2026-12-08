-- Nearu v1 - the whole schema, in one file.
--
-- Paste this whole thing into the Supabase SQL editor (Dashboard -> your project
-- -> SQL editor -> New query) and run it once. It is the four migrations in
-- order, plus the storage bucket the listing photos go into.
--
-- Every statement is idempotent, so running it twice is safe.

-- ============================================================

-- ============================================================
-- 202612030001_init.sql
-- ============================================================

create extension if not exists postgis;
create extension if not exists pg_trgm;

do $$ begin
  create type public.place_category as enum (
    'lodge', 'hotel', 'guest_house', 'motel', 'locale',
    'restaurant', 'bar', 'night_club', 'play_park', 'event', 'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.price_band as enum (
    'unknown', 'free', 'k1_50', 'k51_150', 'k151_300', 'k301_500', 'k500_plus'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.price_unit as enum (
    'per_night', 'per_person', 'per_meal', 'per_entry', 'session', 'per_table'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.place_status as enum ('draft', 'live', 'hidden', 'reported');
exception when duplicate_object then null; end $$;

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category public.place_category not null default 'other',
  name text not null,
  tagline text,
  description text,
  lat double precision not null,
  lng double precision not null,
  accuracy_m integer,
  area text,
  landmark text,
  address_text text,
  phone text,
  whatsapp text,
  price_band public.price_band not null default 'unknown',
  price_min integer,
  price_max integer,
  price_note text,
  price_unit public.price_unit,
  hours jsonb not null default '{}'::jsonb,
  attributes jsonb not null default '{}'::jsonb,
  details jsonb not null default '{}'::jsonb,
  owner_claimed boolean not null default false,
  claim_token_hash text,
  claimed_at timestamptz,
  status public.place_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists places_geog_gix
  on public.places using gist ((st_setsrid(st_makepoint(lng, lat), 4326))::geography);
create index if not exists places_category_idx on public.places (category);
create index if not exists places_status_idx on public.places (status);
create index if not exists places_price_band_idx on public.places (price_band);
create index if not exists places_name_trgm_idx on public.places using gin (name gin_trgm_ops);
create index if not exists places_attributes_gin_idx on public.places using gin (attributes);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  price_note text,
  ticket_url text,
  ticket_price integer,
  status text not null default 'draft' check (status in ('draft', 'live', 'past')),
  created_at timestamptz not null default now()
);

create index if not exists events_starts_at_idx on public.events (starts_at desc);
create index if not exists events_place_idx on public.events (place_id);

create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  thumb_path text,
  card_path text,
  full_path text,
  poster_path text,
  width integer,
  height integer,
  duration_ms integer,
  sort_order integer not null default 0,
  uploaded_at timestamptz not null default now()
);

create index if not exists media_place_idx on public.media (place_id);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  method text not null,
  evidence text,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  reason text not null,
  details text,
  reporter_token text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.analytics_events (
  id bigserial primary key,
  kind text not null,
  place_id uuid references public.places (id) on delete set null,
  target text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists analytics_kind_created_idx
  on public.analytics_events (kind, created_at desc);

create or replace function public.nearby_places(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision default 5000,
  p_categories public.place_category[] default null,
  p_query text default null,
  p_limit integer default 400
)
returns table (
  id uuid,
  slug text,
  name text,
  tagline text,
  category public.place_category,
  lat double precision,
  lng double precision,
  price_band public.price_band,
  price_min integer,
  price_max integer,
  price_unit public.price_unit,
  price_note text,
  area text,
  landmark text,
  owner_claimed boolean,
  hours jsonb,
  attributes jsonb,
  distance_m double precision
)
language sql
stable
security invoker
as $fn$
  select
    p.id,
    p.slug,
    p.name,
    p.tagline,
    p.category,
    p.lat,
    p.lng,
    p.price_band,
    p.price_min,
    p.price_max,
    p.price_unit,
    p.price_note,
    p.area,
    p.landmark,
    p.owner_claimed,
    p.hours,
    p.attributes,
    st_distance(
      (st_setsrid(st_makepoint(p.lng, p.lat), 4326))::geography,
      (st_setsrid(st_makepoint(p_lng, p_lat), 4326))::geography
    ) as distance_m
  from public.places p
  where p.status = 'live'
    and st_dwithin(
      (st_setsrid(st_makepoint(p.lng, p.lat), 4326))::geography,
      (st_setsrid(st_makepoint(p_lng, p_lat), 4326))::geography,
      least(greatest(coalesce(p_radius_m, 5000), 1), 50000)
    )
    and (p_categories is null or p.category = any (p_categories))
    and (p_query is null or p.name ilike '%' || p_query || '%')
  order by distance_m asc
  limit p_limit;
$fn$;


-- ============================================================
-- 202612030002_rls.sql
-- ============================================================

alter table public.places enable row level security;
alter table public.events enable row level security;
alter table public.media enable row level security;
alter table public.claims enable row level security;
alter table public.reports enable row level security;
alter table public.analytics_events enable row level security;

drop policy if exists "live places are public" on public.places;
create policy "live places are public"
  on public.places for select
  to anon, authenticated
  using (status = 'live');

drop policy if exists "live events are public" on public.events;
create policy "live events are public"
  on public.events for select
  to anon, authenticated
  using (status = 'live' and exists (
    select 1 from public.places p
    where p.id = place_id and p.status = 'live'
  ));

drop policy if exists "media of live places are public" on public.media;
create policy "media of live places are public"
  on public.media for select
  to anon, authenticated
  using (exists (
    select 1 from public.places p
    where p.id = place_id and p.status = 'live'
  ));

drop policy if exists "anyone can report a place" on public.reports;
create policy "anyone can report a place"
  on public.reports for insert
  to anon, authenticated
  with check (true);

drop policy if exists "anyone can record an event" on public.analytics_events;
create policy "anyone can record an event"
  on public.analytics_events for insert
  to anon, authenticated
  with check (true);

grant usage on schema public to anon, authenticated;
grant select on public.places, public.events, public.media to anon, authenticated;
grant insert on public.reports, public.analytics_events to anon, authenticated;


-- ============================================================
-- 202612030003_nearby_radius_clamp.sql
-- ============================================================

-- The radius is clamped inside the function.
--
-- The app clamps the radius to 50 km before it calls this function, but the
-- function is also reachable directly over PostgREST, where the radius is
-- whatever the caller sent. Without this clamp a single call could scan the
-- whole country and hold a connection open while it did it.

create or replace function public.nearby_places(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision default 5000,
  p_categories public.place_category[] default null,
  p_query text default null,
  p_limit integer default 400
)
returns table (
  id uuid,
  slug text,
  name text,
  tagline text,
  category public.place_category,
  lat double precision,
  lng double precision,
  price_band public.price_band,
  price_min integer,
  price_max integer,
  price_unit public.price_unit,
  price_note text,
  area text,
  landmark text,
  owner_claimed boolean,
  hours jsonb,
  attributes jsonb,
  distance_m double precision
)
language sql
stable
security invoker
as $fn$
  select
    p.id,
    p.slug,
    p.name,
    p.tagline,
    p.category,
    p.lat,
    p.lng,
    p.price_band,
    p.price_min,
    p.price_max,
    p.price_unit,
    p.price_note,
    p.area,
    p.landmark,
    p.owner_claimed,
    p.hours,
    p.attributes,
    st_distance(
      (st_setsrid(st_makepoint(p.lng, p.lat), 4326))::geography,
      (st_setsrid(st_makepoint(p_lng, p_lat), 4326))::geography
    ) as distance_m
  from public.places p
  where p.status = 'live'
    and st_dwithin(
      (st_setsrid(st_makepoint(p.lng, p.lat), 4326))::geography,
      (st_setsrid(st_makepoint(p_lng, p_lat), 4326))::geography,
      least(greatest(coalesce(p_radius_m, 5000), 1), 50000)
    )
    and (p_categories is null or p.category = any (p_categories))
    and (p_query is null or p.name ilike '%' || p_query || '%')
  order by distance_m asc
  limit p_limit;
$fn$;


-- ============================================================
-- 202612030004_kind_reason_checks.sql
-- ============================================================

-- The kinds and the reasons are a closed list.
--
-- The application code already refuses anything that is not on the list, but
-- the anon key is public and both insert policies are "with check (true)", so
-- a direct PostgREST call can still write any string at all. The constraint
-- is what actually holds the line, the same way the row level security
-- policies hold the line for the rest of the tables.

-- Rows written before the constraint existed can hold a kind or a reason
-- that is not on the list. An event nobody can read and a report the queue
-- cannot show are noise, and a constraint cannot be validated while they are
-- still there, so they go first. Anything written through the app is on the
-- list and is left alone.
delete from public.analytics_events where kind not in (
  'listing_open', 'listing_click', 'search', 'filter_apply',
  'favourite', 'claim_started', 'claim_completed'
);

delete from public.reports where reason not in (
  'wrong_pin', 'closed', 'not_what_it_claims', 'duplicate', 'other'
);

do $$ begin
  alter table public.analytics_events
    add constraint analytics_events_kind_check
    check (kind in (
      'listing_open', 'listing_click', 'search', 'filter_apply',
      'favourite', 'claim_started', 'claim_completed'
    ));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.reports
    add constraint reports_reason_check
    check (reason in (
      'wrong_pin', 'closed', 'not_what_it_claims', 'duplicate', 'other'
    ));
exception when duplicate_object then null; end $$;


-- ============================================================
-- storage: the bucket that holds the owner photos and the one clip
-- ============================================================

insert into storage.buckets (id, name, public)
values ('place-media', 'place-media', true)
on conflict (id) do nothing;
