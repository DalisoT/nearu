"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { readWhatsAppEnv } from "../lib/env";
import { PROVINCE_KEY } from "../lib/provinces";

/**
 * The message an owner sends.
 *
 * It asks for the three things the parser needs and nothing else: a name, a
 * pin and a number. The owner fills in three lines and sends it, and the
 * message that arrives is already a listing. The name has to be first,
 * because that is the line the parser reads.
 */
const OWNER_MESSAGE = [
  "Name of my place: ",
  "Location (paste a Google Maps pin): ",
  "My WhatsApp number: "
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
