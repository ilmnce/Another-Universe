import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  signIn,
} from "@/lib/auth";
import { createRateLimiter, getClientIp } from "@/lib/rate-limit";

const loginLimiter = createRateLimiter({
  maxFailures: 8,
  windowMs: 15 * 60 * 1000,
});

export async function POST(req: Request) {
  let body: { username?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) {
    return NextResponse.json(
      { error: "Username dan password wajib diisi." },
      { status: 400 }
    );
  }

  const key = `login:${getClientIp(req)}:${username.toLowerCase()}`;
  const decision = loginLimiter.check(key);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${decision.retryAfterSeconds} detik.` },
      { status: 429 }
    );
  }

  try {
    const user = await signIn(username, password);
    if (!user) {
      loginLimiter.recordFailure(key);
      return NextResponse.json(
        { error: "Username atau password salah." },
        { status: 401 }
      );
    }
    loginLimiter.reset(key);
    const response = NextResponse.json({ ok: true, username: user.username });
    response.cookies.set(
      SESSION_COOKIE,
      createSessionToken(user),
      sessionCookieOptions()
    );
    return response;
  } catch (err) {
    console.error("Sign in gagal:", err);
    return NextResponse.json(
      { error: "Server lagi bermasalah. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
