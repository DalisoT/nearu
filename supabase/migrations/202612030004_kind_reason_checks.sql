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
