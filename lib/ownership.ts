import { pool } from "@/lib/db";

/**
 * Kepemilikan data per user login.
 *
 * Semua riwayat (sesi chat/story, karakter buatan, state dunia,
 * hubungan, memori, transcript, median, presence, push) dimiliki
 * satu user. Data lama sebelum pemisahan ini di-backfill ke akun
 * pertama yang terdaftar (pemilik aplikasi), jadi riwayat lama
 * tidak hilang dan tidak tampil ke akun baru.
 */
let ensured: Promise<void> | null = null;

export function ensureOwnership(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await pool.query(`
        alter table sessions add column if not exists user_id uuid;
        alter table sessions add column if not exists mode text not null default 'chat';
        alter table sessions add column if not exists persona_id text not null default 'laura';
        alter table sessions add column if not exists story_location text;
        alter table ai_characters add column if not exists owner_id uuid;
        alter table persona_world_state add column if not exists user_id uuid;
        alter table persona_memories add column if not exists user_id uuid;
        alter table persona_transcripts add column if not exists user_id uuid;
        alter table persona_personality_median add column if not exists user_id uuid;
        alter table relationship_state add column if not exists user_id uuid;
        alter table relationship_state add column if not exists persona_id text not null default 'laura';
        alter table user_memories add column if not exists user_id uuid;
        alter table presence_state add column if not exists user_id uuid;
        alter table presence_state add column if not exists persona_id text not null default 'laura';
        alter table push_subscriptions add column if not exists user_id uuid;
      `);
      // Data warisan: milik akun pertama yang terdaftar.
      await pool.query(`
        with legacy as (select id from app_users order by created_at asc limit 1)
        update sessions set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update ai_characters set owner_id = (select id from legacy) where owner_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update persona_world_state set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update persona_memories set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update persona_transcripts set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update persona_personality_median set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update relationship_state set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update user_memories set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update presence_state set user_id = (select id from legacy) where user_id is null;
        with legacy as (select id from app_users order by created_at asc limit 1)
        update push_subscriptions set user_id = (select id from legacy) where user_id is null;
      `);
      // Kunci lama yang global diganti kunci per user.
      await pool.query(`
        alter table persona_world_state drop constraint if exists persona_world_state_pkey;
        alter table persona_personality_median drop constraint if exists persona_personality_median_pkey;
        alter table ai_characters drop constraint if exists ai_characters_pkey;
        alter table persona_memories drop constraint if exists persona_memories_persona_id_day_key;
        alter table persona_transcripts drop constraint if exists persona_transcripts_persona_id_day_key;
        alter table user_memories drop constraint if exists user_memories_category_key_key;
        alter table relationship_state drop constraint if exists relationship_state_pkey;
        alter table presence_state drop constraint if exists presence_state_pkey;
        create unique index if not exists persona_world_state_user_persona_key
          on persona_world_state (user_id, persona_id);
        create unique index if not exists persona_median_user_persona_key
          on persona_personality_median (user_id, persona_id);
        create unique index if not exists ai_characters_owner_id_key
          on ai_characters (owner_id, id);
        create unique index if not exists persona_memories_user_persona_day_key
          on persona_memories (user_id, persona_id, day);
        create unique index if not exists persona_transcripts_user_persona_day_key
          on persona_transcripts (user_id, persona_id, day);
        create unique index if not exists user_memories_user_category_key_key
          on user_memories (user_id, category, key);
        create unique index if not exists relationship_state_user_persona_key
          on relationship_state (user_id, persona_id);
        create unique index if not exists presence_state_user_persona_key
          on presence_state (user_id, persona_id);
        create index if not exists sessions_user_persona_mode_idx
          on sessions (user_id, persona_id, mode);
      `);
    })().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}
