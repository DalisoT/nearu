import { NextResponse } from "next/server";
import { ADMIN_COOKIE } from "../../../lib/admin-auth";

/**
 * Sign the operator out.
 *
 * The cookie is cleared by expiring it, which is the only way to take a
 * session away once it has been handed out. It is a POST so that a link
 * cannot end someone's session by accident.
 */
export async function POST(request: Request) {
  const response = NextResponse.redirect(new URL("/admin/login", request.url), { status: 303 });
  response.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
  return response;
}
