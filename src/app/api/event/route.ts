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
