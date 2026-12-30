import { pool } from "@/lib/db";

/**
 * Profil user sebagai MC Another Universe.
 * Formatnya sama dengan format karakter: nama depan, nama belakang,
 * deskripsi fisik, personalitas, dan deskripsi lain yang bebas
 * (fantasi, kekuatan, superpower, latar khusus).
 * Tersimpan per akun login, dipakai sebagai konteks MC di chat dan
 * Story Mode. Omni Director tetap tidak boleh memainkan MC.
 */
export interface UserProfile {
  firstName: string;
  lastName: string;
  physicalDescription: string;
  personality: string;
  otherDescription: string;
  status: string;
  bio: string;
}

export const EMPTY_USER_PROFILE: UserProfile = {
  firstName: "",
  lastName: "",
  physicalDescription: "",
  personality: "",
  otherDescription: "",
  status: "Di Another Universe",
  bio: "",
};

let ensured: Promise<void> | null = null;

export function ensureUserProfileTable(): Promise<void> {
  if (!ensured) {
    ensured = pool
      .query(
        `create table if not exists public.user_profiles (
           user_id uuid primary key,
           first_name text not null default '',
           last_name text not null default '',
           physical_description text not null default '',
           personality text not null default '',
           other_description text not null default '',
           status text not null default 'Di Another Universe',
           bio text not null default '',
           updated_at timestamptz not null default now()
         )`
      )
      .then(() => undefined)
      .catch((err) => {
        ensured = null;
        throw err;
      });
  }
  return ensured;
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function getUserProfile(userId: string): Promise<UserProfile> {
  await ensureUserProfileTable();
  const res = await pool.query(
    `select first_name, last_name, physical_description, personality,
            other_description, status, bio
     from public.user_profiles where user_id = $1 limit 1`,
    [userId]
  );
  const row = res.rows[0];
  if (!row) return { ...EMPTY_USER_PROFILE };
  return {
    firstName: String(row.first_name ?? ""),
    lastName: String(row.last_name ?? ""),
    physicalDescription: String(row.physical_description ?? ""),
    personality: String(row.personality ?? ""),
    otherDescription: String(row.other_description ?? ""),
    status: String(row.status ?? "") || EMPTY_USER_PROFILE.status,
    bio: String(row.bio ?? ""),
  };
}

export async function saveUserProfile(
  userId: string,
  input: Partial<UserProfile>
): Promise<UserProfile> {
  await ensureUserProfileTable();
  const profile: UserProfile = {
    firstName: clean(input.firstName, 60),
    lastName: clean(input.lastName, 60),
    physicalDescription: clean(input.physicalDescription, 2000),
    personality: clean(input.personality, 4000),
    otherDescription: clean(input.otherDescription, 4000),
    status: clean(input.status, 160) || EMPTY_USER_PROFILE.status,
    bio: clean(input.bio, 500),
  };
  await pool.query(
    `insert into public.user_profiles
       (user_id, first_name, last_name, physical_description, personality,
        other_description, status, bio, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,now())
     on conflict (user_id) do update set
       first_name = excluded.first_name,
       last_name = excluded.last_name,
       physical_description = excluded.physical_description,
       personality = excluded.personality,
       other_description = excluded.other_description,
       status = excluded.status,
       bio = excluded.bio,
       updated_at = now()`,
    [
      userId,
      profile.firstName,
      profile.lastName,
      profile.physicalDescription,
      profile.personality,
      profile.otherDescription,
      profile.status,
      profile.bio,
    ]
  );
  return profile;
}

/** Konteks MC untuk prompt chat dan Story Mode. */
export function buildMcContext(profile: UserProfile): string {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const lines: string[] = [];
  if (fullName) lines.push(`Nama MC: ${fullName}.`);
  if (profile.physicalDescription)
    lines.push(`Deskripsi fisik MC: ${profile.physicalDescription}`);
  if (profile.personality)
    lines.push(`Personalitas MC: ${profile.personality}`);
  if (profile.otherDescription)
    lines.push(
      `Deskripsi lain MC, termasuk latar fantasi atau kekuatan kalau ada: ${profile.otherDescription}`
    );
  if (lines.length === 0) return "";
  return `
[Profil MC, karakter user di Another Universe]
${lines.join("\n")}
Profil ini hanya konteks tentang MC. MC sepenuhnya dimainkan user: jangan menulis tindakan, dialog, pikiran, perasaan, atau keputusan MC, dan jangan mengarang hal baru tentang MC di luar profil dan yang user sendiri lakukan atau katakan.`;
}

/** Ambil konteks MC dari cookie session, aman kalau belum login. */
export async function getMcContextFromCookies(): Promise<string> {
  try {
    const { cookies } = await import("next/headers");
    const { SESSION_COOKIE, parseSessionToken } = await import("@/lib/auth");
    const store = await cookies();
    const user = parseSessionToken(store.get(SESSION_COOKIE)?.value);
    if (!user) return "";
    return buildMcContext(await getUserProfile(user.id));
  } catch (err) {
    console.error("Konteks MC gagal dimuat:", err);
    return "";
  }
}
