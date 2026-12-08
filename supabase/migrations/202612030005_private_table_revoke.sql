-- The private tables get no select privilege at all.
--
-- Row level security already hides these tables from an anonymous reader: a
-- table with RLS on and no select policy answers with no rows. The revoke is
-- the second lock on the same door. If RLS were ever switched off by a later
-- migration, the default privileges Supabase grants on the public schema would
-- otherwise hand every claim, report and event to anybody with the anon key.
--
-- Insert is untouched: reports and analytics_events still accept anonymous
-- writes, which is exactly what the application needs.

revoke select on public.claims from anon, authenticated;
revoke select on public.reports from anon, authenticated;
revoke select on public.analytics_events from anon, authenticated;
