# Another Universe

Aplikasi komunikasi AI. Di sini "teman" adalah teman AI: kamu bisa
chat dengan mereka seperti aplikasi pesan biasa, atau masuk ke
Story Mode dan bertemu langsung di dunia mereka.

Production: https://another-universe.vercel.app

Fork dari [bot-project](https://github.com/rianzkun1211-coder/bot-project),
dikembangkan jadi Another Universe. Tampilan monokrom dengan
background black hole hidup dan efek glitch achromatic.

## Fitur

- **Teman AI.** Daftar chat dan panel Teman AI. Klik teman di panel
  membuka profil karakternya, tombol Message masuk ke chat, tombol
  Story masuk ke Story Mode. Laura adalah teman AI pertama.
- **Chat.** Pesan biasa dengan gaya mengetik mengikuti personalitas:
  bisa beberapa bubble pendek atau satu teks panjang tergantung
  konteks, kecepatan balas dan kerapian tanda baca mengikuti
  karakter. Status online dinamis, pesan saat offline masuk antrean
  dan dibalas saat dia online lagi, atau paksa dengan tombol
  Balas sekarang.
- **Story Mode.** Berinteraksi langsung di dunia alternatif.
  Narrator membuka adegan dan menetapkan kalian bertemu di mana.
  Lokasi hanya diketahui dari Story Mode atau saat dia memberitahu
  lewat chat, dan konteks lokasi kedaluwarsa setelah jeda lama,
  jadi chat di jam yang sama menyambung situasi story, tapi
  berjam-jam kemudian lokasinya tidak diketahui lagi sampai dia
  memberitahu. Masuk Story Mode selalu diawali prompt konfirmasi.
- **Omni Director.** Story Mode diarahkan Omni Director, prompt
  director server side yang membaca personalitas karakter dan
  menyusun cerita supaya tidak gampang ditebak. Omni Director
  memainkan karakter AI dan dunianya, tapi tidak pernah memainkan
  karakter user (MC). Script aslinya tidak ikut ke repository,
  lihat bagian Omni Director di bawah.
- **Karakter baru wajib story dulu.** Format pembuatan karakter:
  nama lengkap, deskripsi fisik, personalitas, mental state saat
  ini, hubungan dengan user (opsional), nasionalitas (opsional),
  dan deskripsi lain yang bebas, misalnya fantasi atau superpower.
  Karakter yang baru dibuat belum bisa dichat, harus menyelesaikan
  satu event Story Mode dulu untuk membangun konteks, baru chat
  terbuka. Profil user memakai format yang sama dengan format
  karakter dan jadi konteks MC.
- **Memori harian dua lapis.** Setiap pergantian hari, transcript
  mentah chat dan story hari itu disimpan apa adanya, lalu
  ringkasan memori dibuat dari transcript tersebut: fakta, kejadian,
  hubungan, janji, perubahan mental state. Kalau ringkasannya
  melewatkan detail, AI bisa merujuk transcript hari terkait untuk
  jawaban yang akurat. Transcript asli tidak dihapus, yang
  di-compact hanya konteks yang dibawa ke prompt berikutnya.
- **Auth username dan password.** Daftar dan masuk dengan username
  plus password, username unik tidak peduli huruf besar kecil.
  Password disimpan sebagai hash, sesi memakai cookie httpOnly.

## Stack

- Next.js (App Router) + React + Tailwind CSS, package manager Bun
- Model AI lewat API OpenAI-compatible, diatur dari environment
  variable, jadi provider bisa diganti tanpa ubah kode
- Postgres / Supabase untuk database dan storage foto chat
- Deploy di Vercel

## Menjalankan lokal

Prasyarat: Bun, project Supabase, API key provider AI yang
OpenAI-compatible.

```bash
bun install
cp .env.example .env.local
cp lib/prompts/omni-director-example.ts lib/prompts/omni-director.ts
bun dev
```

Isi `.env.local` sesuai komentar di `.env.example`. Variabel yang
dibutuhkan, tanpa nilai aslinya:

- `DATABASE_URL`, koneksi Postgres Supabase server side
- `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY`, untuk storage
  foto chat, service role key rahasia dan server-only
- `RIVER_API_KEY`, API key provider AI, server-only
- `RIVER_BASE_URL`, opsional, base URL OpenAI-compatible provider
- `RIVER_MODEL` dan `RIVER_VISION_MODEL`, opsional, nama model chat
  dan vision
- `APP_ACCESS_KEY`, kunci akses aplikasi
- `AUTH_COOKIE_SECRET`, secret penandatangan cookie auth
- `CRON_SECRET`, secret endpoint cron
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  opsional untuk web push

Skema database ada di `supabase/schema.sql`, jalankan di project
Supabase kamu. File `.env.local` tidak boleh ikut ter-commit,
sudah masuk `.gitignore`.

## Omni Director

Prompt Omni Director asli ada di `lib/prompts/omni-director.ts`,
sifatnya server side dan sengaja tidak ikut ke repository, file
itu sudah masuk `.gitignore`. Route story
(`app/api/story/route.ts`) mengimpor `OMNI_DIRECTOR_PROMPT` dari
file tersebut, jadi setelah clone kamu perlu membuat file itu
sendiri sebelum build atau menjalankan Story Mode:

```bash
cp lib/prompts/omni-director-example.ts lib/prompts/omni-director.ts
```

Contohnya ada di `lib/prompts/omni-director-example.ts`, isinya
placeholder aman yang menjelaskan struktur ekspor yang diharapkan.
Ganti isi string-nya dengan prompt Omni Director versimu sendiri,
dan jaga file itu tetap server side: jangan impor dari komponen
client dan jangan tampilkan isinya di API response.

Alur pemanggilannya dua tahap di server: Omni Director diaktifkan
dulu dengan template-nya, tahap aktivasi ini internal dan tidak
ditampilkan ke user, lalu konteks Story Mode dimasukkan, berisi
data karakter, personalitas, hubungan, profil MC, lokasi, waktu,
dan memori relevan. Output tahap kedua itulah narrator pembuka.

## Deploy

Deploy di Vercel sebagai project Next.js biasa. Isi environment
variable yang sama seperti `.env.example` di pengaturan project
Vercel, dan pastikan file `lib/prompts/omni-director.ts` versi
kamu ikut ter-deploy dari mesin atau pipeline kamu sendiri, karena
file itu tidak ada di repository.

## Kredit

Fork dari [bot-project](https://github.com/rianzkun1211-coder/bot-project)
oleh rianzkun1211-coder, awalnya aplikasi companion satu persona
bernama Laura, lalu dikembangkan menjadi Another Universe.
