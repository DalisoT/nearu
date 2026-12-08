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

## The service role key cannot be added from the dashboard

The dashboard refuses to add a runtime variable to a worker that Workers Builds owns. The
dialog answers with the single word "Try again" and nothing is applied. It worked
before the first Git build, because the worker was still the placeholder script the
dashboard had uploaded itself. Once the OpenNext build deployed the real script, every
"Add variable and deploy" in the dashboard failed.

So the secret is applied from inside the build instead. `scripts/apply-runtime-secret.mjs`
runs `wrangler secret put SUPABASE_SERVICE_ROLE_KEY --name nearu` after the code is
deployed, and the value comes from the build environment, where Workers Builds puts the
build variables. The result is a real secret binding on the worker, not a plaintext value.

That means `SUPABASE_SERVICE_ROLE_KEY` is set as a **build variable**, not only as a
runtime variable. It is marked Secret in the build scope so the dashboard masks it.

The two admin secrets are normal runtime variables in the dashboard, because they were
added before the first build and are already bound.

Cloudflare Workers Builds keeps build variables and runtime variables apart. The
`NEXT_PUBLIC_` values are inlined into the JavaScript bundle while Next.js compiles, so a value
missing from the build variables is baked in as undefined and cannot be fixed later.

Set the six `NEXT_PUBLIC_` values in **both** places, and the three secrets in the runtime place
only:

~~~
BUILD (Workers & Pages, nearu, Settings, Builds, Variables and secrets)
NEXT_PUBLIC_SITE_URL=https://nearu.mwanawamungoni1000.workers.dev
NEXT_PUBLIC_SUPABASE_URL=https://vqdkfzgqnuornwwmkvlj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
NEXT_PUBLIC_PMTILES_URL=https://vqdkfzgqnuornwwmkvlj.supabase.co/storage/v1/object/public/basemap/nearu-lusaka.pmtiles
NEXT_PUBLIC_NEARU_WHATSAPP=260761038084
NEXT_PUBLIC_NEARU_EMAIL=hello@nearu.app
SUPABASE_SERVICE_ROLE_KEY=<service role key>  (secret, build scope, applied to the worker by the deploy step)

RUNTIME (Workers & Pages, nearu, Settings, Variables and secrets)
SUPABASE_SERVICE_ROLE_KEY=<service role key>   (secret)
ADMIN_PASSWORD=<the passphrase>              (secret)
ADMIN_SESSION_SECRET=<a long random string>  (secret)
~~~

Mark the three secrets as Secret, not Variable. A Variable shows its value in the dashboard in
clear text.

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
