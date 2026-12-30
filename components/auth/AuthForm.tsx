"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LoaderCircle, LogIn, UserPlus } from "lucide-react";

const inputClass =
  "w-full rounded-[10px] border border-white/12 bg-black/50 px-3.5 py-3 text-sm text-zinc-50 placeholder:text-zinc-600 transition focus:border-white/45 focus:outline-none focus:ring-2 focus:ring-white/15";
const labelClass = "au-mono-label mb-2 block text-[10px] text-zinc-400";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSignup = mode === "signup";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (isSignup && password !== confirm) {
      setError("Konfirmasi password tidak sama.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        isSignup ? "/api/auth/signup" : "/api/auth/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username: username.trim(), password }),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Gagal. Coba lagi sebentar.");
        return;
      }
      const next = searchParams.get("next");
      const target =
        next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.replace(target);
      router.refresh();
    } catch {
      setError("Tidak bisa menghubungi server. Coba lagi sebentar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <section className="au-glass au-enter w-full max-w-sm px-6 py-7">
        <p className="au-mono-label text-center text-[10px] text-zinc-500">
          Another Universe
        </p>
        <h1 className="mt-2 text-center text-2xl font-bold tracking-tight text-zinc-50">
          {isSignup ? "Buat Akun" : "Masuk"}
        </h1>
        <p className="mt-1.5 text-center text-sm text-zinc-500">
          {isSignup
            ? "Pilih username unik, lalu masuk ke semesta kamu."
            : "Masuk pakai username dan password kamu."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <div>
            <label htmlFor="auth-username" className={labelClass}>
              Username
            </label>
            <input
              id="auth-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="username"
              required
              className={inputClass}
            />
            {isSignup ? (
              <p className="mt-1.5 text-xs text-zinc-600">
                3-24 karakter, huruf, angka, underscore, titik. Tidak boleh
                sama dengan user lain.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="auth-password" className={labelClass}>
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isSignup ? "new-password" : "current-password"}
                placeholder="Minimal 6 karakter"
                required
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-500 transition hover:text-zinc-200"
              >
                {showPassword ? (
                  <EyeOff className="h-4.5 w-4.5" />
                ) : (
                  <Eye className="h-4.5 w-4.5" />
                )}
              </button>
            </div>
          </div>

          {isSignup ? (
            <div>
              <label htmlFor="auth-confirm" className={labelClass}>
                Konfirmasi Password
              </label>
              <input
                id="auth-confirm"
                type={showPassword ? "text" : "password"}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                placeholder="Ulangi password"
                required
                className={inputClass}
              />
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="rounded-[10px] border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-sm text-zinc-100"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="au-btn-3d inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-3 text-sm font-bold disabled:opacity-60"
          >
            {busy ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : isSignup ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {busy ? "Memproses" : isSignup ? "Daftar dan Masuk" : "Masuk"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-zinc-500">
          {isSignup ? "Sudah punya akun?" : "Belum punya akun?"}{" "}
          <Link
            href={isSignup ? "/login" : "/signup"}
            className="font-semibold text-zinc-100 underline decoration-white/30 underline-offset-4 transition hover:decoration-white"
          >
            {isSignup ? "Masuk" : "Daftar"}
          </Link>
        </p>
      </section>
    </main>
  );
}
