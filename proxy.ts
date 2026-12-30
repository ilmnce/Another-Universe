import { NextResponse, type NextRequest } from "next/server";

/**
 * Gerbang auth Another Universe: semua halaman dan API UI butuh
 * session cookie bertanda tangan. Yang terbuka hanya halaman
 * sign in/sign up, endpoint auth, aset statis, dan route cron
 * (cron menjaga dirinya sendiri pakai header authorization).
 */

const SESSION_COOKIE = "au_session";

const PUBLIC_PATHS = new Set(["/login", "/signup", "/manifest.webmanifest"]);

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname.startsWith("/api/cron/")) return true;
  if (/\.(png|jpg|jpeg|webp|svg|ico|txt)$/.test(pathname)) return true;
  return false;
}

function base64urlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function isValidSession(token: string | undefined): Promise<boolean> {
  const secret = process.env.AUTH_COOKIE_SECRET;
  if (!token || !secret) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64urlToBytes(signature) as BufferSource,
      new TextEncoder().encode(payload)
    );
    if (!valid) return false;
    const data = JSON.parse(
      new TextDecoder().decode(base64urlToBytes(payload))
    );
    return (
      typeof data.uid === "string" &&
      typeof data.exp === "number" &&
      data.exp >= Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublic(pathname)) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (await isValidSession(token)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Belum login. Silakan masuk dulu." },
      { status: 401 }
    );
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
