# Nearu v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ]) syntax for tracking.

**Goal:** Ship Nearu v1 — a map-first PWA that lets Lusaka locals find nearby lodges, hotels, guest houses, motels, locales, restaurants, bars, night clubs, play parks and events, pinned to the exact spot, with real owner photos, real prices, and a one-tap WhatsApp to the owner — plus a mobile admin publish tool that turns an owner's WhatsApp message into a live listing in under 90 seconds.

**Architecture:** A Next.js 15 PWA on Cloudflare Workers (OpenNext), backed by Supabase Postgres + PostGIS + Storage. MapLibre GL renders a self-hosted Protomaps PMTiles extract of Greater Lusaka, served from Supabase Storage. Nearby search is a PostGIS ST_DWithin radius query exposed as a Postgres function; open-now filtering happens in TypeScript in the API layer so there is exactly one implementation of the hours rules. There are no end-user accounts: favourites live on the device, and owners claim a listing via a signed single-use token delivered over WhatsApp.

**Tech Stack:** Next.js 15 (App Router), TypeScript, React 19, plain CSS (no Tailwind in v1), Supabase (Postgres + PostGIS + Storage + Auth), MapLibre GL 4 + pmtiles plugin, Vitest, Playwright, Cloudflare Workers via @opennextjs/cloudflare, Supabase Storage for the basemap.

**Source spec:** docs/superpowers/specs/2026-12-03-nearu-v1-design.md

---

## Global Constraints

Every task below implicitly includes these. They are copied from the approved spec and are not negotiable without changing the spec first.

1. **No money moves in v1.** No bookings, reservations, payments, commissions, subscriptions, ads or sponsored slots. There is no transaction, order or invoice table, and no payment provider integration anywhere in the codebase.
2. **No end-user accounts in v1.** No sign-up, no login, no email capture for users. Favourites are stored in the browser (localStorage). The only authentication in v1 protects the admin area.
3. **No reviews or ratings in v1.** Not a table, not a UI element, not a "coming soon" placeholder in the listing page.
4. **No 360 or 3D photos in v1.** A media row has kind photo or video. Nothing else.
5. **All ten categories plus other are supported from day one.** lodge, hotel, guest_house, motel, locale, restaurant, bar, night_club, play_park, event, other. Adding a category is a change to the catalog config and the Postgres enum, never a new table.
6. **Geographic scope is Greater Lusaka only.** Bounding box lat -15.75 to -15.15, lng 28.05 to 28.80. One city, one metro area.
7. **A listing must be publishable in under 90 seconds.** The admin publish tool is the critical path of the whole product, not an admin convenience.
8. **Publish is never automatic.** A listing is created as draft, and only becomes live after the owner confirms the pin in WhatsApp. No listing goes live without an owner pin confirmation.
9. **No Google Maps tiles or the Google Maps SDK.** Basemap is self-hosted Protomaps PMTiles from Supabase Storage. Linking out to Google Maps for directions is allowed. Attribution "© OpenStreetMap contributors" is required wherever the basemap is visible.
10. **Open-now filtering happens in TypeScript, in the API layer, not in SQL.** There is exactly one implementation of the hours rules (src/lib/hours.ts) and it is unit tested. Do not add a plpgsql hours function.
11. **Images are resized client-side in the admin browser to 400px, 800px and 1600px wide.** No sharp, no server-side image pipeline, Next.js image optimisation is disabled (images.unoptimized = true).
12. **No server-side video transcoding.** The video poster frame is extracted client-side with a video element and a canvas before upload. Maximum one video per place, 30 MB.
13. **The service worker is hand-written plain JavaScript in public/sw.js.** No Serwist, no workbox, no build step for the SW.
14. **The offline map download is opt-in.** The app never silently downloads tiles. The user presses "Download offline map".
15. **PWA, Android-first, works without installing.** No native app, no app store listing.
16. **Run npm and npx through cmd.exe.** On this Windows machine the PowerShell execution policy blocks npm.ps1. Use cmd.exe /c "npm install" and cmd.exe /c "npx ...". This is a hard local requirement.
17. **Never run opennextjs-cloudflare build locally.** OpenNext prints a Windows incompatibility warning and the build has hung for 12 minutes in the optimised-production step on previous projects. Push and let Cloudflare's Linux environment build it.
18. **.npmrc contains legacy-peer-deps=true** and is committed. Cloudflare runs a clean install that is strict about peer dependencies.
19. **NEXT_PUBLIC_SITE_URL must be set before the first build.** It is baked into metadata and OG tags at build time.
20. **The Cloudflare deploy command includes --dangerouslyUseUnsupportedNextVersion.**
21. **Landmark addresses, not street addresses.** Every place carries a landmark line ("after the Manda Road turnoff, Kabulonga") plus a structured area field. Street addresses are optional.
22. **Prices are display-only numbers.** Price fields exist so users can filter. They are never a promise of a transaction.
23. **A full npm install of this dependency tree exceeds the 300 second command limit on this machine** and leaves node_modules without its .bin shims, so npm test fails with a module-not-found error even though the packages are present. After any install, run npm rebuild to restore the links, then confirm npm test runs. When only the lockfile needs regenerating, use npm install --package-lock-only, which is much faster.

---

## File Map

Everything below is created by this plan. Nothing exists yet except docs/.

~~~
nearu/
├─ package.json
├─ package-lock.json
├─ tsconfig.json
├─ next.config.mjs
├─ open-next.config.ts
├─ wrangler.jsonc
├─ .npmrc
├─ .gitignore
├─ .env.example
├─ vitest.config.ts
├─ playwright.config.ts
├─ scripts/
│  ├─ db-verify.mjs              # asserts schema + RLS are live, exits non-zero if not
│  ├─ gen-icons.mjs              # writes public/icons/*.png with a hand-rolled PNG encoder
│  ├─ inspect-pmtiles.mjs        # prints vector_layers of the PMTiles extract
│  ├─ inspect-tile.mjs           # prints the real attribute keys inside one tile
│  ├─ upload-basemap.mjs         # puts the PMTiles file in Supabase Storage and checks ranges
│  ├─ upload-fonts.mjs           # puts the map glyph fonts in Supabase Storage
│  ├─ check-storage.mjs          # checks the place-media bucket exists and is public
├─ supabase/
│  └─ migrations/
│     ├─ 202612030001_init.sql    # enums, tables, indexes, nearby_places() function
│     └─ 202612030002_rls.sql     # RLS policies + explicit grants
├─ public/
│  ├─ manifest.webmanifest
│  ├─ sw.js
│  ├─ icons/{icon-192.png,icon-512.png,icon-maskable-512.png}
│  └─ styles/nearu.json          # MapLibre style, source points at our PMTiles URL
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx
│  │  ├─ globals.css
│  │  ├─ page.tsx                # map-first home
│  │  ├─ p/[slug]/page.tsx       # public listing page
│  │  ├─ whats-on/page.tsx
│  │  ├─ claim/[token]/page.tsx  # owner self-edit
│  │  ├─ admin/
│  │  │  ├─ login/page.tsx
│  │  │  └─ (protected)/
│  │  │     ├─ layout.tsx        # the admin guard
│  │  │     ├─ page.tsx          # queue + stats
│  │  │     ├─ new/page.tsx      # the publish tool
│  │  │     ├─ actions.ts        # saveDraft, publishPlace, uploadPhoto, sendClaimLink
│  │  │     └─ events/actions.ts # createEvent
│  │  ├─ go/[listingId]/route.ts # click redirector + attribution
│  │  └─ api/
│  │     ├─ places/route.ts      # nearby search
│  │     ├─ places/[slug]/route.ts
│  │     ├─ events/route.ts
│  │     ├─ claim/route.ts       # owner self-edit submit
│  │     └─ event/route.ts       # first-party analytics beacon
│  ├─ components/
│  │  ├─ map/NearuMap.tsx
│  │  ├─ map/FilterSheet.tsx
│  │  ├─ map/PlaceList.tsx
│  │  ├─ map/HomeClient.tsx
│  │  ├─ listing/PhotoCarousel.tsx
│  │  ├─ listing/PriceTag.tsx
│  │  ├─ listing/HoursRow.tsx
│  │  ├─ listing/ActionBar.tsx
│  │  ├─ listing/ClaimPanel.tsx
│  │  ├─ admin/IntakeBox.tsx
│  │  ├─ admin/PinPicker.tsx
│  │  ├─ admin/PhotoUploader.tsx
│  │  ├─ admin/PriceFields.tsx
│  │  ├─ admin/HoursPicker.tsx
│  │  ├─ admin/EventForm.tsx
│  │  ├─ admin/PublishBar.tsx
│  │  ├─ OfflineMapButton.tsx
│  │  └─ ServiceWorkerRegistrar.tsx
│  └─ lib/
│     ├─ env.ts                  # zod-validated public + server env
│     ├─ admin-auth.ts           # admin session cookie
│     ├─ catalog.ts              # categories, price bands, attributes (static)
│     ├─ claims.ts               # shared owner-claim update logic
│     ├─ hours.ts                # open-now logic, presets, parse/format
│     ├─ price.ts                # band from range, filter predicate, formatting
│     ├─ geo.ts                  # haversine, bbox, tile maths
│     ├─ slug.ts
│     ├─ claim-token.ts
│     ├─ whatsapp.ts             # wa.me / tel: / maps link builders
│     ├─ resize.ts               # client-side image resize + video poster
│     ├─ analytics.ts            # event recording helpers
│     ├─ intake/extract.ts       # coordinates, phone, price from a pasted message
│     ├─ intake/parse.ts         # full draft from a pasted message
│     └─ supabase/
│        ├─ public.ts            # anon client (reads)
│        ├─ admin.ts             # service-role client (writes)
│        ├─ places.ts            # places repository
│        ├─ media.ts             # media repository
│        └─ events.ts            # events repository
├─ tests/
│  ├─ unit/*.test.ts
│  └─ e2e/nearu.spec.ts
└─ docs/ops/
   ├─ seeding-playbook.md
   ├─ owner-messages.md
   └─ launch-checklist.md
~~~

---

### Task 1: Project scaffold and toolchain

**Files:**
- Create: package.json, tsconfig.json, next.config.mjs, open-next.config.ts, wrangler.jsonc, .npmrc, .gitignore, .env.example, vitest.config.ts
- Create: src/lib/env.ts, src/app/layout.tsx, src/app/page.tsx, src/app/globals.css
- Test: tests/unit/env.test.ts

> **AMENDMENT (plan correction, 2026-12-05).** Two things the brief cannot know.
> 1. The repository already has a .gitignore from the design phase, and it already contains most of the rules Step 6 lists: node_modules/, .next/, out/, .wrangler/, .vercel/, .turbo/, *.log, .env, .env.local, .env*.local, .DS_Store, Thumbs.db, next-env.d.ts, *.tsbuildinfo. Do not duplicate them. Append only what is missing: tools/pmtiles.exe and *.pmtiles.
> 2. Styling in v1 is plain CSS written into src/app/globals.css, exactly as Step 7 shows. Tailwind is not installed by this task and no later task installs it, so do not add Tailwind, a tailwind.config file, or any Tailwind dependency. The Tech Stack line above was corrected to match.

**Interfaces:**
- Consumes: nothing
- Produces: src/lib/env.ts exporting parsePublicEnv(raw) and parseServerEnv(raw), both returning a typed object and throwing Error with a message naming the missing key. Every later task reads configuration through these two functions and nothing else.

- [ ] **Step 1: Create package.json and install dependencies**

Write package.json exactly:

~~~
{
  "name": "nearu",
  "private": true,
  "version": "0.1.0",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "vitest run",
    "test:watch": "vitest",
    "e2e": "playwright test",
    "deploy": "opennextjs-cloudflare build --dangerouslyUseUnsupportedNextVersion && opennextjs-cloudflare deploy"
  },
  "dependencies": {
    "@supabase/supabase-js": "^2.45.0",
    "maplibre-gl": "^4.7.1",
    "next": "^15.1.0",
    "pmtiles": "^4.2.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@opennextjs/cloudflare": "^1.20.6",
    "@playwright/test": "^1.49.0",
    "@types/node": "^22.10.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8",
    "wrangler": "^4.0.0"
  }
}
~~~

Then install, from the repo root:

~~~
cmd.exe /c "npm install"
~~~

If npm reports ERESOLVE despite .npmrc, confirm .npmrc exists with legacy-peer-deps=true (created in Step 6) before re-running. If the resolver still rejects the Next version, pin next to 14.2.35 and keep .npmrc legacy-peer-deps=true — that is the exact combination already proven on fciaz.git and manovalabs-site.git.

- [ ] **Step 2: Write the failing env test**

Create tests/unit/env.test.ts:

~~~
import { describe, expect, it } from "vitest";
import { parsePublicEnv, parseServerEnv } from "../../src/lib/env";

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefgh.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-value-that-is-long-enough",
  NEXT_PUBLIC_PMTILES_URL: "https://tiles.nearu.app/nearu-lusaka.pmtiles",
  NEXT_PUBLIC_SITE_URL: "https://nearu.app"
};

describe("parsePublicEnv", () => {
  it("returns parsed values when every key is present", () => {
    const env = parsePublicEnv(validPublic);
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://abcdefgh.supabase.co");
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("https://nearu.app");
  });

  it("throws and names the missing key", () => {
    const broken = { ...validPublic } as Record<string, string | undefined>;
    delete broken.NEXT_PUBLIC_PMTILES_URL;
    expect(() => parsePublicEnv(broken)).toThrow(/NEXT_PUBLIC_PMTILES_URL/);
  });

  it("rejects a value that is not a url", () => {
    const broken = { ...validPublic, NEXT_PUBLIC_SITE_URL: "not-a-url" };
    expect(() => parsePublicEnv(broken)).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe("parseServerEnv", () => {
  it("requires the service role key", () => {
    expect(() => parseServerEnv({})).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("accepts the full server set", () => {
    const env = parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "service-role-key-long-enough-value" });
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe("service-role-key-long-enough-value");
  });
});
~~~

- [ ] **Step 3: Run the test and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/env.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/env

- [ ] **Step 4: Implement src/lib/env.ts**

~~~
import { z } from "zod";

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_PMTILES_URL: z.string().url(),
  NEXT_PUBLIC_SITE_URL: z.string().url()
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20)
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function fail(label: string, error: z.ZodError): never {
  const keys = error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error("Invalid environment for " + label + ": missing or invalid " + keys);
}

export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  const result = publicSchema.safeParse(raw);
  if (!result.success) fail("public", result.error);
  return result.data;
}

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const result = serverSchema.safeParse(raw);
  if (!result.success) fail("server", result.error);
  return result.data;
}
~~~

- [ ] **Step 5: Run the test and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/env.test.ts"
Expected: PASS, 4 tests

- [ ] **Step 6: Add the config files**

.npmrc:

~~~
legacy-peer-deps=true
~~~

.gitignore — append to the existing content, do not replace:

~~~
node_modules/
.next/
out/
.wrangler/
.vercel/
.turbo/
*.log
.env
.env.local
.env*.local
.DS_Store
Thumbs.db
next-env.d.ts
*.tsbuildinfo
tools/pmtiles.exe
*.pmtiles
~~~

.env.example:

~~~
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_PMTILES_URL=https://tiles.nearu.app/nearu-lusaka.pmtiles
NEXT_PUBLIC_SITE_URL=https://nearu.app
NEXT_PUBLIC_NEARU_WHATSAPP=260XXXXXXXXX
NEXT_PUBLIC_NEARU_EMAIL=hello@nearu.app
~~~

next.config.mjs:

~~~
const nextConfig = {
  images: { unoptimized: true },
  experimental: { serverActions: { bodySizeLimit: "12mb" } }
};

export default nextConfig;
~~~

The serverActions body limit exists because the admin tool posts a pasted WhatsApp message and a small photo manifest; it is not a general upload path.

open-next.config.ts:

~~~
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
~~~

wrangler.jsonc:

~~~
{
  "name": "nearu",
  "main": ".open-next/worker.js",
  "compatibility_date": "2026-12-03",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": ".open-next/assets",
    "binding": "ASSETS"
  },
  "observability": { "enabled": true },
  "placement": { "mode": "smart" }
}
~~~

vitest.config.ts:

~~~
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node"
  }
});
~~~

Do not set a timezone option. Vitest 2 has no timezone config key - it arrived in Vitest 3 - and adding one fails the Next build's type check. Determinism does not depend on it: the hours module derives Africa/Lusaka wall-clock time from the instant with an explicit Intl timeZone, so the machine timezone cannot change the result.

tsconfig.json:

~~~
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
~~~

- [ ] **Step 7: Add the minimal app shell**

src/app/layout.tsx:

~~~
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nearu — what's around me in Lusaka",
  description: "Lodges, restaurants, bars, night clubs and play parks across Lusaka, pinned to the exact spot with real photos and real prices."
};

export const viewport: Viewport = {
  themeColor: "#0E7C66",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
~~~

src/app/page.tsx:

~~~
export default function Home() {
  return <main style={{ padding: 24 }}>Nearu — map loading here in Task 12.</main>;
}
~~~

src/app/globals.css:

~~~
:root {
  --brand: #0E7C66;
  --brand-dark: #0A5A4A;
  --ink: #16211E;
  --muted: #5C6B67;
  --surface: #FFFFFF;
  --page: #F4F6F5;
  --line: #E2E7E5;
}

* { box-sizing: border-box; }

html, body {
  margin: 0;
  padding: 0;
  background: var(--page);
  color: var(--ink);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  -webkit-text-size-adjust: 100%;
}

a { color: inherit; }
~~~

- [ ] **Step 8: Verify the build**

Run: cmd.exe /c "npm run build"
Expected: build succeeds with the placeholder home page. If it fails on a peer dependency, re-check .npmrc.

- [ ] **Step 9: Commit**

~~~
git add package.json package-lock.json tsconfig.json next.config.mjs open-next.config.ts wrangler.jsonc .npmrc .gitignore .env.example vitest.config.ts src/lib/env.ts src/app/layout.tsx src/app/page.tsx src/app/globals.css tests/unit/env.test.ts
git commit -m "chore: scaffold Next.js PWA toolchain and env validation"
~~~

---

### Task 2: Catalog, price bands and attributes

**Files:**
- Create: src/lib/catalog.ts
- Test: tests/unit/catalog.test.ts

**Interfaces:**
- Consumes: nothing
- Produces: CategoryId, PriceBandId, PriceUnit, ATTRIBUTES, CATEGORIES, PRICE_BANDS, PRICE_UNITS, categoryById(id), categoryLabel(id), priceBandLabel(id), priceUnitLabel(id), attributeLabel(id). Later tasks import these and never hardcode a category string.

- [ ] **Step 1: Write the failing catalog test**

Create tests/unit/catalog.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  ATTRIBUTES,
  CATEGORIES,
  PRICE_BANDS,
  categoryById,
  categoryLabel,
  priceBandLabel
} from "../../src/lib/catalog";

describe("catalog", () => {
  it("exposes exactly the ten v1 categories plus other", () => {
    const ids = CATEGORIES.map((c) => c.id);
    expect(ids).toEqual([
      "lodge", "hotel", "guest_house", "motel", "locale",
      "restaurant", "bar", "night_club", "play_park", "event", "other"
    ]);
  });

  it("gives every category a distinct colour", () => {
    const colours = new Set(CATEGORIES.map((c) => c.color));
    expect(colours.size).toBe(CATEGORIES.length);
  });

  it("looks up a category and falls back to other", () => {
    expect(categoryById("restaurant").label).toBe("Restaurant");
    expect(categoryById("not_a_category" as never).id).toBe("other");
    expect(categoryLabel("night_club")).toBe("Night club");
  });

  it("labels price bands in kwacha", () => {
    expect(priceBandLabel("k1_50")).toBe("K1 – K50");
    expect(priceBandLabel("k500_plus")).toBe("K500+");
    expect(priceBandLabel("unknown")).toBe("Ask");
  });

  it("keeps price bands in ascending order with unknown first", () => {
    expect(PRICE_BANDS.map((b) => b.id)).toEqual([
      "unknown", "free", "k1_50", "k51_150", "k151_300", "k301_500", "k500_plus"
    ]);
  });

  it("exposes the filter attributes", () => {
    const ids = ATTRIBUTES.map((a) => a.id);
    expect(ids).toContain("parking");
    expect(ids).toContain("family_friendly");
    expect(ids).toContain("mobile_money");
    expect(ids.length).toBeGreaterThanOrEqual(8);
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/catalog.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/catalog

- [ ] **Step 3: Implement src/lib/catalog.ts**

~~~
export const CATEGORIES = [
  { id: "lodge", label: "Lodge", color: "#0E7C66", icon: "cabin" },
  { id: "hotel", label: "Hotel", color: "#123C69", icon: "bed" },
  { id: "guest_house", label: "Guest house", color: "#1D5B79", icon: "bed" },
  { id: "motel", label: "Motel", color: "#2F6C8F", icon: "bed" },
  { id: "locale", label: "Locale", color: "#8A5A00", icon: "glass" },
  { id: "restaurant", label: "Restaurant", color: "#C2410C", icon: "fork" },
  { id: "bar", label: "Bar", color: "#9F1239", icon: "glass" },
  { id: "night_club", label: "Night club", color: "#7E22CE", icon: "music" },
  { id: "play_park", label: "Play park", color: "#15803D", icon: "kite" },
  { id: "event", label: "Event", color: "#B45309", icon: "ticket" },
  { id: "other", label: "Other", color: "#52525B", icon: "pin" }
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const PRICE_BANDS = [
  { id: "unknown", label: "Ask", min: null, max: null },
  { id: "free", label: "Free", min: 0, max: 0 },
  { id: "k1_50", label: "K1 – K50", min: 1, max: 50 },
  { id: "k51_150", label: "K51 – K150", min: 51, max: 150 },
  { id: "k151_300", label: "K151 – K300", min: 151, max: 300 },
  { id: "k301_500", label: "K301 – K500", min: 301, max: 500 },
  { id: "k500_plus", label: "K500+", min: 501, max: null }
] as const;

export type PriceBandId = (typeof PRICE_BANDS)[number]["id"];

export const PRICE_UNITS = [
  { id: "per_night", label: "per night" },
  { id: "per_person", label: "per person" },
  { id: "per_meal", label: "per meal" },
  { id: "per_entry", label: "entry" },
  { id: "session", label: "per session" },
  { id: "per_table", label: "per table" }
] as const;

export type PriceUnit = (typeof PRICE_UNITS)[number]["id"];

export const ATTRIBUTES = [
  { id: "parking", label: "Parking" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "air_conditioning", label: "Air conditioning" },
  { id: "outdoor_seating", label: "Outdoor seating" },
  { id: "family_friendly", label: "Family friendly" },
  { id: "wheelchair_accessible", label: "Wheelchair accessible" },
  { id: "mobile_money", label: "Mobile money accepted" },
  { id: "live_music", label: "Live music" },
  { id: "playground", label: "Playground" },
  { id: "pool", label: "Pool" }
] as const;

export type AttributeId = (typeof ATTRIBUTES)[number]["id"];

export function categoryById(id: string) {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function categoryLabel(id: string): string {
  return categoryById(id).label;
}

export function priceBandLabel(id: string): string {
  const band = PRICE_BANDS.find((b) => b.id === id);
  return band ? band.label : "Ask";
}

export function priceUnitLabel(id: string | null | undefined): string {
  if (!id) return "";
  const unit = PRICE_UNITS.find((u) => u.id === id);
  return unit ? unit.label : "";
}

export function attributeLabel(id: string): string {
  const attr = ATTRIBUTES.find((a) => a.id === id);
  return attr ? attr.label : id;
}
~~~

- [ ] **Step 4: Run it and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/catalog.test.ts"
Expected: PASS, 6 tests

- [ ] **Step 5: Commit**

~~~
git add src/lib/catalog.ts tests/unit/catalog.test.ts
git commit -m "feat: add static catalog of categories, price bands and attributes"
~~~

### Task 3: Opening hours and open-now logic

**Files:**
- Create: src/lib/hours.ts
- Test: tests/unit/hours.test.ts

**Interfaces:**
- Consumes: nothing
- Produces: DayKey, DayHours, WeekHours, DAY_ORDER, TIME_ZONE, parseTimeToMinutes(value), lusakaParts(at), isOpenAt(hours, at), nextOpenLabel(hours, at), formatHours(hours), HOUR_PRESETS. isOpenAt returns boolean, or null when no hours are defined (unknown, which is different from closed).

- [ ] **Step 1: Write the failing hours test**

Create tests/unit/hours.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  HOUR_PRESETS,
  isOpenAt,
  lusakaParts,
  nextOpenLabel,
  parseTimeToMinutes,
  type WeekHours
} from "../../src/lib/hours";

describe("parseTimeToMinutes", () => {
  it("parses a normal time", () => {
    expect(parseTimeToMinutes("07:05")).toBe(425);
    expect(parseTimeToMinutes("18:00")).toBe(1080);
  });
  it("allows 24:00 as end of day", () => {
    expect(parseTimeToMinutes("24:00")).toBe(1440);
  });
  it("rejects invalid values", () => {
    expect(parseTimeToMinutes("25:00")).toBeNull();
    expect(parseTimeToMinutes("12:60")).toBeNull();
    expect(parseTimeToMinutes("noon")).toBeNull();
    expect(parseTimeToMinutes("7")).toBeNull();
  });
});

describe("lusakaParts", () => {
  it("converts a UTC instant into Lusaka wall clock time", () => {
    const parts = lusakaParts(new Date("2026-12-03T18:00:00Z"));
    expect(parts.day).toBe("thu");
    expect(parts.minutes).toBe(1200);
  });
  it("rolls over midnight into the next day", () => {
    const parts = lusakaParts(new Date("2026-12-03T22:30:00Z"));
    expect(parts.day).toBe("fri");
    expect(parts.minutes).toBe(30);
  });
});

describe("isOpenAt", () => {
  const overnight: WeekHours = { thu: { open: "18:00", close: "03:00" } };

  it("is open during the same-day part of an overnight window", () => {
    expect(isOpenAt(overnight, new Date("2026-12-03T18:00:00Z"))).toBe(true);
  });
  it("stays open past midnight", () => {
    expect(isOpenAt(overnight, new Date("2026-12-03T22:30:00Z"))).toBe(true);
  });
  it("closes once the overnight window ends", () => {
    expect(isOpenAt(overnight, new Date("2026-12-04T02:00:00Z"))).toBe(false);
  });
  it("is closed before an overnight window opens", () => {
    expect(isOpenAt(overnight, new Date("2026-12-03T08:00:00Z"))).toBe(false);
  });
  it("treats no hours as unknown, not closed", () => {
    expect(isOpenAt({}, new Date("2026-12-03T18:00:00Z"))).toBeNull();
  });
  it("treats 00:00 to 24:00 as always open", () => {
    const allDay: WeekHours = {
      mon: { open: "00:00", close: "24:00" },
      tue: { open: "00:00", close: "24:00" },
      wed: { open: "00:00", close: "24:00" },
      thu: { open: "00:00", close: "24:00" },
      fri: { open: "00:00", close: "24:00" },
      sat: { open: "00:00", close: "24:00" },
      sun: { open: "00:00", close: "24:00" }
    };
    expect(isOpenAt(allDay, new Date("2026-12-04T02:00:00Z"))).toBe(true);
  });
  it("is closed on a day with no window", () => {
    const saturdayOnly: WeekHours = { sat: { open: "10:00", close: "22:00" } };
    expect(isOpenAt(saturdayOnly, new Date("2026-12-03T18:00:00Z"))).toBe(false);
  });
});

describe("nextOpenLabel", () => {
  it("says it opens later today", () => {
    const hours: WeekHours = { thu: { open: "18:00", close: "23:00" } };
    expect(nextOpenLabel(hours, new Date("2026-12-03T08:00:00Z"))).toBe("Opens 18:00");
  });
  it("says it opens tomorrow", () => {
    const hours: WeekHours = { fri: { open: "18:00", close: "23:00" } };
    expect(nextOpenLabel(hours, new Date("2026-12-03T18:00:00Z"))).toBe("Opens tomorrow 18:00");
  });
  it("returns null when nothing is scheduled in the next week", () => {
    expect(nextOpenLabel({}, new Date("2026-12-03T18:00:00Z"))).toBeNull();
  });
});

describe("presets", () => {
  it("ships an open 24 hours preset", () => {
    const preset = HOUR_PRESETS.find((p) => p.id === "open_24h");
    expect(preset).toBeDefined();
    expect(isOpenAt(preset!.hours, new Date("2026-12-04T02:00:00Z"))).toBe(true);
  });
  it("ships a fri to sat night preset", () => {
    const preset = HOUR_PRESETS.find((p) => p.id === "fri_sat_night");
    expect(preset).toBeDefined();
    expect(preset!.hours.fri).toEqual({ open: "18:00", close: "03:00" });
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/hours.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/hours

- [ ] **Step 3: Implement src/lib/hours.ts**

~~~
export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type DayHours = { open: string; close: string };
export type WeekHours = Partial<Record<DayKey, DayHours>>;

export const DAY_ORDER: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const TIME_ZONE = "Africa/Lusaka";

const DAY_LABELS: Record<DayKey, string> = {
  mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu",
  fri: "Fri", sat: "Sat", sun: "Sun"
};

const WEEKDAY_MAP: Record<string, DayKey> = {
  Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu",
  Fri: "fri", Sat: "sat", Sun: "sun"
};

export function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59) return null;
  if (hours > 24) return null;
  if (hours === 24 && minutes !== 0) return null;
  return hours * 60 + minutes;
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

export function lusakaParts(at: Date): { day: DayKey; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(at);
  const get = (type: string) => {
    const found = parts.find((p) => p.type === type);
    return found ? found.value : "";
  };
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const day = WEEKDAY_MAP[get("weekday")];
  if (!day) throw new Error("Could not resolve the Lusaka weekday for " + at.toISOString());
  return { day, minutes: hour * 60 + minute };
}

function previousDay(day: DayKey): DayKey {
  const index = DAY_ORDER.indexOf(day);
  return DAY_ORDER[(index + 6) % 7];
}

function checkEntry(entry: DayHours | undefined, minutes: number, part: "sameDay" | "nextDay"): boolean {
  if (!entry) return false;
  const open = parseTimeToMinutes(entry.open);
  const close = parseTimeToMinutes(entry.close);
  if (open === null || close === null) return false;
  if (open === close) return false;
  if (close > open) {
    return part === "sameDay" && minutes >= open && minutes < close;
  }
  return part === "sameDay" ? minutes >= open : minutes < close;
}

export function isOpenAt(hours: WeekHours, at: Date): boolean | null {
  const defined = DAY_ORDER.some((day) => Boolean(hours[day]));
  if (!defined) return null;
  const { day, minutes } = lusakaParts(at);
  if (checkEntry(hours[day], minutes, "sameDay")) return true;
  if (checkEntry(hours[previousDay(day)], minutes, "nextDay")) return true;
  return false;
}

export function nextOpenLabel(hours: WeekHours, at: Date): string | null {
  const { day, minutes } = lusakaParts(at);
  const start = DAY_ORDER.indexOf(day);
  for (let offset = 0; offset <= 7; offset++) {
    const key = DAY_ORDER[(start + offset) % 7];
    const entry = hours[key];
    if (!entry) continue;
    const open = parseTimeToMinutes(entry.open);
    if (open === null) continue;
    if (offset === 0) {
      if (minutes < open) return "Opens " + formatMinutes(open);
    } else {
      const when = offset === 1 ? "tomorrow " : DAY_LABELS[key] + " ";
      return "Opens " + when + formatMinutes(open);
    }
  }
  return null;
}

export function formatHours(hours: WeekHours): string {
  const parts: string[] = [];
  for (const day of DAY_ORDER) {
    const entry = hours[day];
    if (!entry) continue;
    parts.push(DAY_LABELS[day] + " " + entry.open + "–" + entry.close);
  }
  return parts.join(" · ");
}

function everyDay(open: string, close: string): WeekHours {
  const out: WeekHours = {};
  for (const day of DAY_ORDER) out[day] = { open, close };
  return out;
}

export const HOUR_PRESETS: { id: string; label: string; hours: WeekHours }[] = [
  { id: "open_24h", label: "Open 24 hours", hours: everyDay("00:00", "24:00") },
  { id: "daily_8_18", label: "Every day 08:00–18:00", hours: everyDay("08:00", "18:00") },
  { id: "daily_9_21", label: "Every day 09:00–21:00", hours: everyDay("09:00", "21:00") },
  { id: "daily_10_22", label: "Every day 10:00–22:00", hours: everyDay("10:00", "22:00") },
  {
    id: "mon_fri_8_17",
    label: "Mon–Fri 08:00–17:00",
    hours: {
      mon: { open: "08:00", close: "17:00" },
      tue: { open: "08:00", close: "17:00" },
      wed: { open: "08:00", close: "17:00" },
      thu: { open: "08:00", close: "17:00" },
      fri: { open: "08:00", close: "17:00" }
    }
  },
  {
    id: "fri_sat_night",
    label: "Fri–Sat 18:00–03:00",
    hours: {
      fri: { open: "18:00", close: "03:00" },
      sat: { open: "18:00", close: "03:00" }
    }
  },
  { id: "not_listed", label: "Not listed", hours: {} }
];
~~~

- [ ] **Step 4: Run it and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/hours.test.ts"
Expected: PASS, 15 tests

- [ ] **Step 5: Commit**

~~~
git add src/lib/hours.ts tests/unit/hours.test.ts
git commit -m "feat: add Lusaka opening-hours logic with overnight windows"
~~~

---

### Task 4: Price bands, filtering and formatting

**Files:**
- Create: src/lib/price.ts
- Test: tests/unit/price.test.ts

**Interfaces:**
- Consumes: PRICE_BANDS, PriceBandId, priceUnitLabel from src/lib/catalog.ts
- Produces: normaliseRange(min, max), bandForRange(min, max), priceMatchesSelection(min, max, selected), formatPrice(min, max, unit). The API route and the admin tool both call these so a listing is filtered and displayed consistently.

- [ ] **Step 1: Write the failing price test**

Create tests/unit/price.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  bandForRange,
  formatPrice,
  normaliseRange,
  priceMatchesSelection
} from "../../src/lib/price";

describe("normaliseRange", () => {
  it("returns null when there is no price at all", () => {
    expect(normaliseRange(null, null)).toBeNull();
  });
  it("treats a missing max as open ended", () => {
    expect(normaliseRange(150, null)).toEqual({ lo: 150, hi: Infinity });
  });
  it("treats a missing min as starting at zero", () => {
    expect(normaliseRange(null, 500)).toEqual({ lo: 0, hi: 500 });
  });
  it("orders the ends", () => {
    expect(normaliseRange(400, 150)).toEqual({ lo: 150, hi: 400 });
  });
});

describe("bandForRange", () => {
  it("is unknown without a price", () => {
    expect(bandForRange(null, null)).toBe("unknown");
  });
  it("is free at zero", () => {
    expect(bandForRange(0, 0)).toBe("free");
  });
  it("uses the entry price band", () => {
    expect(bandForRange(150, 400)).toBe("k51_150");
    expect(bandForRange(30, null)).toBe("k1_50");
    expect(bandForRange(1200, null)).toBe("k500_plus");
  });
});

describe("priceMatchesSelection", () => {
  it("matches everything when nothing is selected", () => {
    expect(priceMatchesSelection(150, 400, [])).toBe(true);
  });
  it("matches on range overlap so a wide lodge is not lost", () => {
    expect(priceMatchesSelection(150, 400, ["k301_500"])).toBe(true);
    expect(priceMatchesSelection(150, 400, ["k51_150"])).toBe(true);
    expect(priceMatchesSelection(150, 400, ["k1_50"])).toBe(false);
  });
  it("does not match unknown price places unless unknown is selected", () => {
    expect(priceMatchesSelection(null, null, ["k1_50"])).toBe(false);
    expect(priceMatchesSelection(null, null, ["unknown"])).toBe(true);
  });
  it("matches free places against the free band only", () => {
    expect(priceMatchesSelection(0, 0, ["free"])).toBe(true);
    expect(priceMatchesSelection(0, 0, ["k1_50"])).toBe(false);
  });
});

describe("formatPrice", () => {
  it("asks when there is no price", () => {
    expect(formatPrice(null, null, null)).toBe("Ask");
  });
  it("formats a single price", () => {
    expect(formatPrice(50, 50, null)).toBe("K50");
  });
  it("formats a range", () => {
    expect(formatPrice(150, 400, "per_night")).toBe("K150 – K400 per night");
  });
  it("formats an open ended price", () => {
    expect(formatPrice(500, null, null)).toBe("K500+");
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/price.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/price

- [ ] **Step 3: Implement src/lib/price.ts**

~~~
import { PRICE_BANDS, priceUnitLabel, type PriceBandId } from "./catalog";

export interface NormalisedRange {
  lo: number;
  hi: number;
}

export function normaliseRange(min: number | null, max: number | null): NormalisedRange | null {
  if (min === null && max === null) return null;
  const lo = min ?? 0;
  const hi = max ?? Infinity;
  return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
}

export function bandForRange(min: number | null, max: number | null): PriceBandId {
  const range = normaliseRange(min, max);
  if (!range) return "unknown";
  if (range.lo === 0 && range.hi === 0) return "free";
  const probe = range.lo === 0 ? 1 : range.lo;
  for (const band of PRICE_BANDS) {
    if (band.id === "unknown") continue;
    const bandMin = band.min ?? 0;
    const bandMax = band.max ?? Infinity;
    if (probe >= bandMin && probe <= bandMax) return band.id;
  }
  return "k500_plus";
}

export function priceMatchesSelection(
  min: number | null,
  max: number | null,
  selected: PriceBandId[]
): boolean {
  if (selected.length === 0) return true;
  const range = normaliseRange(min, max);
  if (!range) return selected.includes("unknown");
  return selected.some((id) => {
    if (id === "unknown") return false;
    const band = PRICE_BANDS.find((b) => b.id === id);
    if (!band) return false;
    const bandMin = band.min ?? 0;
    const bandMax = band.max ?? Infinity;
    return range.lo <= bandMax && range.hi >= bandMin;
  });
}

export function formatPrice(
  min: number | null,
 max: number | null,
  unit: string | null
): string {
  const range = normaliseRange(min, max);
  if (!range) return "Ask";
  const money = (value: number) => "K" + value.toLocaleString("en-ZM");
  let body: string;
  if (range.hi === Infinity) body = money(range.lo) + "+";
  else if (range.lo === range.hi) body = money(range.lo);
  else body = money(range.lo) + " – " + money(range.hi);
  const unitLabel = priceUnitLabel(unit);
  return unitLabel ? body + " " + unitLabel : body;
}
~~~

- [ ] **Step 4: Run it and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/price.test.ts"
Expected: PASS, 10 tests

- [ ] **Step 5: Commit**

~~~
git add src/lib/price.ts tests/unit/price.test.ts
git commit -m "feat: add price band derivation, overlap filtering and formatting"
~~~

---

### Task 5: Geography, distance and tile maths

**Files:**
- Create: src/lib/geo.ts
- Test: tests/unit/geo.test.ts

**Interfaces:**
- Consumes: nothing
- Produces: LatLng, BBox, LUSAKA_CENTER, LUSAKA_BBOX, MAX_RADIUS_M, haversineKm(a, b), clampToBbox(point, bbox), lngToTileX(lng, z), latToTileY(lat, z), tileCountForBbox(bbox, z), tileUrlsForBbox(bbox, minZoom, maxZoom, template). The map component and the offline prefetch both use the tile helpers.

- [ ] **Step 1: Write the failing geo test**

Create tests/unit/geo.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  LUSAKA_BBOX,
  LUSAKA_CENTER,
  MAX_RADIUS_M,
  haversineKm,
  latToTileY,
  lngToTileX,
  tileCountForBbox,
  tileUrlsForBbox
} from "../../src/lib/geo";

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(LUSAKA_CENTER, LUSAKA_CENTER)).toBeCloseTo(0, 6);
  });
  it("measures Lusaka to Kabulonga", () => {
    const kabulonga = { lat: -15.3767, lng: 28.3306 };
    expect(haversineKm(LUSAKA_CENTER, kabulonga)).toBeGreaterThan(0.5);
    expect(haversineKm(LUSAKA_CENTER, kabulonga)).toBeLessThan(2);
  });
  it("measures Lusaka to Livingstone", () => {
    const livingstone = { lat: -17.8522, lng: 25.8552 };
    expect(haversineKm(LUSAKA_CENTER, livingstone)).toBeGreaterThan(380);
  });
});

describe("tile maths", () => {
  it("maps longitude into tile space", () => {
    expect(lngToTileX(0, 0)).toBe(0.5);
    expect(lngToTileX(-180, 1)).toBe(0);
    expect(lngToTileX(180, 1)).toBe(2);
  });
  it("maps latitude into tile space with north at zero", () => {
    expect(latToTileY(0, 1)).toBeCloseTo(1, 6);
    expect(latToTileY(85.051129, 1)).toBeCloseTo(0, 4);
  });
  it("counts tiles for a bounding box at a zoom", () => {
    const at12 = tileCountForBbox(LUSAKA_BBOX, 12);
    expect(at12).toBeGreaterThan(0);
    const at14 = tileCountForBbox(LUSAKA_BBOX, 14);
    expect(at14).toBeGreaterThan(at12);
  });
  it("builds a url per tile without duplicates", () => {
    const urls = tileUrlsForBbox(LUSAKA_BBOX, 10, 10, "https://tiles.test/{z}/{x}/{y}.pbf");
    expect(urls.length).toBe(tileCountForBbox(LUSAKA_BBOX, 10));
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls[0]).toContain("/10/");
  });
});

describe("constants", () => {
  it("keeps the search radius inside Greater Lusaka", () => {
    expect(MAX_RADIUS_M).toBeLessThanOrEqual(50000);
  });
  it("covers the seeded metro area", () => {
    expect(LUSAKA_BBOX.minLat).toBeLessThan(-15.3);
    expect(LUSAKA_BBOX.maxLat).toBeGreaterThan(-15.3);
    expect(LUSAKA_BBOX.minLng).toBeLessThan(28.3);
    expect(LUSAKA_BBOX.maxLng).toBeGreaterThan(28.3);
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/geo.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/geo

- [ ] **Step 3: Implement src/lib/geo.ts**

~~~
export interface LatLng {
  lat: number;
  lng: number;
}

export interface BBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export const LUSAKA_CENTER: LatLng = { lat: -15.3875, lng: 28.3228 };

export const LUSAKA_BBOX: BBox = {
  minLat: -15.75,
  maxLat: -15.15,
  minLng: 28.05,
  maxLng: 28.8
};

export const MAX_RADIUS_M = 50000;

const EARTH_RADIUS_KM = 6371;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function clampToBbox(point: LatLng, bbox: BBox): LatLng {
  return {
    lat: Math.min(Math.max(point.lat, bbox.minLat), bbox.maxLat),
    lng: Math.min(Math.max(point.lng, bbox.minLng), bbox.maxLng)
  };
}

export function lngToTileX(lng: number, zoom: number): number {
  const scale = Math.pow(2, zoom);
  return ((lng + 180) / 360) * scale;
}

export function latToTileY(lat: number, zoom: number): number {
  const scale = Math.pow(2, zoom);
  const clamped = Math.min(Math.max(lat, -85.05112878), 85.05112878);
  const rad = toRadians(clamped);
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
}

export function tileCountForBbox(bbox: BBox, zoom: number): number {
  const minX = Math.floor(lngToTileX(bbox.minLng, zoom));
  const maxX = Math.floor(lngToTileX(bbox.maxLng, zoom));
  const minY = Math.floor(latToTileY(bbox.maxLat, zoom));
  const maxY = Math.floor(latToTileY(bbox.minLat, zoom));
  return (maxX - minX + 1) * (maxY - minY + 1);
}

export function tileUrlsForBbox(
  bbox: BBox,
  minZoom: number,
  maxZoom: number,
  template: string
): string[] {
  const urls: string[] = [];
  for (let zoom = minZoom; zoom <= maxZoom; zoom++) {
    const minX = Math.floor(lngToTileX(bbox.minLng, zoom));
    const maxX = Math.floor(lngToTileX(bbox.maxLng, zoom));
    const minY = Math.floor(latToTileY(bbox.maxLat, zoom));
    const maxY = Math.floor(latToTileY(bbox.minLat, zoom));
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        urls.push(
          template
            .replace("{z}", String(zoom))
            .replace("{x}", String(x))
            .replace("{y}", String(y))
        );
      }
    }
  }
  return urls;
}
~~~

- [ ] **Step 4: Run it and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/geo.test.ts"
Expected: PASS, 8 tests

- [ ] **Step 5: Commit**

~~~
git add src/lib/geo.ts tests/unit/geo.test.ts
git commit -m "feat: add distance, bounding box and web mercator tile maths"
~~~

---

### Task 6: Slugs and claim tokens

**Files:**
- Create: src/lib/slug.ts, src/lib/claim-token.ts
- Test: tests/unit/slug.test.ts, tests/unit/claim-token.test.ts

**Interfaces:**
- Consumes: nothing
- Produces: slugify(name), buildSlug(name, id), generateClaimToken(), hashClaimToken(token), verifyClaimToken(token, storedHash). The claim flow stores only the hash in the places table and puts the raw token in the owner link.

- [ ] **Step 1: Write the failing slug and token tests**

Create tests/unit/slug.test.ts:

~~~
import { describe, expect, it } from "vitest";
import { buildSlug, slugify } from "../../src/lib/slug";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Manda Hills Lodge")).toBe("manda-hills-lodge");
  });
  it("strips punctuation and accents", () => {
    expect(slugify("Cafe Jove - Lusaka")).toBe("cafe-jove-lusaka");
  });
  it("never returns an empty string", () => {
    expect(slugify("!!!")).toBe("place");
  });
});

describe("buildSlug", () => {
  it("appends a short unique suffix", () => {
    const slug = buildSlug("Manda Hills Lodge", "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d");
    expect(slug).toBe("manda-hills-lodge-1a2b3c");
  });
  it("is stable for the same name and id", () => {
    const a = buildSlug("Kabulonga Grill", "abcdef01-2345-6789-abcd-ef0123456789");
    const b = buildSlug("Kabulonga Grill", "abcdef01-2345-6789-abcd-ef0123456789");
    expect(a).toBe(b);
  });
});
~~~

Create tests/unit/claim-token.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  generateClaimToken,
  hashClaimToken,
  verifyClaimToken
} from "../../src/lib/claim-token";

describe("claim tokens", () => {
  it("generates a url safe token", () => {
    const token = generateClaimToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(32);
  });

  it("generates a different token every time", () => {
    expect(generateClaimToken()).not.toBe(generateClaimToken());
  });

  it("hashes deterministically", () => {
    expect(hashClaimToken("abc")).toBe(hashClaimToken("abc"));
    expect(hashClaimToken("abc")).not.toBe(hashClaimToken("abd"));
  });

  it("does not leak the raw token in the hash", () => {
    const token = generateClaimToken();
    expect(hashClaimToken(token)).not.toContain(token);
  });

  it("verifies the right token and rejects the wrong one", () => {
    const token = generateClaimToken();
    const hash = hashClaimToken(token);
    expect(verifyClaimToken(token, hash)).toBe(true);
    expect(verifyClaimToken("wrong-token", hash)).toBe(false);
  });

  it("rejects a malformed stored hash instead of throwing", () => {
    expect(verifyClaimToken("abc", "not-a-hash")).toBe(false);
  });
});
~~~

- [ ] **Step 2: Run them and watch them fail**

Run: cmd.exe /c "npx vitest run tests/unit/slug.test.ts tests/unit/claim-token.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/slug

- [ ] **Step 3: Implement src/lib/slug.ts**

~~~
export function slugify(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return cleaned.length > 0 ? cleaned : "place";
}

export function buildSlug(name: string, id: string): string {
  const suffix = id.replace(/-/g, "").slice(0, 6).toLowerCase();
  return slugify(name) + "-" + suffix;
}
~~~

- [ ] **Step 4: Implement src/lib/claim-token.ts**

~~~
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateClaimToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function verifyClaimToken(token: string, storedHash: string): boolean {
  if (!storedHash || !/^[0-9a-f]{64}$/i.test(storedHash)) return false;
  const given = Buffer.from(hashClaimToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  if (given.length !== stored.length) return false;
  return timingSafeEqual(given, stored);
}
~~~

- [ ] **Step 5: Run them and watch them pass**

Run: cmd.exe /c "npx vitest run tests/unit/slug.test.ts tests/unit/claim-token.test.ts"
Expected: PASS, 9 tests

- [ ] **Step 6: Commit**

~~~
git add src/lib/slug.ts src/lib/claim-token.ts tests/unit/slug.test.ts tests/unit/claim-token.test.ts
git commit -m "feat: add slug building and hashed single-use claim tokens"
~~~

---

### Task 7: WhatsApp intake parsing

**Files:**
- Create: src/lib/intake/extract.ts, src/lib/intake/parse.ts
- Test: tests/unit/intake.test.ts

**Interfaces:**
- Consumes: nothing
- Produces: extractCoordinates(text) returning { lat, lng } | null, extractPhone(text) returning E.164 | null, extractPrice(text) returning { min, max } | null, extractName(text) returning string | null, and parseIntakeMessage(text) returning an IntakeDraft with name, phone, whatsapp, lat, lng, priceMin, priceMax and sourceUrl. The admin publish tool calls parseIntakeMessage and uses the result to prefill the form.

- [ ] **Step 1: Write the failing intake test**

Create tests/unit/intake.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  extractCoordinates,
  extractName,
  extractPhone,
  extractPrice
} from "../../src/lib/intake/extract";
import { parseIntakeMessage } from "../../src/lib/intake/parse";

describe("extractCoordinates", () => {
  it("reads a google maps link with an at coordinate", () => {
    const text = "Manda Hills Lodge https://maps.google.com/?q=place/Manda+Hills/@-15.417200,28.374500,17z";
    const coords = extractCoordinates(text);
    expect(coords).toEqual({ lat: -15.4172, lng: 28.3745 });
  });

  it("reads a short maps app link", () => {
    const text = "https://maps.app.goo.gl/abcdef";
    expect(extractCoordinates(text)).toBeNull();
  });

  it("reads a bare coordinate pair", () => {
    const coords = extractCoordinates("It is at -15.4172, 28.3745 near the turnoff");
    expect(coords).toEqual({ lat: -15.4172, lng: 28.3745 });
  });

  it("rejects coordinates outside Zambia", () => {
    expect(extractCoordinates("Somewhere at 51.5074, -0.1278 in London")).toBeNull();
    expect(extractCoordinates("Room 12, 340")).toBeNull();
  });
});

describe("extractPhone", () => {
  it("normalises a local mobile to E.164", () => {
    expect(extractPhone("Call 0971234567")).toBe("+260971234567");
  });
  it("normalises a country code mobile", () => {
    expect(extractPhone("+260 971 234 567")).toBe("+260971234567");
  });
  it("rejects a landline", () => {
    expect(extractPhone("Office 0211234567")).toBeNull();
  });
});

describe("extractPrice", () => {
  it("reads a single price", () => {
    expect(extractPrice("Entry is K50")).toEqual({ min: 50, max: null });
  });
  it("reads a range", () => {
    expect(extractPrice("Rooms go for K350 - K600 a night")).toEqual({ min: 350, max: 600 });
  });
  it("ignores text with no price", () => {
    expect(extractPrice("We are open every day")).toBeNull();
  });
});

describe("extractName", () => {
  it("takes the first line that is not a url or a phone number", () => {
    expect(extractName("Manda Hills Lodge\nCall 0971234567")).toBe("Manda Hills Lodge");
  });
});

describe("parseIntakeMessage", () => {
  it("assembles a full draft from a realistic message", () => {
    const message = [
      "Manda Hills Lodge",
      "https://maps.google.com/?q=place/Manda+Hills/@-15.417200,28.374500,17z",
      "Rooms K350 - K600 a night",
      "WhatsApp 0971234567"
    ].join("\n");
    const draft = parseIntakeMessage(message);
    expect(draft.name).toBe("Manda Hills Lodge");
    expect(draft.lat).toBeCloseTo(-15.4172, 4);
    expect(draft.lng).toBeCloseTo(28.3745, 4);
    expect(draft.priceMin).toBe(350);
    expect(draft.priceMax).toBe(600);
    expect(draft.whatsapp).toBe("+260971234567");
  });

  it("returns an empty draft for junk", () => {
    const draft = parseIntakeMessage("hello");
    expect(draft.name).toBeUndefined();
    expect(draft.lat).toBeUndefined();
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/intake.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/intake/extract

- [ ] **Step 3: Implement src/lib/intake/extract.ts**

~~~
export interface Coordinates {
  lat: number;
  lng: number;
}

const ZAMBIA_BOUNDS = { minLat: -18.6, maxLat: -8.0, minLng: 21.9, maxLng: 34.1 };

function withinZambia(lat: number, lng: number): boolean {
  return (
    lat >= ZAMBIA_BOUNDS.minLat &&
    lat <= ZAMBIA_BOUNDS.maxLat &&
    lng >= ZAMBIA_BOUNDS.minLng &&
    lng <= ZAMBIA_BOUNDS.maxLng
  );
}

const PATTERNS: RegExp[] = [
  /@(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /[?&]q=(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /\/dir\/[^\s]*?(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /(-?1[0-7]\.\d{3,})\s*,\s*(2[0-9]\.\d{3,})/
];

export function extractCoordinates(text: string): Coordinates | null {
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (!withinZambia(lat, lng)) continue;
    return { lat, lng };
  }
  return null;
}

export function extractPhone(text: string): string | null {
  const candidates = text.match(/(?:\+?263|0)\s?[0-9][0-9\s-]{7,13}/g);
  if (!candidates) return null;
  for (const candidate of candidates) {
    const digits = candidate.replace(/[^\d]/g, "");
    let local = digits;
    if (local.startsWith("260")) local = local.slice(3);
    if (local.startsWith("0")) local = local.slice(1);
    if (/^[79]\d{7,8}$/.test(local)) return "+260" + local;
  }
  return null;
}

export function extractPrice(text: string): { min: number; max: number | null } | null {
  const range = /K\s?([\d,]{1,7})\s*(?:-|–|—|to)\s*K?\s?([\d,]{1,7})/i.exec(text);
  if (range) {
    const min = Number(range[1].replace(/,/g, ""));
    const max = Number(range[2].replace(/,/g, ""));
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return { min: Math.min(min, max), max: Math.max(min, max) };
    }
  }
  const single = /K\s?([\d,]{1,7})/i.exec(text);
  if (single) {
    const value = Number(single[1].replace(/,/g, ""));
    if (Number.isFinite(value)) return { min: value, max: null };
  }
  return null;
}

export function extractName(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    if (/^https?:\/\//i.test(line)) continue;
    if (/^(?:\+?263|0)\s?[0-9]/.test(line)) continue;
    if (/^\W+$/.test(line)) continue;
    if (/^-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}$/.test(line)) continue;
    const cleaned = line.replace(/^\s+/, "").trim();
    if (cleaned.length >= 3) return cleaned.slice(0, 120);
  }
  return null;
}
~~~

- [ ] **Step 4: Implement src/lib/intake/parse.ts**

~~~
import {
  extractCoordinates,
  extractName,
  extractPhone,
  extractPrice
} from "./extract";

export interface IntakeDraft {
  name?: string;
  phone?: string;
  whatsapp?: string;
  lat?: number;
  lng?: number;
  priceMin?: number;
  priceMax?: number;
  sourceUrl?: string;
}

export function parseIntakeMessage(message: string): IntakeDraft {
  const draft: IntakeDraft = {};
  const name = extractName(message);
  if (name) draft.name = name;

  const phone = extractPhone(message);
  if (phone) {
    draft.phone = phone;
    draft.whatsapp = phone;
  }

  const coords = extractCoordinates(message);
  if (coords) {
    draft.lat = coords.lat;
    draft.lng = coords.lng;
  }

  const price = extractPrice(message);
  if (price) {
    draft.priceMin = price.min;
    if (price.max !== null) draft.priceMax = price.max;
  }

  const url = /https?:\/\/\S+/.exec(message);
  if (url) draft.sourceUrl = url[0];

  return draft;
}
~~~

- [ ] **Step 5: Run the test and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/intake.test.ts"
Expected: PASS, 11 tests

- [ ] **Step 6: Commit**

~~~
git add src/lib/intake/extract.ts src/lib/intake/parse.ts tests/unit/intake.test.ts
git commit -m "feat: parse WhatsApp messages into listing drafts"
~~~

### Task 8: Database schema, RLS and verification

**Files:**
- Create: supabase/migrations/202612030001_init.sql, supabase/migrations/202612030002_rls.sql
- Create: scripts/db-verify.mjs
- Test: tests/unit/migrations.test.ts

**Interfaces:**
- Consumes: the category, price band and price unit ids defined in src/lib/catalog.ts. The enum values must match those ids exactly.
- Produces: the tables places, events, media, claims, reports, analytics_events, and the function public.nearby_places(lat, lng, radius_m, categories, query, limit). Later tasks call nearby_places through supabase.rpc and read the other tables through the repositories in Task 9.

- [ ] **Step 1: Create the Supabase project**

In the Supabase dashboard, create a new project named nearu in the same organisation as the existing ZedPrep project. Record the project ref and the anon and service role keys.

Write them to .env.local in the repo root, which is git-ignored:

~~~
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>
NEXT_PUBLIC_PMTILES_URL=https://tiles.nearu.app/nearu-lusaka.pmtiles
NEXT_PUBLIC_SITE_URL=https://nearu.app
NEXT_PUBLIC_NEARU_WHATSAPP=260XXXXXXXXX
NEXT_PUBLIC_NEARU_EMAIL=hello@nearu.app
~~~

Never commit .env.local. Confirm it is ignored with git check-ignore .env.local.

- [ ] **Step 2: Write the failing migration guard test**

Create tests/unit/migrations.test.ts:

~~~
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const init = readFileSync("supabase/migrations/202612030001_init.sql", "utf8");
const rls = readFileSync("supabase/migrations/202612030002_rls.sql", "utf8");

describe("init migration", () => {
  it("creates every table the app depends on", () => {
    for (const table of ["places", "events", "media", "claims", "reports", "analytics_events"]) {
      expect(init).toContain("create table if not exists public." + table);
    }
  });

  it("declares the category enum with every catalog id", () => {
    const ids = [
      "lodge", "hotel", "guest_house", "motel", "locale",
      "restaurant", "bar", "night_club", "play_park", "event", "other"
    ];
    for (const id of ids) {
      expect(init).toContain("'" + id + "'");
    }
  });

  it("enables postgis and trigram support", () => {
    expect(init).toContain("create extension if not exists postgis");
    expect(init).toContain("create extension if not exists pg_trgm");
  });

  it("indexes the geography column with the same expression the function uses", () => {
    expect(init).toContain("using gist ((st_setsrid(st_makepoint(lng, lat), 4326))::geography)");
  });

  it("exposes nearby_places as a stable function", () => {
    expect(init).toContain("create or replace function public.nearby_places");
    expect(init).toContain("language sql");
  });
});

describe("rls migration", () => {
  it("enables row level security on every table", () => {
    for (const table of ["places", "events", "media", "claims", "reports", "analytics_events"]) {
      expect(rls).toContain("alter table public." + table + " enable row level security");
    }
  });

  it("lets anonymous visitors read only live places", () => {
    expect(rls).toContain("live places are public");
    expect(rls).toContain("using (status = 'live')");
  });

  it("never grants anonymous users read access to claims", () => {
    expect(rls).not.toMatch(/grant select on[^;]*claims[^;]*to anon/);
  });
});
~~~

- [ ] **Step 3: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/migrations.test.ts"
Expected: FAIL — ENOENT, the migration files do not exist yet

- [ ] **Step 4: Write the init migration**

Create supabase/migrations/202612030001_init.sql:

~~~
create extension if not exists postgis;
create extension if not exists pg_trgm;

do $$ begin
  create type public.place_category as enum (
    'lodge', 'hotel', 'guest_house', 'motel', 'locale',
    'restaurant', 'bar', 'night_club', 'play_park', 'event', 'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.price_band as enum (
    'unknown', 'free', 'k1_50', 'k51_150', 'k151_300', 'k301_500', 'k500_plus'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.price_unit as enum (
    'per_night', 'per_person', 'per_meal', 'per_entry', 'session', 'per_table'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.place_status as enum ('draft', 'live', 'hidden', 'reported');
exception when duplicate_object then null; end $$;

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category public.place_category not null default 'other',
  name text not null,
  tagline text,
  description text,
  lat double precision not null,
  lng double precision not null,
  accuracy_m integer,
  area text,
  landmark text,
  address_text text,
  phone text,
  whatsapp text,
  price_band public.price_band not null default 'unknown',
  price_min integer,
  price_max integer,
  price_note text,
  price_unit public.price_unit,
  hours jsonb not null default '{}'::jsonb,
  attributes jsonb not null default '{}'::jsonb,
  details jsonb not null default '{}'::jsonb,
  owner_claimed boolean not null default false,
  claim_token_hash text,
  claimed_at timestamptz,
  status public.place_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists places_geog_gix
  on public.places using gist ((st_setsrid(st_makepoint(lng, lat), 4326))::geography);
create index if not exists places_category_idx on public.places (category);
create index if not exists places_status_idx on public.places (status);
create index if not exists places_price_band_idx on public.places (price_band);
create index if not exists places_name_trgm_idx on public.places using gin (name gin_trgm_ops);
create index if not exists places_attributes_gin_idx on public.places using gin (attributes);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  price_note text,
  ticket_url text,
  ticket_price integer,
  status text not null default 'draft' check (status in ('draft', 'live', 'past')),
  created_at timestamptz not null default now()
);

create index if not exists events_starts_at_idx on public.events (starts_at desc);
create index if not exists events_place_idx on public.events (place_id);

create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  thumb_path text,
  card_path text,
  full_path text,
  poster_path text,
  width integer,
  height integer,
  duration_ms integer,
  sort_order integer not null default 0,
  uploaded_at timestamptz not null default now()
);

create index if not exists media_place_idx on public.media (place_id);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  method text not null,
  evidence text,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places (id) on delete cascade,
  reason text not null,
  details text,
  reporter_token text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.analytics_events (
  id bigserial primary key,
  kind text not null,
  place_id uuid references public.places (id) on delete set null,
  target text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists analytics_kind_created_idx
  on public.analytics_events (kind, created_at desc);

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
      p_radius_m
    )
    and (p_categories is null or p.category = any (p_categories))
    and (p_query is null or p.name ilike '%' || p_query || '%')
  order by distance_m asc
  limit p_limit;
$fn$;
~~~

The function is security invoker on purpose. Row level security from the second migration then limits it to live places for anonymous callers, and the service role still sees everything.

- [ ] **Step 5: Write the RLS migration**

Create supabase/migrations/202612030002_rls.sql:

~~~
alter table public.places enable row level security;
alter table public.events enable row level security;
alter table public.media enable row level security;
alter table public.claims enable row level security;
alter table public.reports enable row level security;
alter table public.analytics_events enable row level security;

create policy "live places are public"
  on public.places for select
  to anon, authenticated
  using (status = 'live');

create policy "live events are public"
  on public.events for select
  to anon, authenticated
  using (status = 'live' and exists (
    select 1 from public.places p
    where p.id = place_id and p.status = 'live'
  ));

create policy "media of live places are public"
  on public.media for select
  to anon, authenticated
  using (exists (
    select 1 from public.places p
    where p.id = place_id and p.status = 'live'
  ));

create policy "anyone can report a place"
  on public.reports for insert
  to anon, authenticated
  with check (true);

create policy "anyone can record an event"
  on public.analytics_events for insert
  to anon, authenticated
  with check (true);

grant usage on schema public to anon, authenticated;
grant select on public.places, public.events, public.media to anon, authenticated;
grant insert on public.reports, public.analytics_events to anon, authenticated;
~~~

Claims, reports and analytics_events have no select policy and no select grant, so anonymous traffic cannot read them. All writes to places, media, events and claims go through the service role client in the admin routes, which bypasses row level security.

- [ ] **Step 6: Apply the migrations**

Option A, Supabase CLI:

~~~
cmd.exe /c "npm install -D supabase"
cmd.exe /c "npx supabase login"
cmd.exe /c "npx supabase link --project-ref <ref>"
cmd.exe /c "npx supabase db push"
~~~

Option B, the Supabase SQL editor: open the project, paste the contents of 202612030001_init.sql, run it, then paste 202612030002_rls.sql, run it. Both files are written to be idempotent, so re-running them is safe.

- [ ] **Step 7: Write the verification script**

Create scripts/db-verify.mjs:

~~~
import process from "node:process";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

async function probe(table, key, expectOk) {
  const response = await fetch(url + "/rest/v1/" + table + "?select=id&limit=1", {
    headers: { apikey: key, Authorization: "Bearer " + key }
  });
  const ok = response.ok;
  const label = table + " (" + (key === serviceKey ? "service" : "anon") + ")";
  if (ok === expectOk) {
    console.log("PASS  " + label + " returned " + response.status);
    return true;
  }
  console.error("FAIL  " + label + " returned " + response.status + ", expected " + (expectOk ? "success" : "denied"));
  return false;
}

const results = [];
results.push(await probe("places", serviceKey, true));
results.push(await probe("events", serviceKey, true));
results.push(await probe("media", serviceKey, true));
results.push(await probe("claims", serviceKey, true));
results.push(await probe("reports", serviceKey, true));
results.push(await probe("analytics_events", serviceKey, true));
results.push(await probe("places", anonKey, true));
results.push(await probe("media", anonKey, true));
results.push(await probe("events", anonKey, true));
results.push(await probe("claims", anonKey, false));
results.push(await probe("reports", anonKey, false));
results.push(await probe("analytics_events", anonKey, false));

if (results.some((ok) => !ok)) {
  console.error("Database verification failed");
  process.exit(1);
}
console.log("Database verification passed");
~~~

- [ ] **Step 8: Run the guard test and the verification script**

Run: cmd.exe /c "npx vitest run tests/unit/migrations.test.ts"
Expected: PASS, 9 tests

Run, from the repo root with .env.local loaded:

~~~
cmd.exe /c "node --env-file=.env.local scripts/db-verify.mjs"
~~~

Expected: 12 PASS lines and "Database verification passed"

If the anon reads of claims, reports or analytics_events succeed, the grants in the second migration were not applied. Re-run it.

- [ ] **Step 9: Commit**

~~~
git add supabase/migrations/202612030001_init.sql supabase/migrations/202612030002_rls.sql scripts/db-verify.mjs tests/unit/migrations.test.ts
git commit -m "feat: add PostGIS schema, RLS policies and database verification"
~~~

---

### Task 9: Supabase clients and repositories

**Files:**
- Create: src/lib/supabase/public.ts, src/lib/supabase/admin.ts, src/lib/supabase/places.ts, src/lib/supabase/media.ts, src/lib/supabase/events.ts
- Test: tests/unit/repositories.test.ts

**Interfaces:**
- Consumes: the schema from Task 8, and bandForRange from src/lib/price.ts
- Produces: createPublicClient(), createAdminClient(), NearbyPlace, applyPlaceFilters(places, filters), listNearbyPlaces(client, query), getPlaceBySlug(client, slug), getPlaceById(client, id), listMediaForPlaces(client, placeIds), insertPlace(client, draft), updatePlace(client, id, patch), setPlaceClaimToken(client, id, hash), markPlaceClaimed(client, id), listUpcomingEvents(client, from, to), listEventsForPlace(client, placeId)

- [ ] **Step 1: Write the failing repository test**

Create tests/unit/repositories.test.ts. It tests the pure filter logic without a database.

~~~
import { describe, expect, it } from "vitest";
import { applyPlaceFilters, type NearbyPlace } from "../../src/lib/supabase/places";

const base: NearbyPlace = {
  id: "1",
  slug: "manda-hills-lodge-1a2b3c",
  name: "Manda Hills Lodge",
  tagline: null,
  category: "lodge",
  lat: -15.4172,
  lng: 28.3745,
  price_band: "k51_150",
  price_min: 350,
  price_max: 600,
  price_unit: "per_night",
  price_note: null,
  area: "Kabulonga",
  landmark: "after the Manda Road turnoff",
  owner_claimed: true,
  hours: { thu: { open: "18:00", close: "03:00" } },
  attributes: { parking: true },
  distance_m: 3200
};

describe("applyPlaceFilters", () => {
  it("returns everything when no filters are set", () => {
    expect(applyPlaceFilters([base], { categories: [], priceBands: [], openNow: false, attributes: [] })).toHaveLength(1);
  });

  it("filters by category", () => {
    const out = applyPlaceFilters([base], { categories: ["bar"], priceBands: [], openNow: false, attributes: [] });
    expect(out).toHaveLength(0);
  });

  it("filters by price band using the range", () => {
    const out = applyPlaceFilters([base], { categories: [], priceBands: ["k1_50"], openNow: false, attributes: [] });
    expect(out).toHaveLength(0);
  });

  it("filters by attribute", () => {
    const out = applyPlaceFilters([base], { categories: [], priceBands: [], openNow: false, attributes: ["pool"] });
    expect(out).toHaveLength(0);
  });

  it("keeps places with unknown hours when open now is on", () => {
    const out = applyPlaceFilters(
      [{ ...base, hours: {} }],
      { categories: [], priceBands: [], openNow: true, attributes: [] }
    );
    expect(out).toHaveLength(1);
  });

  it("drops places that are closed when open now is on", () => {
    const out = applyPlaceFilters([base], { categories: [], priceBands: [], openNow: true, attributes: [] });
    expect(out.length).toBe(0);
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/repositories.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/supabase/places

- [ ] **Step 3: Create the clients**

src/lib/supabase/public.ts:

~~~
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

export function createPublicClient(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Missing Supabase public environment variables");
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}
~~~

src/lib/supabase/admin.ts:

~~~
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

export function createAdminClient(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase admin environment variables");
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}
~~~

- [ ] **Step 4: Implement src/lib/supabase/places.ts**

~~~
import type { SupabaseClient } from "@supabase/supabase-js";
import { isOpenAt } from "../hours";
import { priceMatchesSelection } from "../price";
import type { CategoryId, PriceBandId } from "../catalog";

export interface NearbyPlace {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  category: CategoryId;
  lat: number;
  lng: number;
  price_band: PriceBandId;
  price_min: number | null;
  price_max: number | null;
  price_unit: string | null;
  price_note: string | null;
  area: string | null;
  landmark: string | null;
  owner_claimed: boolean;
  hours: Record<string, { open: string; close: string }>;
  attributes: Record<string, boolean>;
  distance_m: number;
}

export interface PlaceFilters {
  categories: CategoryId[];
  priceBands: PriceBandId[];
  openNow: boolean;
  attributes: string[];
}

export function applyPlaceFilters(places: NearbyPlace[], filters: PlaceFilters): NearbyPlace[] {
  return places.filter((place) => {
    if (filters.categories.length > 0 && !filters.categories.includes(place.category)) return false;
    if (!priceMatchesSelection(place.price_min, place.price_max, filters.priceBands)) return false;
    if (filters.openNow && isOpenAt(place.hours, new Date()) === false) return false;
    for (const attribute of filters.attributes) {
      if (place.attributes[attribute] !== true) return false;
    }
    return true;
  });
}

export async function listNearbyPlaces(
  client: SupabaseClient,
  options: { lat: number; lng: number; radiusM: number; categories?: string[]; query?: string; limit?: number }
): Promise<NearbyPlace[]> {
  const { data, error } = await client.rpc("nearby_places", {
    p_lat: options.lat,
    p_lng: options.lng,
    p_radius_m: options.radiusM,
    p_categories: options.categories && options.categories.length > 0 ? options.categories : null,
    p_query: options.query && options.query.length > 0 ? options.query : null,
    p_limit: options.limit ?? 400
  });
  if (error) throw new Error("nearby_places failed: " + error.message);
  return (data ?? []) as NearbyPlace[];
}

export async function getPlaceBySlug(client: SupabaseClient, slug: string) {
  const { data, error } = await client.from("places").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error("getPlaceBySlug failed: " + error.message);
  return data;
}

export async function getPlaceById(client: SupabaseClient, id: string) {
  const { data, error } = await client.from("places").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("getPlaceById failed: " + error.message);
  return data;
}

export async function insertPlace(client: SupabaseClient, place: Record<string, unknown>) {
  const { data, error } = await client.from("places").insert(place).select().single();
  if (error) throw new Error("insertPlace failed: " + error.message);
  return data;
}

export async function updatePlace(client: SupabaseClient, id: string, patch: Record<string, unknown>) {
  const { data, error } = await client
    .from("places")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error("updatePlace failed: " + error.message);
  return data;
}

export async function setPlaceClaimToken(client: SupabaseClient, id: string, hash: string) {
  return updatePlace(client, id, { claim_token_hash: hash });
}

export async function markPlaceClaimed(client: SupabaseClient, id: string) {
  return updatePlace(client, id, { owner_claimed: true, claimed_at: new Date().toISOString() });
}
~~~

- [ ] **Step 5: Implement src/lib/supabase/media.ts and events.ts**

src/lib/supabase/media.ts:

~~~
import type { SupabaseClient } from "@supabase/supabase-js";

export interface MediaRow {
  id: string;
  place_id: string;
  kind: "photo" | "video";
  thumb_path: string | null;
  card_path: string | null;
  full_path: string | null;
  poster_path: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  sort_order: number;
}

export async function listMediaForPlaces(client: SupabaseClient, placeIds: string[]): Promise<MediaRow[]> {
  if (placeIds.length === 0) return [];
  const { data, error } = await client
    .from("media")
    .select("*")
    .in("place_id", placeIds)
    .order("sort_order", { ascending: true });
  if (error) throw new Error("listMediaForPlaces failed: " + error.message);
  return (data ?? []) as MediaRow[];
}
~~~

src/lib/supabase/events.ts:

~~~
import type { SupabaseClient } from "@supabase/supabase-js";

export interface EventRow {
  id: string;
  place_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  price_note: string | null;
  ticket_url: string | null;
  ticket_price: number | null;
  status: string;
}

export async function listUpcomingEvents(client: SupabaseClient, from: Date, to: Date): Promise<EventRow[]> {
  const { data, error } = await client
    .from("events")
    .select("*")
    .eq("status", "live")
    .gte("starts_at", from.toISOString())
    .lte("starts_at", to.toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw new Error("listUpcomingEvents failed: " + error.message);
  return (data ?? []) as EventRow[];
}

export async function listEventsForPlace(client: SupabaseClient, placeId: string): Promise<EventRow[]> {
  const { data, error } = await client
    .from("events")
    .select("*")
    .eq("place_id", placeId)
    .eq("status", "live")
    .order("starts_at", { ascending: true });
  if (error) throw new Error("listEventsForPlace failed: " + error.message);
  return (data ?? []) as EventRow[];
}
~~~

- [ ] **Step 6: Run the test and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/repositories.test.ts"
Expected: PASS, 6 tests

- [ ] **Step 7: Commit**

~~~
git add src/lib/supabase/public.ts src/lib/supabase/admin.ts src/lib/supabase/places.ts src/lib/supabase/media.ts src/lib/supabase/events.ts tests/unit/repositories.test.ts
git commit -m "feat: add Supabase clients and place, media and event repositories"
~~~

---

### Task 10: Public read API

**Files:**
- Create: src/app/api/places/route.ts, src/app/api/places/[slug]/route.ts, src/app/api/events/route.ts, src/lib/place-params.ts

> **AMENDMENT (plan correction, 2026-12-05).** The brief puts parsePlaceParams inside src/app/api/places/route.ts so the test can import it. Next.js forbids a route file from exporting anything other than its HTTP methods and its route config, and the build fails with a type error on the generated route check. So parsePlaceParams and the PlaceParams interface live in a new src/lib/place-params.ts, the route imports them from there, and tests/unit/api-params.test.ts imports from ../../src/lib/place-params.
- Test: tests/unit/api-params.test.ts

**Interfaces:**
- Consumes: listNearbyPlaces, applyPlaceFilters, getPlaceBySlug, listMediaForPlaces, listUpcomingEvents, listEventsForPlace from Task 9
- Produces: GET /api/places?lat=&lng=&radius=&categories=&price=&openNow=&q=&attributes= returning { places: NearbyPlace[], count: number }; GET /api/places/[slug] returning { place, media, events }; GET /api/events?from=&to= returning { events: EventRow[] }

- [ ] **Step 1: Write the failing parameter test**

Create tests/unit/api-params.test.ts:

~~~
import { describe, expect, it } from "vitest";
import { parsePlaceParams } from "../../src/app/api/places/route";

describe("parsePlaceParams", () => {
  it("falls back to Lusaka centre when coordinates are missing", () => {
    const params = parsePlaceParams(new URLSearchParams(""));
    expect(params.lat).toBeCloseTo(-15.3875, 4);
    expect(params.lng).toBeCloseTo(28.3228, 4);
  });

  it("reads coordinates, radius and filters", () => {
    const query = new URLSearchParams("lat=-15.4&lng=28.3&radius=3000&categories=bar,restaurant&price=k1_50&openNow=true&q=lodge");
    const params = parsePlaceParams(query);
    expect(params.lat).toBeCloseTo(-15.4, 4);
    expect(params.radiusM).toBe(3000);
    expect(params.categories).toEqual(["bar", "restaurant"]);
    expect(params.priceBands).toEqual(["k1_50"]);
    expect(params.openNow).toBe(true);
    expect(params.query).toBe("lodge");
  });

  it("clamps the radius and rejects nonsense coordinates", () => {
    const params = parsePlaceParams(new URLSearchParams("lat=999&lng=999&radius=999999"));
    expect(params.radiusM).toBeLessThanOrEqual(50000);
    expect(params.lat).toBeCloseTo(-15.3875, 4);
  });

  it("ignores unknown categories and price bands", () => {
    const params = parsePlaceParams(new URLSearchParams("categories=bar,spaceship&price=k1_50,free_money"));
    expect(params.categories).toEqual(["bar"]);
    expect(params.priceBands).toEqual(["k1_50"]);
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/api-params.test.ts"
Expected: FAIL — Cannot find module ../../src/app/api/places/route

- [ ] **Step 3: Implement the places route**

Create src/app/api/places/route.ts:

~~~
import { NextResponse } from "next/server";
import { LUSAKA_CENTER, MAX_RADIUS_M } from "../../../lib/geo";
import { CATEGORIES, PRICE_BANDS, type CategoryId, type PriceBandId } from "../../../lib/catalog";
import { applyPlaceFilters, listNearbyPlaces } from "../../../lib/supabase/places";
import { createPublicClient } from "../../../lib/supabase/public";

const categoryIds = new Set<string>(CATEGORIES.map((c) => c.id));
const priceBandIds = new Set<string>(PRICE_BANDS.map((b) => b.id));

export interface PlaceParams {
  lat: number;
  lng: number;
  radiusM: number;
  categories: CategoryId[];
  priceBands: PriceBandId[];
  attributes: string[];
  openNow: boolean;
  query?: string;
}

export function parsePlaceParams(search: URLSearchParams): PlaceParams {
  const rawLat = Number(search.get("lat"));
  const rawLng = Number(search.get("lng"));
  const lat = Number.isFinite(rawLat) && rawLat >= -18.6 && rawLat <= -8 ? rawLat : LUSAKA_CENTER.lat;
  const lng = Number.isFinite(rawLng) && rawLng >= 21.9 && rawLng <= 34.1 ? rawLng : LUSAKA_CENTER.lng;
  const rawRadius = Number(search.get("radius"));
  const radiusM = Number.isFinite(rawRadius) && rawRadius > 0 ? Math.min(rawRadius, MAX_RADIUS_M) : 5000;

  const categories = (search.get("categories") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => categoryIds.has(value)) as CategoryId[];

  const priceBands = (search.get("price") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => priceBandIds.has(value)) as PriceBandId[];

  const attributes = (search.get("attributes") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  const query = search.get("q")?.trim();

  return {
    lat,
    lng,
    radiusM,
    categories,
    priceBands,
    attributes,
    openNow: search.get("openNow") === "true",
    query: query && query.length > 0 ? query : undefined
  };
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const params = parsePlaceParams(search);
  try {
    const client = createPublicClient();
    const places = await listNearbyPlaces(client, {
      lat: params.lat,
      lng: params.lng,
      radiusM: params.radiusM,
      categories: params.categories,
      query: params.query
    });
    const filtered = applyPlaceFilters(places, {
      categories: params.categories,
      priceBands: params.priceBands,
      openNow: params.openNow,
      attributes: params.attributes
    });
    return NextResponse.json({ places: filtered, count: filtered.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message, places: [], count: 0 }, { status: 500 });
  }
}
~~~

- [ ] **Step 4: Implement the single place and events routes**

Create src/app/api/places/[slug]/route.ts:

~~~
import { NextResponse } from "next/server";
import { getPlaceBySlug } from "../../../../lib/supabase/places";
import { listMediaForPlaces } from "../../../../lib/supabase/media";
import { listEventsForPlace } from "../../../../lib/supabase/events";
import { createPublicClient } from "../../../../lib/supabase/public";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  try {
    const client = createPublicClient();
    const place = await getPlaceBySlug(client, slug);
    if (!place) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const media = await listMediaForPlaces(client, [place.id]);
    const events = await listEventsForPlace(client, place.id);
    return NextResponse.json({ place, media, events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
~~~

Create src/app/api/events/route.ts:

~~~
import { NextResponse } from "next/server";
import { listUpcomingEvents } from "../../../lib/supabase/events";
import { createPublicClient } from "../../../lib/supabase/public";

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const from = search.get("from") ? new Date(search.get("from") as string) : new Date();
  const to = search.get("to") ? new Date(search.get("to") as string) : new Date(Date.now() + 14 * 86400000);
  try {
    const client = createPublicClient();
    const events = await listUpcomingEvents(client, from, to);
    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message, events: [] }, { status: 500 });
  }
}
~~~

- [ ] **Step 5: Run the test and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/api-params.test.ts"
Expected: PASS, 4 tests

- [ ] **Step 6: Commit**

~~~
git add src/app/api/places/route.ts src/app/api/places/[slug]/route.ts src/app/api/events/route.ts tests/unit/api-params.test.ts
git commit -m "feat: add public read API for nearby places, listings and events"
~~~

### Task 11: Basemap — PMTiles extract, storage hosting and MapLibre style

**Files:**
- Create: scripts/inspect-pmtiles.mjs, public/styles/nearu.json

> **AMENDMENT (2026-12-05, updated 2026-12-08).** This task was carried out in full, and the basemap is now LIVE. What actually happened differs from the original plan in three ways, all of them corrections.
> 1. **The basemap is hosted in Supabase Storage, not Cloudflare R2.** The whole Greater Lusaka extract is 6.3 MB, which Supabase Storage serves with correct byte range support and permissive CORS, and R2 was not enabled on the account. A second bucket called basemap holds nearu-lusaka.pmtiles and the glyph fonts. scripts/upload-basemap.mjs creates the bucket, uploads the file and proves that a range request answers 206 with the right bytes.
> 2. **The real source layer names are not the ones the provisional list guessed.** The extract contains boundaries, buildings, earth, landcover, landuse, places, pois, roads and water. There is no land layer. The ground is drawn from earth, and the style also has to gate the zoom sensitive layers on the min_zoom property the features carry. scripts/inspect-tile.mjs prints the real attribute keys of a tile, and scripts/pmtiles-layers.json is now generated from the extract rather than guessed.
> 3. **The font stack is named with a space.** The fonts live at basemaps-assets/fonts/Noto Sans Regular/, so the style asks for ["Noto Sans Regular"], not ["NotoSans-Regular"]. The glyphs url carries the token __NEARU_GLYPHS__ and the map component replaces it at runtime from NEXT_PUBLIC_PMTILES_URL, so the storage host is only known in one place.
> The extract was taken at max zoom 14, not 12, because the same file serves the online map and the offline pack, and z12 would make the online map blocky. At 6.3 MB the whole basemap is still small enough to cache offline on a metered connection.

> **AMENDMENT (plan correction, 2026-12-05).** Two changes to this task.
> 1. Extract at **max zoom 14**: tools\pmtiles.exe extract https://build.protomaps.com/<planet-date>.pmtiles nearu-lusaka.pmtiles --bbox=28.05,-15.75,28.80,-15.15 --minzoom=6 --maxzoom=14. The result is 6.3 MB, which is small enough to cache offline and detailed enough for the online map.
> 2. The style glyphs are served by us out of Supabase Storage. The font ranges come from https://protomaps.github.io/basemaps-assets/fonts/Noto%20Sans%20Regular/0-255.pbf and 256-511.pbf, and scripts/upload-fonts.mjs puts them in the basemap bucket under fonts/Noto Sans Regular/.
- Create: scripts/pmtiles-layers.json (committed snapshot of the source-layer names)
- Test: tests/unit/map-style.test.ts

**Interfaces:**
- Consumes: LUSAKA_BBOX and tileUrlsForBbox from src/lib/geo.ts
- Produces: public/styles/nearu.json, a MapLibre style whose single source is a pmtiles source pointing at the PMTiles file in Supabase Storage. The map component in Task 12 loads that style by path and patches the source and glyph hosts at runtime.

- [ ] **Step 1: Get the pmtiles CLI**

The CLI is a Go binary. From https://github.com/protomaps/go-pmtiles/releases/latest (v1.31.2 at the time of writing), download the Windows asset and save it as tools/pmtiles.exe. Confirm it runs:

~~~
cmd.exe /c "tools\pmtiles.exe --help"
~~~

- [ ] **Step 2: Extract Greater Lusaka from the Protomaps planet build**

The Protomaps planet file is published daily at https://build.protomaps.com/YYYYMMDD.pmtiles, with no dashes in the date. For example https://build.protomaps.com/20261208.pmtiles is the build for 8 December 2026. It is around 140 GB, but the extraction below pulls only the byte ranges for our bounding box, so the whole planet is never downloaded. The pmtiles CLI flags are spelled WITHOUT a hyphen: --minzoom and --maxzoom, not --min-zoom and --max-zoom. The Windows binary is at https://github.com/protomaps/go-pmtiles/releases/latest and is copied to tools/pmtiles.exe. Then extract our bounding box:

~~~
cmd.exe /c "tools\pmtiles.exe extract https://build.protomaps.com/<planet-date>.pmtiles nearu-lusaka.pmtiles --bbox=28.05,-15.75,28.80,-15.15 --minzoom=6 --maxzoom=14"
~~~

Confirm the output exists and is not tiny:

~~~
cmd.exe /c "dir nearu-lusaka.pmtiles"
~~~

If https://build.protomaps.com/ is unreachable, fall back to a MapTiler free account: set NEXT_PUBLIC_MAPTILER_KEY in .env.local, replace the pmtiles source in public/styles/nearu.json with a raster source, and note the fallback in the commit message. Everything downstream is unchanged because the map component reads the style file, not a tile provider. This has not been needed: the extract was taken from the 8 December 2026 build and uploaded to Supabase Storage.

- [ ] **Step 3: Host the extract on R2**

~~~
cmd.exe /c "npx wrangler r2 bucket create nearu-tiles"
cmd.exe /c "npx wrangler r2 object put nearu-tiles/nearu-lusaka.pmtiles --file=nearu-lusaka.pmtiles --content-type=application/vnd.pmtiles"
~~~

In the Cloudflare dashboard, open the nearu-tiles bucket, enable public access, and copy its public URL. Set that URL in .env.local and in the Cloudflare dashboard as NEXT_PUBLIC_PMTILES_URL.

- [ ] **Step 4: Discover the real source-layer names**

Create scripts/inspect-pmtiles.mjs:

~~~
import { writeFileSync } from "node:fs";
import { PMTiles } from "pmtiles";

const remote = process.env.NEXT_PUBLIC_PMTILES_URL;

async function main() {
  if (!remote) {
    console.error("Set NEXT_PUBLIC_PMTILES_URL before running this script");
    process.exit(1);
  }
  const tiles = new PMTiles(remote);
  const header = await tiles.getHeader();
  const metadata = await tiles.getMetadata();
  const layers = (metadata?.vector_layers ?? []).map((layer) => layer.id).sort();
  writeFileSync("scripts/pmtiles-layers.json", JSON.stringify(layers, null, 2) + "\n");
  console.log("tile count:", header?.tileCount);
  console.log("layers:", layers.join(", "));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
~~~

Run: cmd.exe /c "node --env-file=.env.local scripts/inspect-pmtiles.mjs"
Expected: a layer list, and scripts/pmtiles-layers.json written. If the layer list is empty, the extract is wrong; go back to Step 2.

- [ ] **Step 5: Author the MapLibre style**

Write public/styles/nearu.json using the exact source-layer names from scripts/pmtiles-layers.json. The Protomaps basemap schema uses source layers named land, water, roads, buildings, boundaries, places and pois. Build the style with these layers:

~~~
{
  "version": 8,
  "name": "Nearu",
  "glyphs": "https://tiles.nearu.app/fonts/{fontstack}/{range}.pbf",
  "sources": {
    "nearu": {
      "type": "pmtiles",
      "url": "pmtiles://tiles.nearu.app/nearu-tiles/nearu-lusaka.pmtiles"
    }
  },
  "layers": [
    { "id": "background", "type": "background", "paint": { "background-color": "#EEF1F0" } },
    {
      "id": "land",
      "type": "fill",
      "source": "nearu",
      "source-layer": "land",
      "paint": { "fill-color": "#F6F7F5" }
    },
    {
      "id": "water",
      "type": "fill",
      "source": "nearu",
      "source-layer": "water",
      "paint": { "fill-color": "#BFD9E4" }
    },
    {
      "id": "roads",
      "type": "line",
      "source": "nearu",
      "source-layer": "roads",
      "paint": {
        "line-color": "#D8DEDA",
        "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.5, 14, 4]
      }
    },
    {
      "id": "place-labels",
      "type": "symbol",
      "source": "nearu",
      "source-layer": "places",
      "layout": {
        "text-field": ["get", "name"],
        "text-size": 12,
        "text-font": ["Noto Sans Regular"]
      },
      "paint": { "text-color": "#5C6B67" }
    }
  ]
}
~~~

The source-layer values must match Step 4 exactly. If the discovered names differ, adjust the style to the discovered names and record the difference in the commit message.

- [ ] **Step 6: Write the failing style test**

Create tests/unit/map-style.test.ts:

~~~
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const style = JSON.parse(readFileSync("public/styles/nearu.json", "utf8"));
const known = JSON.parse(readFileSync("scripts/pmtiles-layers.json", "utf8")) as string[];

describe("map style", () => {
  it("is a valid version 8 style", () => {
    expect(style.version).toBe(8);
    expect(Array.isArray(style.layers)).toBe(true);
  });

  it("has exactly one pmtiles source", () => {
    const sources = Object.values(style.sources) as { type: string; url: string }[];
    expect(sources.length).toBe(1);
    expect(sources[0].type).toBe("pmtiles");
    expect(sources[0].url.startsWith("pmtiles://")).toBe(true);
  });

  it("only references source layers that exist in the extract", () => {
    const used = style.layers
      .map((layer: { "source-layer"?: string }) => layer["source-layer"])
      .filter((name: string | undefined): name is string => Boolean(name));
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      expect(known).toContain(name);
    }
  });

  it("has a background so the map is never blank white", () => {
    expect(style.layers[0].id).toBe("background");
  });
});
~~~

- [ ] **Step 7: Run the test and watch it pass**

Run: cmd.exe /c "npx vitest run tests/unit/map-style.test.ts"
Expected: PASS, 4 tests. If the source-layer test fails, fix the style to match scripts/pmtiles-layers.json.

- [ ] **Step 8: Commit**

~~~
git add scripts/inspect-pmtiles.mjs scripts/pmtiles-layers.json public/styles/nearu.json tests/unit/map-style.test.ts
git commit -m "feat: add self-hosted Protomaps basemap style for Greater Lusaka"
~~~

Do not commit nearu-lusaka.pmtiles. It lives in R2 and is already covered by .gitignore.

---

### Task 12: Map-first home page

**Files:**
- Create: src/components/map/NearuMap.tsx, src/components/map/FilterSheet.tsx, src/components/map/PlaceList.tsx, src/components/map/HomeClient.tsx

> **AMENDMENT (plan correction, 2026-12-05).** The map must not load /styles/nearu.json by URL. The R2 public host for the PMTiles file is not known yet, so the style ships with the placeholder source url pmtiles://nearu.invalid/nearu-lusaka.pmtiles. In NearuMap: import the style JSON directly, read NEXT_PUBLIC_PMTILES_URL, replace the placeholder with pmtiles:// followed by that host with its http scheme stripped, and pass the resulting style OBJECT to maplibregl.Map as the style option. MapLibre accepts a style object as well as a style URL. Do not fetch /styles/nearu.json at runtime.
> The visual check at the end of this task is deferred: the basemap extract does not exist yet, so the map cannot render tiles. Verify instead that the dev server serves the page, the map container mounts, the style object is accepted, and no request is made to a placeholder host. The owner re-runs the visual check after the R2 upload.

> **AMENDMENT (plan correction, 2026-12-05).** The NearuMap code above recreates the map on every filter change, because the creation effect lists places and onSelect as dependencies. Fix it before writing the file. Keep a const latest = useRef({ places, onSelect }) that a small effect updates; read latest.current.places and latest.current.onSelect inside the click handler; create the map in an effect with an empty dependency array; and add a separate effect that calls instance.setCenter([center.lng, center.lat]) when center changes. The map must be created once and must never be torn down by a filter change.
- Modify: src/app/page.tsx, src/app/globals.css

**Interfaces:**
- Consumes: /api/places from Task 10, public/styles/nearu.json from Task 11, categoryById and priceBandLabel from the catalog, formatPrice from the price module
- Produces: the public home page at /. HomeClient owns the location, filter and fetch state; NearuMap is a presentational map that takes places and an onSelect callback.

- [ ] **Step 1: Write the NearuMap component**

Create src/components/map/NearuMap.tsx:

~~~
"use client";

import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { NearbyPlace } from "../../lib/supabase/places";
import { categoryById } from "../../lib/catalog";

const protocol = new Protocol();
maplibregl.addProtocol("pmtiles", protocol.tile);

interface Props {
  places: NearbyPlace[];
  center: { lat: number; lng: number };
  onSelect: (place: NearbyPlace) => void;
}

export function NearuMap({ places, center, onSelect }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!container.current || map.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: "/styles/nearu.json",
      center: [center.lng, center.lat],
      zoom: 12.5,
      attributionControl: false
    });
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    instance.addSource("places", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] }
    });
    instance.addLayer({
      id: "place-dots",
      type: "circle",
      source: "places",
      paint: {
        "circle-radius": 6,
        "circle-color": [
          "match",
          ["get", "category"],
          "restaurant", "#C2410C",
          "bar", "#9F1239",
          "night_club", "#7E22CE",
          "play_park", "#15803D",
          "lodge", "#0E7C66",
          "#0E7C66"
        ],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#FFFFFF"
      }
    });
    instance.on("click", "place-dots", (event) => {
      const feature = event.features?.[0];
      if (!feature) return;
      const id = feature.properties?.id as string;
      const match = places.find((place) => place.id === id);
      if (match) onSelect(match);
    });
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, [center, onSelect, places]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const source = instance.getSource("places") as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    source.setData({
      type: "FeatureCollection",
      features: places.map((place) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [place.lng, place.lat] },
        properties: {
          id: place.id,
          category: place.category,
          label: categoryById(place.category).label
        }
      }))
    });
  }, [places]);

  return <div ref={container} style={{ position: "absolute", inset: 0 }} />;
}
~~~

- [ ] **Step 2: Write the filter sheet**

Create src/components/map/FilterSheet.tsx:

~~~
"use client";

import { ATTRIBUTES, CATEGORIES, PRICE_BANDS, type CategoryId, type PriceBandId } from "../../lib/catalog";

export interface FilterState {
  categories: CategoryId[];
  priceBands: PriceBandId[];
  attributes: string[];
  openNow: boolean;
  radiusKm: number;
}

interface Props {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
}

export function FilterSheet({ filters, onChange }: Props) {
  const toggleCategory = (id: CategoryId) => {
    const next = filters.categories.includes(id)
      ? filters.categories.filter((value) => value !== id)
      : [...filters.categories, id];
    onChange({ ...filters, categories: next });
  };

  const togglePrice = (id: PriceBandId) => {
    const next = filters.priceBands.includes(id)
      ? filters.priceBands.filter((value) => value !== id)
      : [...filters.priceBands, id];
    onChange({ ...filters, priceBands: next });
  };

  const toggleAttribute = (id: string) => {
    const next = filters.attributes.includes(id)
      ? filters.attributes.filter((value) => value !== id)
      : [...filters.attributes, id];
    onChange({ ...filters, attributes: next });
  };

  return (
    <div className="filters">
      <div className="filters-row" role="group" aria-label="Category">
        {CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={filters.categories.includes(category.id)}
            onClick={() => toggleCategory(category.id)}
            style={{
              border: "1px solid #E2E7E5",
              borderRadius: 999,
              padding: "6px 12px",
              background: filters.categories.includes(category.id) ? category.color : "#fff",
              color: filters.categories.includes(category.id) ? "#fff" : "#16211E"
            }}
          >
            {category.label}
          </button>
        ))}
      </div>

      <div className="filters-row" role="group" aria-label="Price">
        {PRICE_BANDS.filter((band) => band.id !== "unknown").map((band) => (
          <button
            key={band.id}
            type="button"
            aria-pressed={filters.priceBands.includes(band.id)}
            onClick={() => togglePrice(band.id)}
          >
            {band.label}
          </button>
        ))}
      </div>

      <div className="filters-row" role="group" aria-label="Facilities">
        {ATTRIBUTES.map((attribute) => (
          <button
            key={attribute.id}
            type="button"
            aria-pressed={filters.attributes.includes(attribute.id)}
            onClick={() => toggleAttribute(attribute.id)}
          >
            {attribute.label}
          </button>
        ))}
      </div>

      <label>
        <input
          type="checkbox"
          checked={filters.openNow}
          onChange={(event) => onChange({ ...filters, openNow: event.target.checked })}
        />
        Open now
      </label>

      <label>
        Within {filters.radiusKm} km
        <input
          type="range"
          min={1}
          max={25}
          step={1}
          value={filters.radiusKm}
          onChange={(event) => onChange({ ...filters, radiusKm: Number(event.target.value) })}
        />
      </label>
    </div>
  );
}
~~~

- [ ] **Step 3: Write the place list**

Create src/components/map/PlaceList.tsx:

~~~
"use client";

import type { NearbyPlace } from "../../lib/supabase/places";
import { categoryLabel } from "../../lib/catalog";
import { formatPrice } from "../../lib/price";
import { isOpenAt, nextOpenLabel } from "../../lib/hours";

interface Props {
  places: NearbyPlace[];
  onSelect: (place: NearbyPlace) => void;
}

export function PlaceList({ places, onSelect }: Props) {
  if (places.length === 0) {
    return (
      <div className="place-list empty">
        <p>Nothing here yet.</p>
        <p>Are you the owner of a place in this area? Send us a message and we will put it on the map.</p>
      </div>
    );
  }

  return (
    <ul className="place-list">
      {places.map((place) => {
        const open = isOpenAt(place.hours, new Date());
        const status = open === null ? null : open ? "Open now" : nextOpenLabel(place.hours, new Date());
        return (
          <li key={place.id}>
            <button type="button" onClick={() => onSelect(place)}>
              <span className="place-name">
                {place.name}
                {place.owner_claimed ? <span title="Listed by owner">✓</span> : null}
              </span>
              <span className="place-meta">
                {categoryLabel(place.category)} · {formatPrice(place.price_min, place.price_max, place.price_unit)}
              </span>
              <span className="place-meta">
                {status ?? ""}
                {place.distance_m != null ? " · " + (place.distance_m / 1000).toFixed(1) + " km" : ""}
              </span>
              {place.landmark ? <span className="place-meta">{place.landmark}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
~~~

The empty state is the zero-listing recruitment surface described in the spec: a category with nothing in it invites the next owner to send a message.

- [ ] **Step 4: Write the home client and swap the page**

Create src/components/map/HomeClient.tsx:

~~~
"use client";

import { useCallback, useEffect, useState } from "react";
import { LUSAKA_CENTER } from "../../lib/geo";
import type { NearbyPlace } from "../../lib/supabase/places";
import { NearuMap } from "./NearuMap";
import { FilterSheet, type FilterState } from "./FilterSheet";
import { PlaceList } from "./PlaceList";

const initialFilters: FilterState = {
  categories: [],
  priceBands: [],
  attributes: [],
  openNow: false,
  radiusKm: 5
};

export function HomeClient() {
  const [position, setPosition] = useState(LUSAKA_CENTER);
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (result) => setPosition({ lat: result.coords.latitude, lng: result.coords.longitude }),
      () => setPosition(LUSAKA_CENTER),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      lat: String(position.lat),
      lng: String(position.lng),
      radius: String(filters.radiusKm * 1000),
      openNow: String(filters.openNow)
    });
    if (filters.categories.length > 0) query.set("categories", filters.categories.join(","));
    if (filters.priceBands.length > 0) query.set("price", filters.priceBands.join(","));
    if (filters.attributes.length > 0) query.set("attributes", filters.attributes.join(","));

    setLoading(true);
    fetch("/api/places?" + query.toString(), { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        setPlaces(data.places ?? []);
        setError(null);
      })
      .catch((cause) => {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError("Could not load places near you.");
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [position, filters]);

  const handleSelect = useCallback((place: NearbyPlace) => {
    window.location.href = "/p/" + place.slug;
  }, []);

  return (
    <main className="home">
      <div className="map-wrap">
        <NearuMap places={places} center={position} onSelect={handleSelect} />
      </div>
      <section className="panel">
        <h1>What&apos;s around you</h1>
        <FilterSheet filters={filters} onChange={setFilters} />
        {loading ? <p>Loading places…</p> : null}
        {error ? <p role="alert">{error}</p> : null}
        <PlaceList places={places} onSelect={handleSelect} />
      </section>
    </main>
  );
}
~~~

Replace src/app/page.tsx with:

~~~
import { HomeClient } from "../components/map/HomeClient";

export default function Home() {
  return <HomeClient />;
}
~~~

Append these styles to src/app/globals.css:

~~~
.home { display: flex; flex-direction: column; height: 100dvh; }
.map-wrap { position: relative; height: 45dvh; }
.panel { flex: 1; overflow-y: auto; padding: 16px; background: var(--page); }
.filters-row { display: flex; gap: 8px; overflow-x: auto; padding: 6px 0; }
.filters-row button { white-space: nowrap; }
.place-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.place-list button { width: 100%; text-align: left; display: grid; gap: 4px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 12px; }
.place-name { font-weight: 600; }
.place-meta { color: var(--muted); font-size: 13px; }
.place-list.empty { padding: 24px; background: var(--surface); border: 1px dashed var(--line); border-radius: 12px; }
~~~

- [ ] **Step 5: Verify manually and commit**

Run: cmd.exe /c "npm run dev"
Open http://localhost:3000. Confirm the map renders the Protomaps basemap, the location prompt appears, and the list loads. With no listings yet the list shows the empty state, which is correct at this stage.

Stop the dev server with Ctrl+C in the terminal that owns it, then:

~~~
git add src/components/map/NearuMap.tsx src/components/map/FilterSheet.tsx src/components/map/PlaceList.tsx src/components/map/HomeClient.tsx src/app/page.tsx src/app/globals.css
git commit -m "feat: add map-first home page with filters and place list"
~~~

---

### Task 13: Listing detail page and contact actions

**Files:**
- Create: src/lib/whatsapp.ts, src/components/listing/PhotoCarousel.tsx, src/components/listing/PriceTag.tsx, src/components/listing/HoursRow.tsx, src/components/listing/ActionBar.tsx, src/components/listing/ClaimPanel.tsx, src/app/p/[slug]/page.tsx
- Test: tests/unit/whatsapp.test.ts

**Interfaces:**
- Consumes: getPlaceBySlug, listMediaForPlaces, listEventsForPlace from Task 9; formatPrice, isOpenAt, nextOpenLabel, formatHours; categoryLabel, priceUnitLabel
- Produces: whatsappLink(number, text), callLink(number), directionsLink(lat, lng), shareLink(url, text), claimLink(placeId), mediaUrl(bucket, path). The page at /p/[slug] renders one place with its media, hours, price and action buttons.

- [ ] **Step 1: Write the failing link test**

Create tests/unit/whatsapp.test.ts:

~~~
import { describe, expect, it } from "vitest";
import {
  callLink,
  claimLink,
  directionsLink,
  shareLink,
  whatsappLink
} from "../../src/lib/whatsapp";

describe("outbound links", () => {
  it("builds a whatsapp deep link", () => {
    const link = whatsappLink("+260971234567", "Hello Nearu");
    expect(link).toBe("https://wa.me/260971234567?text=Hello%20Nearu");
  });

  it("strips formatting from the number", () => {
    expect(whatsappLink("+260 971 234 567", "hi")).toContain("wa.me/260971234567");
  });

  it("builds a tel link", () => {
    expect(callLink("+260971234567")).toBe("tel:+260971234567");
  });

  it("builds a directions link with the coordinate", () => {
    expect(directionsLink(-15.4172, 28.3745)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=-15.4172,28.3745"
    );
  });

  it("builds a whatsapp share link", () => {
    expect(shareLink("https://nearu.app/p/x", "Look at this")).toContain("wa.me/?text=");
  });

  it("builds a claim link that names the listing", () => {
    expect(claimLink("abc-123")).toContain("abc-123");
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/whatsapp.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/whatsapp

- [ ] **Step 3: Implement src/lib/whatsapp.ts**

~~~
const NEARU_NUMBER = process.env.NEXT_PUBLIC_NEARU_WHATSAPP ?? "";

export function whatsappLink(number: string, text: string): string {
  const digits = number.replace(/[^0-9]/g, "");
  return "https://wa.me/" + digits + "?text=" + encodeURIComponent(text);
}

export function callLink(number: string): string {
  return "tel:" + number;
}

export function directionsLink(lat: number, lng: number): string {
  return "https://www.google.com/maps/dir/?api=1&destination=" + lat + "," + lng;
}

export function shareLink(url: string, text: string): string {
  return "https://wa.me/?text=" + encodeURIComponent(text + " " + url);
}

export function claimLink(placeId: string): string {
  return whatsappLink(
    NEARU_NUMBER,
    "I want to claim the Nearu listing " + placeId + ". Please send me an edit link."
  );
}

export function mediaUrl(bucket: string, path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return base + "/storage/v1/object/public/" + bucket + "/" + path;
}
~~~

- [ ] **Step 4: Write the listing components**

Create src/components/listing/PhotoCarousel.tsx:

~~~
"use client";

import { useState } from "react";
import type { MediaRow } from "../../lib/supabase/media";
import { mediaUrl } from "../../lib/whatsapp";

interface Props {
  media: MediaRow[];
  bucket: string;
  alt: string;
}

export function PhotoCarousel({ media, bucket, alt }: Props) {
  const [index, setIndex] = useState(0);
  const photos = media.filter((item) => item.kind === "photo");
  if (photos.length === 0) {
    return <div className="carousel empty">No photos yet</div>;
  }
  const current = photos[Math.min(index, photos.length - 1)];
  const src = mediaUrl(bucket, current.full_path ?? current.card_path);
  return (
    <div className="carousel">
      {src ? <img src={src} alt={alt} loading="eager" /> : null}
      {photos.length > 1 ? (
        <div className="carousel-nav">
          <button type="button" onClick={() => setIndex((index - 1 + photos.length) % photos.length)}>
            Previous
          </button>
          <span>{index + 1} / {photos.length}</span>
          <button type="button" onClick={() => setIndex((index + 1) % photos.length)}>
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
~~~

Create src/components/listing/PriceTag.tsx:

~~~
import { formatPrice } from "../../lib/price";

interface Props {
  min: number | null;
  max: number | null;
  unit: string | null;
}

export function PriceTag({ min, max, unit }: Props) {
  return <p className="price-tag">{formatPrice(min, max, unit)}</p>;
}
~~~

Create src/components/listing/HoursRow.tsx:

~~~
import { formatHours, isOpenAt, nextOpenLabel, type WeekHours } from "../../lib/hours";

interface Props {
  hours: WeekHours;
}

export function HoursRow({ hours }: Props) {
  const open = isOpenAt(hours, new Date());
  const summary = formatHours(hours);
  if (!summary) return <p className="hours">Hours not listed</p>;
  return (
    <div className="hours">
      <p>{summary}</p>
      <p className="hours-status">
        {open === null ? "Hours not listed" : open ? "Open now" : nextOpenLabel(hours, new Date())}
      </p>
    </div>
  );
}
~~~

Create src/components/listing/ActionBar.tsx:

~~~
"use client";

import { callLink, claimLink, directionsLink, shareLink, whatsappLink } from "../../lib/whatsapp";

interface Props {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  whatsapp: string | null;
  lat: number;
  lng: number;
}

export function ActionBar({ id, name, slug, phone, whatsapp, lat, lng }: Props) {
  const url = typeof window === "undefined" ? "" : window.location.origin + "/p/" + slug;
  const target = whatsapp ?? phone;
  return (
    <div className="action-bar">
      {target ? (
        <a className="action primary" href={whatsappLink(target, "Hi " + name + ", I found you on Nearu.")}>
          WhatsApp
        </a>
      ) : null}
      {phone ? (
        <a className="action" href={callLink(phone)}>Call</a>
      ) : null}
      <a className="action" href={directionsLink(lat, lng)} target="_blank" rel="noreferrer">
        Directions
      </a>
      <a className="action" href={shareLink(url, name + " on Nearu")}>Share</a>
      <a className="action subtle" href={claimLink(id)}>Claim this place</a>
    </div>
  );
}
~~~

Create src/components/listing/ClaimPanel.tsx:

~~~
"use client";

import { useState } from "react";
import { claimLink } from "../../lib/whatsapp";

interface Props {
  placeId: string;
  claimed: boolean;
}

export function ClaimPanel({ placeId, claimed }: Props) {
  const [open, setOpen] = useState(false);
  if (claimed) {
    return <p className="claim-panel">Listed by the owner ✓</p>;
  }
  if (!open) {
    return (
      <button type="button" className="claim-panel" onClick={() => setOpen(true)}>
        Are you the owner? Claim this listing
      </button>
    );
  }
  return (
    <div className="claim-panel open">
      <p>
        Send us a message and we will send you a link to update your hours, prices and photos.
        No app, no account.
      </p>
      <a href={claimLink(placeId)}>Message us on WhatsApp</a>
    </div>
  );
}
~~~

- [ ] **Step 5: Write the listing page**

Create src/app/p/[slug]/page.tsx:

~~~
import { notFound } from "next/navigation";
import { getPlaceBySlug } from "../../../lib/supabase/places";
import { listMediaForPlaces } from "../../../lib/supabase/media";
import { listEventsForPlace } from "../../../lib/supabase/events";
import { createPublicClient } from "../../../lib/supabase/public";
import { categoryLabel } from "../../../lib/catalog";
import { PhotoCarousel } from "../../../components/listing/PhotoCarousel";
import { PriceTag } from "../../../components/listing/PriceTag";
import { HoursRow } from "../../../components/listing/HoursRow";
import { ActionBar } from "../../../components/listing/ActionBar";
import { ClaimPanel } from "../../../components/listing/ClaimPanel";

export const dynamic = "force-dynamic";

const BUCKET = "place-media";

export default async function PlacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const client = createPublicClient();
  const place = await getPlaceBySlug(client, slug);
  if (!place || place.status !== "live") notFound();

  const [media, events] = await Promise.all([
    listMediaForPlaces(client, [place.id]),
    listEventsForPlace(client, place.id)
  ]);

  return (
    <main className="listing">
      <PhotoCarousel media={media} bucket={BUCKET} alt={place.name} />
      <section className="listing-body">
        <h1>{place.name}</h1>
        <p className="listing-category">{categoryLabel(place.category)}</p>
        {place.tagline ? <p className="listing-tagline">{place.tagline}</p> : null}
        <PriceTag min={place.price_min} max={place.price_max} unit={place.price_unit} />
        <HoursRow hours={place.hours} />
        {place.landmark ? <p className="listing-landmark">{place.landmark}</p> : null}
        {place.description ? <p className="listing-description">{place.description}</p> : null}

        {events.length > 0 ? (
          <section className="listing-events">
            <h2>What&apos;s on</h2>
            <ul>
              {events.map((event) => (
                <li key={event.id}>
                  <strong>{event.title}</strong>
                  <span>{new Date(event.starts_at).toLocaleString("en-GB", { timeZone: "Africa/Lusaka" })}</span>
                  {event.price_note ? <span>{event.price_note}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <ActionBar
          id={place.id}
          name={place.name}
          slug={place.slug}
          phone={place.phone}
          whatsapp={place.whatsapp}
          lat={place.lat}
          lng={place.lng}
        />
        <ClaimPanel placeId={place.id} claimed={place.owner_claimed} />
      </section>
    </main>
  );
}
~~~

- [ ] **Step 6: Run the test and commit**

Run: cmd.exe /c "npx vitest run tests/unit/whatsapp.test.ts"
Expected: PASS, 6 tests

~~~
git add src/lib/whatsapp.ts src/components/listing/PhotoCarousel.tsx src/components/listing/PriceTag.tsx src/components/listing/HoursRow.tsx src/components/listing/ActionBar.tsx src/components/listing/ClaimPanel.tsx src/app/p/[slug]/page.tsx tests/unit/whatsapp.test.ts
git commit -m "feat: add public listing page with photos, price, hours and contact actions"
~~~




### Task 14: Click redirector and first-party analytics

**Files:**
- Create: src/app/go/[listingId]/route.ts, src/app/api/event/route.ts, src/lib/analytics.ts
- Test: tests/unit/analytics.test.ts

**Interfaces:**
- Consumes: getPlaceById from Task 9, whatsappLink, callLink, directionsLink from Task 13, createAdminClient
- Produces: GET /go/[listingId]?target=whatsapp|call|directions which records the click and redirects; POST /api/event which records a client-side event; recordEvent(kind, placeId, target, meta) in src/lib/analytics.ts.

- [ ] **Step 1: Write the failing analytics test**

Create tests/unit/analytics.test.ts:

~~~
import { describe, expect, it } from "vitest";
import { buildEventMeta } from "../../src/lib/analytics";

describe("buildEventMeta", () => {
  it("keeps a trimmed search term", () => {
    expect(buildEventMeta({ q: "  lodge  " })).toEqual({ q: "lodge" });
  });

  it("drops empty values", () => {
    expect(buildEventMeta({ q: "", categories: "" })).toEqual({});
  });

  it("splits a comma separated filter list", () => {
    expect(buildEventMeta({ categories: "bar,restaurant" })).toEqual({ categories: ["bar", "restaurant"] });
  });

  it("never throws on junk input", () => {
    expect(buildEventMeta(null)).toEqual({});
    expect(buildEventMeta({ q: 42 as never })).toEqual({});
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/analytics.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/analytics

- [ ] **Step 3: Implement src/lib/analytics.ts**

~~~
import { createAdminClient } from "./supabase/admin";

export function buildEventMeta(input: Record<string, unknown> | null): Record<string, unknown> {
  if (!input) return {};
  const meta: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length === 0) continue;
      meta[key] = key === "categories" || key === "price" || key === "attributes"
        ? trimmed.split(",").map((part) => part.trim()).filter(Boolean)
        : trimmed;
      continue;
    }
    if (typeof value === "number" || typeof value === "boolean") meta[key] = value;
  }
  return meta;
}

export async function recordEvent(
  kind: string,
  placeId?: string | null,
  target?: string | null,
  meta?: Record<string, unknown>
): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("analytics_events").insert({
      kind,
      place_id: placeId ?? null,
      target: target ?? null,
      meta: meta ?? {}
    });
  } catch (error) {
    console.error("recordEvent failed", error);
  }
}
~~~

Analytics failures never break a user-facing action. The click redirector must still redirect even if the insert fails.

- [ ] **Step 4: Implement the redirector and the beacon**

Create src/app/go/[listingId]/route.ts:

~~~
import { NextResponse } from "next/server";
import { getPlaceById } from "../../../lib/supabase/places";
import { createAdminClient } from "../../../lib/supabase/admin";
import { callLink, directionsLink, whatsappLink } from "../../../lib/whatsapp";
import { recordEvent } from "../../../lib/analytics";

export async function GET(request: Request, context: { params: Promise<{ listingId: string }> }) {
  const { listingId } = await context.params;
  const url = new URL(request.url);
  const target = url.searchParams.get("target") ?? "whatsapp";

  let destination = "https://nearu.app";
  try {
    const admin = createAdminClient();
    const place = await getPlaceById(admin, listingId);
    if (place) {
      destination =
        target === "call" && place.phone
          ? callLink(place.phone)
          : target === "directions"
            ? directionsLink(place.lat, place.lng)
            : whatsappLink(
                place.whatsapp ?? place.phone ?? "",
                "Hi " + place.name + ", I found you on Nearu."
              );
      await recordEvent("listing_click", place.id, target);
    }
  } catch (error) {
    console.error("go route failed", error);
  }

  return NextResponse.redirect(destination, { status: 302 });
}
~~~

Create src/app/api/event/route.ts:

~~~
import { NextResponse } from "next/server";
import { buildEventMeta, recordEvent } from "../../../lib/analytics";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const kind = typeof body?.kind === "string" ? body.kind : "unknown";
    await recordEvent(kind, body?.placeId ?? null, body?.target ?? null, buildEventMeta(body?.meta ?? null));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
~~~

- [ ] **Step 5: Point the ActionBar at the redirector**

In src/components/listing/ActionBar.tsx, replace the direct whatsappLink and directionsLink usage with the redirector so clicks are attributed:

~~~
<a className="action primary" href={"/go/" + id + "?target=whatsapp"}>WhatsApp</a>
<a className="action" href={"/go/" + id + "?target=call"}>Call</a>
<a className="action" href={"/go/" + id + "?target=directions"} target="_blank" rel="noreferrer">Directions</a>
~~~

- [ ] **Step 6: Run the test and commit**

Run: cmd.exe /c "npx vitest run tests/unit/analytics.test.ts"
Expected: PASS, 4 tests

~~~
git add src/lib/analytics.ts src/app/go/[listingId]/route.ts src/app/api/event/route.ts src/components/listing/ActionBar.tsx tests/unit/analytics.test.ts
git commit -m "feat: add click redirector and first-party analytics"
~~~

---

### Task 15: Admin publish tool

**Files:**
- Create: src/lib/admin-auth.ts, src/app/admin/login/page.tsx, src/app/admin/(protected)/layout.tsx, src/app/admin/(protected)/page.tsx, src/app/admin/(protected)/new/page.tsx, src/app/admin/(protected)/actions.ts
- Create: src/components/admin/IntakeBox.tsx, src/components/admin/PinPicker.tsx, src/components/admin/PhotoUploader.tsx, src/components/admin/PriceFields.tsx, src/components/admin/HoursPicker.tsx, src/components/admin/PublishBar.tsx
- Create: src/lib/resize.ts
- Test: tests/unit/admin-auth.test.ts

> **AMENDMENT (plan correction, 2026-12-05).** The import paths in the component code above are wrong and will not resolve. PhotoUploader.tsx and PublishBar.tsx live in src/components/admin/, so they must import from "../../app/admin/(protected)/actions", not "../app/admin/(protected)/actions". EventForm.tsx must import from "../../app/admin/(protected)/events/actions". The single-level path points at src/components/app/... which does not exist.

**Interfaces:**
- Consumes: parseIntakeMessage from Task 7, createAdminClient, insertPlace, updatePlace from Task 9, bandForRange from Task 4, HOUR_PRESETS and CATEGORIES from Task 2, buildSlug from Task 6
- Produces: server actions saveDraft(payload), publishPlace(placeId), hidePlace(placeId), uploadPhoto(placeId, formData), uploadVideo(placeId, formData), sendClaimLink(placeId), and the helper resizeImage(file, widths) and extractVideoPoster(file) in src/lib/resize.ts. The publish tool at /admin/new is the critical path and must complete a listing in under 90 seconds.

- [ ] **Step 1: Write the failing admin auth test**

Create tests/unit/admin-auth.test.ts:

~~~
import { describe, expect, it } from "vitest";
import { isValidSessionToken, passwordMatches, sessionToken } from "../../src/lib/admin-auth";

describe("admin auth", () => {
  it("accepts the correct password", () => {
    process.env.ADMIN_PASSWORD = "correct-horse";
    expect(passwordMatches("correct-horse")).toBe(true);
    expect(passwordMatches("wrong")).toBe(false);
  });

  it("rejects everything when no password is configured", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(passwordMatches("anything")).toBe(false);
  });

  it("validates its own session token", () => {
    process.env.ADMIN_SESSION_SECRET = "a-secret-value";
    const token = sessionToken();
    expect(isValidSessionToken(token)).toBe(true);
    expect(isValidSessionToken("deadbeef")).toBe(false);
    expect(isValidSessionToken(undefined)).toBe(false);
  });
});
~~~

- [ ] **Step 2: Run it and watch it fail**

Run: cmd.exe /c "npx vitest run tests/unit/admin-auth.test.ts"
Expected: FAIL — Cannot find module ../../src/lib/admin-auth

- [ ] **Step 3: Implement src/lib/admin-auth.ts**

~~~
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ADMIN_COOKIE = "nearu_admin";

export function sessionToken(): string {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error("Missing ADMIN_SESSION_SECRET");
  return createHmac("sha256", secret).update("nearu-admin-session").digest("hex");
}

export function isValidSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const given = Buffer.from(token, "hex");
  const expected = Buffer.from(sessionToken(), "hex");
  if (given.length !== expected.length || given.length === 0) return false;
  return timingSafeEqual(given, expected);
}

export function passwordMatches(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return isValidSessionToken(store.get(ADMIN_COOKIE)?.value);
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}
~~~

Add to .env.example:

~~~
ADMIN_PASSWORD=choose-a-long-passphrase
ADMIN_SESSION_SECRET=choose-a-long-random-string
~~~

Set both in .env.local and in the Cloudflare dashboard. ADMIN_PASSWORD is a single-operator secret, not user-facing auth; moving to Supabase Auth is a v1.5 item.

- [ ] **Step 4: Create the storage bucket**

In the Supabase SQL editor for the nearu project:

~~~
insert into storage.buckets (id, name, public)
values ('place-media', 'place-media', true)
on conflict (id) do nothing;
~~~

- [ ] **Step 5: Implement the login page and the protected layout**

Create src/app/admin/login/page.tsx:

~~~
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, isValidSessionToken, passwordMatches, sessionToken } from "../../../../lib/admin-auth";

export default async function AdminLoginPage() {
  const store = await cookies();
  if (isValidSessionToken(store.get(ADMIN_COOKIE)?.value)) redirect("/admin");

  async function signIn(formData: FormData) {
    "use server";
    const candidate = String(formData.get("password") ?? "");
    if (!passwordMatches(candidate)) redirect("/admin/login?error=1");
    const jar = await cookies();
    jar.set(ADMIN_COOKIE, sessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14
    });
    redirect("/admin");
  }

  return (
    <main className="admin-login">
      <h1>Nearu admin</h1>
      <form action={signIn}>
        <label>
          Passphrase
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
~~~

Create src/app/admin/(protected)/layout.tsx:

~~~
import { requireAdmin } from "../../../../lib/admin-auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <div className="admin">{children}</div>;
}
~~~

The route group keeps the login page outside the guard while every /admin page inside it is protected.

- [ ] **Step 6: Implement the server actions**

Create src/app/admin/(protected)/actions.ts:

~~~
"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "../../../../lib/admin-auth";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { buildSlug } from "../../../../lib/slug";
import { bandForRange } from "../../../../lib/price";
import { generateClaimToken, hashClaimToken } from "../../../../lib/claim-token";
import { whatsappLink } from "../../../../lib/whatsapp";

export interface PlacePayload {
  id?: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  area?: string;
  landmark?: string;
  phone?: string;
  whatsapp?: string;
  description?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  priceUnit?: string | null;
  hours?: Record<string, { open: string; close: string }>;
  attributes?: Record<string, boolean>;
}

export async function saveDraft(payload: PlacePayload) {
  await requireAdmin();
  if (!payload.name || payload.name.trim().length < 2) {
    return { ok: false, error: "A name is required" };
  }
  if (typeof payload.lat !== "number" || typeof payload.lng !== "number") {
    return { ok: false, error: "A pin is required" };
  }
  const admin = createAdminClient();
  const band = bandForRange(payload.priceMin ?? null, payload.priceMax ?? null);
  const row = {
    name: payload.name.trim(),
    category: payload.category,
    lat: payload.lat,
    lng: payload.lng,
    area: payload.area ?? null,
    landmark: payload.landmark ?? null,
    phone: payload.phone ?? null,
    whatsapp: payload.whatsapp ?? null,
    description: payload.description ?? null,
    price_band: band,
    price_min: payload.priceMin ?? null,
    price_max: payload.priceMax ?? null,
    price_unit: payload.priceUnit ?? null,
    hours: payload.hours ?? {},
    attributes: payload.attributes ?? {}
  };

  if (payload.id) {
    const { data, error } = await admin.from("places").update(row).eq("id", payload.id).select().single();
    if (error) return { ok: false, error: error.message };
    revalidatePath("/");
    return { ok: true, id: data.id as string, slug: data.slug as string };
  }

  const placeholder = "pending-" + randomUUID().slice(0, 8);
  const { data, error } = await admin.from("places").insert({ ...row, slug: placeholder, status: "draft" }).select().single();
  if (error) return { ok: false, error: error.message };
  const slug = buildSlug(row.name, data.id as string);
  await admin.from("places").update({ slug }).eq("id", data.id);
  return { ok: true, id: data.id as string, slug };
}

export async function publishPlace(placeId: string) {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from("places")
    .update({ status: "live", published_at: new Date().toISOString() })
    .eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  return { ok: true };
}

export async function hidePlace(placeId: string) {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin.from("places").update({ status: "hidden" }).eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/");
  return { ok: true };
}

export async function uploadPhoto(placeId: string, formData: FormData) {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file" };
  const admin = createAdminClient();
  const base = placeId + "/" + randomUUID();
  const paths: string[] = [];
  for (const [key, width] of [["thumb", 400], ["card", 800], ["full", 1600]] as const) {
    const blob = formData.get(key);
    if (!(blob instanceof File)) continue;
    const path = base + "-" + width + ".jpg";
    const { error } = await admin.storage.from("place-media").upload(path, blob, { contentType: "image/jpeg" });
    if (error) return { ok: false, error: error.message };
    paths.push(path);
  }
  const thumb = paths.find((p) => p.endsWith("-400.jpg")) ?? null;
  const card = paths.find((p) => p.endsWith("-800.jpg")) ?? null;
  const full = paths.find((p) => p.endsWith("-1600.jpg")) ?? null;
  const { error } = await admin.from("media").insert({
    place_id: placeId,
    kind: "photo",
    thumb_path: thumb,
    card_path: card,
    full_path: full
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function uploadVideo(placeId: string, formData: FormData) {
  await requireAdmin();
  const video = formData.get("video");
  const poster = formData.get("poster");
  if (!(video instanceof File)) return { ok: false, error: "No video" };
  const admin = createAdminClient();
  const base = placeId + "/" + randomUUID();
  const videoPath = base + ".mp4";
  const posterPath = base + "-poster.jpg";
  const videoUpload = await admin.storage.from("place-media").upload(videoPath, video, { contentType: "video/mp4" });
  if (videoUpload.error) return { ok: false, error: videoUpload.error.message };
  if (poster instanceof File) {
    await admin.storage.from("place-media").upload(posterPath, poster, { contentType: "image/jpeg" });
  }
  const { error } = await admin.from("media").insert({
    place_id: placeId,
    kind: "video",
    poster_path: poster instanceof File ? posterPath : null,
    full_path: videoPath,
    duration_ms: Number(formData.get("duration") ?? 0)
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function sendClaimLink(placeId: string) {
  await requireAdmin();
  const admin = createAdminClient();
  const token = generateClaimToken();
  const { error } = await admin.from("places").update({ claim_token_hash: hashClaimToken(token) }).eq("id", placeId);
  if (error) return { ok: false, error: error.message };
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const link = site + "/claim/" + token;
  const message = whatsappLink(
    process.env.NEXT_PUBLIC_NEARU_WHATSAPP ?? "",
    "Here is your Nearu edit link: " + link + " — use it to update your hours, prices and photos."
  );
  return { ok: true, link, whatsapp: message };
}
~~~

- [ ] **Step 7: Implement the client-side image helpers**

Create src/lib/resize.ts:

~~~
export async function resizeImage(
  file: File,
  widths: number[]
): Promise<{ width: number; height: number; blob: Blob }[]> {
  const bitmap = await createImageBitmap(file);
  const results: { width: number; height: number; blob: Blob }[] = [];
  for (const width of widths) {
    const height = Math.max(1, Math.round((bitmap.height / bitmap.width) * width));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) continue;
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (blob) results.push({ width, height, blob });
  }
  bitmap.close();
  return results;
}

export async function extractVideoPoster(file: File, atSeconds = 0.5): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.src = url;
  await new Promise<void>((resolve) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => resolve();
  });
  video.currentTime = atSeconds;
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
    video.onerror = () => resolve();
  });
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth || 720;
  canvas.height = video.videoHeight || 1280;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  URL.revokeObjectURL(url);
  return blob;
}
~~~

- [ ] **Step 8: Implement the publish tool UI**

Create src/components/admin/IntakeBox.tsx:

~~~
"use client";

import { parseIntakeMessage } from "../../lib/intake/parse";

interface Props {
  onDraft: (draft: ReturnType<typeof parseIntakeMessage>) => void;
}

export function IntakeBox({ onDraft }: Props) {
  return (
    <section className="intake-box">
      <h2>1. Paste the owner&apos;s WhatsApp message</h2>
      <textarea
        rows={7}
        placeholder={"Manda Hills Lodge\nhttps://maps.google.com/?q=place/Manda+Hills/@-15.4172,28.3745,17z\nRooms K350 - K600 a night\nWhatsApp 0971234567"}
        onBlur={(event) => {
          if (event.target.value.trim().length > 0) onDraft(parseIntakeMessage(event.target.value));
        }}
      />
      <p className="hint">
        Paste the message the owner sent, including the location link. Name, phone, pin and price are
        filled in for you. Then check them.
      </p>
    </section>
  );
}
~~~

Create src/components/admin/PinPicker.tsx:

~~~
"use client";

import maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

interface Props {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

export function PinPicker({ lat, lng, onChange }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    if (!container.current || map.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: "/styles/nearu.json",
      center: [lng, lat],
      zoom: 15
    });
    instance.on("click", (event) => onChange(event.lngLat.lat, event.lngLat.lng));
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, [lat, lng, onChange]);

  useEffect(() => {
    if (!map.current) return;
    if (!marker.current) {
      marker.current = new maplibregl.Marker({ draggable: true }).setLngLat([lng, lat]).addTo(map.current);
      marker.current.on("dragend", () => {
        const position = marker.current!.getLngLat();
        onChange(position.lat, position.lng);
      });
    } else {
      marker.current.setLngLat([lng, lat]);
    }
  }, [lat, lng, onChange]);

  return (
    <section className="pin-picker">
      <h2>2. Check the pin</h2>
      <div ref={container} style={{ height: 320, borderRadius: 12 }} />
      <p className="hint">
        Drag the pin onto the gate, the door, the exact spot. {lat.toFixed(5)}, {lng.toFixed(5)}
      </p>
    </section>
  );
}
~~~

Create src/components/admin/PhotoUploader.tsx:

~~~
"use client";

import { useState } from "react";
import { resizeImage, extractVideoPoster } from "../../lib/resize";
import { uploadPhoto, uploadVideo } from "../app/admin/(protected)/actions";

interface Props {
  placeId: string;
}

export function PhotoUploader({ placeId }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function handlePhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const sizes = await resizeImage(file, [400, 800, 1600]);
        const formData = new FormData();
        const byWidth = new Map(sizes.map((size) => [size.width, size.blob]));
        const thumb = byWidth.get(400);
        const card = byWidth.get(800);
        const full = byWidth.get(1600);
        if (thumb) formData.append("thumb", thumb, "thumb.jpg");
        if (card) formData.append("card", card, "card.jpg");
        if (full) formData.append("full", full, "full.jpg");
        formData.append("file", file, file.name);
        const result = await uploadPhoto(placeId, formData);
        if (!result.ok) throw new Error(result.error);
        setStatus("Uploaded " + file.name);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleVideo(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const poster = await extractVideoPoster(file);
      const formData = new FormData();
      formData.append("video", file, "clip.mp4");
      if (poster) formData.append("poster", poster, "poster.jpg");
      const result = await uploadVideo(placeId, formData);
      if (!result.ok) throw new Error(result.error);
      setStatus("Uploaded the clip");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="photo-uploader">
      <h2>3. Photos</h2>
      <input
        type="file"
        accept="image/*"
        multiple
        disabled={busy}
        onChange={(event) => handlePhotos(event.target.files)}
      />
      <input
        type="file"
        accept="video/*"
        disabled={busy}
        onChange={(event) => handleVideo(event.target.files?.[0])}
      />
      <p className="hint">One optional short clip. Photos are resized to 400, 800 and 1600 pixels automatically.</p>
      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
~~~

Create src/components/admin/PriceFields.tsx:

~~~
"use client";

import { PRICE_UNITS } from "../../lib/catalog";

interface Props {
  priceMin: number | null;
  priceMax: number | null;
  priceUnit: string | null;
  onChange: (priceMin: number | null, priceMax: number | null, priceUnit: string | null) => void;
}

export function PriceFields({ priceMin, priceMax, priceUnit, onChange }: Props) {
  return (
    <section className="price-fields">
      <h2>Price</h2>
      <label>
        From (K)
        <input
          type="number"
          min={0}
          value={priceMin ?? ""}
          onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null, priceMax, priceUnit)}
        />
      </label>
      <label>
        To (K)
        <input
          type="number"
          min={0}
          value={priceMax ?? ""}
          onChange={(event) => onChange(priceMin, event.target.value ? Number(event.target.value) : null, priceUnit)}
        />
      </label>
      <label>
        Per
        <select value={priceUnit ?? ""} onChange={(event) => onChange(priceMin, priceMax, event.target.value || null)}>
          <option value="">Not stated</option>
          {PRICE_UNITS.map((unit) => (
            <option key={unit.id} value={unit.id}>{unit.label}</option>
          ))}
        </select>
      </label>
    </section>
  );
}
~~~

Create src/components/admin/HoursPicker.tsx:

~~~
"use client";

import { HOUR_PRESETS, type WeekHours } from "../../lib/hours";

interface Props {
  hours: WeekHours;
  onChange: (hours: WeekHours) => void;
}

export function HoursPicker({ hours, onChange }: Props) {
  return (
    <section className="hours-picker">
      <h2>Opening hours</h2>
      <select
        value=""
        onChange={(event) => {
          const preset = HOUR_PRESETS.find((p) => p.id === event.target.value);
          if (preset) onChange(preset.hours);
        }}
      >
        <option value="">Choose a preset…</option>
        {HOUR_PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>{preset.label}</option>
        ))}
      </select>
      {Object.entries(hours).length > 0 ? (
        <ul className="hours-summary">
          {Object.entries(hours).map(([day, window]) => (
            <li key={day}>{day}: {window.open} – {window.close}</li>
          ))}
        </ul>
      ) : (
        <p className="hint">No hours yet. Listings with no hours are never filtered out by the Open now filter.</p>
      )}
    </section>
  );
}
~~~

Create src/components/admin/PublishBar.tsx:

~~~
"use client";

import { useState } from "react";
import { publishPlace, hidePlace, sendClaimLink } from "../app/admin/(protected)/actions";

interface Props {
  placeId: string;
  status: string;
}

export function PublishBar({ placeId, status }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<{ ok: boolean; error?: string; link?: string }>, label: string) {
    setBusy(true);
    try {
      const result = await action();
      setMessage(result.ok ? label + " done" : (result.error ?? "Failed"));
      if (result.link) setMessage(result.link);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="publish-bar">
      <h2>Publish</h2>
      <p className="hint">
        Save the draft first. Publish only after the owner confirms the pin on WhatsApp.
      </p>
      <div className="publish-actions">
        <button type="button" disabled={busy} onClick={() => run(() => publishPlace(placeId), "Published")}>
          Publish now
        </button>
        <button type="button" disabled={busy} onClick={() => run(() => hidePlace(placeId), "Hidden")}>
          Hide
        </button>
        <button type="button" disabled={busy} onClick={() => run(() => sendClaimLink(placeId), "Claim link created")}>
          Create claim link
        </button>
      </div>
      <p role="status">{message}</p>
      <p className="hint">Current status: {status}</p>
    </section>
  );
}
~~~

Create src/app/admin/(protected)/new/page.tsx:

~~~
"use client";

import { useState } from "react";
import { CATEGORIES } from "../../../../lib/catalog";
import { parseIntakeMessage } from "../../../../lib/intake/parse";
import { saveDraft } from "../actions";
import { IntakeBox } from "../../../../components/admin/IntakeBox";
import { PinPicker } from "../../../../components/admin/PinPicker";
import { PriceFields } from "../../../../components/admin/PriceFields";
import { HoursPicker } from "../../../../components/admin/HoursPicker";
import { PhotoUploader } from "../../../../components/admin/PhotoUploader";
import { PublishBar } from "../../../../components/admin/PublishBar";

export default function NewPlacePage() {
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [status, setStatus] = useState("draft");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("other");
  const [lat, setLat] = useState(-15.3875);
  const [lng, setLng] = useState(28.3228);
  const [landmark, setLandmark] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [priceMin, setPriceMin] = useState<number | null>(null);
  const [priceMax, setPriceMax] = useState<number | null>(null);
  const [priceUnit, setPriceUnit] = useState<string | null>(null);
  const [hours, setHours] = useState<Record<string, { open: string; close: string }>>({});
  const [error, setError] = useState("");

  async function persist() {
    const result = await saveDraft({
      id: placeId ?? undefined,
      name,
      category,
      lat,
      lng,
      area,
      landmark,
      phone,
      whatsapp: phone,
      priceMin,
      priceMax,
      priceUnit,
      hours
    });
    if (!result.ok) {
      setError(result.error ?? "Could not save");
      return;
    }
    setPlaceId(result.id ?? null);
    setStatus("draft");
    setError("");
  }

  return (
    <main className="publish-tool">
      <h1>New listing</h1>
      <IntakeBox
        onDraft={(draft) => {
          if (draft.name) setName(draft.name);
          if (draft.phone) setPhone(draft.phone);
          if (draft.lat !== undefined) setLat(draft.lat);
          if (draft.lng !== undefined) setLng(draft.lng);
          if (draft.priceMin !== undefined) setPriceMin(draft.priceMin);
          if (draft.priceMax !== undefined) setPriceMax(draft.priceMax);
        }}
      />

      <section className="basics">
        <h2>Basics</h2>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Category
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <label>
          Area
          <input value={area} onChange={(event) => setArea(event.target.value)} placeholder="Kabulonga" />
        </label>
        <label>
          Landmark
          <input value={landmark} onChange={(event) => setLandmark(event.target.value)} placeholder="after the Manda Road turnoff" />
        </label>
        <label>
          Phone
          <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0971234567" />
        </label>
      </section>

      <PinPicker lat={lat} lng={lng} onChange={(nextLat, nextLng) => { setLat(nextLat); setLng(nextLng); }} />
      <PriceFields
        priceMin={priceMin}
        priceMax={priceMax}
        priceUnit={priceUnit}
        onChange={(min, max, unit) => { setPriceMin(min); setPriceMax(max); setPriceUnit(unit); }}
      />
      <HoursPicker hours={hours} onChange={setHours} />

      <section className="save-bar">
        <button type="button" onClick={persist}>Save draft</button>
        {error ? <p role="alert">{error}</p> : null}
      </section>

      {placeId ? (
        <>
          <PhotoUploader placeId={placeId} />
          <PublishBar placeId={placeId} status={status} />
        </>
      ) : (
        <p className="hint">Save the draft first, then add photos and publish.</p>
      )}
    </main>
  );
}
~~~

Create src/app/admin/(protected)/page.tsx:

~~~
import { createAdminClient } from "../../../../lib/supabase/admin";
import { categoryLabel } from "../../../../lib/catalog";
import { formatPrice } from "../../../../lib/price";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("places")
    .select("id, name, category, status, owner_claimed, price_min, price_max, price_unit, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  const rows = data ?? [];
  const live = rows.filter((row) => row.status === "live").length;
  const claimed = rows.filter((row) => row.owner_claimed).length;

  return (
    <main className="admin-home">
      <h1>Nearu admin</h1>
      <p>{live} live of {rows.length} recent listings, {claimed} claimed by owners.</p>
      <p><a href="/admin/new">Add a listing</a></p>
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td>{categoryLabel(row.category)}</td>
              <td>{formatPrice(row.price_min, row.price_max, row.price_unit)}</td>
              <td>{row.status}</td>
              <td>{row.owner_claimed ? "claimed" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
~~~

- [ ] **Step 9: Run the test and verify the flow**

Run: cmd.exe /c "npx vitest run tests/unit/admin-auth.test.ts"
Expected: PASS, 3 tests

Run: cmd.exe /c "npm run dev", open http://localhost:3000/admin, sign in, open /admin/new, paste the sample message from IntakeBox, save the draft, upload one photo, publish. Confirm the listing appears at /p/<slug> and on the home map.

Stop the dev server with Ctrl+C in the terminal that owns it.

- [ ] **Step 10: Commit**

~~~
git add src/lib/admin-auth.ts src/lib/resize.ts src/app/admin src/components/admin tests/unit/admin-auth.test.ts
git commit -m "feat: add admin publish tool that turns a WhatsApp message into a listing"
~~~

---

### Task 16: Owner claim and self-edit flow

**Files:**
- Create: src/app/claim/[token]/page.tsx, src/app/api/claim/route.ts, src/lib/claims.ts

> **AMENDMENT (plan correction, 2026-12-05).** The claim server action must not fetch the site's own URL: process.env.NEXT_PUBLIC_SITE_URL points at production and the call breaks in local development. Put the update logic in a new src/lib/claims.ts exporting applyClaim(payload): Promise of { ok, slug?, error? }. src/app/api/claim/route.ts calls applyClaim and maps the result onto a NextResponse. The claim page's server action imports applyClaim directly and calls it. One implementation, two callers, no self-fetch.

**Interfaces:**
- Consumes: verifyClaimToken and hashClaimToken from Task 6, createAdminClient, getPlaceById, updatePlace from Task 9, HOUR_PRESETS from Task 3, formatPrice from Task 4
- Produces: GET /claim/<token> renders the owner edit form for the place whose claim_token_hash matches the token; POST /api/claim with { token, name, landmark, phone, priceMin, priceMax, priceUnit, hours } updates the place, sets owner_claimed true, clears the token and returns ok.

- [ ] **Step 1: Write the claim route**

Create src/app/api/claim/route.ts:

~~~
import { NextResponse } from "next/server";
import { createAdminClient } from "../../../lib/supabase/admin";
import { verifyClaimToken, hashClaimToken } from "../../../lib/claim-token";
import { bandForRange } from "../../../lib/price";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = String(body?.token ?? "");
    if (!token) return NextResponse.json({ error: "Missing token" }, { status: 400 });

    const admin = createAdminClient();
    const { data: rows, error } = await admin
      .from("places")
      .select("id")
      .eq("claim_token_hash", hashClaimToken(token));
    if (error) throw new Error(error.message);
    const place = rows?.[0];
    if (!place) return NextResponse.json({ error: "This link is no longer valid" }, { status: 404 });

    const { data: current, error: readError } = await admin.from("places").select("*").eq("id", place.id).single();
    if (readError) throw new Error(readError.message);
    if (!verifyClaimToken(token, current.claim_token_hash ?? "")) {
      return NextResponse.json({ error: "This link is no longer valid" }, { status: 404 });
    }

    const priceMin = body?.priceMin === null || body?.priceMin === undefined ? null : Number(body.priceMin);
    const priceMax = body?.priceMax === null || body?.priceMax === undefined ? null : Number(body.priceMax);

    const { error: updateError } = await admin
      .from("places")
      .update({
        name: typeof body?.name === "string" && body.name.trim().length > 1 ? body.name.trim() : current.name,
        landmark: typeof body?.landmark === "string" ? body.landmark : current.landmark,
        phone: typeof body?.phone === "string" && body.phone.length > 0 ? body.phone : current.phone,
        whatsapp: typeof body?.phone === "string" && body.phone.length > 0 ? body.phone : current.whatsapp,
        price_min: priceMin,
        price_max: priceMax,
        price_band: bandForRange(priceMin, priceMax),
        price_unit: typeof body?.priceUnit === "string" ? body.priceUnit || null : current.price_unit,
        hours: body?.hours && typeof body.hours === "object" ? body.hours : current.hours,
        owner_claimed: true,
        claimed_at: new Date().toISOString(),
        claim_token_hash: null,
        updated_at: new Date().toISOString()
      })
      .eq("id", place.id);

    if (updateError) throw new Error(updateError.message);
    await admin.from("claims").insert({ place_id: place.id, method: "token", evidence: token.slice(0, 8) });
    return NextResponse.json({ ok: true, slug: current.slug });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
~~~

- [ ] **Step 2: Write the owner edit page**

Create src/app/claim/[token]/page.tsx:

~~~
import { notFound } from "next/navigation";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { hashClaimToken } from "../../../../lib/claim-token";
import { HOUR_PRESETS } from "../../../../lib/hours";
import { formatPrice } from "../../../../lib/price";

export const dynamic = "force-dynamic";

export default async function ClaimPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from("places")
    .select("id, name, slug, landmark, phone, price_min, price_max, price_unit, hours")
    .eq("claim_token_hash", hashClaimToken(token));
  const place = rows?.[0];
  if (!place) notFound();

  const hours = (place.hours ?? {}) as Record<string, { open: string; close: string }>;
  const presetId = HOUR_PRESETS.find(
    (preset) => JSON.stringify(preset.hours) === JSON.stringify(hours)
  )?.id ?? "";

  async function submit(formData: FormData) {
    "use server";
    const payload = {
      token,
      name: String(formData.get("name") ?? ""),
      landmark: String(formData.get("landmark") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      priceMin: formData.get("priceMin") ? Number(formData.get("priceMin")) : null,
      priceMax: formData.get("priceMax") ? Number(formData.get("priceMax")) : null,
      priceUnit: String(formData.get("priceUnit") ?? "") || null,
      hours
    };
    const response = await fetch(process.env.NEXT_PUBLIC_SITE_URL + "/api/claim", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error("Could not save");
  }

  return (
    <main className="claim-page">
      <h1>Update your listing</h1>
      <p>You are updating {place.name}. This link works once.</p>
      <form action={submit}>
        <label>
          Name
          <input name="name" defaultValue={place.name} required />
        </label>
        <label>
          How to find you
          <input name="landmark" defaultValue={place.landmark ?? ""} placeholder="after the Manda Road turnoff" />
        </label>
        <label>
          WhatsApp number
          <input name="phone" defaultValue={place.phone ?? ""} />
        </label>
        <label>
          Price from (K)
          <input name="priceMin" type="number" min={0} defaultValue={place.price_min ?? ""} />
        </label>
        <label>
          Price to (K)
          <input name="priceMax" type="number" min={0} defaultValue={place.price_max ?? ""} />
        </label>
        <label>
          Price per
          <input name="priceUnit" defaultValue={place.price_unit ?? ""} placeholder="per night" />
        </label>
        <p className="hint">Opening hours are currently {formatPrice(place.price_min, place.price_max, place.price_unit)} and {Object.keys(hours).length} day(s) listed. Message us on WhatsApp to change them.</p>
        <button type="submit">Save my listing</button>
      </form>
    </main>
  );
}
~~~

- [ ] **Step 3: Verify the claim flow end to end**

Start the dev server, sign in at /admin, open a listing, press "Create claim link", copy the link, open it in a private window, change the price and submit, then confirm the listing shows the owner badge and the new price, and that the same link no longer works a second time.

- [ ] **Step 4: Commit**

~~~
git add src/app/claim/[token]/page.tsx src/app/api/claim/route.ts
git commit -m "feat: add owner claim link and self-edit flow"
~~~

---

### Task 17: Events and What's On

**Files:**
- Create: src/app/whats-on/page.tsx, src/app/admin/(protected)/events/actions.ts, src/components/admin/EventForm.tsx

> **AMENDMENT (plan correction, 2026-12-05).** The What's On page code above resolves each event's place with getPlaceBySlug, but EventRow has no slug: the events table has no slug column, so every lookup resolves to an empty string and no place is ever shown. Resolve the place by id instead, using getPlaceById from src/lib/supabase/places.ts. If you want the place name in the list, fetch the places for the event ids with one in query. Do not add a slug column to events.
- Modify: src/app/admin/(protected)/new/page.tsx

**Interfaces:**
- Consumes: listUpcomingEvents and listEventsForPlace from Task 9, createAdminClient, HOUR_PRESETS from Task 3
- Produces: the page /whats-on listing events in the next 14 days, and the server action createEvent(placeId, payload).

- [ ] **Step 1: Write the event server action**

Create src/app/admin/(protected)/events/actions.ts:

~~~
"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../../../lib/admin-auth";
import { createAdminClient } from "../../../../../lib/supabase/admin";

export interface EventPayload {
  placeId: string;
  title: string;
  description?: string;
  startsAt: string;
  endsAt?: string | null;
  priceNote?: string | null;
  ticketUrl?: string | null;
  ticketPrice?: number | null;
}

export async function createEvent(payload: EventPayload) {
  await requireAdmin();
  if (!payload.title || !payload.startsAt) return { ok: false, error: "A title and a start time are required" };
  const admin = createAdminClient();
  const { error } = await admin.from("events").insert({
    place_id: payload.placeId,
    title: payload.title,
    description: payload.description ?? null,
    starts_at: payload.startsAt,
    ends_at: payload.endsAt ?? null,
    price_note: payload.priceNote ?? null,
    ticket_url: payload.ticketUrl ?? null,
    ticket_price: payload.ticketPrice ?? null,
    status: "live"
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/whats-on");
  return { ok: true };
}
~~~

- [ ] **Step 2: Write the What's On page**

Create src/app/whats-on/page.tsx:

~~~
import { createPublicClient } from "../../../lib/supabase/public";
import { listUpcomingEvents } from "../../../lib/supabase/events";
import { getPlaceBySlug } from "../../../lib/supabase/places";

export const dynamic = "force-dynamic";

export default async function WhatsOnPage() {
  const client = createPublicClient();
  const now = new Date();
  const events = await listUpcomingEvents(client, now, new Date(now.getTime() + 14 * 86400000));

  const rows = await Promise.all(
    events.map(async (event) => {
      const place = await getPlaceBySlug(client, (event as unknown as { slug: string }).slug ?? "");
      return { event, place };
    })
  );

  return (
    <main className="whats-on">
      <h1>What&apos;s on in Lusaka</h1>
      {rows.length === 0 ? (
        <p>Nothing listed in the next two weeks yet.</p>
      ) : (
        <ul>
          {rows.map(({ event }) => (
            <li key={event.id}>
              <h2>{event.title}</h2>
              <p>
                {new Date(event.starts_at).toLocaleString("en-GB", {
                  timeZone: "Africa/Lusaka",
                  dateStyle: "medium",
                  timeStyle: "short"
                })}
              </p>
              {event.price_note ? <p>{event.price_note}</p> : null}
              {event.ticket_url ? (
                <a href={event.ticket_url} target="_blank" rel="noreferrer">Get tickets</a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
~~~

- [ ] **Step 3: Add the event form to the publish tool**

Create src/components/admin/EventForm.tsx:

~~~
"use client";

import { useState } from "react";
import { createEvent } from "../app/admin/(protected)/events/actions";

interface Props {
  placeId: string;
}

export function EventForm({ placeId }: Props) {
  const [message, setMessage] = useState("");

  async function submit(formData: FormData) {
    "use server";
    const result = await createEvent({
      placeId,
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? "") || null,
      startsAt: String(formData.get("startsAt") ?? ""),
      priceNote: String(formData.get("priceNote") ?? "") || null,
      ticketUrl: String(formData.get("ticketUrl") ?? "") || null,
      ticketPrice: formData.get("ticketPrice") ? Number(formData.get("ticketPrice")) : null
    });
    setMessage(result.ok ? "Event added" : (result.error ?? "Could not add the event"));
  }

  return (
    <section className="event-form">
      <h2>Add an event</h2>
      <form action={submit}>
        <input name="title" placeholder="Saturday night gig" required />
        <input name="startsAt" type="datetime-local" required />
        <input name="priceNote" placeholder="K50 cover" />
        <input name="ticketUrl" placeholder="https://tickets.example" />
        <input name="ticketPrice" type="number" placeholder="5000" />
        <button type="submit">Add event</button>
      </form>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
~~~

Add the EventForm to the publish tool page, below the PublishBar, rendered only when placeId exists.

- [ ] **Step 4: Commit**

~~~
git add src/app/whats-on/page.tsx src/app/admin/(protected)/events/actions.ts src/components/admin/EventForm.tsx src/app/admin/(protected)/new/page.tsx
git commit -m "feat: add What's On page and event creation in the publish tool"
~~~

---

### Task 18: PWA, icons and the offline map

**Files:**
- Create: scripts/gen-icons.mjs, public/icons/icon-192.png, public/icons/icon-512.png, public/icons/icon-maskable-512.png, public/manifest.webmanifest, public/sw.js

> **AMENDMENT (plan correction, 2026-12-05).** The offline pack is the **single PMTiles file**, not per-tile .pbf URLs. The style's source is a pmtiles:// URL, so there are no per-tile URLs to prefetch and the template "/api/tiles/{z}/{x}/{y}.pbf" in the code above is wrong. Rewrite the offline mechanism like this.
> - OfflineMapButton posts { type: "PREFETCH_TILES", url: "<the pmtiles source url>" } to the service worker. Do not use tileUrlsForBbox for the prefetch and remove that import from the component.
> - The service worker, on a range request for the PMTiles URL, fetches the **whole file once** with no Range header, caches it under nearu-tiles-v1, and then answers that request and every later range request with a **206 Partial Content** response built by slicing the cached bytes for the requested range. Add a small sliceRange(buffer, start, end) helper and return the Content-Range header.
> - Keep the message name PREFETCH_TILES so tests/unit/pwa.test.ts still finds it, and keep that test's existing expectations true.
> - The file is small because Task 11 caps the extract at zoom 12. Cached, the map renders offline over Greater Lusaka at city level, and the pins stay exact.
- Modify: src/app/layout.tsx, src/app/globals.css
- Test: tests/unit/pwa.test.ts

**Interfaces:**
- Consumes: tileUrlsForBbox and LUSAKA_BBOX from Task 5
- Produces: public/manifest.webmanifest, public/sw.js, and a DownloadOfflineMap component that asks the service worker to prefetch tiles. The service worker exposes a message handler for { type: "PREFETCH_TILES", urls: string[] }.

- [ ] **Step 1: Generate the icons**

Create scripts/gen-icons.mjs:

~~~
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

function crc32(buffer) {
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) crc = table[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function drawIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const centreX = size / 2;
  const centreY = maskable ? size * 0.46 : size * 0.40;
  const radius = size * 0.2;
  const tailLength = size * 0.42;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      const dx = x - centreX;
      const dy = y - centreY;
      const inHead = dx * dx + dy * dy <= radius * radius;
      const progress = Math.max(0, (y - centreY) / tailLength);
      const tailWidth = radius * 0.75 * (1 - progress);
      const inTail = y > centreY && y < centreY + tailLength && Math.abs(dx) <= tailWidth;
      const hole = inHead && Math.abs(dx) <= radius * 0.4 && Math.abs(dy) <= radius * 0.4;
      if ((inHead || inTail) && !hole) {
        rgba[index] = 0x0e;
        rgba[index + 1] = 0x7c;
        rgba[index + 2] = 0x66;
        rgba[index + 3] = 255;
      }
    }
  }
  return rgba;
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", encodePng(192, 192, drawIcon(192, false)));
writeFileSync("public/icons/icon-512.png", encodePng(512, 512, drawIcon(512, false)));
writeFileSync("public/icons/icon-maskable-512.png", encodePng(512, 512, drawIcon(512, true)));
console.log("icons written");
~~~

Run: cmd.exe /c "node scripts/gen-icons.mjs"
Expected: "icons written" and three PNG files in public/icons. Confirm they are valid PNGs by opening one in the browser.

- [ ] **Step 2: Write the manifest**

Create public/manifest.webmanifest:

~~~
{
  "name": "Nearu — what's around me in Lusaka",
  "short_name": "Nearu",
  "description": "Lodges, restaurants, bars, night clubs and play parks across Lusaka, pinned to the exact spot.",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#F4F6F5",
  "theme_color": "#0E7C66",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
~~~

- [ ] **Step 3: Write the service worker**

Create public/sw.js:

~~~
const APP_CACHE = "nearu-app-v1";
const TILE_CACHE = "nearu-tiles-v1";

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(["/", "/manifest.webmanifest"])).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "PREFETCH_TILES" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    caches.open(TILE_CACHE).then(async (cache) => {
      for (const url of data.urls) {
        try {
          const response = await fetch(url, { mode: "cors" });
          if (response.ok) await cache.put(url, response);
        } catch (error) {
          continue;
        }
      }
    })
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirst(request, APP_CACHE));
    return;
  }
  if (url.hostname.endsWith("nearu.app") || url.hostname === "localhost") {
    event.respondWith(cacheFirst(request, APP_CACHE));
    return;
  }
  if (url.pathname.endsWith(".pmtiles") || url.pathname.includes("/tiles/")) {
    event.respondWith(cacheFirst(request, TILE_CACHE));
  }
});
~~~

- [ ] **Step 4: Register the service worker and add the offline download**

Add to src/app/layout.tsx, inside a client component boundary. Create src/components/ServiceWorkerRegistrar.tsx:

~~~
"use client";

import { useEffect } from "react";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);
  return null;
}
~~~

Import and render it in src/app/layout.tsx.

Create src/components/OfflineMapButton.tsx:

~~~
"use client";

import { useState } from "react";
import { LUSAKA_BBOX, tileUrlsForBbox } from "../lib/geo";

export function OfflineMapButton() {
  const [status, setStatus] = useState("");

  async function download() {
    const urls = tileUrlsForBbox(LUSAKA_BBOX, 9, 13, "/api/tiles/{z}/{x}/{y}.pbf");
    setStatus("Downloading " + urls.length + " tiles…");
    const registration = await navigator.serviceWorker?.ready;
    if (!registration || !registration.active) {
      setStatus("Offline maps are not available in this browser");
      return;
    }
    registration.active.postMessage({ type: "PREFETCH_TILES", urls });
    setStatus("Map saved for offline use");
  }

  return (
    <div className="offline-map">
      <button type="button" onClick={download}>Download offline map</button>
      {status ? <p role="status">{status}</p> : null}
    </div>
  );
}
~~~

Add the OfflineMapButton to the home page panel.

- [ ] **Step 5: Write the failing PWA test**

Create tests/unit/pwa.test.ts:

~~~
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
const worker = readFileSync("public/sw.js", "utf8");

describe("pwa", () => {
  it("has an installable manifest", () => {
    expect(manifest.name).toContain("Nearu");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });

  it("ships a 192 and a 512 icon", () => {
    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("has a service worker that handles tile prefetch", () => {
    expect(worker).toContain("PREFETCH_TILES");
    expect(worker).toContain("nearu-tiles-v1");
  });

  it("caches api responses with a network first strategy", () => {
    expect(worker).toContain("networkFirst");
    expect(worker).toContain("/api/");
  });
});
~~~

- [ ] **Step 6: Run the test and commit**

Run: cmd.exe /c "npx vitest run tests/unit/pwa.test.ts"
Expected: PASS, 4 tests

~~~
git add scripts/gen-icons.mjs public/icons public/manifest.webmanifest public/sw.js src/components/ServiceWorkerRegistrar.tsx src/components/OfflineMapButton.tsx src/app/layout.tsx tests/unit/pwa.test.ts
git commit -m "feat: add installable PWA, generated icons and offline map download"
~~~

---

### Task 19: End-to-end smoke test and deployment

**Files:**
- Create: playwright.config.ts, tests/e2e/nearu.spec.ts
- Modify: package.json (add the e2e script, already present)

**Interfaces:**
- Consumes: the public API and the listing page from Tasks 10 and 13
- Produces: a passing Playwright suite that proves the public app works end to end, and a deployed Workers URL.

- [ ] **Step 1: Write the end-to-end test**

Create playwright.config.ts:

~~~
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30000,
  use: { baseURL: "http://localhost:3000" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120000
  },
  projects: [{ name: "chromium", use: { ...devices["Pixel 5"] } }]
});
~~~

Create tests/e2e/nearu.spec.ts:

~~~
import { expect, test } from "@playwright/test";

test("the home page loads and offers a location prompt", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /what's around you/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restaurant" })).toBeVisible();
});

test("the places api answers with a places array", async ({ request }) => {
  const response = await request.get("/api/places?lat=-15.3875&lng=28.3228&radius=5000");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(Array.isArray(body.places)).toBeTruthy();
  expect(typeof body.count).toBe("number");
});

test("a live listing renders its name and a contact action", async ({ page }) => {
  const response = await page.request.get("/api/places?lat=-15.3875&lng=28.3228&radius=50000");
  const body = await response.json();
  const places = body.places ?? [];
  test.skip(places.length === 0, "no live listings seeded yet");
  const first = places[0];
  await page.goto("/p/" + first.slug);
  await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
  await expect(page.getByRole("link", { name: "Claim this place" })).toBeVisible();
});

test("the admin area redirects to the login page when signed out", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /nearu admin/i })).toBeVisible();
});
~~~

- [ ] **Step 2: Install the browser and run the suite**

~~~
cmd.exe /c "npx playwright install chromium"
cmd.exe /c "npm run e2e"
~~~

Expected: 4 tests pass, with the listing test skipped if nothing is live yet. Seed at least one listing before the final run so the listing test actually executes rather than skipping.

- [ ] **Step 3: Deploy through Cloudflare builds**

Do not run the OpenNext build on this Windows machine. Push to GitHub and let Cloudflare build on Linux.

Create the GitHub repository if it does not exist, then connect it in the Cloudflare dashboard under Workers and Pages, create a Workers build for it, and set:

- Build command: npx opennextjs-cloudflare build --dangerouslyUseUnsupportedNextVersion && npx opennextjs-cloudflare deploy
- Build output directory: .open-next
- Root directory: (blank)

Set these environment variables in the Cloudflare dashboard. NEXT_PUBLIC_SITE_URL must be set before the first build because it is baked into metadata at build time.

~~~
NEXT_PUBLIC_SITE_URL=https://<worker-name>.<account-subdomain>.workers.dev
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
NEXT_PUBLIC_PMTILES_URL=https://<r2-public-url>/nearu-lusaka.pmtiles
NEXT_PUBLIC_NEARU_WHATSAPP=260XXXXXXXXX
NEXT_PUBLIC_NEARU_EMAIL=hello@nearu.app
ADMIN_PASSWORD=<passphrase>
ADMIN_SESSION_SECRET=<random string>
SUPABASE_SERVICE_ROLE_KEY=<secret>
~~~

Then push:

~~~
git add -A
git commit -m "chore: first deployable build"
git push origin main
~~~

Watch the Cloudflare build finish. When it is green, open the Workers URL and confirm the map renders and /api/places responds.

- [ ] **Step 4: Commit the deployment configuration**

~~~
git add playwright.config.ts tests/e2e/nearu.spec.ts
git commit -m "test: add end-to-end smoke suite for the public app"
~~~

---

### Task 20: Seeding playbook and launch checklist

**Files:**
- Create: docs/ops/seeding-playbook.md, docs/ops/owner-messages.md, docs/ops/launch-checklist.md

**Interfaces:**
- Consumes: the publish tool workflow from Task 15 and the wave plan from the spec
- Produces: the operational documents that turn the map from empty to useful. These are not code, but they are the deliverable that makes the product work, and they are what turns the 90-second publish target into a repeatable process.

- [ ] **Step 1: Write the seeding playbook**

Create docs/ops/seeding-playbook.md covering:

- The four waves with target counts, from the spec section 11.2.
- The per-listing workflow: receive the WhatsApp message, paste it into /admin/new, check the pin, upload photos, save the draft, send the pin confirmation, publish after the owner replies yes, then send the claim link.
- The 90-second target, measured per listing, and what to cut when running late (for example, skip the tagline and the description, never skip the pin or the price).
- What to do when an owner does not reply: one follow-up after two days, then move on.
- Where the wave status is tracked and what the weekly number is: listings live, listings claimed, WhatsApp enquiries per listing.

- [ ] **Step 2: Write the owner message templates**

Create docs/ops/owner-messages.md with the exact copy for:

1. The cold outreach message, which is short, asks one question, and mentions that the listing is free.
2. The "is this you?" preview message with the listing photo attached.
3. The pin confirmation message: "Is the marker on your gate? Reply yes."
4. The claim link message.
5. The weekly update message asking whether the hours and price are still right.
6. The reply to an owner who says the price is wrong.
7. The reply to an owner who asks to be removed, which removes the listing and tells them how to prevent it coming back.

- [ ] **Step 3: Write the launch checklist**

Create docs/ops/launch-checklist.md with a tick list for:

- At least 120 restaurants and bars live, 60 night clubs and locales, 45 play parks and events, 40 lodges and guest houses.
- Every listing has a confirmed pin and at least one photo.
- 50 listings claimed by owners.
- The offline map download works on a real Android phone on mobile data.
- The listing page opens on a 2 year old Android phone with the map visible.
- The WhatsApp button reaches the owner on 20 sampled listings.
- A fresh Supabase project has no anonymous read access to claims, reports or analytics.

- [ ] **Step 4: Commit**

~~~
git add docs/ops/seeding-playbook.md docs/ops/owner-messages.md docs/ops/launch-checklist.md
git commit -m "docs: add seeding playbook, owner message templates and launch checklist"
~~~

---

## Plan Self-Review

**Spec coverage.** Every section of the spec maps to a task:

| Spec section | Tasks |
|---|---|
| 2. Opportunity and wedge | Task 20 (playbook), Task 12 (map-first discovery) |
| 3. Goals and non-goals | Global Constraints 1 to 5, enforced across all tasks |
| 4. Users and use cases | Tasks 12, 13, 15 |
| 5. Categories and loops | Tasks 2, 8, 12, 15 |
| 5.4 Claim and owner badge | Tasks 6, 15, 16 |
| 6. Data model | Task 8, refined in Task 9 |
| 7. WhatsApp intake pipeline | Tasks 7, 15 |
| 8. Architecture and stack | Tasks 1, 8, 9, 10, 11, 19 |
| 8.2 Module boundaries | Tasks 3 to 9 |
| 8.4 Error handling | Tasks 10, 13, 14, 16, 18 |
| 9. Map and geo | Tasks 5, 11, 18 |
| 10. Media handling | Tasks 15, 18 |
| 11. Growth and seeding | Task 20 |
| 12. Trust and moderation | Tasks 8, 13, 15 |
| 13. Performance and data cost | Tasks 12, 15, 18 |
| 14. Monetization | Deferred by Global Constraint 1, listed in the spec backlog |
| 15. Success criteria | Task 20 launch checklist |
| 16. Instrumentation | Task 14 |
| 17. Risks | Tasks 7, 15, 18, 19 |
| 19. Open questions | The five open questions stay open and are noted below |

**Corrections to the file map in this plan.** The tree at the top of this plan lists two files that moved during writing. Apply these corrections when you build:

- src/middleware.ts is not used. The admin guard is a route group, src/app/admin/(protected)/layout.tsx, because middleware runs on the Edge runtime and the session check uses node:crypto.
- scripts/resize-image.ts becomes src/lib/resize.ts, because it runs in the browser.

**Type consistency.** The following names are used identically in every task and must not drift:

- CategoryId values: lodge, hotel, guest_house, motel, locale, restaurant, bar, night_club, play_park, event, other
- PriceBandId values: unknown, free, k1_50, k51_150, k151_300, k301_500, k500_plus
- Place status values: draft, live, hidden, reported
- Storage bucket: place-media
- Analytics event kinds used: listing_click, and whatever the client sends to /api/event
- Media path suffixes: -400.jpg, -800.jpg, -1600.jpg

**Known risks carried into execution.**

1. The Protomaps planet build URL is a daily artifact. Step 2 of Task 11 tells you to read the current URL from the index page rather than hardcoding one, and gives a MapTiler fallback if the build service is unreachable.
2. The MapLibre style in Task 11 uses the documented Protomaps source layer names. Step 4 discovers the real names and Step 6 asserts the style only uses names that exist, so a schema change fails the test rather than shipping a blank map.
3. The nearu_places function is security invoker, so it returns nothing until the RLS migration in Task 8 is applied. db-verify.mjs catches this.
4. The offline tile prefetch depends on the PMTiles file being served with CORS headers from R2. If tiles fail to cache, the map still works online; only the offline pack is affected.

**Still open from the spec.** These five questions were deliberately deferred and are not answered by this plan. Decide them before the corresponding task:

1. End-user accounts. The plan assumes none. Revisit when reviews arrive.
2. Owner badge verification depth. The plan assumes a WhatsApp confirmation is enough.
3. Event map pin behaviour. The plan assumes events show on the venue listing and on /whats-on, with no separate pin.
4. Price bands. The plan assumes both the band and the exact range are stored, and filtering uses range overlap.
5. Public versus invite launch. The plan assumes public once waves 1 and 2 are live.

---

## Fix wave — final whole branch review (2026-12-08)

A whole branch review returned zero critical issues, seven important issues and seven minor issues. This wave closes the seven important findings and the minor findings that were in scope. Four findings were deliberately left alone, and one was not applied for a reason given below.

### Closed

| Finding | What changed |
|---|---|
| 1. The claim link let a token holder rewrite the listing | `src/lib/claims.ts` decides the write in one pure function, `buildClaimPatch`, and only the fields the spec promises an owner may change are writable: hours, price, landmark and details. The name write and the phone to WhatsApp write are gone. The claim form gained a working hours control: the same HOUR_PRESETS the rest of the app uses, plus a per day override. |
| 2. The publish tool could not set attributes | `src/components/admin/AttributePicker.tsx` sends the ATTRIBUTES from the catalog through `saveDraft`, so the facilities filter can return something for the first time. |
| 3. Report was never built | `src/app/api/report/route.ts` writes to the reports table through the public client, so the anonymous insert policy governs the write, and sets the listing to reported with the admin client. `src/components/listing/ReportButton.tsx` asks which of the five problems it is. |
| 4. The event beacon bypassed RLS and nothing called it | `recordEvent` inserts through the public client and writes only a kind on the allowlist in `src/lib/analytics.ts`. `src/components/listing/ListingOpenBeacon.tsx` records a listing open. |
| 5. The admin login had no rate limit and the session never expired | `src/lib/admin-rate-limit.ts` locks an address out for fifteen minutes after five wrong tries. The session token carries a nonce and an issued at, is different on every login and expires after twelve hours. `src/app/admin/logout/route.ts` clears the cookie. |
| 6. Malformed hours could break the map for everybody | `parseTimeToMinutes` returns null for anything that is not a string, and `normaliseWeekHours` validates a week before it is written. Both write paths, the claim and the publish tool, refuse a malformed week instead of storing it. |
| 7. The public reads carried the claim token hash | The places, media and events repositories select explicit column lists. The claim token hash is now read only by the claim flow, with the service role client. |
| 8. The env module was dead code | `createPublicClient` and `createAdminClient` validate the configuration once through `src/lib/env.ts`. |
| 11. The README was stale | It describes what exists and the self hosted Protomaps basemap. |
| 14. Video was uploaded and never rendered | `src/components/listing/ListingVideo.tsx` shows the poster frame and only loads the clip after a tap. Autoplay is deliberately absent, with the reason in the code. |
| 15. The original photo was uploaded and thrown away | The uploader no longer sends the original and the server no longer asks for it. |
| 18. The search radius was unclamped in SQL | `supabase/migrations/202612030003_nearby_radius_clamp.sql` clamps it to 50 km inside the function. |
| 19. Pins were not held inside Greater Lusaka | The publish tool and the claim both clamp the pin to the bounding box. |

### Left alone on purpose

- **Finding 9, the price band and a wide range.** `bandForRange` takes the low end of the range and the filter matches on range overlap, so a K400 to K900 listing is shown as K301 to K500 and is still found by a K500 and up filter. That is the plan's own algorithm and the spec's open question 4 already documents it. It is now written down in the seeding playbook as a rule, so nobody hand edits the band.
- **Finding 10, the unbounded row limit.** Finding 18 covers the radius. The limit is left as it is.
- **Finding 12, the end to end suite.** It needs a live database, and that is documented.
- **Finding 16, the body size limit against a photo batch.** Finding 15 removes the discarded original, which is what made the batch heavy, and the uploader already sends one photo per request.
- **Finding 17, the dead exports.** Nothing was removed. `clampToBbox` is now used by the write paths.

### Finding 13 was not applied

The review asked for `serverActions` to move to the top level of `next.config.mjs`. It stays under `experimental`, because the installed Next is 15.5.29 where `serverActions` is still an experiment: `node_modules/next/dist/server/config-schema.js` defines it inside the experimental object and nowhere else, and moving it up makes the build warn "Unrecognized key(s) in object: 'serverActions'" and silently drop the twelve megabyte body limit that the admin photo upload needs. The build prints "Experiments (use with caution): serverActions", which is the honest signal for this version.

