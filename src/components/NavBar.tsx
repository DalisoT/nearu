"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { readWhatsAppEnv } from "../lib/env";
import { PROVINCE_KEY } from "../lib/provinces";

/**
 * The message an owner sends.
 *
 * It asks for two things: the name of the place, typed, and the location,
 * tapped. Asking for a Google Maps link was wrong, because copying one means
 * leaving the chat, opening Maps, long pressing the pin and pasting it back,
 * and nobody does that. The location button is one tap and everybody knows
 * it, so that is what the message asks for.
 *
 * The number is not asked for either. The number the owner writes from is
 * the number on the listing, and asking for it a second time is a chance
 * to type it wrong and leave a dead button on the map.
 *
 * The name is on the second line because the first line is the instruction,
 * and the parser reads the first line that is not a greeting.
 */
const OWNER_MESSAGE = [
  "Hello Nearu, tap the paperclip, choose Location, and send your place.",
  "Name of my place: "
].join("\n");

/**
 * The three places a visitor can go.
 *
 * The map is the product, so it comes first. The events come second,
 * because a weekend is decided by what is on. The third one is the way in:
 * an owner who wants their place on the map starts a WhatsApp message, and
 * the message already asks for the name, the pin and the number.
 *
 * The bar sits at the bottom of a phone, where a thumb reaches, and at the
 * top of a desktop, where a mouse reaches.
 */
export function NavBar() {
  const pathname = usePathname();
  const [province, setProvince] = useState("");

  useEffect(() => {
    try {
      setProvince(window.localStorage.getItem(PROVINCE_KEY) ?? "");
    } catch {
      setProvince("");
    }
  }, []);

  // The operator's own screens do not carry the visitor's bar.
  if (pathname?.startsWith("/admin")) return null;

  const whatsapp = readWhatsAppEnv({
    NEXT_PUBLIC_NEARU_WHATSAPP: process.env.NEXT_PUBLIC_NEARU_WHATSAPP
  });
  const number = whatsapp.ok ? whatsapp.env.NEXT_PUBLIC_NEARU_WHATSAPP : "";
  const addHref = number
    ? "https://wa.me/" + number + "?text=" + encodeURIComponent(OWNER_MESSAGE)
    : "";
  const eventsHref = province ? "/whats-on?province=" + province : "/whats-on";

  return (
    <nav className="nav-bar" aria-label="Main">
      <Link className={pathname === "/" ? "nav-item is-current" : "nav-item"} href="/">
        Map
      </Link>
      <Link
        className={pathname === "/whats-on" ? "nav-item is-current" : "nav-item"}
        href={eventsHref}
      >
        What&apos;s on
      </Link>
      {addHref ? (
        <a className="nav-item nav-cta" href={addHref} target="_blank" rel="noreferrer">
          Add my place
        </a>
      ) : null}
    </nav>
  );
}
