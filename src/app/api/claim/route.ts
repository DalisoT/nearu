import { NextResponse } from "next/server";
import { applyClaim, type ClaimPayload } from "../../../lib/claims";
import { claimNoticeText } from "../../../lib/claim-notices";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const payload: ClaimPayload = {
      token: typeof body?.token === "string" ? body.token : "",
      landmark: typeof body?.landmark === "string" ? body.landmark : undefined,
      details: typeof body?.details === "string" ? body.details : undefined,
      priceMin: readPrice(body?.priceMin),
      priceMax: readPrice(body?.priceMax),
      priceUnit: typeof body?.priceUnit === "string" ? body.priceUnit : undefined,
      hours: body?.hours
    };

    const result = await applyClaim(payload);
    if (!result.ok) {
      const status = result.code === "invalid_token" ? 404 : result.code === "invalid_input" ? 400 : 500;
      return NextResponse.json({ error: result.error }, { status });
    }
    return NextResponse.json({
      ok: true,
      slug: result.slug,
      notices: result.notices.map(claimNoticeText)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Prices arrive as numbers or as form style strings. An unusable value comes
 * back as NaN so the listing keeps the price it already had.
 */
function readPrice(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  const text = String(value).trim();
  if (text === "") return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}
