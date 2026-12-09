# Launch checklist

Nothing goes public until every box is ticked. Work top to bottom. The map has to be worth opening, and it has to be safe to open.

Put the launch date next to the sign-off at the bottom.

## 1. The map has places on it

- [ ] 120 or more restaurants and bars live
- [ ] 60 or more night clubs and locales live
- [ ] 45 or more play parks and events live
- [ ] 40 or more lodges, guest houses, hotels and motels live
- [ ] 250 or more live in total, and all ten categories represented
- [ ] Every category except lodges has coverage within about 3 km of central Lusaka (-15.3875, 28.3228)

Check it with one query in the Supabase SQL editor:

~~~
select category,
       count(*) filter (where status = 'live') as live,
       count(*) filter (where status = 'live' and owner_claimed) as claimed
from places
group by category
order by live desc;
~~~

## 2. Every listing is ground truth

- [ ] Every live listing has a pin the owner confirmed with a "yes" on WhatsApp
- [ ] Every live listing has at least one photo
- [ ] Every live listing has a price or a deliberate "Ask"
- [ ] Every live listing has a phone number stored as +260 and nine digits, no leading zero
- [ ] No draft, hidden or reported listing is visible to a visitor

Check the photos with:

~~~
select p.id, p.name, p.category
from places p
left join media m on m.place_id = p.id and m.kind = 'photo'
where p.status = 'live' and m.id is null;
~~~

That query must return nothing. Check the phone numbers with:

~~~
select id, name, phone, whatsapp from places
where status = 'live' and (whatsapp is null or whatsapp !~ '^\+?260[0-9]{9}$');
~~~

That must also return nothing. A number in local format makes the WhatsApp button on the listing dead.

## 3. Owners can look after their own listing

- [ ] 50 or more listings claimed by owners
- [ ] A claim link opens a page where the owner can change their hours and price
- [ ] The claim page has an hours control, so the owner can set their own opening hours without messaging anyone
- [ ] The token stops working after one use
- [ ] "Claim this place" on a listing opens WhatsApp with the listing reference in it
- [ ] Known v1 limitation, told to every owner: the claim link changes the hours, the price, the landmark line and the details, but it does not change the photos. A photo change comes to the operator over WhatsApp and is uploaded in the publish tool

## 4. It works on a cheap phone with no signal

- [ ] The offline map download completes on a real Android phone on mobile data
- [ ] The whole Greater Lusaka basemap is about 6.3 MB, so the offline pack fits in a browser cache without a fight
- [ ] With that phone in airplane mode, the map still renders Greater Lusaka and the pins still show
- [ ] The listing page opens on a two-year-old Android phone, with the map visible and no white screen
- [ ] Photos load from cache on that old phone, without a spinner that never ends

## 5. The WhatsApp button reaches real people

- [ ] Sample 20 listings spread across all four waves
- [ ] Open each one and tap WhatsApp
- [ ] Each one opens the right owner's chat, with the message pre-filled
- [ ] No dead number, no wa.me link with a leading zero, no chat that opens but is empty

## 6. The database does not leak

- [ ] Anonymous read of claims returns no rows
- [ ] Anonymous read of reports returns no rows
- [ ] Anonymous read of analytics_events returns no rows
- [ ] The private tables have no select grant for the anon role either, so a later migration that switched RLS off could not expose them
- [ ] Anonymous read of places returns live rows only, never drafts
- [ ] The service role key is not in the client bundle

Run the whole thing with one command:

~~~
cmd.exe /c "cd /d <repo> && node --env-file=.env.local scripts/db-verify.mjs"
cmd.exe /c "cd /d <repo> && node --env-file=.env.local scripts/verify-schema.mjs"
~~~

The second one writes a draft and a live place, checks that the anon role sees only the live one, and removes both again.

Check the refusals with the anon key, one line each:

~~~
curl -i "https://<project-ref>.supabase.co/rest/v1/claims?select=*" -H "apikey: <anon-key>" -H "Authorization: Bearer <anon-key>"
~~~

Expect no rows back. Row level security is a filter rather than a switch, so a table with RLS on and no select policy answers 200 with an empty array, not a 403. Repeat for reports and analytics_events. Then read places the same way and confirm that nothing with a draft or hidden status comes back.

## 7. The environment is set

Cloudflare Workers Builds keeps two sets of variables and they are not the same thing.

**Build variables** - read while Next.js compiles. Every NEXT_PUBLIC_ value is inlined into the
bundle at this moment, so a value that is missing here is baked in as undefined and cannot be
fixed by setting it later.

~~~
NEXT_PUBLIC_SITE_URL=https://nearu.mwanawamungoni1000.workers.dev
NEXT_PUBLIC_SUPABASE_URL=https://vqdkfzgqnuornwwmkvlj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
NEXT_PUBLIC_PMTILES_URL=https://vqdkfzgqnuornwwmkvlj.supabase.co/storage/v1/object/public/basemap/nearu-lusaka.pmtiles
NEXT_PUBLIC_NEARU_WHATSAPP=260761038084
NEXT_PUBLIC_NEARU_EMAIL=hello@nearu.app
~~~

**Production variables** - read when the worker runs.

~~~
SUPABASE_SERVICE_ROLE_KEY=<service role key>   (secret)
ADMIN_PASSWORD=<the passphrase>              (secret)
ADMIN_SESSION_SECRET=<a long random string>  (secret)
~~~

Set the NEXT_PUBLIC ones in both places. The build reads them at compile time, and the same
values are harmless at runtime.

The site address is not a guess: the account subdomain is `mwanawamungoni1000`, so the live
address is `https://nearu.mwanawamungoni1000.workers.dev`. It is baked in at build time, so a
change to it means a rebuild.


- [ ] NEXT_PUBLIC_SITE_URL is set, and it was set before the build, because it is baked in at build time
- [ ] NEXT_PUBLIC_NEARU_WHATSAPP is set to the WhatsApp Business number
- [ ] NEXT_PUBLIC_PMTILES_URL points at the hosted PMTiles file, which is the public URL of the basemap bucket
- [ ] The ten province archives and the two glyph font ranges are all in the basemap storage bucket
- [ ] A range request against that URL answers 206 with the right bytes, not a 200 with the whole file
- [ ] NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set
- [ ] The admin password and the admin session secret are not the placeholders they started as. Both were left as "choose a long passphrase" and "choose a long random string", which is a guessable password on the publish tool and, worse, a guessable session secret that lets anyone forge an admin cookie without the password at all. The session secret is the one that matters.
- [ ] The admin password and the admin session secret in .env.local are the same two values that are set on the worker, so the local publish tool and the live one agree
- [ ] The build is deployed, and the deployed site opens on the public URL

The build settings and the two variable lists live in `docs/ops/deploy-to-cloudflare.md`.
Read that before touching the dashboard.

## 8. The week after launch

Not a gate, but do it anyway.

- [ ] Write the three numbers down: live, claimed, enquiries per listing
- [ ] Run the 20-listing WhatsApp check again, on the live URL this time
- [ ] Fix any listing that got no clicks, then ask that owner what they think is wrong
- [ ] Start wave 2 if wave 1 is holding

## 9. Reporting and the clip

- [ ] Reporting a listing writes a row in the reports table
- [ ] A reported listing stops appearing on the map and on its own page
- [ ] The moderation queue at /admin/reports lists the reported listings, and "Put back on the map" brings one back and marks the report resolved
- [ ] A listing with a clip shows the poster frame first and only plays after a tap, and never plays on its own

Check the first two with:

~~~
select p.name, r.reason, r.created_at
from reports r
join places p on p.id = r.place_id
order by r.created_at desc
limit 20;
~~~

## Sign-off

Launch date:

Live listings:

Claimed listings:

WhatsApp enquiries per listing:

Signed off by:
