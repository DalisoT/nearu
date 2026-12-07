import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, isValidSessionToken, passwordMatches, sessionToken } from "../../../lib/admin-auth";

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
    const candidate = String(formData.get("password") ?? "");
    if (!passwordMatches(candidate)) redirect("/admin/login?error=1");
    const jar = await cookies();
    jar.set(ADMIN_COOKIE, sessionToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14
    });
    redirect("/admin");
  }

  return (
    <main className="admin-login">
      <h1>Nearu admin</h1>
      {error ? <p role="alert">That passphrase was not accepted.</p> : null}
      <form action={signIn}>
        <label>
          Passphrase
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
