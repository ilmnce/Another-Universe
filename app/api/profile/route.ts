import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, parseSessionToken } from "@/lib/auth";
import { getUserProfile, saveUserProfile } from "@/lib/user-profile";

async function currentUser() {
  const store = await cookies();
  return parseSessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function GET() {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  const profile = await getUserProfile(user.id);
  return NextResponse.json({ username: user.username, profile });
}

export async function PUT(req: Request) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Data profil tidak valid." }, { status: 400 });
  }
  const profile = await saveUserProfile(user.id, body);
  return NextResponse.json({ username: user.username, profile });
}
