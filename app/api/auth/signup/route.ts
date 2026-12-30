import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  signUp,
} from "@/lib/auth";
import { createRateLimiter, getClientIp } from "@/lib/rate-limit";

const signupLimiter = createRateLimiter({
  maxFailures: 10,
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

  const key = `signup:${getClientIp(req)}`;
  const decision = signupLimiter.check(key);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: `Terlalu banyak percobaan. Coba lagi dalam ${decision.retryAfterSeconds} detik.` },
      { status: 429 }
    );
  }

  try {
    const result = await signUp(username, password);
    if (!result.ok) {
      signupLimiter.recordFailure(key);
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const response = NextResponse.json({ ok: true, username: result.user.username });
    response.cookies.set(
      SESSION_COOKIE,
      createSessionToken(result.user),
      sessionCookieOptions()
    );
    return response;
  } catch (err) {
    console.error("Sign up gagal:", err);
    return NextResponse.json(
      { error: "Server lagi bermasalah. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
