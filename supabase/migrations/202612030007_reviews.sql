-- The reviews.
--
-- A rating is one row per reviewer per place. The key is a hash of the
-- connection and the place, so one phone has one voice on a place and a
-- second rating from the same phone changes the first one instead of
-- stacking on it.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text,
  author text,
  author_key text not null,
  status text not null default 'live' check (status in ('live', 'hidden')),
  owner_reply text,
  owner_replied_at timestamptz,
  disputed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (place_id, author_key)
);

create index if not exists reviews_place_live_idx on public.reviews (place_id) where status = 'live';
create index if not exists reviews_disputed_idx on public.reviews (disputed_at) where disputed_at is not null;

-- The rating on the place, and the owner's own key.

alter table public.places
  add column if not exists rating_sum integer not null default 0,
  add column if not exists rating_count integer not null default 0,
  add column if not exists owner_token_hash text;

-- The rating is kept by a trigger and not by the application, so the
-- number on the place can never drift from the rows behind it.
--
-- The function is security definer because an anonymous visitor may not
-- update places, and the trigger has to do it on their behalf.

create or replace function public.sync_place_rating() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'live' then
      update public.places
         set rating_sum = rating_sum + new.rating,
             rating_count = rating_count + 1
       where id = new.place_id;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if new.rating is distinct from old.rating
       and old.status = 'live' and new.status = 'live' then
      update public.places
         set rating_sum = rating_sum - old.rating + new.rating
       where id = new.place_id;
    elsif new.status is distinct from old.status then
      if new.status = 'live' and old.status = 'hidden' then
        update public.places
           set rating_sum = rating_sum + new.rating,
               rating_count = rating_count + 1
         where id = new.place_id;
      elsif old.status = 'live' and new.status = 'hidden' then
        update public.places
           set rating_sum = rating_sum - old.rating,
               rating_count = rating_count - 1
         where id = new.place_id;
      end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.status = 'live' then
      update public.places
         set rating_sum = rating_sum - old.rating,
             rating_count = rating_count - 1
       where id = old.place_id;
    end if;
    return old;
  end if;
  return null;
end $$;

drop trigger if exists reviews_sync_place_rating on public.reviews;
create trigger reviews_sync_place_rating
  after insert or update or delete on public.reviews
  for each row execute function public.sync_place_rating();

-- Who may read a review.
--
-- There is no insert policy for anonymous visitors, and that is on
-- purpose. A report needs no secret, so a policy is enough to guard it. A
-- review's whole value is that it is one voice per connection, and the key
-- has to be derived where a caller cannot write it. So the write goes
-- through the server and the table is closed to anonymous inserts.

alter table public.reviews enable row level security;

drop policy if exists "live reviews are public" on public.reviews;
create policy "live reviews are public"
  on public.reviews for select
  to anon, authenticated
  using (status = 'live' and exists (
    select 1 from public.places p
    where p.id = place_id and p.status = 'live'
  ));

-- The table is read through named columns, so the key that says a review
-- belongs to a connection is not one of them.
revoke select on public.reviews from anon, authenticated;
grant select (id, place_id, rating, body, author, status, owner_reply, owner_replied_at, disputed_at, created_at, updated_at)
  on public.reviews to anon, authenticated;

-- A visitor may read a review and may not write one. The write goes through
-- the server, so the table itself is closed to anybody holding the anon key.
revoke insert, update, delete on public.reviews from anon, authenticated;

grant all on public.reviews to service_role;

-- The places query carries the rating now.
--
-- The function names its columns, so the two new ones have to be added
-- here as well or the map never sees them.
--
-- The function is dropped and made again rather than replaced, because
-- Postgres will not let a function change the shape of what it returns:
-- the row type the OUT parameters describe is part of the function's
-- identity, so two more columns is refused rather than merged, and the
-- way through is to drop it first.

drop function if exists public.nearby_places(
  double precision,
  double precision,
  double precision,
  public.place_category[],
  text,
  integer
);

create function public.nearby_places(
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
  rating_sum integer,
  rating_count integer,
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
    p.rating_sum,
    p.rating_count,
    st_distance(
      (st_setsrid(st_makepoint(p.lng, p.lat), 4326))::geography,
      (st_setsrid(st_makepoint(p_lng, p_lat), 4326))::geography
    ) as distance_m
  from public.places p
  where p.status = 'live'
    and st_dwithin(
      (st_setsrid(st_makepoint(p.lng, p.lat), 4326))::geography,
      (st_setsrid(st_makepoint(p_lng, p_lat), 4326))::geography,
      least(greatest(coalesce(p_radius_m, 5000), 1), 300000)
    )
    and (p_categories is null or p.category = any (p_categories))
    and (p_query is null or p.name ilike '%' || p_query || '%')
  order by distance_m asc
  limit p_limit;
$fn$;

-- The drop took the permission with it, and the map asks for the places
-- as the anonymous role over PostgREST, so it is given back.

grant execute on function public.nearby_places(
  double precision,
  double precision,
  double precision,
  public.place_category[],
  text,
  integer
) to anon, authenticated;
