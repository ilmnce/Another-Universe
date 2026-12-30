![Another Universe](public/banner.svg)

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-000000?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-000000?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![Vercel](https://img.shields.io/badge/Vercel-production-000000?style=flat-square&logo=vercel&logoColor=white)](https://another-universe.vercel.app)
[![Production](https://img.shields.io/website?url=https%3A%2F%2Fanother-universe.vercel.app&label=production&style=flat-square&labelColor=000000&color=333333)](https://another-universe.vercel.app)

# Another Universe

Aplikasi komunikasi AI. Di sini "teman" adalah teman AI: kamu bisa
chat dengan mereka seperti aplikasi pesan biasa, atau masuk ke
Story Mode dan bertemu langsung di dunia mereka, dengan konteks
yang sama dan ingatan yang nyambung antar hari.

Production: https://another-universe.vercel.app

## Kenapa di-fork

Proyek ini fork dari
[bot-project](https://github.com/rianzkun1211-coder/bot-project),
yang awalnya adalah Ruang Laura: aplikasi companion satu persona
bernama Laura, satu layar chat, satu karakter. Fondasinya sudah
bagus, ada sesi chat, memori, hubungan, mood, dan foto, jadi
daripada mulai dari nol, proyek itu di-fork lalu dikembangkan
menjadi Another Universe.

Yang berubah dari asalnya:

- Dari satu persona jadi aplikasi komunikasi: daftar Chats, panel
  Teman AI, profil karakter, tambah teman AI baru, dan profil
  user. Laura sekarang satu kontak di antara teman AI lain, bukan
  lagi seluruh aplikasinya.
- Dari cuma chat jadi dua mode per karakter: Chat untuk pesan
  biasa, Story Mode untuk bertemu langsung di dunianya.
- Dari konteks per sesi jadi konteks bersama: lokasi, situasi,
  dan ingatan nyambung antara Chat dan Story Mode.
- Dari PIN jadi auth username dan password.
- Tampilan diganti total: monokrom, glass, background black hole
  hidup dengan glitch achromatic, dioptimalkan supaya tetap ringan
  di mobile.

## Masalah yang diselesaikan

AI companion biasa umumnya cuma kotak chat. Karakternya tidak
punya kehadiran: selalu online, selalu siap membalas, tidak pernah
berada di suatu tempat. Kalau kamu "bertemu" dia di satu adegan
lalu pindah ke chat, konteksnya putus. Ingatannya juga rapuh,
ringkasan otomatis bisa melewatkan detail kecil dan sesudah itu
karakternya menjawab seolah kejadian itu tidak pernah ada. Dan
semua karakter mengetik dengan gaya yang sama, rapi dan generik,
tidak seperti orang yang berbeda-beda.

Another Universe menjawabnya dengan memperlakukan teman AI seperti
orang yang hidup di universe sebelah:

- **Kehadiran.** Setiap karakter punya status online dinamis
  mengikuti jadwal harian. Saat offline, pesanmu tetap terkirim
  dan masuk antrean, lalu dibalas saat dia online lagi, atau kamu
  paksa dengan tombol Balas sekarang.
- **Lokasi dan konteks bersama.** Di Story Mode kalian bertemu
  langsung di suatu tempat, dan lokasi itu jadi konteks bersama.
  Chat di jam yang sama menyambung situasi story, misalnya dia
  masih di perpustakaan tempat kalian bertemu. Konteks lokasi
  kedaluwarsa setelah jeda lama, sesudah itu lokasinya tidak
  diketahui lagi sampai dia memberitahu lewat chat atau kalian
  masuk Story Mode lagi. Lokasi hanya pernah diketahui dari story
  atau dari mulutnya sendiri, tidak pernah dilacak diam-diam.
- **Cerita yang diarahkan, bukan ditebak.** Story Mode diarahkan
  Omni Director, prompt director server side yang membaca
  personalitas karakter dan menyusun adegan supaya tidak gampang
  ditebak. Narrator membuka adegan dan menetapkan kalian bertemu
  di mana. Omni Director memainkan karakter AI dan dunianya, tapi
  tidak pernah memainkan karakter user (MC): tindakan, dialog, dan
  keputusan MC sepenuhnya milik user.
- **Karakter yang harus dikenal dulu.** Karakter baru tidak bisa
  langsung dichat. Kamu membuat karakternya, lalu wajib
  menyelesaikan satu event Story Mode dulu untuk membangun
  konteks dan mengenal cara dia berperilaku. Sesudah itu chat
  terbuka dan berlanjut dari konteks story tersebut.
- **Ingatan harian yang bisa dicek.** Setiap pergantian hari,
  transcript mentah chat dan story hari itu disimpan apa adanya,
  lalu ringkasan memori dibuat dari transcript tersebut: fakta,
  kejadian, hubungan, janji, perubahan mental state. Ringkasan
  itulah yang dibawa ke hari berikutnya supaya prompt tidak
  membengkak. Kalau ringkasannya keliru atau melewatkan detail,
  misalnya kemarin makan ayam apa, AI bisa merujuk transcript
  hari terkait untuk jawaban yang akurat. Transcript asli tidak
  pernah dihapus, yang di-compact hanya konteks prompt-nya.
- **Gaya mengetik per personalitas.** Karakter dingin mengetik
  pendek dan cepat dengan tanda baca seperlunya, karakter
  perfeksionis mengetik lebih panjang dan rapi. Balasan bisa
  beberapa bubble pendek saat kaget atau kesal, atau satu teks
  panjang saat menjelaskan hal serius, mengikuti konteks, bukan
  pola tetap. Typo sesekali bisa muncul dan dikoreksi sendiri,
  sesuai karakternya.

## Fitur

- **Teman AI.** Daftar Chats dan panel Teman AI. Klik teman di
  panel membuka profil karakternya, tombol Message masuk ke chat,
  tombol Story masuk ke Story Mode dengan prompt konfirmasi dulu.
  Laura adalah teman AI pertama.
- **Pembuatan karakter.** Nama lengkap boleh dengan nama
  keluarga, deskripsi fisik, personalitas, mental state saat ini,
  hubungan dengan user (opsional), nasionalitas (opsional), dan
  deskripsi lain yang bebas, misalnya fantasi, kekuatan, atau
  superpower, karena ini universe alternatif. Profil user memakai
  format yang sama dengan format karakter dan dipakai sebagai
  konteks MC di story dan chat.
- **Chat.** Bubble berkelompok, indikator mengetik, lampiran
  foto, pencarian riwayat, status dan lokasi di header kalau
  diketahui.
- **Story Mode.** Layar naratif, bukan bubble chat. Narrator
  membuka adegan, kamu beraksi dan berdialog di tempat itu,
  karakter dan dunia merespons di tempat yang sama.
- **Auth username dan password.** Daftar dan masuk dengan
  username plus password, username unik tidak peduli huruf besar
  kecil, password disimpan sebagai hash dengan salt per user,
  sesi memakai cookie httpOnly.

## Arsitektur singkat

- Next.js App Router dan React, Tailwind CSS, package manager
  Bun. Halaman di `app/`, komponen UI di `components/`, logika
  server dan domain di `lib/`.
- Route API di `app/api/` untuk chat, story, karakter, profil,
  presence, dan auth. Semua prompt sensitif, termasuk Omni
  Director, hanya hidup di server dan tidak pernah dikirim ke
  client.
- Model AI lewat API OpenAI-compatible yang diatur dari
  environment variable, jadi provider dan model bisa diganti
  tanpa mengubah kode. Satu jalur model dipakai untuk chat,
  story, dan ringkasan memori.
- Postgres di Supabase untuk sesi, pesan, karakter, profil user,
  state dunia dan lokasi, transcript harian, dan ringkasan
  memori. Storage Supabase untuk foto chat. Skema ada di
  `supabase/schema.sql`.
- Deploy di Vercel. Tidak ada proses latar yang selalu jalan,
  lihat kekurangan di bawah.

Struktur folder penting:

- `app/` halaman dan route API, termasuk `app/chat/`,
  `app/story/`, `app/friends/`, `app/add/`, `app/profile/`
- `components/` UI chat, story, auth, dan background
- `lib/` logika domain: presence, world dan lokasi, compact dan
  memori harian, typing personality, karakter, profil user, auth
- `lib/prompts/` prompt server side, termasuk file contoh Omni
  Director
- `supabase/` skema database
- `tests/` tes logika, dijalankan dengan Bun

## Kekurangan dan batasan saat ini

Jujur saja, ini masih proyek yang sedang dibangun:

- **Data chat Laura belum terpisah per user login.** Auth sudah
  ada dan username unik, tapi riwayat chat Laura masih bersama
  untuk semua akun yang login. Pemisahan data per user adalah
  tahap berikutnya.
- **Foto dan vision mungkin tidak jalan di production saat
  ini.** Setup production memakai satu model untuk chat dan
  vision, dan model itu belum tentu bisa membaca gambar. Upload
  foto ada, tapi jawaban soal isi foto belum bisa dijamin.
- **Omni Director asli tidak disertakan di repo.** Prompt
  director aslinya sengaja disimpan server side di luar
  repository. Setelah clone kamu harus membuat file-nya sendiri
  dari file contoh, lihat bagian Omni Director di bawah. Tanpa
  itu Story Mode tidak akan berjalan seperti versi production.
- **Tidak ada pekerja latar.** Karena deploy-nya serverless,
  balasan antrean offline dan compact memori harian berjalan saat
  aplikasi dibuka atau hari berganti dan halaman diakses, bukan
  diam-diam di belakang layar saat aplikasi tertutup total.
- **Lokasi hanya diketahui dari story atau pengakuan karakter.**
  Ini memang disengaja, tapi artinya di luar itu aplikasi memang
  tidak tahu dia di mana, dan konteks lokasi yang sudah
  kedaluwarsa tidak bisa dipulihkan selain bertanya atau masuk
  story lagi.
- **Model dan provider masih satu jalur.** Semua karakter memakai
  provider dan model yang sama dari environment variable. Belum
  ada pilihan provider atau model per karakter, dan kualitas
  cerita sangat tergantung model yang dipasang.
- **Belum ada aplikasi native.** Ini web app, nyaman di browser
  mobile, tapi belum ada aplikasi Android atau iOS.
- **Push notification belum aktif.** Kunci VAPID belum diisi di
  production, jadi belum ada notifikasi saat karakter online atau
  membalas.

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
- `RIVER_MODEL` dan `RIVER_VISION_MODEL`, opsional, nama model
  chat dan vision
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
