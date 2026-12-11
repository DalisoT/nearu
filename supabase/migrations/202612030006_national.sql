-- The country.
--
-- Two things change here. The categories grow, because the list was made for
-- a city of nightlife and a town needs a fuel station, a market and a clinic.
-- And the radius a search may reach grows with it, because fifty kilometres
-- covered a city and a province is wider than that.

alter type public.place_category add value if not exists 'fuel_station';
alter type public.place_category add value if not exists 'market';
alter type public.place_category add value if not exists 'bank';
alter type public.place_category add value if not exists 'pharmacy';
alter type public.place_category add value if not exists 'clinic';
alter type public.place_category add value if not exists 'school';
alter type public.place_category add value if not exists 'church';
alter type public.place_category add value if not exists 'car_repair';
alter type public.place_category add value if not exists 'campsite';

-- The radius is clamped inside the function.
--
-- The app clamps the radius to 300 km before it calls this function, but the
-- function is also reachable directly over PostgREST, where the radius is
-- whatever the caller sent. Without this clamp a single call could scan the
-- whole country and hold a connection open while it did it. Three hundred
-- kilometres reaches most of a province and stops there.

-- The function is dropped first, because a function whose return type
-- changes cannot be replaced. It can only be dropped and made again.
drop function if exists public.nearby_places(double precision, double precision, double precision, public.place_category[], text, integer);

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
      least(greatest(coalesce(p_radius_m, 5000), 1), 300000)
    )
    and (p_categories is null or p.category = any (p_categories))
    and (p_query is null or p.name ilike '%' || p_query || '%')
  order by distance_m asc
  limit p_limit;
$fn$;
