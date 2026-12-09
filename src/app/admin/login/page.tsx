import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_COOKIE,
  SESSION_TTL_MS,
  createSessionToken,
  isValidSessionToken,
  passwordMatches
} from "../../../lib/admin-auth";
import {
  clearFailures,
  isLockedOut,
  lockoutRemainingMs,
  recordFailure
} from "../../../lib/admin-rate-limit";
import { clientAddressKey } from "../../../lib/client-address";

export default async function AdminLoginPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const store = await cookies();
  if (isValidSessionToken(store.get(ADMIN_COOKIE)?.value)) redirect("/admin");

  const { error } = await searchParams;

  async function signIn(formData: FormData) {
    "use server";
    const key = "login:" + (await clientAddress());

    // Five wrong tries and the address is locked out for a quarter of an
    // hour. The admin area is the only write path to the whole database, so
    // an unlimited number of guesses is not acceptable.
    if (isLockedOut(key)) {
      redirect("/admin/login?error=locked");
    }

    const candidate = String(formData.get("password") ?? "");
    if (!passwordMatches(candidate)) {
      recordFailure(key);
      redirect("/admin/login?error=1");
    }
    clearFailures(key);

    const jar = await cookies();
    jar.set(ADMIN_COOKIE, createSessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.floor(SESSION_TTL_MS / 1000)
    });
    redirect("/admin");
  }

  return (
    <main className="admin-login">
      <div className="admin-card">
      <h1>Nearu admin</h1>
      {error === "locked" ? (
        <p role="alert">
          Too many wrong tries. Wait {lockoutMinutes(await clientAddress())} minutes and try again.
        </p>
      ) : error ? (
        <p role="alert">That passphrase was not accepted.</p>
      ) : null}
      <form action={signIn}>
        <label>
          Passphrase
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        <button type="submit">Sign in</button>
      </form>
      </div>
    </main>
  );
}

/**
 * How long the lockout still has to run.
 *
 * The counter lives in the memory of the running instance, so on a busy edge
 * network it may not be found at all. In that case the full lockout is
 * assumed rather than none.
 */
async function lockoutMinutes(address: string): Promise<number> {
  const remaining = lockoutRemainingMs("login:" + address);
  if (remaining <= 0) return 15;
  return Math.max(1, Math.ceil(remaining / 60000));
}

/**
 * Where the attempt came from.
 *
 * The key is built by the shared address helper, so the address Cloudflare
 * set and the address a caller put in the forwarded header never land in the
 * same bucket. A forged header therefore cannot lock the operator out of
 * their own admin area by aiming at their address.
 */
async function clientAddress(): Promise<string> {
  const headersList = await headers();
  return clientAddressKey(headersList);
}
