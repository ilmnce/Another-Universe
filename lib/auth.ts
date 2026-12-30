import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pool } from "@/lib/db";

/**
 * Auth username + password Another Universe.
 *
 * - Username unik case-insensitive, ditegakkan constraint database
 *   pada kolom username_lower, bukan cuma cek di aplikasi.
 * - Password di-hash scrypt dengan salt acak per user.
 * - Session cookie httpOnly berisi payload bertanda tangan HMAC
 *   memakai AUTH_COOKIE_SECRET yang sudah ada di env.
 * - Data chat belum dipisah per user, tahap ini auth dulu.
 */

export const SESSION_COOKIE = "au_session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number
) => Promise<Buffer>;

export interface AuthUser {
  id: string;
  username: string;
}

const USERNAME_PATTERN = /^[A-Za-z0-9_.]{3,24}$/;

export function validateUsername(username: string): string | null {
  if (!USERNAME_PATTERN.test(username)) {
    return "Username harus 3-24 karakter, hanya huruf, angka, underscore, dan titik.";
  }
  if (/^[_.]|[_.]$/.test(username) || username.includes("..")) {
    return "Username tidak boleh diawali atau diakhiri titik/underscore, dan tidak boleh ada titik berurutan.";
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 6) return "Password minimal 6 karakter.";
  if (password.length > 128) return "Password maksimal 128 karakter.";
  return null;
}

let tableReady: Promise<void> | null = null;

export function ensureUsersTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pool
      .query(
        `create table if not exists public.app_users (
           id uuid primary key default gen_random_uuid(),
           username text not null,
           username_lower text not null unique,
           password_hash text not null,
           created_at timestamptz not null default now()
         )`
      )
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt:${salt.toString("base64url")}:${derived.toString("base64url")}`;
}

async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "base64url");
  const expected = Buffer.from(parts[2], "base64url");
  const derived = await scryptAsync(password, salt, expected.length);
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export type SignUpResult =
  | { ok: true; user: AuthUser }
  | { ok: false; error: string; status: number };

export async function signUp(
  username: string,
  password: string
): Promise<SignUpResult> {
  const usernameError = validateUsername(username);
  if (usernameError) return { ok: false, error: usernameError, status: 400 };
  const passwordError = validatePassword(password);
  if (passwordError) return { ok: false, error: passwordError, status: 400 };

  await ensureUsersTable();
  const passwordHash = await hashPassword(password);
  try {
    const result = await pool.query(
      `insert into public.app_users (username, username_lower, password_hash)
       values ($1, $2, $3)
       returning id, username`,
      [username, username.toLowerCase(), passwordHash]
    );
    const row = result.rows[0];
    return { ok: true, user: { id: row.id, username: row.username } };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "23505") {
      return {
        ok: false,
        error: "Username sudah dipakai. Coba username lain.",
        status: 409,
      };
    }
    throw err;
  }
}

export async function signIn(
  username: string,
  password: string
): Promise<AuthUser | null> {
  await ensureUsersTable();
  const result = await pool.query(
    `select id, username, password_hash from public.app_users
     where username_lower = $1`,
    [username.trim().toLowerCase()]
  );
  const row = result.rows[0];
  if (!row) {
    // Tetap jalankan scrypt supaya waktu respons tidak membocorkan
    // apakah username terdaftar.
    await hashPassword(password).catch(() => undefined);
    return null;
  }
  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) return null;
  return { id: row.id, username: row.username };
}

function sessionSecret(): string {
  const secret = process.env.AUTH_COOKIE_SECRET;
  if (!secret) throw new Error("AUTH_COOKIE_SECRET belum diisi.");
  return secret;
}

function base64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

export function createSessionToken(user: AuthUser): string {
  const payload = base64url(
    JSON.stringify({
      uid: user.id,
      username: user.username,
      exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
    })
  );
  const signature = createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function parseSessionToken(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof data.uid !== "string" ||
      typeof data.username !== "string" ||
      typeof data.exp !== "number" ||
      data.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return { id: data.uid, username: data.username };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
