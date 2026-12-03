# Nearu

Map-first discovery for Lusaka. Find places worth going to — lodges, hotels, guest houses, motels, locales, restaurants, bars, night clubs, play parks, events — pinned to the actual spot, with real photos and real prices.

Owners get on the map by forwarding a location pin and photos on WhatsApp. No app, no form, no account.

## Status

v1 is in design. Nothing is built yet.

- Design spec: [docs/superpowers/specs/2026-12-03-nearu-v1-design.md](docs/superpowers/specs/2026-12-03-nearu-v1-design.md)

## v1 in one line

Map + 10 categories + owner photos + prices + WhatsApp/directions + claim-and-edit + owner badge. No bookings, no payments, no reviews, no 360, Lusaka only.

## Stack (planned)

Next.js PWA on Cloudflare Workers (OpenNext), Supabase (Postgres + PostGIS + Storage), MapLibre GL with OSM/MapTiler tiles, PostGIS radius search for "nearby".
