import { NextResponse } from "next/server";
import { buildEventMeta, isEventKind, recordEvent } from "../../../lib/analytics";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const kind = typeof body?.kind === "string" ? body.kind : "";

    // A kind that is not on the list is ignored: nothing is written. The
    // caller is told so it does not wait for an event that never lands.
    if (!isEventKind(kind)) {
      return NextResponse.json({ ok: false, error: "Unknown event kind" }, { status: 400 });
    }

    await recordEvent(
      kind,
      typeof body?.placeId === "string" ? body.placeId : null,
      typeof body?.target === "string" ? body.target : null,
      buildEventMeta(body?.meta ?? null)
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
