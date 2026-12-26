/**
 * Kesadaran cuaca Laura lewat Open-Meteo (gratis, tanpa API key).
 * Lokasi patokan Jakarta; hasil di-cache 30 menit di memori instance.
 * Gagal ambil cuaca = konteks cuaca dilewati, chat tetap jalan.
 */

interface WeatherCache {
  at: number;
  line: string;
}

let cache: WeatherCache | null = null;
const CACHE_MS = 30 * 60 * 1000;

const WEATHER_CODES: Record<number, string> = {
  0: "cerah",
  1: "sebagian cerah",
  2: "berawan sebagian",
  3: "mendung",
  45: "berkabut",
  48: "berkabut",
  51: "gerimis ringan",
  53: "gerimis",
  55: "gerimis deras",
  61: "hujan ringan",
  63: "hujan",
  65: "hujan deras",
  80: "hujan lokal ringan",
  81: "hujan lokal",
  82: "hujan lokal deras",
  95: "hujan petir",
  96: "hujan petir",
  99: "hujan petir deras",
};

export function describeWeather(code: number, tempC: number): string {
  const condition = WEATHER_CODES[code] ?? "cuaca tidak menentu";
  return `- Cuaca Jakarta sekarang: ${condition}, sekitar ${Math.round(tempC)}°C. Singgung secara natural hanya kalau relevan, misalnya mengingatkan jas hujan atau mengeluh gerah.`;
}

export async function buildWeatherContext(): Promise<string> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.line;
  try {
    const res = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=-6.2088&longitude=106.8456&current=temperature_2m,weather_code&timezone=Asia%2FJakarta",
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return "";
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = data.current?.temperature_2m;
    const code = data.current?.weather_code;
    if (typeof temp !== "number" || typeof code !== "number") return "";
    const line = describeWeather(code, temp);
    cache = { at: Date.now(), line };
    return line;
  } catch {
    return "";
  }
}
