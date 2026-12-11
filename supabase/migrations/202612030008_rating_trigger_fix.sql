--- The rating trigger, corrected.
---
--- Two things were wrong with the first version.
---
--- When a review was hidden, the place was charged the NEW rating instead of
--- the old one. If the rating was changed in the same statement, the place was
--- credited with the old rating and then charged the new one, and the average
--- could drift above five.
---
--- And a review that was moved to another place was not noticed at all, so the
--- old place kept the contribution and the new place never got it. A review
--- belongs to the place it was written about, so moving one is refused.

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

-- A review stays with the place it was written about.
create or replace function public.keep_review_on_its_place() returns trigger
language plpgsql as $$
begin
  if new.place_id is distinct from old.place_id then
    raise exception 'A review cannot be moved to another place';
  end if;
  return new;
end $$;

drop trigger if exists reviews_place_is_fixed on public.reviews;
create trigger reviews_place_is_fixed
  before update on public.reviews
  for each row execute function public.keep_review_on_its_place();
