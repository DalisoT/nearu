"use client";

import { useState } from "react";
import { createEvent } from "../../app/admin/(protected)/events/actions";

interface Props {
  placeId: string;
}

export function EventForm({ placeId }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(formData: FormData) {
    setBusy(true);
    try {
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
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="event-form">
      <h2>Add an event</h2>
      <p className="hint">
        The event shows on the venue&apos;s listing and on What&apos;s on. Prices are for display only.
      </p>
      <form action={submit}>
        <label>
          Title
          <input name="title" placeholder="Saturday night gig" required />
        </label>
        <label>
          Description
          <textarea name="description" placeholder="What is happening" rows={3} />
        </label>
        <label>
          Starts
          <input name="startsAt" type="datetime-local" required />
        </label>
        <label>
          Price note
          <input name="priceNote" placeholder="K50 cover" />
        </label>
        <label>
          Ticket link
          <input name="ticketUrl" placeholder="https://tickets.example" />
        </label>
        <label>
          Ticket price
          <input name="ticketPrice" type="number" placeholder="5000" />
        </label>
        <button type="submit" disabled={busy}>Add event</button>
      </form>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
