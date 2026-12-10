# Deploying Nearu to Cloudflare Workers

Nearu runs on Cloudflare Workers through OpenNext. The GitHub repository is the source of truth:
every push to `main` is built on Cloudflare's Linux builders and deployed to Workers. Nothing is
uploaded by hand.

## The setup that exists now

| Setting | Value |
| --- | --- |
| Repository | `DalisoT/nearu` |
| Production branch | `main` |
| Worker name | `nearu` |
| Live address | `https://nearu.mwanawamungoni1000.workers.dev` |
| Build command | `npx opennextjs-cloudflare build --dangerouslyUseUnsupportedNextVersion` |
| Deploy command | `npx opennextjs-cloudflare deploy && node scripts/apply-runtime-secret.mjs` |
| Root directory | `/` (the repository root) |

## Why the build command is not `npm run build`

`npm run build` is a plain `next build`. It produces a `.next` folder and nothing else, so the
deploy step that follows has no OpenNext output to upload and dies with:

~~~
ERROR Could not find compiled Open Next config, did you run the build command?
~~~

`opennextjs-cloudflare build` is the command that writes `.open-next/worker.js` and
`.open-next/assets/`, which is what `wrangler.jsonc` points at. Both commands are set in the
dashboard, in Workers & Pages, nearu, Settings, Builds.

The `--dangerouslyUseUnsupportedNextVersion` flag is kept on purpose. OpenNext supports Next 15
until Next 17 ships, and the flag makes the build keep working instead of failing closed when the
support window moves.

## Environment variables live in two places

Cloudflare Workers Builds keeps build variables and runtime variables apart. The `NEXT_PUBLIC_`
values are inlined into the JavaScript bundle while Next.js compiles, so a value missing from the
build variables is baked in as undefined and cannot be fixed later.

~~~
BUILD (Workers & Pages, nearu, Settings, Builds, Variables and secrets)
NEXT_PUBLIC_SITE_URL=https://nearu.mwanawamungoni1000.workers.dev
NEXT_PUBLIC_SUPABASE_URL=https://vqdkfzgqnuornwwmkvlj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
NEXT_PUBLIC_PMTILES_URL=https://vqdkfzgqnuornwwmkvlj.supabase.co/storage/v1/object/public/basemap/nearu-lusaka.pmtiles
NEXT_PUBLIC_NEARU_WHATSAPP=260761038084
NEXT_PUBLIC_NEARU_EMAIL=hello@nearu.app
SUPABASE_SERVICE_ROLE_KEY=<service role key>   (build scope, applied to the worker by the deploy step)
NEARU_ADMIN_PASSWORD=<the passphrase>            (secret, applied to the worker by the deploy step)
NEARU_ADMIN_SESSION_SECRET=<a long random string>  (secret, applied to the worker by the deploy step)

RUNTIME (Workers & Pages, nearu, Settings, Variables and secrets)
ADMIN_PASSWORD=<the passphrase>              (secret, applied by the build)
ADMIN_SESSION_SECRET=<a long random string>  (secret, applied by the build)
~~~

The six `NEXT_PUBLIC_` values live only in the build scope. Next.js inlines each one while it
compiles, and the code reads them one by one on purpose so the build-time value is the one that
gets used. The site works with no runtime copy of them.

Mark the two admin secrets as Secret, not Variable. A Variable shows its value in the dashboard
in clear text.

## The country is split into one archive per province

One archive for the whole of Zambia is 264 MB and the storage host will not
take it: the request comes back with `"Payload too large"`, because the plan
caps a file at 50 MB. So the country is cut into the ten provinces, one
archive each, and the map loads the province it is showing.

The archives are named after the province, `nearu-lusaka.pmtiles` through
`nearu-western.pmtiles`, and they sit next to each other in the basemap
bucket with the fonts. The map takes the host from `NEXT_PUBLIC_PMTILES_URL`
and swaps the file name for the province, so one setting covers the country.

Build them with the extract tool, one province at a time:

~~~
tools/pmtiles.exe extract https://build.protomaps.com/20261208.pmtiles tools/nearu-southern.pmtiles --bbox=23.8,-18.6,28.6,-16.0 --minzoom=6 --maxzoom=14
~~~

Then upload them. `scripts/upload-missing-archives.mjs` skips the ones that
are already there and retries the ones that are not, because a long upload
on a home connection gets dropped now and then. `scripts/check-archives.mjs`
reports what the bucket actually holds.

The service worker must not fetch a whole archive before it can answer a
range request. It used to, which meant every visitor downloaded the whole
basemap before they saw a tile. It now passes the range to the origin and
only keeps a file whole when the reader asks for it with the offline button.
## The worker secrets cannot be added from the dashboard

The dashboard refuses to add a runtime variable to a worker that Workers Builds owns. The dialog
answers with the single word "Try again" and nothing is applied. It worked before the first Git
build, because the worker was still the placeholder script the dashboard had uploaded itself.
Once the OpenNext build deployed the real script, every "Add variable and deploy" in the
dashboard failed.

So every secret is applied from inside the build instead. `scripts/apply-runtime-secret.mjs` runs
`wrangler secret put` for `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD` and
`ADMIN_SESSION_SECRET` after the code is deployed, and the values come from the build
environment, where Workers Builds keeps the build variables and secrets. The result is a real
secret binding on the worker, not a plaintext value.

The admin passphrase rides along as the build secret `NEARU_ADMIN_PASSWORD`, and the session
signing key as `NEARU_ADMIN_SESSION_SECRET`. Both are in `.env.local` as well, so the worker can
be rebuilt from scratch without anyone having to remember a value from an earlier session. The
script prints a short fingerprint of each value it applies, so the build log shows that the
secret landed without printing the secret itself.

After a successful build the worker has four bindings: ADMIN_PASSWORD, ADMIN_SESSION_SECRET and
SUPABASE_SERVICE_ROLE_KEY as secret_text, and ASSETS for the static files.

## Triggering a build

Push to `main`. The dashboard has no retry button for a failed build, so a push is the way to
re-run one. Watch the log in Workers & Pages, nearu, Deployments, Builds.

## Running the build on this machine

Do not run `opennextjs-cloudflare build` on Windows. It hangs and prints a Windows incompatibility
warning. Cloudflare builds on Linux. Use the local build only for type checking and tests:

~~~
cmd.exe /c "cd /d <repo> && npm test"
cmd.exe /c "cd /d <repo> && npm run build"
~~~

## Notes

- The basemap is not on R2. It is a 6.3 MB PMTiles file in the Supabase `basemap` storage bucket,
  which serves range requests with `access-control-allow-origin: *`, so MapLibre reads it over
  HTTP without a worker in front of it.
- `.env.local` is gitignored. Everything the build needs has to be set in the dashboard, not in a
  file in the repository.
- `.npmrc` sets `legacy-peer-deps=true` so the Cloudflare `npm ci` does not stop on the peer
  dependency conflict between Next 15 and the OpenNext packages.
