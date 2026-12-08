# Nearu

Map-first discovery for Lusaka. Find places worth going to — lodges, hotels, guest houses, motels, locales, restaurants, bars, night clubs, play parks, events — pinned to the actual spot, with real photos and real prices.

Owners get on the map by forwarding a location pin and photos on WhatsApp. No app, no form, no account.

## Status

v1 is built and in seeding. The whole product loop is in place: the map, the filters, the listing page, the owner claim flow, the publish tool and the reporting queue.

- Design spec: [docs/superpowers/specs/2026-12-03-nearu-v1-design.md](docs/superpowers/specs/2026-12-03-nearu-v1-design.md)
- Implementation plan: [docs/superpowers/plans/2026-12-03-nearu-v1-implementation.md](docs/superpowers/plans/2026-12-03-nearu-v1-implementation.md)
- Operations: [docs/ops/seeding-playbook.md](docs/ops/seeding-playbook.md) and [docs/ops/launch-checklist.md](docs/ops/launch-checklist.md)

## What exists

| Piece | Where |
|---|---|
| Map-first home with category, price, facility and open now filters | `src/app/page.tsx`, `src/components/map` |
| Listing page with photos, the clip, price, hours and the actions | `src/app/p/[slug]/page.tsx` |
| Owner claim flow, single use link, owner edits hours, price, landmark and details | `src/app/claim/[token]/page.tsx`, `src/lib/claims.ts` |
| Admin publish tool: intake paste, pin, price, hours, facilities, photos, publish | `src/app/admin` |
| Report action on every listing | `src/components/listing/ReportButton.tsx`, `src/app/api/report/route.ts` |
| Click redirector and first party event tracking | `src/app/go`, `src/app/api/event` |
| Installable PWA and opt in offline map | `public/sw.js`, `src/components/OfflineMapButton.tsx` |

## v1 in one line

Map + 10 categories + owner photos + prices + WhatsApp/directions + claim-and-edit + owner badge. No bookings, no payments, no reviews, no 360, Lusaka only.

## Stack

Next.js 15 PWA on Cloudflare Workers (OpenNext), Supabase (Postgres + PostGIS + Storage), MapLibre GL on a self-hosted Protomaps PMTiles extract of Greater Lusaka, PostGIS radius search for "nearby", and a hand written service worker. There are no third party map tiles and no third party analytics.

## Local work

```
cmd.exe /c "npm test"
cmd.exe /c "npm run build"
```

Do not run a full `npm install` on this machine. It overruns the command timeout and leaves `node_modules` broken. See constraint 23 in the implementation plan.
