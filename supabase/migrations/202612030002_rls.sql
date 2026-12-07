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
