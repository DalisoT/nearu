# Nearu — v1 Design Spec

**Working name:** Nearu
**Date:** 2026-12-03
**Status:** Draft for review
**Author:** Richard Tembo, with MCode
**Scope of this document:** v1 of the Nearu product — what it is, what it deliberately is not, and how it is built.

---

## 1. Summary

Nearu is a map-first discovery app for Lusaka. It lets anyone find places worth going to — lodges, hotels, guest houses, motels, locales, restaurants, bars, night clubs, play parks and events — and lets the people who own those places pin themselves on the map, upload real photos, and publish real prices.

**One-liner:** *Everything worth going to in Lusaka, pinned to the actual spot, with real photos and real prices.*

v1 is free for everyone. No bookings, no payments, no reviews, no 360 or 3D. It is a discovery layer and a lead-routing layer. Monetization is deliberately deferred until there is traffic to sell against.

---

## 2. The opportunity

### 2.1 What already exists

The lodging side of this idea is not empty:

- **Tandala** ([Google Play](https://play.google.com/store/apps/details?id=co.zm.tandala)) — "Zambia's premier accommodation booking platform." Hotels, lodges, guest houses, direct booking.
- **Tuleya** ([App Store](https://apps.apple.com/us/app/tuleya/id6813364390)) — "Discover and book Zambia." Lodges, private stays, activities; directory mode *and* checkout, vendor earnings, coupons, payouts, in-app video calls. A funded, feature-complete product.
- **Lusaka365** ([lusaka365.co](https://www.lusaka365.co/)) — a curated editorial city guide for Lusaka: events, neighbourhoods, restaurants, bars. Editorial, not owner-uploaded.
- **AfriDelivery** (100k+ Android installs), **Tigmoo Eats** (50k+) and **Yango** — food *delivery* ([overview](https://nomada.tools/directory/food-delivery/zambia)). Orders, not discovery.

### 2.2 The gap

Tandala and Tuleya are both **traveller-first and booking-first**. Neither serves the local question — *what is around me right now* — and neither covers bars, night clubs, play parks or day-to-day local venues. Lodging apps answer "where do tourists sleep"; none of them answer "where do I take my kid on Saturday" or "which club has a pool table".

On the map side, Google Maps has usable tiles and geocoding in Zambia ([coverage](https://developers.google.com/maps/coverage)) but **POI/Places coverage is thin outside Lusaka**. The OpenStreetMap Zambia extract carries only ~2,127 point places and ~3,460 area places ([OSM extract data](https://geo2day.com/africa/zambia.html)). Meanwhile, for many of these venues the pin on Google Maps is wrong, missing, or a generic "lodge" blob on the main road.

### 2.3 The wedge

**Owner-uploaded ground truth.** The owner of a lodge on a private road, or a shebeen with no street sign, drops a pin on their actual gate and uploads photos taken inside. That single act produces information no map aggregator has and no competitor is optimising for.

Nearu's asset is not the map. It is the **pins, the photos, the prices and the opening hours**, contributed by the people who own the places.

### 2.4 Why local beats tourist

Frequency beats value. A restaurant or club listing is opened 10+ times a month by the same person; a lodge is opened twice a year by someone visiting. Daily-use verticals are what earn the home-screen slot. They are also the verticals Tandala and Tuleya have no reason to build.

---

## 3. Goals and non-goals

### 3.1 Goals for v1

1. A user in Lusaka can open Nearu and **find a suitable venue near them within 30 seconds**, see real photos and a price, and WhatsApp the owner.
2. Owners can get on the map **without installing anything**, and keep their own listing up to date afterwards.
3. Every listing is **ground-truthed**: an exact pin, at least one real photo, a price band, and opening hours.
4. The whole thing runs at **near-zero cost** and can be maintained by one person in their spare hours.

### 3.2 Non-goals for v1 (explicit out-of-scope list)

These are written down so the scope does not drift. Anything here belongs in the v1.5 backlog, not v1.

| Out of scope | Why |
|---|---|
| Bookings / reservations | Requires availability calendars, deposits, refunds, disputes. Tandala and Tuleya are strong here; do not fight them in v1. |
| Any payment processing | Needs MTN MoMo / Airtel approvals, settlement, reconciliation. Deferring until traction. |
| Reviews / ratings | Without identity it is a fake-ratings magnet. Needs phone-auth. v1.5. |
| 360 photos / 3D photos | Owners do not own 360 cameras; metered-data users will not pay the bandwidth. YAGNI. |
| Native app | PWA ships weeks earlier and covers the Android-first market. Wrap later if needed. |
| Owner accounts / dashboards | The claim-and-edit token flow covers v1. Real accounts are v1.5. |
| In-app chat | WhatsApp already does this, for free, with both parties real numbers. |
| Cities outside Greater Lusaka | Seed one metro area properly (Lusaka city, Kabulonga, Kafue, Chongwe). Expansion is a copy of the pipeline, not a redesign. |
| Subscriptions / ads / sponsored slots | Monetization is post-traction. |
| Availability calendars | Only needed for bookable verticals. |
| iOS-specific tuning | The PWA will work on iOS; it will not be tuned for it. |

---

## 4. Users and primary use cases

### 4.1 Primary user — the local

Lives in Lusaka. Has a phone, a data bundle, and an hour to kill. Opens Nearu on the way somewhere, or when a friend says "let's go out".

Jobs to be done:

- "What's good near me tonight that's under K100?"
- "Where can my kids play on Saturday?"
- "Where did I see that place with the rooftop bar?"
- "Where's a lodge I can send my parents to for a weekend, and does it cost K300 or K3,000?"

### 4.2 Secondary user — the visitor

Someone whose relative is in Lusaka, or a Zambian planning a trip elsewhere in Zambia. Uses Nearu for lodges and guest houses rather than a booking site, because they want to see photos and a price band, then deal with the owner directly on WhatsApp.

### 4.3 The supplier — the owner

Owns a venue. Will not install an app. Will not fill in a form. Will respond to a WhatsApp message, especially if the message asks a simple question and shows them something good.

Job to be done: "Let people find me, and let me keep my own details correct."

---

## 5. v1 scope

### 5.1 Categories — all ten, live from day one

| Category | Notes |
|---|---|
| Lodge | Lodges, safari lodges, farm stays |
| Hotel | |
| Guest house | |
| Motel | |
| Locale | Local bar / shebeen / informal drinking spot |
| Restaurant | Including takeaways and cafes |
| Bar | |
| Night club | |
| Play park | Including indoor play centres |
| Event | Time-bound, attached to a place |

Plus a generic **Other** bucket so no owner is ever told "your category doesn't exist".

**All ten are supported by the schema and shown in the filter bar from launch.** What is staggered is *seeding depth* — see section 11.2. A category with three listings is honest and useful. A category with zero listings is not hidden: it shows "No listings here yet — are you the owner? Claim this spot." A zero-result category is the cheapest possible source of the next suppliers, so it stays visible from day one rather than waiting for stock.

### 5.2 The user loop

1. Open Nearu (home screen, no install required; installable PWA for repeat use).
2. The browser asks for location permission. Default to Lusaka CBD if denied.
3. The map populates with nearby places, distance-sorted, category colour-coded.
4. Filter: category (multi-select), price band, open now, distance radius, attributes.
5. Tap a card to open the listing page.
6. Listing page: photo carousel, one short video, price band + optional exact range, hours, category attributes, landmark directions, category-specific details.
7. Act: **WhatsApp owner**, **Call**, **Directions**, **Share**, **Claim this place**, **Report**.
8. Favourites (stored on device) and a "What's on" panel for events.

### 5.3 The supplier loop

1. Owner messages Nearu's WhatsApp number, or forwards their Google Maps location pin.
2. Richard creates the listing in the admin publish tool (under 90 seconds).
3. Owner receives a WhatsApp message confirming the pin: "Is the marker on your gate? Reply yes."
4. Owner confirms. Listing goes live.
5. Owner taps **Claim this place** on their listing, or replies to the intake message with "CLAIM". Richard sends a one-time edit link.
6. Owner edits hours, price, details and photos themselves. No password, no app, no account.

### 5.4 Two features added beyond the original brief

**Claim and edit.** Every listing shows "Claim this place". The flow: tap, WhatsApp opens pre-filled with the listing reference, Richard replies from WhatsApp Business with a signed single-use token, owner edits at /claim/<token>, no account and no password. This is what prevents the directory going stale within three months, which is how every local directory dies.

**"Listed by owner" badge.** Claimed listings carry a green check. Trust flywheel: users check the badge, owners want the badge, owners claim, listings stay fresh.

---

## 6. Data model

Deliberately flat. Ten categories share one table with a typed attribute set plus freeform details. Adding a twelfth category is a config change, not a migration.

    places
      id                uuid pk
      slug              text unique          -- stable public identifier
      category          enum                -- the 10 categories + other
      name              text
      tagline           text                -- one line, owner's own words
      description       text
      lat               double precision    -- exact pin (the gate, the door)
      lng               double precision
      accuracy_m        int                 -- how precise the pin is
      area              text                -- landmark area, e.g. Kabulonga
      landmark          text                -- "after the Manda Road turnoff"
      address_text      text                -- optional formal address if one exists
      phone             text
      whatsapp          text                -- E.164
      price_band        enum                -- unknown | free | k1_50 | k51_150 | k151_300 | k301_500 | k500_plus
      price_min         int                 -- optional exact, e.g. 150
      price_max         int                 -- optional exact, e.g. 400
      price_note        text                -- "per night", "cover charge", "entry"
      price_unit        enum                -- per_night | per_person | per_meal | per_entry | session
      hours             jsonb               -- { mon: ["11:00","22:00"], ... }
      attributes        jsonb               -- { parking: true, wifi: false, ... }
      details           jsonb               -- category-specific: {"rooms": 12, "dj": "Fridays"}
      owner_claimed     boolean             -- the badge
      claim_token_hash  text                -- single-use edit token
      claimed_at        timestamptz
      status            enum                -- draft | live | hidden | reported
      published_at      timestamptz
      created_at        timestamptz
      updated_at        timestamptz

    events
      id                uuid pk
      place_id          uuid fk -> places
      title             text
      description       text
      starts_at         timestamptz
      ends_at           timestamptz
      price_note        text
      ticket_url        text
      ticket_price      int
      status            enum                -- draft | live | past

    media
      id                uuid pk
      place_id          uuid fk -> places
      kind              enum                -- photo | video
      thumb_path        text                -- 400px wide
      card_path         text                -- 800px wide
      full_path         text                -- 1600px wide
      poster_path       text                -- video poster frame
      width, height     int
      duration_ms       int
      sort_order        int
      uploaded_at       timestamptz

    claims
      id, place_id, method, evidence, created_at

    reports
      id, place_id, reason, details, reporter_token, created_at, resolved_at

**Indexes:** GiST on places (geography(Point, 4326)) for radius search; btree on status, category, price_band; GIN on attributes; pg_trgm on name for fuzzy text search.

**Money never appears in the schema.** There is no transaction, no order, no invoice. Price fields are display-only numbers.

---

## 7. The WhatsApp intake pipeline

This is the engine of the product, so it gets first-class design attention.

### 7.1 How a listing gets its coordinates

When a WhatsApp user shares their location, the message carries **real latitude and longitude**. The owner can forward their Google Maps pin (or any map app's location card) and the coordinates arrive with it. The "exact spot" requirement therefore solves itself, with no app download and no map skill from the owner.

Pipeline:

1. Owner forwards a location card plus photos to Nearu's WhatsApp number.
2. Coordinates extracted from the message.
3. Richard drops the pin in the admin tool, which renders satellite and street imagery for verification.
4. Pin adjusted to the gate or entrance if the shared point is approximate.
5. Richard sends one confirmation message: "Is the marker on your gate? Reply yes."
6. On yes, publish. On correction, adjust and re-ask.

### 7.2 The publish tool (/admin)

Mobile-first, because this happens from a phone. One screen per listing:

- Paste the WhatsApp message, and the form prefills (name, phone, WhatsApp number, anything parseable).
- Category picker (10 plus other).
- Pin: map picker, numeric lat/lng, accuracy note.
- Photos: multi-select from camera roll or the WhatsApp forward.
- Video: one optional clip, 30 MB maximum.
- Price band, optional exact range, unit.
- Hours: quick presets such as "Open 24h", "Mon-Fri 08:00-17:00", "Fri-Sat 18:00-03:00".
- Attributes: toggle chips.
- Landmark line.
- Publish / Save draft / Hide.

**Target: publish in under 90 seconds.** If it takes longer, the pipeline dies and the map stays empty. This is the single most important operational constraint in the product.

### 7.3 Fast owner-confirmation replies

To maximise "yes" replies, Nearu's outbound messages should be short, pre-filled for the owner to edit, and asking for one word where possible ("Reply YES to confirm").

Richard can use WhatsApp Business quick replies so common responses are one tap.

### 7.4 API vs manual

v1 uses **no WhatsApp Business API**. All outbound is from a WhatsApp Business app on Richard's phone. API access (Meta approval, templates, a business number, message costs) is a v1.5 item, needed when volume justifies it.

Deep links use the free wa.me form (number plus encoded text) for: WhatsApp owner, share listing, claim listing, report listing.

---

## 8. Architecture and stack

| Layer | Choice | Rationale |
|---|---|---|
| App | Next.js (App Router), TypeScript, Tailwind | Existing muscle memory from the rest of the portfolio |
| PWA | manifest.webmanifest + Serwist service worker | Installable, offline-capable, no app store |
| Hosting | Cloudflare Workers via OpenNext | Recipe already proven on fciaz.git and manovalabs-site.git; free tier, no cold-start penalty |
| Map render | MapLibre GL JS | Owns the rendering; no Google Maps ToS exposure |
| Map tiles | MapTiler free tier, Protomaps self-host as escape hatch | No Google tiles in a competing directory. Usage limits tracked; self-hosting is the plan if we exceed them |
| Database | Supabase Postgres + PostGIS | Known stack; RLS for public read, admin write |
| Auth (admin) | Supabase Auth, email + magic link | Admin only. No end-user accounts in v1 |
| Storage | Supabase Storage | Photos, video, posters |
| Analytics | First-party: click-through redirects plus a small event table | No third-party SDK; keeps data cost and privacy exposure low |

### 8.1 Deployment requirements (proven recipe, reused verbatim from fciaz.git and manovalabs-site.git)

- These files must be committed to the repo or the deploy fails:
  - wrangler.jsonc
  - open-next.config.ts
  - .npmrc containing legacy-peer-deps=true
- devDependencies must include @opennextjs/cloudflare and wrangler. Installing wrangler through npx at deploy time puts it in a different npx cache than OpenNext, and OpenNext then throws ERR_MODULE_NOT_FOUND on import of wrangler. Cloudflare runs a clean install, so committing both as devDependencies is the fix.
- scripts.deploy runs the OpenNext build with --dangerouslyUseUnsupportedNextVersion, because the OpenNext whitelist only accepts Next.js majors less than two years old.
- NEXT_PUBLIC_SITE_URL must be set **before the first build**. It is baked into metadata and OG tags at build time, not read at runtime.
- wrangler.jsonc shape:

      {
        "name": "nearu",
        "main": ".open-next/worker.js",
        "compatibility_date": "<build date>",
        "compatibility_flags": ["nodejs_compat"],
        "assets": { "directory": ".open-next/assets", "binding": "ASSETS" },
        "observability": { "enabled": true },
        "placement": { "mode": "smart" }
      }

- **Do not build OpenNext locally on this machine.** OpenNext prints a Windows incompatibility warning and the build has hung past 12 minutes in the optimized-production step on previous projects. Skip the local build, push, and let Cloudflare's Linux environment do it. That is the only reliable test bed for this setup.

### 8.2 Module boundaries

Each unit has one job and a defined interface:

| Module | Responsibility | Depends on |
|---|---|---|
| places/ | Place CRUD, publishing, claiming, media linking | Supabase |
| geo/ | Radius search, distance sort, bounding-box tile prefetch | PostGIS |
| media/ | Upload, thumbnail, poster-frame extraction, ordering | Supabase Storage |
| intake/ | Parsing a pasted WhatsApp message into a prefilled draft | Pure functions, no I/O |
| events/ | Event create/list, "what's on" query | Supabase |
| catalog/ | Category definitions, price bands, attribute vocabulary | Static config |
| admin/ | Publish tool UI | The above |
| app/ | Map-first PWA UI, filters, listing page | Read-only queries |

catalog/ is deliberately static and config-driven: adding a category or a price band must not require a schema change.

### 8.3 Data flow, one user action

    User opens map
      -> app queries places within R km ordered by distance
      -> PostGIS ST_DWithin against the geography index
      -> results joined with media (first poster) + price band + open-now flag
      -> cards render; tapping one opens /p/<slug>

### 8.4 Error handling

- **Location denied** -> default to Lusaka CBD, prompt to retry, no error wall.
- **Map tiles fail (poor signal)** -> cached tile pack still renders; show a "low data mode" banner.
- **Supabase unreachable** -> service worker serves last-known listings from cache; app degrades to read-only.
- **Upload fails mid-publish** -> the draft is saved server-side before upload starts; publishing is a separate explicit action, so a failed upload never loses the listing.
- **Invalid pin** (owner confirms "no") -> listing stays draft. Never publish an unconfirmed pin.

---

## 9. Map and geo

### 9.1 Nearby search is ours

The query selects places where ST_DWithin(geog, point, radius) is true, against a GiST index. No third-party geocoding bill, no rate limits, and the radius behaves exactly how we want.

Geocoding for address text (used only for landmark and area lines) can use a free tier early and self-hosted Photon or Komoot later.

### 9.2 Offline Lusaka

A service worker prefetches a low-zoom vector tile pack covering roughly **lat -15.75 to -15.15, lng 28.05 to 28.80** (Greater Lusaka: CBD, Kabulonga, Kafue, Chongwe). Data in Zambia is metered and patchy; a map that renders without signal is a genuine differentiator, not a nice-to-have.

High-zoom tiles fetch on demand and cache as the user pans.

### 9.3 Landmark addresses

Zambian directions are landmark-based, not street-based. Every listing carries a **landmark line** — "after the Manda Road turnoff, Kabulonga" — in addition to any formal address. Forcing street addresses onto these places produces garbage; the landmark line is the field owners can actually fill in correctly and users can actually act on.

area is a separate, structured field (Kabulonga, Kafue, Chelstone, Lusaka CBD and so on) so the map can group by neighbourhood without parsing free text.

---

## 10. Media handling

- **Photos**: stored in Supabase Storage, resized to three widths (thumb 400px, card 800px, full 1600px). Supabase image transformations or a worker-side sharp pass.
- **Video**: one optional short vertical clip, 30 MB maximum, H.264 MP4. **No server-side transcoding.** The poster frame is extracted **client-side in the admin browser** via a video element and canvas before upload, so there is no ffmpeg on Cloudflare Workers. Adaptive streaming is a v1.5 item if video volume becomes a problem.
- **360 and 3D**: deferred. If it ever returns it should be a paid premium feature for the handful of venues willing to be filmed, and 360 should be a third-party embed, not our own renderer.
- **Photo count**: aim for 5 to 15 photos per listing. Minimum 1 to publish.

---

## 11. Growth and seeding

### 11.1 The seed is the product

Until Lusaka has enough listings, the app is empty and nobody returns. Seeding is therefore the highest-value activity in v1, ahead of features. Target: **250+ published listings, all ten categories represented, every listing with a confirmed pin and at least one photo.**

### 11.2 Staggered waves

Seeding runs category by category, in the order that responds fastest on WhatsApp and gives the best density:

| Wave | Categories | Target | Why here |
|---|---|---|---|
| 1 | Restaurants, bars | ~120 | Densest in Lusaka; owners reply fastest; users will actually open the app for this |
| 2 | Night clubs, locales | ~60 | Nightlife owners promote themselves; high WhatsApp responsiveness; differentiates from every competitor |
| 3 | Play parks, events | ~45 | Small but high-intent; families and weekend plans are a real repeat-use habit |
| 4 | Lodges, guest houses, hotels, motels | ~40 | Slower to pin (often private roads), spread across Greater Lusaka; view-only, no booking |

Density target: every category **except** lodges has coverage within roughly 3 km of central Lusaka. Lodges are legitimately further out, and that is honest.

### 11.3 Reaching owners

- **Warm intro (best):** venue owners already know Richard personally and through The Richard Standard network. A personal message converts far better than a blast.
- **WhatsApp broadcast and community groups:** Lusaka hospitality and nightlife groups.
- **Walk-in:** drive through Kabulonga and the CBD with a phone and a camera. Slow, but produces the highest-quality listings and the exact pins that are the whole point.
- **"Is this you?" preview:** send an owner a preview of *their* listing image and ask them to confirm. A one-word reply to something that already looks done converts far better than a request to fill in a form.

### 11.4 Claim rate as the health metric

The number of owners who claim their own listing is the strongest single signal that the marketplace loop works. Target **50+ claimed listings** in v1.

---

## 12. Trust and moderation

| Mechanism | v1 behaviour |
|---|---|
| Owner badge | Green check on claimed listings |
| Pin confirmation | Owner confirms the pin before publish |
| Report | Any user can flag a listing (wrong pin, closed, not what it claims) |
| Reported listings | status set to reported, hidden pending review; owner not notified until reviewed |
| Fakes | A fake listing with a wrong pin fails the owner's pin-confirmation step. This is a structural defence, not a moderation rule |
| Reviews | Out of scope in v1 |

---

## 13. Performance and data-cost constraints

Zambian realities that shape the build, not afterthoughts:

- **Metered data.** Map tiles are the biggest data cost. Low-zoom prefetch, poster frames instead of autoplay video, no autoplaying video, no high-res hero images on list cards.
- **Low-end Android.** Target budget hardware: sub-1GB RAM devices are common. Keep the JS bundle lean, avoid heavy map libraries beyond MapLibre, lazy-load the admin tool and never ship it to end users.
- **Patchy signal.** The service worker caches the last-known listings and the offline tile pack. The app must open to *something* with no network.
- **Data caps on video.** 30 MB cap, one clip, poster-first loading.

---

## 14. Monetization (deferred)

v1 is free for everyone. Options to evaluate once there is traffic, in rough order of likely fit:

1. **Owner subscription plus boosted placement.** A Pro listing (verified badge, more photos, priority placement, enquiry analytics) paid monthly. Sells over the same WhatsApp thread used for intake; no payment rails needed at small scale.
2. **Sponsored placements.** Per-slot or per-week promotion. Simple, but caps out without a large audience.
3. **Commission on transactions.** Only once bookings, reservations or ticketing exist, which means MTN MoMo and Airtel integration, settlement, refunds and dispute handling. Highest ceiling, highest cost.

The v1 build must not create anything that blocks 1 or 2 later. It must not create anything that blocks 3 either, but it also must not build 3.

---

## 15. Success criteria

v1 is a success when:

1. A user in Lusaka can open Nearu and find a suitable venue near them **within 30 seconds**, see real photos and a price, and reach the owner on WhatsApp.
2. **250+ live listings**, all ten categories represented, every one with a confirmed pin and at least one photo.
3. **50+ claimed listings**, proof that owners see value in maintaining their own listing.
4. **1,000 monthly active users**, with **30-day retention of 25% or better**.
5. **Publish time under 90 seconds** per listing, sustained.
6. Zero money moving, zero payment infrastructure, zero booking logic.

## 16. Instrumentation

First-party and minimal, because data cost and privacy exposure both matter:

- A /go/<listingId> redirector records the click, then redirects to wa.me, a tel: URI, or a maps URL. This gives real per-listing engagement, how often a listing actually produces a WhatsApp conversation, with no SDK.
- Event table: search terms used, filters applied, listing opens, favourites, claims initiated, claims completed.
- The critical metric is **WhatsApp click-through per listing**. A listing with 40 views and 2 enquiries is a bad listing; the operator needs to see that.

---

## 17. Risks

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| 1 | Empty map at launch | App feels broken, no return visits | Staggered wave seeding; launch after Wave 1 and 2 are live, not before |
| 2 | Owners do not reply to WhatsApp | Supply stalls | Ask one-word questions; send an "is this you?" preview; in-person visits |
| 3 | Listings go stale | Directory dies like the others | Claim-and-edit plus owner badge; revisit waves 2 and 3 monthly |
| 4 | Scope creep | Project never ships (the ZedPrep lesson) | The section 3.2 out-of-scope table is binding; new ideas go to the v1.5 backlog |
| 5 | Data cost for users | Churn on first use | Offline tiles, poster frames, no autoplay, lazy loading |
| 6 | Richard is the bottleneck | Supply caps at roughly 15 listings a day | Keep publish under 90 seconds; batch WhatsApp; consider a helper for photo editing |
| 7 | Tuleya or Tandala expand sideways | A funded competitor enters local discovery | Our ground truth and owner relationships are hard to copy quickly; free-for-everything is hard to undercut with bookings |
| 8 | Reviews deferred | Users cannot judge quality | Photos, owner badge and hours carry trust in v1; reviews are the top v1.5 item |
| 9 | Map tile provider limits | Scale wall on tiles | Track usage from day one; self-host Protomaps tiles when the free tier is exhausted |
| 10 | Fifth concurrent project | Attention fragmentation | This spec is the whole v1. No side quests. |

---

## 18. v1.5 backlog (ordered, not promised)

1. Reviews with phone-number verification
2. Owner self-edit portal beyond the claim token, with proper accounts
3. WhatsApp Business API for automated intake and confirmations
4. Push notifications for "what's on tonight" and event reminders
5. Reservations for restaurants (table booking) and lodges
6. MTN MoMo payments
7. iOS tuning and App Store wrapper
8. Second city (Kitwe or Livingstone). The pipeline should make this a copy, not a rebuild
9. 360 as a paid premium feature for willing venues
10. Owner subscription plan

---

## 19. Open questions

Deferred deliberately; each needs a decision before the relevant build step.

- **Do we need end-user accounts in v1 at all?** Currently no. Favourites live on the device. Revisit when favourites need to sync, or when reviews arrive.
- **Verification depth for the owner badge.** Currently a WhatsApp confirmation. Is that enough, or does a spot check in person set the badge? It affects the badge's value as a trust signal.
- **Event model detail.** Whether an event gets its own map pin, a badge on the venue's pin, or both. Current default: badge on the venue pin plus a "what's on" list.
- **Price bands.** Fixed bands versus owner-entered ranges with band fallback. Current default: both, band used for filtering.
- **Public versus invite launch.** Current default: public at wave 3, after the map is credible.

---

## 20. Related work

- **ZedPrep** — Next.js, Supabase and PWA patterns, RLS conventions, AI marking pipeline. Different product, shared operational patterns.
- **FCIAZ / MANOVA LABS** — the proven Cloudflare Workers + OpenNext deployment recipe this project reuses.
- **The Richard Standard** — personal brand and owner network; the warm-intro channel for seeding (section 11.3).
