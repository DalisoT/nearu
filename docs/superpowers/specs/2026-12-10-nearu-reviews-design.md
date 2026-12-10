# Nearu: reviews, ratings and the owner link

Date: 2026-12-10
Status: approved, ready for a build plan

## What this is

Nearu has six thousand places waiting in the review queue and almost nothing
to show a visitor. A listing with a name and a pin is a fact. A listing with a
rating, a photograph and an owner who answers you is a place.

This adds three things to the product:

1. **Ratings and reviews.** A visitor rates a place and can leave a line about
   it. The rating shows on the listing, in the list on the map, and in the
   link preview when the listing is shared.
2. **The owner link.** A permanent link the owner keeps, so they can come back
   to reply to a review and, later, to add photographs. Today the claim link
   works once and the owner never returns.
3. **A map that can carry the country.** Pins cluster, and the map fetches the
   country you are looking at instead of the country you started in.

## What this is not

- **Not accounts.** Nearu has no end-user accounts and this keeps it that way.
  A review is tied to the connection it came from, so a phone has one voice
  per place.
- **Not a moderation queue for reviews.** A review appears at once. The
  operator hides the ones that are wrong, the same way the report queue works.
- **Not review photographs.** That is storage and moderation for little gain
  at this size.
- **Not a rating on the map pin.** The pin stays a coloured dot.

## The order it is built in

| Part | What | Depends on |
| --- | --- | --- |
| 1 | The map that can carry the country | nothing |
| 2 | The owner link | nothing |
| 3 | Reviews and ratings | the owner link |
| 4 | The share card | the rating |

The map comes first because the operator is about to publish the queue, and
two thousand five hundred unclustered pins in Lusaka is a pile, not a map.
The owner link comes before the reviews because an owner who cannot come back
cannot reply to one.

## 1. The data

### The reviews table

~~~sql
create table public.reviews (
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

create index reviews_place_live_idx on public.reviews (place_id) where status = 'live';
create index reviews_disputed_idx on public.reviews (disputed_at) where disputed_at is not null;
~~~

`unique (place_id, author_key)` is the whole identity model. One connection is
one row per place. Reviewing again updates that row, so a rating cannot be
stacked and a reviewer who changes their mind can.

### The rating on the place

~~~sql
alter table public.places
  add column rating_sum integer not null default 0,
  add column rating_count integer not null default 0;
~~~

The average is kept on the place so the map list and the listing page can
show it without a join. It is maintained by a trigger, never by application
code, so the numbers cannot drift from the rows.

~~~sql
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

create trigger reviews_sync_place_rating
  after insert or update or delete on public.reviews
  for each row execute function public.sync_place_rating();
~~~

The function is `security definer` because an anonymous visitor is not
allowed to update `places`, and the trigger has to do it on their behalf.

A hidden review is out of the average. A disputed review stays in it, because
a dispute is a question and not an answer.

### The owner token

~~~sql
alter table public.places add column owner_token_hash text;
~~~

### Who may read and write

~~~sql
alter table public.reviews enable row level security;

drop policy if exists "live reviews are public" on public.reviews;
create policy "live reviews are public"
  on public.reviews for select
  to anon, authenticated
  using (status = 'live' and exists (
    select 1 from public.places p
    where p.id = place_id and p.status = 'live'
  ));

grant select on public.reviews to anon, authenticated;
grant all on public.reviews to service_role;
~~~

There is **no** insert policy for anonymous visitors, and this is the one
deliberate difference from the reports table. A report needs no secret, so
the row level security policy is enough to guard it. A review's whole value is
that it is one voice per connection, and `author_key` has to be derived where
a caller cannot hand-write it. So the write goes through the server with the
service role and the table itself is closed to anonymous inserts.

## 2. Who a reviewer is

~~~
author_key = HMAC-SHA256(ADMIN_SESSION_SECRET, "nearu-review-v1:" + address + ":" + placeId)
~~~

The address comes from `clientAddressKey(request.headers)`, the same helper the
report endpoint uses, so it cannot be forged with a header. The secret is the
one the worker already holds, and the prefix keeps it away from every other
use of that key. A dedicated secret can replace it later without changing a
line of the code that reads it.

`ADMIN_SESSION_SECRET` is never sent to the browser and the address is never
stored, so the key cannot be walked back to a phone number. It is a hash of
the two, and it is only ever compared for equality.

The rate limit is the second half of the answer, and it is a separate module
(`src/lib/review-rate-limit.ts`) shaped like the report one:

- ten reviews in an hour from one connection, in total
- three a day from one connection on one place

The first is generous because a mobile carrier puts many phones behind one
address. The second is what stops one person working through a list of
places, and it is per place, so a visitor who rates five places over a week
is never blocked.

## 3. The write paths

### `POST /api/review`

~~~json
{ "placeId": "...", "rating": 4, "body": "Good food", "author": "Ada" }
~~~

- `placeId` must be a uuid, `rating` an integer from 1 to 5.
- `body` is trimmed and cut at 600 characters, `author` at 40.
- The place must be live. A draft has no page and cannot be rated.
- The rate limit is checked before anything is written.
- The row is written with the service role, and the conflict on
  `(place_id, author_key)` updates the existing row rather than adding one.
- The reply carries the new average and count, so the page updates itself
  without asking the server again. The average is rounded to one decimal place.

~~~json
{ "ok": true, "rating": { "average": 4.2, "count": 17 } }
~~~

Failures: 400 for a rating that is not a number from one to five, 404 for a
listing that is not there or not live, 429 for too many, 500 for anything
else. The message never carries a database error, because a database error
carries the table name and the constraint name.

### `POST /api/owner/reply`

~~~json
{ "ownerToken": "...", "reviewId": "...", "reply": "Thank you, the chef knows." }
~~~

The token is hashed and compared with the place's `owner_token_hash` in
constant time. A reply is cut at 500 characters. It appears at once: the
owner proved themselves with the token, and a reply is not worth a queue.

### `POST /api/owner/dispute`

~~~json
{ "ownerToken": "...", "reviewId": "..." }
~~~

Sets `disputed_at` and nothing else. The review stays visible, with a badge
that says the owner thinks it is wrong and that it is being looked at. One
dispute per review: a second one is refused.

## 4. The owner link

Today the claim link is cleared the moment it is used. The owner edits once
and never returns. This gives them a way back.

- When the claim succeeds, the server issues a fresh owner token, stores its
  hash on the place, and shows the owner their link **once**:
  `/p/<slug>/manage?t=<token>`.
- The token is 32 random bytes, base64url encoded. The stored value is its
  sha256, compared in constant time, the same way the claim token is.
- The link does not expire. It is the owner's key to their own listing, and it
  grants nothing else.
- The owner page sets `Referrer-Policy: no-referrer` and is `noindex`, because
  a permanent key in a URL otherwise leaks through history, screenshots and
  referrer headers.
- The operator can reset it from the admin. The old link stops working at
  once.

The owner page shows the listing as it stands, the reviews on it, a reply box
for each review, a dispute button for each review, and a button that sends
the link to the owner on WhatsApp so they can keep it in their own chat with
the operator.

Photographs are not part of this. The page is built so they can be added
later without moving anything.

## 5. What a visitor sees

On the listing page:

- Under the price, the rating: `4.2 ★` and the number of reviews, or
  "No reviews yet".
- The reviews, newest first. Each shows the stars, the name the reviewer
  typed or "A visitor", the line they wrote, how long ago it was, and the
  owner's reply if there is one.
- The form: five stars to tap, a box for a line, an optional name, and a
  button. The copy says no account is needed.

The visitor's own reviews are remembered in a cookie, `nearu_reviews`, as a
list of `placeId:rating` pairs, capped at fifty entries and a year old. It is
a convenience only: it pre-fills the stars and changes the button to "Change
your review". The server keeps the truth, and the cookie cannot be used to
fake a rating because the server derives the identity from the connection.

In the list on the map, the rating sits next to the name:
"Acamms Lodge, Hotel, 4.2 ★".

## 6. What the operator sees

The moderation queue at `/admin/reports` grows a section: **Disputed
reviews**. Each one shows the review, the place it is on, and two buttons:
hide it, or leave it up. Hiding sets `status` to hidden and the trigger
takes it out of the average.

The publish tool's "Create claim link" button becomes "Reset owner link",
which issues a new owner token and a fresh claim link together, so the
operator can hand an owner access again.

## 7. The share card

The share button already sends the listing on WhatsApp. What it lacks is a
preview, because the listing page has no metadata of its own. It gets some:

- title: the name, the category and Nearu
- description: the area, the price and the rating
- an image: the first photograph of the place, or the site's own image when
  there is none

With that, a shared link renders as a card with the picture and the stars,
which is the difference between a link and something worth sending to a
friend. A "Copy link" button goes beside the WhatsApp one for people who
are posting somewhere else.

## 8. The map at scale

### Clustering

The GeoJSON source that carries the pins is turned into a clustered one:
`cluster: true`, `clusterMaxZoom: 13`, `clusterRadius: 48`. Three layers
replace the one circle layer:

- a cluster circle whose radius grows with the count
- the count written on it, in the font the style already uses
  (`Noto Sans Regular`, and the glyphs are already in the bucket)
- the single pins, for the places that are not in a cluster

Clicking a cluster zooms to the zoom level where it breaks up. The count on
a cluster is the count of the places that were loaded, not of every place in
Zambia. The map is a map of what is near you, not a census.

### Fetching what you are looking at

Today the map fetches around the device's location and never again, so
panning to Ndola shows Lusaka. The map now reports where it is looking, and
the fetch follows.

- `NearuMap` takes an `onMove` callback and calls it when the movement
  settles.
- The centre becomes the centre of the query, and the radius is the slider's
  value around it, so the slider keeps its meaning: within so many
  kilometres of what you are looking at.
- The fetch is debounced and the previous one is aborted, so a fast pan does
  not send five queries.
- The map stops flying to the centre it already has, so the two do not fight
  each other.

The query still stops at four hundred places, because that is the cap in the
`nearby_places` function. When the cap is reached the list says so, rather
than pretending the map is everything.

## 9. Abuse and failure

| Attack | What stops it |
| --- | --- |
| One person rates a place ten times | the unique key updates the same row |
| One person rates fifty places | three a day per place, ten an hour in total |
| A caller forges the address | the key comes from `clientAddressKey` |
| A caller writes their own `author_key` | anonymous inserts are not allowed at all |
| Somebody spams praise on one place | one row per connection, and the owner can dispute it |
| The operator never hides a fake review | the dispute puts it in front of them |

Every failure a visitor can cause is answered with a plain sentence. No
database error, table name or constraint name is ever sent to the browser.

## 10. Testing

Unit tests, without a database:

- the average and the count, including a place with no reviews
- the author key: the same connection and place always give the same key, and
  a different place or a different connection gives a different one
- the review validation: the rating bounds and the length cuts
- the rate limiter: the allowance, the window and the per place limit
- the owner token: the hash and the constant time comparison
- the trigger arithmetic, written as a pure function so it can be checked
  without Postgres

Live checks, on the real site:

- a review posted, and the rating on the page changing
- the same connection posting again: the count does not rise, the rating does
- the owner replying, and the reply showing under the review
- the owner disputing, and the review appearing in the operator's queue
- the operator hiding it, and the average moving
- the owner link opening the owner page, and the link being refused after it
  is reset
- a cluster on the map, and a fetch following a pan

## 11. The rollout

The migration is SQL, and the Supabase account is a different Gmail from the
one on the Cloudflare dashboard, so the migration is handed over to be pasted
into the Supabase SQL editor. The application code is written while that
happens.

1. The migration, pasted by hand.
2. The map work: clustering and the fetch that follows the map.
3. The owner link and the owner page.
4. The reviews: the table is already there, so this is the write paths, the
   listing page and the operator's queue.
5. The share card.

Each step is one commit and one push, and every push builds and deploys on
its own.

## 12. What is deliberately left out

- Accounts, and any kind of sign-in for a visitor.
- A moderation queue for reviews. A review appears at once and the operator
  hides what is wrong.
- Photographs in a review, and photographs from an owner.
- A rating on the map pin.
- A search box. The query in `nearby_places` already takes one, and that is
  where it waits.

