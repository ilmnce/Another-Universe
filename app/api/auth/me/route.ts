import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, parseSessionToken } from "@/lib/auth";

export async function GET() {
  const store = await cookies();
  const user = parseSessionToken(store.get(SESSION_COOKIE)?.value);
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  return NextResponse.json({ ok: true, username: user.username });
}
