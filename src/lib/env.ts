import { z } from "zod";

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_PMTILES_URL: z.string().url(),
  NEXT_PUBLIC_SITE_URL: z.string().url()
});

const serverSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20)
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function fail(label: string, error: z.ZodError): never {
  const keys = error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error("Invalid environment for " + label + ": missing or invalid " + keys);
}

export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  const result = publicSchema.safeParse(raw);
  if (!result.success) fail("public", result.error);
  return result.data;
}

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const result = serverSchema.safeParse(raw);
  if (!result.success) fail("server", result.error);
  return result.data;
}
