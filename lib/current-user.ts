import { cookies } from "next/headers";
import { SESSION_COOKIE, parseSessionToken, type AuthUser } from "@/lib/auth";
import { ensureOwnership } from "@/lib/ownership";

/** User login saat ini dari cookie sesi, atau null. */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const store = await cookies();
  const user = parseSessionToken(store.get(SESSION_COOKIE)?.value);
  if (user) await ensureOwnership().catch(() => undefined);
  return user;
}
