# Seeding playbook

Nearu is a map. An empty map is a broken app, and no amount of code fixes that. This is how you fill it: one listing at a time, on your phone, in the evening.

One number governs everything below: a listing goes live in under 90 seconds. Measure it per listing, not as a weekly average. If publishing takes three minutes, you will never publish 265 listings, and the map stays empty.

## The waves

| Wave | What | Target | Why this order |
|---|---|---|---|
| 1 | Restaurants and bars | ~120 | Densest in Lusaka, owners reply fastest, and it is what people will actually open the app for |
| 2 | Night clubs and locales | ~60 | Nightlife owners promote themselves and answer fast, and this is what Nearu does that the competitors do not |
| 3 | Play parks and events | ~45 | Small but high intent. Families and weekend plans are a real repeat-use habit |
| 4 | Lodges, guest houses, hotels, motels | ~40 | Slower to pin because they sit on private roads and spread across Greater Lusaka. View-only, no booking |

265 listings in total. At a realistic 15 a day that is about 18 evenings of work.

Two rules on order. Do not start wave 2 until wave 1 has 60 live. Do not start wave 4 until wave 3 has 30. A category with three listings is honest and useful. A category with zero listings looks broken, so a zero-result filter still shows "are you the owner? claim this spot".

Density target: every category except lodges has coverage within about 3 km of central Lusaka. The publish tool opens on -15.3875, 28.3228, so that is the point you measure from. Lodges are legitimately further out and that is honest, not a failure.

## One listing, start to finish

The owner's message usually carries four things: their name, a Google Maps location link, their price and their number. Sometimes photos as well.

1. **Open /admin/new.** Log in at /admin/login first.
2. **Paste the whole message** into "1. Paste the owner's WhatsApp message", then tap out of the box. The tool reads it when the box loses focus and fills in the name, phone, pin and price.
3. **Check what it filled in.** Do not trust it. Read the table below first.
4. **Set the category.** Ten categories plus "Other". If the venue is genuinely mixed, "Other" beats a wrong guess.
5. **Set area and landmark.** Area is the neighbourhood: Kabulonga, Lusaka CBD, Chelstone, Kafue. Landmark is how someone actually finds the place: "after the Manda Road turnoff". Leave the formal address alone. Zambian directions are landmark directions.
6. **Set the price.** From (K), To (K), Per. The unit is never guessed for you: per night, per person, per meal, entry, per session, per table, or Not stated.
7. **Set the hours and the facilities.** Pick a preset for the hours. If nothing fits, take the closest and fix it later. "Not listed" is honest, and a listing with no hours is never hidden by the Open now filter. Then tick the facilities that are really there, on the chips under the hours: parking, Wi-Fi, air conditioning, pool, live music and the rest. Visitors filter the map on those chips, so a listing with no facilities ticked is a listing nobody can find by facility, and a tick that is not true sends people to the wrong door.
8. **Check the pin.** The section "2. Check the pin" opens the map on the pasted coordinates, zoomed in. Drag the marker onto the gate, the door, the exact spot, or tap the map to drop it there. The coordinates print under the map; read them back before you save.
9. **Save the draft.** Tap Save draft. The photo step only appears after this, and a failed upload never loses the listing because the draft is already in the database.
10. **Photos.** Choose them from the phone. Each one is resized in the browser to 400, 800 and 1600 pixels, then uploaded. One photo is enough to publish; five to fifteen is the aim. One optional clip, 30 MB maximum.
11. **Send the pin confirmation.** One message: "Is the marker on your gate? Reply yes."
12. **Publish only after the reply.** Tap "Publish now". If the owner says no, or says the pin is on the other side of the road, move it and ask again. Never publish an unconfirmed pin.
13. **Send the claim link.** Tap "Create claim link". You get https://nearu.app/claim/<token>. Send it so the owner can keep their own hours, prices, landmark line and details right. The claim page has an hours control, so the owner can set their own opening hours without messaging you. The token is single-use: once they have used it they ask you, and you make another. The name and the phone number are not editable by the owner, because the link travels over WhatsApp. If either is wrong, fix it yourself in the publish tool. **The claim link does not change the photos.** There is no photo upload on the claim page in v1. A photo change comes to you over WhatsApp and you upload it in the publish tool, so tell the owner that when you send the link.

Steps 2 to 10 are the 90 seconds. Steps 11 to 13 wait on the owner, not on your stopwatch.

## What the parser fills in, and what it misses

The parser reads the pasted message and nothing else. It is good at coordinates and prices, and it makes assumptions you have to check.

| From the message | What you get | Where it goes wrong |
|---|---|---|
| First usable line | The name | It takes the first line that is not a link, a number or a coordinate. "Good evening" becomes the name of your listing. Check it. |
| A mobile written with a leading 0, like 0971234567 | The phone, rewritten as +260971234567 | It only reads a Zambian mobile written that way. "+263 97 123 4567" is missed, and so is a landline. Type those in yourself. |
| "K350" or "K350 - K600" | Price from and price to | It needs the K. "350" on its own is not read. The per-unit is never read at all. |
| A link carrying @lat,lng or ?q=lat,lng | The pin | A short maps.app.goo.gl link carries no coordinates. Then you find the spot by eye on the map, which takes minutes, not seconds. |
| Any http link | Nothing | The source link is read but not kept on the listing. |

Two more things the parser will not do for you. The name is only trusted if the message also carries a phone, a pin, a price or a link, so a message with no coordinates can leave you with no name at all. And the pin it gives you is the point the owner shared, which is often a road blob. Moving it onto the gate is your job, and it is the whole product.

## When you are running late

Cut in this order:

1. The tagline, the owner's own one line. The publish form has no tagline box at the moment. If one gets added, leave it empty first and fill it in when they claim.
2. The description. There is no description box on the form either. Empty now, filled in later when they claim.
3. The facilities chips. Tick nothing rather than guessing. An unticked chip is a filter that returns nothing, which is honest. A wrong tick sends someone to a door that does not have a pool.
4. The landmark line, if you cannot get it in one attempt. Ask later.
5. Photos 2 to 15. One photo is enough to publish.
6. The clip. Never shoot one on the spot.

Never cut: the name, the category, the pin, the phone number, the price, the hours, one photo, and the pin confirmation message. Those are the listing. The rest is decoration.

The owner can correct their own hours on the claim link, and the claim page has an hours control for exactly that. Set the closest preset rather than leaving the hours blank.

Also never skip the pin confirmation because you are tired. An unconfirmed pin is how the map fills with fakes.

## When an owner does not reply

One follow-up after two days. Then move on.

Follow-up copy, send as it is:

> Hi [Name], your place is ready to go on the Nearu map. Reply yes and I publish it. No problem if not.

If there is still no reply, the listing stays a draft. Never publish an unconfirmed pin. That single rule is the defence against fake listings, and it is worth more than any moderation queue.

If the owner replies "no" to the pin, move the pin, ask once more. If they do not answer the second time, leave the listing as a draft and move on.

## Reaching owners

Three channels, in the order they convert:

1. **A warm personal introduction.** Venue owners already know you through The Richard Standard network. A personal message beats any broadcast.
2. **WhatsApp community and broadcast groups.** Lusaka hospitality and nightlife groups.
3. **Drive through Kabulonga and the CBD** with a phone and a camera. Slow, and the most work, but these produce the exact pins that are the whole point of the product.

On top of all three, the trick that converts best: send the owner a preview of their own listing and ask them to confirm it. A one-word reply to something that already looks done converts far better than asking someone to fill in a form.

## The three numbers, every week

- Listings live
- Listings claimed
- WhatsApp enquiries per listing

Where they come from:

- /admin shows the last 50 listings with live and claimed counts. That is a quick look, not the full count.
- The full counts come from one query in the Supabase SQL editor:

~~~
select category,
       count(*) filter (where status = 'live') as live,
       count(*) filter (where status = 'live' and owner_claimed) as claimed
from places
group by category
order by live desc;
~~~

- Enquiries per listing is the count of WhatsApp clicks on the listing page over the last seven days, divided by live listings:

~~~
select
  (select count(*) from analytics_events
     where kind = 'listing_click' and target = 'whatsapp'
     and created_at > now() - interval '7 days') as clicks_7d,
  (select count(*) from places where status = 'live') as live;
~~~

A click is the closest thing to an enquiry you can count without asking the owner. Listing opens are not tracked yet, so a listing with no clicks in a week is a bad listing and you should ask the owner what they think is wrong.

Write the three numbers down every Sunday in a pinned message to yourself, one line per week. Write them down. If you do not, you will remember them as better than they are.

## Rules that keep the map honest

- Never publish an unconfirmed pin.
- A pin outside Greater Lusaka is pulled to the edge of the map area when the draft is saved, and the publish tool tells you that it did it. Greater Lusaka is the whole product. If a venue really is in Ndola, it does not belong on this map.
- price_band is a display convenience. It is worked out from the low end of the price range, and the public filter matches on the range overlapping the band, not on the band itself. A K400 to K900 listing shows as K301 to K500 and is still found by a visitor filtering K500 and up. Do not hand edit the band.
- Store the phone as +260 followed by nine digits, with no leading zero. The WhatsApp button on the listing builds a wa.me link from that number, and "0971234567" produces a dead link. "+260971234567" works.
- Set NEXT_PUBLIC_SITE_URL before you send any claim link. The link is built from it, and it is baked in at build time.
- Set NEXT_PUBLIC_NEARU_WHATSAPP so claim requests and claim links land in the right inbox.
- A venue with no mobile number gets no WhatsApp button on its listing, only the Call button. If you know a mobile, put it in.
- Photos are resized on the phone, in the browser. On a slow connection one photo takes a few seconds and five takes a minute. Pick the best photo first, publish, add the rest later.
