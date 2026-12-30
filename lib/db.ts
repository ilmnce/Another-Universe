import { Pool } from "pg";

const globalForPg = globalThis as unknown as { pgPool?: Pool };

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  // Database lokal (Postgres dev di port 5433) tidak pakai SSL. Koneksi
  // lain, termasuk forwarder lokal ke pooler Supabase, tetap wajib SSL.
  const isLocal =
    !connectionString ||
    connectionString.includes("localhost:5433") ||
    connectionString.includes("127.0.0.1:5433");

  const pool = new Pool({
    connectionString,
    // Supabase mewajibkan SSL; database lokal untuk development tidak.
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
    // Serverless: banyak instance, jadi pool per instance harus kecil
    // supaya tidak menghabiskan koneksi database.
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  // Error pada koneksi idle tidak boleh menjatuhkan proses.
  pool.on("error", (err) => {
    console.error("Unexpected idle pool error:", err);
  });

  return pool;
}

// Cache di globalThis supaya instance serverless yang dipakai ulang
// (dan hot-reload saat development) tidak membuat pool baru terus.
export const pool = globalForPg.pgPool ?? createPool();
globalForPg.pgPool = pool;
