# The owner link and the reviews Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A visitor can rate a place and leave a line about it, the rating shows on the listing and in the list on the map, and the owner of the place can come back to answer.

**Architecture:** A new `reviews` table holds one row per reviewer per place, keyed by a hash of the connection and the place, so a rating cannot be stacked. The average lives on the place and is kept honest by a database trigger. Reviews are written through the server with the service role, because the key has to be derived where a caller cannot hand-write it. The owner gets a permanent link when they claim, which opens a small page where they can reply.

**Tech Stack:** Next.js 15 App Router, TypeScript, Supabase (Postgres, PostgREST, Storage), Vitest, plain CSS.

## Global Constraints

- Plain CSS. No Tailwind. New rules go in `src/app/globals.css`.
- There are no end-user accounts and this plan does not add any. A review belongs to the connection it came from.
- The rating is one to five, and the average is shown to one decimal place.
- A hidden review is out of the average. A disputed review stays in it.
- The owner link is permanent, is stored hashed, is compared in constant time, and the page it opens is `noindex` and sends no referrer.
- The places query is capped at 400 rows by `public.nearby_places`. The rating columns are added to that function, not worked around.
- Every commit is one focused change and ends with a green `npm test` and a green `npm run build`.
- On Windows, run npm through `cmd.exe /c "cd /d <repo> && ..."`. Run git through PowerShell so a single quoted commit message survives.
- The migration is SQL for the Supabase SQL editor. It is handed to the operator, because the Supabase account is a different Gmail from the one on the Cloudflare dashboard.

## File Structure

- Create `src/lib/reviews.ts` — the rules that can be tested without a database: the validation, the average, the author key.
- Create `src/lib/review-rate-limit.ts` — the allowance per connection.
- Create `src/lib/owner-token.ts` — the owner's permanent key: make it, hash it, compare it.
- Create `src/app/api/review/route.ts` — a visitor posts a review.
- Create `src/app/api/owner/reply/route.ts` — the owner answers a review.
- Create `src/app/api/owner/dispute/route.ts` — the owner says a review is wrong.
- Create `src/app/p/[slug]/manage/page.tsx` — the owner's page.
- Create `src/components/listing/ReviewPanel.tsx` — the reviews on a listing and the form.
- Create `src/components/listing/OwnerReviewPanel.tsx` — the owner's replies and the dispute button.
- Create `supabase/migrations/202612030007_reviews.sql` — the table, the trigger, the policies and the places columns.
- Modify `src/lib/claims.ts` — the claim issues the owner link.
- Modify `src/app/claim/[token]/page.tsx` — the claim confirmation shows the owner link once.
- Modify `src/app/p/[slug]/page.tsx` — the rating, the reviews and the share card.
- Modify `src/lib/supabase/places.ts` — the rating columns and the limit.
- Modify `src/components/map/PlaceList.tsx` — the rating in the list.
- Modify `src/app/admin/(protected)/reports/page.tsx` — the disputed reviews.
- Modify `src/app/admin/(protected)/actions.ts` — hide and restore a review.
- Modify `src/app/globals.css` — the styles for all of it.
- Create `tests/unit/reviews.test.ts` — the rules.
- Create `tests/unit/review-rate-limit.test.ts` — the allowance.
- Create `tests/unit/owner-token.test.ts` — the owner's key.

---

### Task 1: The migration

**Files:**
- Create: `supabase/migrations/202612030007_reviews.sql`

**Interfaces:**
- Produces: the table `public.reviews`, the columns `public.places.rating_sum`, `public.places.rating_count` and `public.places.owner_token_hash`, the function `public.sync_place_rating()`, the policy `live reviews are public`, and `public.nearby_places` with the two rating columns added.

- [ ] **Step 1: Write the migration**

Create `supabase/migrations/202612030007_reviews.sql`:

~~~sql
--- The reviews.
---
--- A rating is one row per reviewer per place. The key is a hash of the
--- connection and the place, so one phone has one voice on a place and a
--- second rating from the same phone changes the first one instead of
--- stacking on it.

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

--- The rating on the place, and the owner's own key.

alter table public.places
  add column if not exists rating_sum integer not null default 0,
  add column if not exists rating_count integer not null default 0,
  add column if not exists owner_token_hash text;

--- The rating is kept by a trigger and not by the application, so the
--- number on the place can never drift from the rows behind it.
---
--- The function is security definer because an anonymous visitor may not
--- update places, and the trigger has to do it on their behalf.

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

--- Who may read a review.
---
--- There is no insert policy for anonymous visitors, and that is on
--- purpose. A report needs no secret, so a policy is enough to guard it. A
--- review's whole value is that it is one voice per connection, and the key
--- has to be derived where a caller cannot write it. So the write goes
--- through the server and the table is closed to anonymous inserts.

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

--- The places query carries the rating now.
---
--- The function names its columns, so the two new ones have to be added
--- here as well or the map never sees them.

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
~~~

- [ ] **Step 2: Check the body against the one that is already running**

The function above is the one from
`supabase/migrations/202612030006_national.sql` with two columns added to
the list and two lines added to the select. Everything else, including the
clamp on the radius, is copied exactly. Read the two side by side before
the operator pastes anything: a change to the clamp would let one call
scan the whole country.
- [ ] **Step 3: Regenerate the bundle**

The bundle is one file for the whole schema. Run:

Run: `cmd.exe /c "cd /d <repo> && node scripts/build-schema-bundle.mjs"`

Expected: `supabase/apply-all.sql` now ends with the new migration.

- [ ] **Step 4: Commit**

```
git add supabase/migrations/202612030007_reviews.sql supabase/apply-all.sql
git commit -m 'feat: the reviews table and the rating on the place'
```

- [ ] **Step 5: Hand the migration to the operator**

The Supabase account is a different Gmail from the one on the Cloudflare
dashboard, so the operator pastes this into the Supabase SQL editor:

Tell the operator to open the Supabase SQL editor for the Nearu project and
paste the whole of `supabase/migrations/202612030007_reviews.sql`, then run
it. Do not go on to the next task until the operator says it ran without an
error, because the next tasks write to a table that has to exist.

---

### Task 2: The rules a review is held to

**Files:**
- Create: `src/lib/reviews.ts`
- Test: `tests/unit/reviews.test.ts`

**Interfaces:**
- Consumes: `isUuid` from `src/lib/reports.ts`.
- Produces: `validateReview(input: unknown): ReviewValidation`, `reviewAuthorKey(address: string, placeId: string, secret: string): string`, `ratingAverage(sum: number, count: number): number | null`, and the constants `MIN_RATING`, `MAX_RATING`, `MAX_REVIEW_BODY`, `MAX_REVIEW_AUTHOR`, `MAX_OWNER_REPLY`.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/reviews.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  MAX_REVIEW_AUTHOR,
  MAX_REVIEW_BODY,
  ratingAverage,
  reviewAuthorKey,
  validateReview
} from "../../src/lib/reviews";

const placeId = "38d706bf-da45-41ad-9a7d-e5edbf4cc827";

describe("validateReview", () => {
  it("takes a rating and the line that goes with it", () => {
    const result = validateReview({ placeId, rating: 4, body: " Good food ", author: " Ada " });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({ placeId, rating: 4, body: "Good food", author: "Ada" });
  });

  it("refuses a rating that is not a number from one to five", () => {
    expect(validateReview({ placeId, rating: 0 }).ok).toBe(false);
    expect(validateReview({ placeId, rating: 6 }).ok).toBe(false);
    expect(validateReview({ placeId, rating: 4.5 }).ok).toBe(false);
    expect(validateReview({ placeId, rating: "4" }).ok).toBe(false);
    expect(validateReview({ placeId, rating: undefined }).ok).toBe(false);
  });

  it("refuses a listing that is not a listing", () => {
    expect(validateReview({ placeId: "nope", rating: 4 }).ok).toBe(false);
    expect(validateReview({ rating: 4 }).ok).toBe(false);
  });

  it("cuts a line that is too long and a name that is too long", () => {
    const result = validateReview({ placeId, rating: 5, body: "x".repeat(900), author: "y".repeat(120) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.body).toHaveLength(MAX_REVIEW_BODY);
    expect(result.value.author).toHaveLength(MAX_REVIEW_AUTHOR);
  });

  it("does not cut a character in half", () => {
    // The last character is an emoji, which takes two bytes to write. Cutting
    // by bytes would leave half of it behind and the reader would see a
    // character that is not there.
    const result = validateReview({ placeId, rating: 5, body: "x".repeat(599) + "😀" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.body).toBe("x".repeat(599) + "😀");
  });

  it("leaves an empty line and an empty name out", () => {
    const result = validateReview({ placeId, rating: 3, body: "   ", author: "" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.body).toBeNull();
    expect(result.value.author).toBeNull();
  });
});

describe("reviewAuthorKey", () => {
  it("gives the same connection and the same place the same key", () => {
    expect(reviewAuthorKey("addr-1", placeId, "secret")).toBe(reviewAuthorKey("addr-1", placeId, "secret"));
  });

  it("gives a different connection a different key", () => {
    expect(reviewAuthorKey("addr-1", placeId, "secret")).not.toBe(reviewAuthorKey("addr-2", placeId, "secret"));
  });

  it("gives a different place a different key", () => {
    expect(reviewAuthorKey("addr-1", placeId, "secret")).not.toBe(reviewAuthorKey("addr-1", placeId, "other"));
  });

  it("does not carry the address or the secret in it", () => {
    const key = reviewAuthorKey("addr-1", placeId, "secret");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("addr-1");
    expect(key).not.toContain("secret");
  });

  it("refuses to work without a secret", () => {
    expect(() => reviewAuthorKey("addr-1", placeId, "")).toThrow(/secret/i);
  });
});

describe("ratingAverage", () => {
  it("is the average to one decimal place", () => {
    expect(ratingAverage(17, 4)).toBe(4.3);
    expect(ratingAverage(20, 4)).toBe(5);
  });

  it("is nothing when there are no reviews", () => {
    expect(ratingAverage(0, 0)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/reviews.test.ts"`

Expected: FAIL with "Cannot find module '../../src/lib/reviews'".

- [ ] **Step 3: Write the implementation**

Create `src/lib/reviews.ts`:

```ts
import { createHmac } from "node:crypto";
import { isUuid } from "./reports";

export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MAX_REVIEW_BODY = 600;
export const MAX_REVIEW_AUTHOR = 40;
export const MAX_OWNER_REPLY = 500;

/** A review that has been read and found fit to keep. */
export interface CleanReview {
  placeId: string;
  rating: number;
  body: string | null;
  author: string | null;
}

export type ReviewValidation =
  | { ok: true; value: CleanReview }
  | { ok: false; error: string };

/**
 * Read a review that a visitor has sent.
 *
 * The rating has to be a number from one to five, because a rating that is
 * a string or a half is a rating nobody can average. The line and the name
 * are cut to what a listing card can carry.
 */
export function validateReview(input: unknown): ReviewValidation {
  const raw = (input ?? {}) as Record<string, unknown>;

  const placeId = typeof raw.placeId === "string" ? raw.placeId.trim() : "";
  if (!isUuid(placeId)) return { ok: false, error: "That listing could not be found" };

  const rating = raw.rating;
  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < MIN_RATING ||
    rating > MAX_RATING
  ) {
    return { ok: false, error: "Give the place a rating from one to five" };
  }

  const text = typeof raw.body === "string" ? raw.body.trim() : "";
  const name = typeof raw.author === "string" ? raw.author.trim() : "";

  return {
    ok: true,
    value: {
      placeId,
      rating,
      body: text === "" ? null : cut(text, MAX_REVIEW_BODY),
      author: name === "" ? null : cut(name, MAX_REVIEW_AUTHOR)
    }
  };
}

/**
 * Cut a piece of text to a length without splitting a character in half.
 *
 * The length is in characters, not in bytes, so a piece of text that ends in
 * an emoji keeps the emoji.
 */
function cut(value: string, length: number): string {
  return Array.from(value).slice(0, length).join("");
}

/**
 * The key that says a review belongs to this connection on this place.
 *
 * The address is never stored and the key cannot be walked back to it. The
 * secret is the one the worker already holds, and the prefix keeps it away
 * from every other use of that key.
 */
export function reviewAuthorKey(address: string, placeId: string, secret: string): string {
  // A missing secret would make the key a plain hash of the address, and
  // the addresses of the world are a small space to search. The worker holds
  // one secret and it has to be there.
  if (!secret) throw new Error("Missing review secret");
  return createHmac("sha256", secret)
    .update("nearu-review-v1:" + address + ":" + placeId, "utf8")
    .digest("hex");
}

/**
 * The rating a place shows, to one decimal place.
 *
 * A place with no reviews has no rating, and null says that where zero
 * would say the place is the worst thing anyone has been to.
 */
export function ratingAverage(sum: number, count: number): number | null {
  if (!Number.isFinite(sum) || !Number.isFinite(count) || count <= 0) return null;
  return Math.round((sum / count) * 10) / 10;
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/reviews.test.ts"`

Expected: PASS, 13 tests.

- [ ] **Step 5: Commit**

```
git add src/lib/reviews.ts tests/unit/reviews.test.ts
git commit -m 'feat: the rules a review is held to'
```

---

### Task 3: How many reviews one connection may send

**Files:**
- Create: `src/lib/review-rate-limit.ts`
- Test: `tests/unit/review-rate-limit.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `REVIEW_WINDOW_MS`, `REVIEW_MAX_PER_WINDOW`, `REVIEW_PLACE_WINDOW_MS`, `REVIEW_MAX_PER_PLACE_PER_DAY`, `reviewCount(key, now?)`, `placeReviewCount(key, placeId, now?)`, `isReviewAllowed(key, placeId, now?)`, `recordReview(key, placeId, now?)`, `clearReviews(key?)`.

The place window is built inside the module, out of the connection and the
place. A caller that forgets to namespace the key would otherwise let one
connection spend another connection's allowance on the same place, and the
module would not stop it.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/review-rate-limit.test.ts`:

```ts
import { beforeEach, describe, expect, it } from "vitest";
import {
  REVIEW_MAX_PER_PLACE_PER_DAY,
  REVIEW_MAX_PER_WINDOW,
  REVIEW_PLACE_WINDOW_MS,
  REVIEW_WINDOW_MS,
  clearReviews,
  isReviewAllowed,
  placeReviewCount,
  recordReview,
  reviewCount
} from "../../src/lib/review-rate-limit";

describe("the review allowance", () => {
  beforeEach(() => clearReviews());

  it("lets a visitor send a review", () => {
    expect(isReviewAllowed("addr-1", "place-1")).toBe(true);
    recordReview("addr-1", "place-1");
    expect(reviewCount("addr-1")).toBe(1);
    expect(placeReviewCount("addr-1", "place-1")).toBe(1);
  });

  it("stops one connection after the allowance in an hour", () => {
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW; i++) recordReview("addr-1", "place-" + i);
    expect(isReviewAllowed("addr-1", "place-99")).toBe(false);
  });

  it("starts the allowance again after the hour", () => {
    const now = Date.now();
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW; i++) recordReview("addr-1", "place-" + i, now);
    expect(isReviewAllowed("addr-1", "place-99", now)).toBe(false);
    expect(isReviewAllowed("addr-1", "place-99", now + REVIEW_WINDOW_MS + 1)).toBe(true);
    // The allowance that comes back is a full one and not the tail of the
    // window that just ended.
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW; i++) {
      recordReview("addr-1", "fresh-" + i, now + REVIEW_WINDOW_MS + 1);
    }
    expect(reviewCount("addr-1", now + REVIEW_WINDOW_MS + 1)).toBe(REVIEW_MAX_PER_WINDOW);
  });

  it("stops one connection on one place after three a day", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-1")).toBe(false);
  });

  it("still lets the same connection rate another place", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-2")).toBe(true);
  });

  it("starts the day again after the day is over", () => {
    const now = Date.now();
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1", now);
    expect(isReviewAllowed("addr-1", "place-1", now + REVIEW_PLACE_WINDOW_MS + 1)).toBe(true);
  });

  it("does not let one connection spend another one's allowance on a place", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-2", "place-1")).toBe(true);
  });

  it("pins the allowance", () => {
    expect(REVIEW_MAX_PER_WINDOW).toBe(10);
    expect(REVIEW_MAX_PER_PLACE_PER_DAY).toBe(3);
  });

  it("allows nine and refuses ten in an hour", () => {
    for (let i = 0; i < REVIEW_MAX_PER_WINDOW - 1; i++) recordReview("addr-1", "place-" + i);
    expect(isReviewAllowed("addr-1", "place-99")).toBe(true);
    recordReview("addr-1", "place-99");
    expect(isReviewAllowed("addr-1", "place-98")).toBe(false);
  });

  it("allows two and refuses three on one place", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY - 1; i++) recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-1")).toBe(true);
    recordReview("addr-1", "place-1");
    expect(isReviewAllowed("addr-1", "place-1")).toBe(false);
  });

  it("forgets a connection's counters together", () => {
    for (let i = 0; i < REVIEW_MAX_PER_PLACE_PER_DAY; i++) recordReview("addr-1", "place-1");
    clearReviews("addr-1");
    expect(reviewCount("addr-1")).toBe(0);
    expect(placeReviewCount("addr-1", "place-1")).toBe(0);
    expect(isReviewAllowed("addr-1", "place-1")).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/review-rate-limit.test.ts"`

Expected: FAIL with "Cannot find module '../../src/lib/review-rate-limit'".

- [ ] **Step 3: Write the implementation**

Create `src/lib/review-rate-limit.ts`:

```ts
/**
 * The allowance for the review endpoint.
 *
 * A review is cheaper to abuse than a report, because a report takes a
 * business off the map and a review only adds a voice. It is still worth
 * stopping.
 *
 * The allowance is per connection. Mobile carriers put many phones behind one
 * address, so the allowance is generous: ten reviews in an hour from one
 * address, and three a day from one address on one place. The second one is
 * what stops one person working through a list of places.
 *
 * The counter lives in the memory of the running instance. On a busy edge
 * network a request can land on another instance, so this slows a flood down
 * without pretending to stop it.
 */

export const REVIEW_WINDOW_MS = 60 * 60 * 1000;
export const REVIEW_MAX_PER_WINDOW = 10;
export const REVIEW_PLACE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const REVIEW_MAX_PER_PLACE_PER_DAY = 3;

interface Window {
  count: number;
  startedAt: number;
}

const windows = new Map<string, Window>();
const placeWindows = new Map<string, Window>();

/** How many reviews this connection has sent inside the current window. */
export function reviewCount(key: string, now: number = Date.now()): number {
  const window = windows.get(key);
  if (!window) return 0;
  if (now - window.startedAt >= REVIEW_WINDOW_MS) return 0;
  return window.count;
}

/** How many reviews this connection has sent on this place today. */
export function placeReviewCount(key: string, placeId: string, now: number = Date.now()): number {
  const window = placeWindows.get(placeWindowKey(key, placeId));
  if (!window) return 0;
  if (now - window.startedAt >= REVIEW_PLACE_WINDOW_MS) return 0;
  return window.count;
}

/** Whether this connection has room left in either window. */
export function isReviewAllowed(key: string, placeId: string, now: number = Date.now()): boolean {
  return (
    reviewCount(key, now) < REVIEW_MAX_PER_WINDOW &&
    placeReviewCount(key, placeId, now) < REVIEW_MAX_PER_PLACE_PER_DAY
  );
}

/** Count a review against the connection and against the place. */
export function recordReview(key: string, placeId: string, now: number = Date.now()): void {
  count(windows, key, REVIEW_WINDOW_MS, now);
  count(placeWindows, placeWindowKey(key, placeId), REVIEW_PLACE_WINDOW_MS, now);
}

/**
 * Forget the counters.
 *
 * A connection's own counter and the counters of the places it has spent
 * allowance on are cleared together. Clearing one and not the other would
 * leave a connection blocked by a review the reset was meant to forget.
 */
export function clearReviews(key?: string): void {
  if (key === undefined) {
    windows.clear();
    placeWindows.clear();
    return;
  }
  windows.delete(key);
  // The place windows a connection opened are found by their key, so the
  // module keeps nothing that has to be cleaned up later. A structure that
  // only grows is a structure that can be used to fill the memory.
  const prefix = connectionPrefix(key);
  for (const placeKey of [...placeWindows.keys()]) {
    if (placeKey.startsWith(prefix)) placeWindows.delete(placeKey);
  }
}

/**
 * The prefix every place window of one connection starts with.
 *
 * The length comes first. An IPv6 address can be the prefix of another one,
 * the length the first would look like the start of the second.
 */
function connectionPrefix(key: string): string {
  return key.length + ":" + key + ":";
}

/** The key a place window is stored under, so one connection cannot spend another's. */
function placeWindowKey(key: string, placeId: string): string {
  return connectionPrefix(key) + placeId;
}

/** Count one against a window and forget the windows that are over. */
function count(store: Map<string, Window>, key: string, length: number, now: number): void {
  const window = store.get(key);
  if (!window || now - window.startedAt >= length) {
    store.set(key, { count: 1, startedAt: now });
  } else {
    window.count += 1;
  }
  for (const [other, entry] of store) {
    if (now - entry.startedAt >= length) store.delete(other);
  }
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/review-rate-limit.test.ts"`

Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```
git add src/lib/review-rate-limit.ts tests/unit/review-rate-limit.test.ts
git commit -m 'feat: the allowance for the reviews'
```

---

### Task 4: The owner's key

**Files:**
- Create: `src/lib/owner-token.ts`
- Test: `tests/unit/owner-token.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `generateOwnerToken(): string`, `hashOwnerToken(token: string): string`, `verifyOwnerToken(token: string, storedHash: string | null): boolean`.

This is the claim token with a different name and a different life. The claim
token is spent the moment it is used; this one is the owner's own key and it
stays.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/owner-token.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  generateOwnerToken,
  hashOwnerToken,
  verifyOwnerToken
} from "../../src/lib/owner-token";

describe("the owner's key", () => {
  it("makes a new one every time", () => {
    expect(generateOwnerToken()).not.toBe(generateOwnerToken());
  });

  it("hashes it, so the stored value is not the key", () => {
    const token = generateOwnerToken();
    expect(hashOwnerToken(token)).not.toBe(token);
    expect(hashOwnerToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("accepts the right key and refuses the wrong one", () => {
    const token = generateOwnerToken();
    const stored = hashOwnerToken(token);
    expect(verifyOwnerToken(token, stored)).toBe(true);
    expect(verifyOwnerToken(generateOwnerToken(), stored)).toBe(false);
  });

  it("refuses anything that is not a stored hash", () => {
    expect(verifyOwnerToken("anything", null)).toBe(false);
    expect(verifyOwnerToken("anything", "")).toBe(false);
    expect(verifyOwnerToken("anything", "not-a-hash")).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/owner-token.test.ts"`

Expected: FAIL with "Cannot find module '../../src/lib/owner-token'".

- [ ] **Step 3: Write the implementation**

Create `src/lib/owner-token.ts`, shaped like `src/lib/claim-token.ts`:

```ts
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** The owner's own key to their listing. */
export function generateOwnerToken(): string {
  return randomBytes(24).toString("base64url");
}

/** What is stored on the place. The key itself is never stored. */
export function hashOwnerToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * Whether a key is the one that was stored.
 *
 * The comparison is in constant time, so the time the answer takes does not
 * say what the stored value is.
 */
export function verifyOwnerToken(token: string, storedHash: string | null): boolean {
  if (!token || !storedHash || !/^[0-9a-f]{64}$/i.test(storedHash)) return false;
  const given = Buffer.from(hashOwnerToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  if (given.length !== stored.length) return false;
  return timingSafeEqual(given, stored);
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `cmd.exe /c "cd /d <repo> && npx vitest run tests/unit/owner-token.test.ts"`

Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```
git add src/lib/owner-token.ts tests/unit/owner-token.test.ts
git commit -m 'feat: the key an owner keeps'
```

---

### Task 5: A visitor posts a review

**Files:**
- Create: `src/app/api/review/route.ts`

**Interfaces:**
- Consumes: `validateReview`, `reviewAuthorKey` from `src/lib/reviews`, `isReviewAllowed`, `recordReview` from `src/lib/review-rate-limit`, `clientAddressKey` from `src/lib/client-address`, `createAdminClient` from `src/lib/supabase/admin`.
- Produces: `POST /api/review`, answering `{ ok: true, rating: { average: number | null, count: number } }`.

The write goes through the service role, because the key has to be derived
where a caller cannot hand-write it. The anonymous insert is not allowed at
all.

- [ ] **Step 1: Write the route**

Create `src/app/api/review/route.ts`:

```ts
import { NextResponse } from "next/server";
import { createAdminClient } from "../../../lib/supabase/admin";
import { clientAddressKey } from "../../../lib/client-address";
import { ratingAverage, reviewAuthorKey, validateReview } from "../../../lib/reviews";
import { isReviewAllowed, recordReview } from "../../../lib/review-rate-limit";

export async function POST(request: Request) {
  // A rating is one voice per connection, so the address is the identity.
  // The key is built from the address the edge set, so a caller cannot get a
  // fresh allowance by changing a header.
  const address = clientAddressKey(request.headers);
  try {
    const body = await request.json();
    const validated = validateReview(body);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }
    const { placeId, rating, body: text, author } = validated.value;

    if (!isReviewAllowed(address, placeId)) {
      console.warn("A review was refused, the address has used up its allowance: " + address);
      return NextResponse.json(
        { error: "Too many reviews from this connection. Try again later." },
        { status: 429 }
      );
    }

    const admin = createAdminClient();
    const { data: place } = await admin
      .from("places")
      .select("id")
      .eq("id", placeId)
      .eq("status", "live")
      .maybeSingle();
    if (!place) {
      return NextResponse.json({ error: "That listing could not be found" }, { status: 404 });
    }

    const secret = process.env.ADMIN_SESSION_SECRET ?? "";
    if (secret === "") {
      console.error("The review endpoint ran without ADMIN_SESSION_SECRET");
      return NextResponse.json({ error: "We could not save that review. Try again later." }, { status: 500 });
    }

    // One row per connection per place. A second rating from the same
    // connection changes the first one instead of stacking on it.
    const { error: writeError } = await admin.from("reviews").upsert(
      {
        place_id: placeId,
        rating,
        body: text,
        author,
        author_key: reviewAuthorKey(address, placeId, secret),
        updated_at: new Date().toISOString()
      },
      { onConflict: "place_id,author_key" }
    );
    if (writeError) {
      // The reason is logged here and never sent to the caller. A database
      // error carries the table name and the constraint name, and none of
      // that belongs in a reply to an anonymous visitor.
      console.error("The review could not be written: " + writeError.message);
      return NextResponse.json(
        { error: "We could not save that review. Try again later." },
        { status: 500 }
      );
    }
    recordReview(address, placeId);

    const { data: totals } = await admin
      .from("places")
      .select("rating_sum, rating_count")
      .eq("id", placeId)
      .single();

    return NextResponse.json({
      ok: true,
      rating: {
        average: ratingAverage(totals?.rating_sum ?? 0, totals?.rating_count ?? 0),
        count: totals?.rating_count ?? 0
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("The review endpoint failed: " + message);
    return NextResponse.json({ error: "We could not save that review. Try again later." }, { status: 500 });
  }
}
```

- [ ] **Step 2: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 3: Commit**

```
git add src/app/api/review/route.ts
git commit -m 'feat: let a visitor rate a place'
```

---

### Task 6: The claim gives the owner a link back

**Files:**
- Modify: `src/lib/claims.ts`
- Modify: `src/app/claim/[token]/page.tsx`

**Interfaces:**
- Consumes: `generateOwnerToken`, `hashOwnerToken` from `src/lib/owner-token`.
- Produces: `ClaimResult` gains `ownerToken?: string` on the successful branch.

- [ ] **Step 1: Let the claim result carry the owner's key**

In `src/lib/claims.ts`, change the result type:

```ts
export type ClaimResult =
  | { ok: true; slug: string; notices: ClaimNotice[]; ownerToken?: string }
  | { ok: false; error: string; code: ClaimErrorCode };
```

and import the token helpers:

```ts
import { generateOwnerToken, hashOwnerToken } from "./owner-token";
```

- [ ] **Step 2: Issue the key when the claim succeeds**

In `applyClaim`, after the place has been updated and the result is built,
add:

```ts
  // The claim link is spent now, so the owner gets a link of their own that
  // keeps working. It is the only way back to their listing.
  const ownerToken = generateOwnerToken();
  const { error: ownerError } = await admin
    .from("places")
    .update({ owner_token_hash: hashOwnerToken(ownerToken) })
    .eq("id", place.id);
  if (ownerError) {
    // The claim itself worked, so it stands. The owner can be given a new
    // link from the admin.
    console.error("The owner link could not be stored: " + ownerError.message);
    return { ok: true, slug: current.slug, notices: built.notices };
  }
  return { ok: true, slug: current.slug, notices: built.notices, ownerToken };
```

This replaces the line `return { ok: true, slug: current.slug, notices: built.notices };`
that ends `applyClaim`.

- [ ] **Step 3: Show the link once, with a way to keep it**

In `src/app/claim/[token]/page.tsx`, the confirmation branch reads the saved
notice. Add the owner's link to the query when the claim is redirected, and
show it in the confirmation.

In the server action, after the successful result, add the token to the
query:

```ts
    const query = new URLSearchParams();
    query.set("saved", "1");
    query.set("slug", result.slug);
    if (notices !== "") query.set("notices", notices);
    if (result.ownerToken) query.set("owner", result.ownerToken);
    redirect("/claim/" + encodeURIComponent(token) + "?" + query.toString());
```

And in the confirmation branch, after the notice, add a block that shows the
link and a button that sends it to the owner on WhatsApp:

```tsx
      {search.owner ? (
        <div className="claim-saved">
          <p>Keep this link. It is the way back to your listing.</p>
          <p className="claim-owner-link">
            <a href={"/p/" + (search.slug ?? "") + "/manage?t=" + search.owner}>
              Open my listing
            </a>
          </p>
          <p>
            <a
              className="action"
              href={
                "https://wa.me/?text=" +
                encodeURIComponent(
                  "Here is my Nearu listing link. Keep it: " +
                  (process.env.NEXT_PUBLIC_SITE_URL ?? "") +
                    "/p/" +
                    (search.slug ?? "") +
                    "/manage?t=" +
                    search.owner
                )
              }
            >
              Send it to me on WhatsApp
            </a>
          </p>
        </div>
      ) : null}
```

- [ ] **Step 4: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 5: Commit**

```
git add src/lib/claims.ts "src/app/claim/[token]/page.tsx"
git commit -m 'feat: give the owner a link back to their listing'
```

---

### Task 7: The owner answers and disputes

**Files:**
- Create: `src/app/api/owner/reply/route.ts`
- Create: `src/app/api/owner/dispute/route.ts`

**Interfaces:**
- Consumes: `verifyOwnerToken` from `src/lib/owner-token`, `MAX_OWNER_REPLY` from `src/lib/reviews`, `createAdminClient` from `src/lib/supabase/admin`.
- Produces: `POST /api/owner/reply` and `POST /api/owner/dispute`, both answering `{ ok: true }`.

- [ ] **Step 1: Write the reply route**

Create `src/app/api/owner/reply/route.ts`:

```ts
import { NextResponse } from "next/server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { verifyOwnerToken } from "../../../../lib/owner-token";
import { MAX_OWNER_REPLY } from "../../../../lib/reviews";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = typeof body?.ownerToken === "string" ? body.ownerToken.trim() : "";
    const reviewId = typeof body?.reviewId === "string" ? body.reviewId.trim() : "";
    const reply = typeof body?.reply === "string" ? body.reply.trim() : "";

    if (token === "" || reviewId === "") {
      return NextResponse.json({ error: "That link is not valid any more" }, { status: 400 });
    }
    if (reply === "") {
      return NextResponse.json({ error: "Write something first" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: review } = await admin
      .from("reviews")
      .select("id, place_id, places!inner(owner_token_hash)")
      .eq("id", reviewId)
      .maybeSingle();
    if (!review) {
      return NextResponse.json({ error: "That review could not be found" }, { status: 404 });
    }

    const owner = Array.isArray(review.places) ? review.places[0] : review.places;
    if (!owner || !verifyOwnerToken(token, owner.owner_token_hash ?? null)) {
      return NextResponse.json({ error: "That link is not valid any more" }, { status: 403 });
    }

    const { error } = await admin
      .from("reviews")
      .update({
        owner_reply: reply.slice(0, MAX_OWNER_REPLY),
        owner_replied_at: new Date().toISOString()
      })
      .eq("id", reviewId);
    if (error) {
      console.error("The reply could not be written: " + error.message);
      return NextResponse.json({ error: "We could not save that reply. Try again later." }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("The owner reply endpoint failed: " + message);
    return NextResponse.json({ error: "We could not save that reply. Try again later." }, { status: 500 });
  }
}
```

- [ ] **Step 2: Write the dispute route**

Create `src/app/api/owner/dispute/route.ts`:

```ts
import { NextResponse } from "next/server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { verifyOwnerToken } from "../../../../lib/owner-token";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = typeof body?.ownerToken === "string" ? body.ownerToken.trim() : "";
    const reviewId = typeof body?.reviewId === "string" ? body.reviewId.trim() : "";

    if (token === "" || reviewId === "") {
      return NextResponse.json({ error: "That link is not valid any more" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: review } = await admin
      .from("reviews")
      .select("id, place_id, disputed_at, places!inner(owner_token_hash)")
      .eq("id", reviewId)
      .maybeSingle();
    if (!review) {
      return NextResponse.json({ error: "That review could not be found" }, { status: 404 });
    }

    const owner = Array.isArray(review.places) ? review.places[0] : review.places;
    if (!owner || !verifyOwnerToken(token, owner.owner_token_hash ?? null)) {
      return NextResponse.json({ error: "That link is not valid any more" }, { status: 403 });
    }
    if (review.disputed_at) {
      return NextResponse.json({ ok: true });
    }

    // The review stays where it is. A dispute is a question, and the operator
    // is the one who answers it.
    const { error } = await admin
      .from("reviews")
      .update({ disputed_at: new Date().toISOString() })
      .eq("id", reviewId);
    if (error) {
      console.error("The dispute could not be written: " + error.message);
      return NextResponse.json({ error: "We could not save that. Try again later." }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("The dispute endpoint failed: " + message);
    return NextResponse.json({ error: "We could not save that. Try again later." }, { status: 500 });
  }
}
```

- [ ] **Step 3: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 4: Commit**

```
git add src/app/api/owner/reply/route.ts src/app/api/owner/dispute/route.ts
git commit -m 'feat: let the owner answer a review and say it is wrong'
```

---

### Task 8: The owner's page

**Files:**
- Create: `src/app/p/[slug]/manage/page.tsx`
- Create: `src/components/listing/OwnerReviewPanel.tsx`

**Interfaces:**
- Consumes: `verifyOwnerToken` from `src/lib/owner-token`, `createAdminClient` from `src/lib/supabase/admin`, `MAX_OWNER_REPLY` from `src/lib/reviews`.
- Produces: the page `/p/[slug]/manage?t=<token>`.

The page is `noindex` and sends no referrer, because a permanent key in a URL
otherwise leaks through history, screenshots and referrer headers.

- [ ] **Step 1: Write the owner's page**

Create `src/app/p/[slug]/manage/page.tsx`:

```tsx
import { notFound } from "next/navigation";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { verifyOwnerToken } from "../../../../lib/owner-token";
import { OwnerReviewPanel } from "../../../../components/listing/OwnerReviewPanel";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Your listing on Nearu",
  robots: { index: false, follow: false }
};

export default async function OwnerManagePage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const token = typeof search.t === "string" ? search.t.trim() : "";
  if (token === "") notFound();

  const admin = createAdminClient();
  const { data: place } = await admin
    .from("places")
    .select("id, name, slug, owner_token_hash, rating_sum, rating_count")
    .eq("slug", slug)
    .maybeSingle();
  if (!place) notFound();

  // The key decides whether this page is shown at all.
  if (!verifyOwnerToken(token, place.owner_token_hash)) {
    return (
      <main className="claim-page">
        <h1>This link is not valid any more</h1>
        <p>
          The link has been changed or it was never a link to this listing.
          Ask us for a new one and we will send it to you.
        </p>
      </main>
    );
  }

  const { data: reviews } = await admin
    .from("reviews")
    .select("id, rating, body, author, owner_reply, disputed_at, created_at, status")
    .eq("place_id", place.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <main className="owner-page">
      <h1>Your listing: {place.name}</h1>
      <p>
        {place.rating_count} review{place.rating_count === 1 ? "" : "s"} on this listing.
        " Keep the link you were given: it is the way back here.
      </p>
      <OwnerReviewPanel
        ownerToken={token}
        reviews={(reviews ?? []).map((review) => ({
          id: review.id,
          rating: review.rating,
          body: review.body,
          author: review.author,
          ownerReply: review.owner_reply,
          disputed: Boolean(review.disputed_at),
          hidden: review.status !== "live",
          createdAt: review.created_at
        }))}
      />
    </main>
  );
}
```

- [ ] **Step 2: Write the panel that answers**

Create `src/components/listing/OwnerReviewPanel.tsx`:

```tsx
"use client";

import { useState } from "react";

export interface OwnerReview {
  id: string;
  rating: number;
  body: string | null;
  author: string | null;
  ownerReply: string | null;
  disputed: boolean;
  hidden: boolean;
  createdAt: string;
}

interface Props {
  ownerToken: string;
  reviews: OwnerReview[];
}

export function OwnerReviewPanel({ ownerToken, reviews }: Props) {
  const [rows, setRows] = useState(reviews);
  const [note, setNote] = useState("");

  async function call(url: string, body: Record<string, unknown>): Promise<string> {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ownerToken, ...body })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return data.error ?? "That did not work";
    return "done";
  }

  async function reply(id: string, text: string) {
    const result = await call("/api/owner/reply", { reviewId: id, reply: text });
    setNote(result === "done" ? "Your reply is up" : result);
    if (result === "done") {
      setRows((current) =>
        current.map((row) => (row.id === id ? { ...row, ownerReply: text } : row))
      );
    }
  }

  async function dispute(id: string) {
    const result = await call("/api/owner/dispute", { reviewId: id });
    setNote(result === "done" ? "We are looking at it" : result);
    if (result === "done") {
      setRows((current) =>
        current.map((row) => (row.id === id ? { ...row, disputed: true } : row))
      );
    }
  }

  if (rows.length === 0) {
    return <p className="hint">Nobody has reviewed this listing yet.</p>;
  }

  return (
    <section className="owner-reviews">
      {rows.map((review) => (
        <article key={review.id} className="owner-review">
          <p className="owner-review-head">
            {"★".repeat(review.rating)}
            <span> · {review.author ?? "A visitor"}</span>
            {review.hidden ? <span className="owner-review-flag">Hidden</span> : null}
            {review.disputed ? <span className="owner-review-flag">Disputed</span> : null}
          </p>
          {review.body ? <p>{review.body}</p> : null}
          {review.ownerReply ? (
            <p className="owner-review-reply">
              <strong>Your reply:</strong> {review.ownerReply}
            </p>
          ) : null}
          <div className="owner-review-actions">
            <label>
              <span className="sr-only">Your reply</span>
              <input
                type="text"
                defaultValue={review.ownerReply ?? ""}
                placeholder="Answer this review"
                maxLength={500}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    void reply(review.id, (event.target as HTMLInputElement).value);
                  }
                }}
              />
            </label>
            <button type="button" onClick={() => void reply(review.id, review.ownerReply ?? "")}>
              Reply
            </button>
            {review.disputed ? null : (
              <button type="button" className="subtle" onClick={() => void dispute(review.id)}>
                This is wrong
              </button>
            )}
          </div>
        </article>
      ))}
      <p role="status">{note}</p>
    </section>
  );
}
```

- [ ] **Step 3: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 4: Commit**

```
git add "src/app/p/[slug]/manage/page.tsx" src/components/listing/OwnerReviewPanel.tsx
git commit -m 'feat: the page where the owner answers their reviews'
```

---

### Task 9: The rating and the reviews on the listing

**Files:**
- Create: `src/components/listing/ReviewPanel.tsx`
- Modify: `src/app/p/[slug]/page.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: `ratingAverage` from `src/lib/reviews`, `createPublicClient` from `src/lib/supabase/public`.
- Produces: `ReviewPanel` with `placeId`, `reviews` and `rating` props.

- [ ] **Step 1b: Carry the rating on the place**

The listing page reads the place through `PLACE_COLUMNS`, so the rating has
to be on the place before the page can show it. In `src/lib/supabase/places.ts`,
add to `NearbyPlace`:

```ts
  rating_sum: number;
  rating_count: number;
```

and add to `PLACE_COLUMNS`:

```ts
  "rating_sum",
  "rating_count",
```

- [ ] **Step 2: Read the reviews on the page**

In `src/app/p/[slug]/page.tsx`, read the reviews with the public client and
show the rating:

```tsx
  const [media, events, reviews] = await Promise.all([
    listMediaForPlaces(client, [place.id]),
    listEventsForPlace(client, place.id),
    client
      .from("reviews")
      .select("id, rating, body, author, owner_reply, disputed_at, created_at")
      .eq("place_id", place.id)
      .eq("status", "live")
      .order("created_at", { ascending: false })
      .limit(50)
  ]);
```

and add the panel after the hours row:

```tsx
        <ReviewPanel
          placeId={place.id}
          rating={{
            average: ratingAverage(place.rating_sum, place.rating_count),
            count: place.rating_count
          }}
          reviews={(reviews.data ?? []).map((review) => ({
            id: review.id,
            rating: review.rating,
            body: review.body,
            author: review.author,
            ownerReply: review.owner_reply,
            disputed: Boolean(review.disputed_at),
            createdAt: review.created_at
          }))}
        />
```

- [ ] **Step 2: Write the panel**

Create `src/components/listing/ReviewPanel.tsx`:

```tsx
"use client";

import { useState } from "react";

export interface ListedReview {
  id: string;
  rating: number;
  body: string | null;
  author: string | null;
  ownerReply: string | null;
  disputed: boolean;
  createdAt: string;
}

interface Props {
  placeId: string;
  rating: { average: number | null; count: number };
  reviews: ListedReview[];
}

export function ReviewPanel({ placeId, rating, reviews: initial }: Props) {
  const [reviews, setReviews] = useState(initial);
  const [ratingNow, setRatingNow] = useState(rating.average);
  const [count, setCount] = useState(rating.count);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (stars === 0) {
      setNote("Tap the stars to give a rating");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ placeId, rating: stars, body: text, author: name })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setNote(data.error ?? "We could not save that review");
        return;
      }
      setRatingNow(data.rating?.average ?? null);
      setCount(data.rating?.count ?? count);
      setNote("Thank you");
      setText("");
      setStars(0);
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="reviews">
      <h2>Ratings and reviews</h2>
      <p className="reviews-score">
        {ratingNow === null ? (
          "No reviews yet"
        ) : (
          <>
            <strong>{ratingNow.toFixed(1)}</strong> {"★"} · {count} review{count === 1 ? "" : "s"}
          </>
        )}
      </p>

      <div className="review-form">
        <div className="review-stars" role="group" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              className={value <= stars ? "is-on" : ""}
              onClick={() => setStars(value)}
              aria-label={value + " star" + (value === 1 ? "" : "s")}
            >
              ★
            </button>
          ))}
        </div>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={600}
          placeholder="Tell others what it is like"
          rows={3}
        />
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          placeholder="Your name (optional)"
        />
        <button type="button" className="primary" disabled={busy} onClick={() => void send()}>
          Post your review
        </button>
        <p className="hint">No account needed. One review per device.</p>
        <p role="status">{note}</p>
      </div>

      {reviews.length === 0 ? null : (
        <ul className="review-list">
          {reviews.map((review) => (
            <li key={review.id}>
              <p className="review-head">
                {"★".repeat(review.rating)}
                <span> · {review.author ?? "A visitor"}</span>
              </p>
              {review.body ? <p>{review.body}</p> : null}
              {review.ownerReply ? (
                <p className="review-reply">
                  <strong>Response from the owner:</strong> {review.ownerReply}
                </p>
              ) : null}
              {review.disputed ? (
                <p className="review-disputed">
                  The owner says this is wrong. It is being looked at.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
```

- [ ] **Step 3: Style it**

In `src/app/globals.css`, add:

```css
.reviews { margin-top: 26px; }
.reviews-score { color: var(--muted); margin: 0 0 14px; }
.reviews-score strong { color: var(--ink); font-size: 20px; }
.review-form { display: grid; gap: 10px; }
.review-stars { display: flex; gap: 4px; }
.review-stars button {
  background: none;
  border: 0;
  color: var(--line-strong);
  font-size: 26px;
  padding: 0 2px;
  cursor: pointer;
}
.review-stars button.is-on { color: #F0A500; }
.review-list { list-style: none; margin: 18px 0 0; padding: 0; display: grid; gap: 14px; }
.review-list li { border-top: 1px solid var(--line); padding-top: 12px; }
.review-head { font-weight: 560; margin: 0 0 4px; }
.review-reply { background: var(--sunk); border-radius: var(--radius-sm); padding: 10px 12px; margin: 8px 0 0; }
.review-disputed { color: var(--muted); font-size: 13px; margin: 6px 0 0; }
```

- [ ] **Step 4: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 5: Commit**

```
git add src/components/listing/ReviewPanel.tsx "src/app/p/[slug]/page.tsx" src/app/globals.css
git commit -m 'feat: show the rating and the reviews on a listing'
```

---

### Task 9 again, one more step: remember the review in a cookie

**Files:**
- Modify: `src/components/listing/ReviewPanel.tsx`

**Interfaces:**
- Produces: the cookie `nearu_reviews`, a list of `placeId:rating` pairs.

The cookie is a convenience. It tells the visitor that they have already
reviewed this place, so the stars come back filled in and the button says
change. It is not the identity: the server derives that from the connection,
so a cookie cannot be used to fake a rating.

- [ ] **Step 1: Read the cookie when the panel opens**

In `src/components/listing/ReviewPanel.tsx`, add:

```ts
const REVIEW_COOKIE = "nearu_reviews";

/** The reviews this device has left, as placeId:rating pairs. */
function readOwnReviews(): Record<string, number> {
  if (typeof document === "undefined") return {};
  const match = document.cookie.match(new RegExp("(?:^|; )" + REVIEW_COOKIE + "=([^;]*)"));
  if (!match) return {};
  const out: Record<string, number> = {};
  for (const pair of decodeURIComponent(match[1]).split(",")) {
    const [id, value] = pair.split(":");
    const rating = Number(value);
    if (id && Number.isInteger(rating) && rating >= 1 && rating <= 5) out[id] = rating;
  }
  return out;
}

/** Remember the reviews this device has left, so they can be changed later. */
function rememberOwnReview(placeId: string, rating: number): void {
  const own = readOwnReviews();
  own[placeId] = rating;
  const pairs = Object.entries(own).slice(0, 50);
  document.cookie =
    REVIEW_COOKIE +
    "=" +
    encodeURIComponent(pairs.map(([id, value]) => id + ":" + value).join(",")) +
    "; path=/; max-age=31536000; samesite=lax";
}
```

Use them in the panel: read the cookie when the stars are first set, and
remember the review after it is sent.

```ts
  const [stars, setStars] = useState(0);
  const [mine, setMine] = useState(false);

  useEffect(() => {
    const own = readOwnReviews();
    const existing = own[placeId];
    if (existing) {
      setStars(existing);
      setMine(true);
    }
  }, [placeId]);
```

and in `send`, after the answer comes back:

```ts
      rememberOwnReview(placeId, stars);
      setMine(true);
```

and change the button and the hint to say so:

```tsx
        <button type="button" className="primary" disabled={busy} onClick={() => void send()}>
          {mine ? "Change your review" : "Post your review"}
        </button>
        <p className="hint">
          {mine
            ? "You have already reviewed this place. You can change it."
            : "No account needed. One review per device."}
        </p>
```

- [ ] **Step 2: Build and commit**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

```
git add src/components/listing/ReviewPanel.tsx
git commit -m 'feat: remember the review this device left'
```

---

### Task 10: The rating in the list on the map

**Files:**
- Modify: `src/components/map/PlaceList.tsx`

**Interfaces:**
- Consumes: `ratingAverage` from `src/lib/reviews`, and the rating columns that
  Task 9 added to `NearbyPlace` and `PLACE_COLUMNS`.

The columns come from the migration in Task 1, which recreated
`public.nearby_places` with the two rating columns.

- [ ] **Step 1: Show it in the list**

In `src/components/map/PlaceList.tsx`, import `ratingAverage` and show the
rating under the name:

```tsx
import { ratingAverage } from "../../lib/reviews";
```

```tsx
              <span className="place-meta">
                {categoryLabel(place.category)} · {formatPrice(place.price_min, place.price_max, place.price_unit)}
                {ratingAverage(place.rating_sum, place.rating_count) !== null
                  ? " · " + ratingAverage(place.rating_sum, place.rating_count)?.toFixed(1) + " ★"
                  : ""}
              </span>
```

- [ ] **Step 3: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 4: Commit**

```
git add src/components/map/PlaceList.tsx
git commit -m 'feat: show the rating in the list on the map'
```

---

### Task 11: The operator sees the disputed reviews

**Files:**
- Modify: `src/app/admin/(protected)/actions.ts`
- Modify: `src/app/admin/(protected)/reports/page.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: `resolveReview(reviewId: string, decision: "hide" | "restore"): Promise<ActionResult>` in the admin actions.

- [ ] **Step 1: Add the action**

In `src/app/admin/(protected)/actions.ts`, add:

```ts
/**
 * The operator's answer to a disputed review.
 *
 * Hiding a review takes it out of the rating, and the trigger does that
 * without anybody having to touch the number by hand.
 */
export async function resolveReview(reviewId: string, decision: "hide" | "restore"): Promise<ActionResult> {
  await requireAdmin();
  const admin = createAdminClient();
  if (!UUID_PATTERN.test(reviewId)) return { ok: false, error: "That review could not be found" };
  const status = decision === "hide" ? "hidden" : "live";
  const { error } = await admin.from("reviews").update({ status }).eq("id", reviewId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
  return { ok: true };
}
```

- [ ] **Step 2: Show the queue**

In `src/app/admin/(protected)/reports/page.tsx`, read the disputed reviews
and show them under the reported listings:

```tsx
  const { data: disputes } = await admin
    .from("reviews")
    .select("id, rating, body, author, created_at, places(id, name, slug)")
    .not("disputed_at", "is", null)
    .order("disputed_at", { ascending: false })
    .limit(50);
```

and add the section after the reported listings table:

```tsx
      <h2>Disputed reviews</h2>
      {(disputes ?? []).length === 0 ? (
        <p>Nobody has disputed a review.</p>
      ) : (
        <table>
          <tbody>
            {(disputes ?? []).map((review) => (
              <tr key={review.id}>
                <td>
                  {"★".repeat(review.rating)} · {review.author ?? "A visitor"}
                </td>
                <td>{(review as any).places?.name ?? "a listing"}</td>
                <td>{review.body ?? ""}</td>
                <td>
                  <div className="report-actions">
                    <form action={resolveReview.bind(null, review.id, "restore")}>
                      <button type="submit">Leave it up</button>
                    </form>
                    <form action={resolveReview.bind(null, review.id, "hide")}>
                      <button type="submit">Hide it</button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
```

and import `resolveReview` with the other actions:

```ts
import { resolveReport, resolveReview } from "./actions";
```

- [ ] **Step 3: Style it**

In `src/app/globals.css`, add:

```css
.admin-reports h2 {
  font-size: 15px;
  margin: 28px 0 10px;
}
```

- [ ] **Step 4: Let the operator give an owner a new link**

An owner who loses their link needs another one, and the old link has to stop
working at once.

In `src/app/admin/(protected)/actions.ts`, import the owner token helpers and
add the action:

```ts
import { generateOwnerToken, hashOwnerToken } from "../../../lib/owner-token";
```

```ts
export async function resetOwnerLink(placeId: string): Promise<ClaimResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const ownerToken = generateOwnerToken();
  const { error } = await admin
    .from("places")
    .update({ owner_token_hash: hashOwnerToken(ownerToken) })
    .eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  const site = readSiteEnv({ NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL });
  if (!site.ok) {
    return { ok: false, error: "NEXT_PUBLIC_SITE_URL is not set, so the link cannot be built." };
  }
  const { data: place } = await admin.from("places").select("slug").eq("id", placeId).single();
  const link = site.env.NEXT_PUBLIC_SITE_URL + "/p/" + place.slug + "/manage?t=" + ownerToken;
  return {
    ok: true,
    link,
    whatsapp: whatsappLink(
      process.env.NEXT_PUBLIC_NEARU_WHATSAPP ?? "",
      "Here is your Nearu listing link: " + link
    )
  };
}
```

and put a button for it in the publish tool, next to the claim link button.

- [ ] **Step 5: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 6: Commit**

```
git add "src/app/admin/(protected)/actions.ts" "src/app/admin/(protected)/reports/page.tsx" src/app/globals.css
git commit -m 'feat: put the disputed reviews in front of the operator'
```

---

### Task 12: The shared link looks like something

**Files:**
- Modify: `src/app/p/[slug]/page.tsx`
- Modify: `src/components/listing/ActionBar.tsx`

**Interfaces:**
- Consumes: `ratingAverage` from `src/lib/reviews`, `mediaUrl` from `src/lib/whatsapp`, `listMediaForPlaces` from `src/lib/supabase/media`.
- Produces: `generateMetadata` for the listing page, and a copy link button in the action bar.

The share button already sends the listing on WhatsApp. What it lacks is a
preview, because the listing page has no metadata of its own.

- [ ] **Step 1: Give the listing page a preview**

In `src/app/p/[slug]/page.tsx`, add the import and the metadata:

```tsx
import type { Metadata } from "next";
import { ratingAverage } from "../../../lib/reviews";
import { mediaUrl } from "../../../lib/whatsapp";
```

```tsx
export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const client = createPublicClient();
  const place = await getPlaceBySlug(client, slug);
  if (!place || place.status !== "live") return { title: "Nearu" };

  const media = await listMediaForPlaces(client, [place.id]);
  const photo = media.find((row) => row.kind === "photo" && row.card_path);
  const rating = ratingAverage(place.rating_sum, place.rating_count);

  const description = [
    place.area ?? null,
    rating === null ? null : rating.toFixed(1) + " stars",
    place.price_min ? "from K" + place.price_min : null
  ]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  const image = photo ? mediaUrl("place-media", photo.card_path) : null;

  return {
    title: place.name + " · " + categoryLabel(place.category) + " · Nearu",
    description,
    openGraph: {
      title: place.name,
      description,
      images: image ? [image] : undefined
    }
  };
}
```

- [ ] **Step 2: Add a way to copy the link**

In `src/components/listing/ActionBar.tsx`, the share button sends the link
on WhatsApp. Add a button that copies it, for somebody posting somewhere
else:

```tsx
import { useState } from "react";
```

```tsx
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
```

and next to the share link:

```tsx
      <a className="action" href={shareLink(url, name + " on Nearu")}>Share</a>
      <button type="button" className="action subtle" onClick={() => void copyLink()}>
        {copied ? "Copied" : "Copy link"}
      </button>
```

- [ ] **Step 3: Build and check the types**

Run: `cmd.exe /c "cd /d <repo> && npm run build"`

Expected: the build succeeds.

- [ ] **Step 4: Commit**

```
git add "src/app/p/[slug]/page.tsx" src/components/listing/ActionBar.tsx
git commit -m 'feat: give a shared link a preview'
```

---

### Task 13: See it on the live site

**Files:**
- None. This task checks the work.

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Run everything**

Run: `cmd.exe /c "cd /d <repo> && npm test && npm run build"`

Expected: every test passes and the build succeeds.

- [ ] **Step 2: Push and wait**

Run: `git push origin main`, then watch the build in Workers and Pages,
nearu, Deployments, Builds.

- [ ] **Step 3: A visitor rates a place**

Open a live listing, tap five stars, write a line, and post it. The rating
appears on the listing at once and the count goes up by one.

- [ ] **Step 4: The same connection rates it again**

Post a second rating on the same place. The count does not go up, and the
rating changes. The button now says "Change your review".

- [ ] **Step 5: The owner answers**

Claim a listing so the owner link is issued, open the owner link, and reply
to the review. The reply appears under the review on the listing.

- [ ] **Step 6: The owner disputes**

Press "This is wrong" on the review. It appears in the operator's queue at
`/admin/reports` under "Disputed reviews", and the review carries a note
that says it is being looked at.

- [ ] **Step 7: The operator hides it**

Press "Hide it" in the queue. The review disappears from the listing and
the rating on the place moves down by one.

- [ ] **Step 8: The shared link**

Send a listing to yourself on WhatsApp. The preview shows the photograph,
the name and the rating.

