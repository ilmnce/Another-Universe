/** Akun pemilik semesta Another Universe. Fitur khusus Ryel digerbang di sini. */
export const RYEL_USERNAME_LOWER = "ryel_luminance";

export function isRyelUsername(username: string | null | undefined): boolean {
  return (username ?? "").trim().toLowerCase() === RYEL_USERNAME_LOWER;
}
