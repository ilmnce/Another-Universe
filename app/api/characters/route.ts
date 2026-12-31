import { NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  createCharacter,
  getCharacter,
  listCharacters,
  updateCharacter,
} from "@/lib/characters";
import { getPresence } from "@/lib/presence-server";
import {
  deleteStoragePath,
  getSupabaseStorageConfig,
  uploadStorageImage,
} from "@/lib/storage";
import { getWorldState } from "@/lib/world";
import {
  getRelationshipState,
  publicRelationshipState,
} from "@/lib/relationship";
import { maybeDailyCompact } from "@/lib/compact";
import { getCurrentUser } from "@/lib/current-user";


export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
    
    const slug = new URL(req.url).searchParams.get("slug");
    if (slug) {
      const character = await getCharacter(user.id, slug);
      if (!character) {
        return NextResponse.json(
          { error: "Karakter tidak ditemukan." },
          { status: 404 }
        );
      }
      const [world, presence, relationship] = await Promise.all([
        getWorldState(user.id, character.id),
        getPresence(user.id, character.id, character.rhythm),
        getRelationshipState(user.id, character.id, character),
      ]);
      return NextResponse.json({
        character,
        world,
        presence,
        relationship: publicRelationshipState(relationship),
      });
    }
    const characters = await listCharacters(user.id);
    const withWorld = await Promise.all(
      characters.map(async (character) => ({
        ...character,
        world: await getWorldState(user.id, character.id),
        presence: await getPresence(user.id, character.id, character.rhythm),
      }))
    );
    return NextResponse.json({ characters: withWorld });
  } catch (error) {
    console.error("Characters GET error:", error);
    return NextResponse.json(
      { error: "Gagal memuat teman AI." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });
    
    const body = await req.json().catch(() => null);
    const fullName =
      typeof body?.fullName === "string" ? body.fullName.trim() : "";
    if (fullName.length < 2) {
      return NextResponse.json(
        { error: "Nama lengkap karakter wajib diisi." },
        { status: 400 }
      );
    }
    const character = await createCharacter(user.id, {
      fullName,
      physicalDescription: body?.physicalDescription,
      personality: body?.personality,
      mentalState: body?.mentalState,
      relationship: body?.relationship,
      nationality: body?.nationality,
      otherDescription: body?.otherDescription,
    });
    await maybeDailyCompact(user.id, character.id);
    return NextResponse.json({ character }, { status: 201 });
  } catch (error) {
    console.error("Characters POST error:", error);
    return NextResponse.json(
      { error: "Gagal membuat teman AI." },
      { status: 500 }
    );
  }
}


const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function parseAvatarDataUrl(
  dataUrl: unknown
): { mimeType: string; buffer: Buffer } | null {
  if (typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  const mimeType =
    match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) return null;
  return { mimeType, buffer };
}

/**
 * Edit profil teman AI buatan user, termasuk foto profil.
 * Kepemilikan diperiksa di updateCharacter dan getCharacter,
 * karakter user lain tidak bisa diedit atau diintip.
 */
export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Belum login." }, { status: 401 });

    const body = await req.json().catch(() => null);
    const slug = typeof body?.slug === "string" ? body.slug : "";
    if (!slug || slug === "laura") {
      return NextResponse.json(
        { error: "Karakter tidak bisa diedit." },
        { status: 400 }
      );
    }
    const existing = await getCharacter(user.id, slug);
    if (!existing || existing.id === "laura") {
      return NextResponse.json(
        { error: "Karakter tidak ditemukan." },
        { status: 404 }
      );
    }
    if (
      typeof body?.fullName === "string" &&
      body.fullName.trim().length < 2
    ) {
      return NextResponse.json(
        { error: "Nama lengkap karakter wajib diisi." },
        { status: 400 }
      );
    }

    let avatarPath: string | null | undefined;
    if (body?.removeAvatar === true) {
      avatarPath = null;
    } else if (body?.avatarData) {
      const parsed = parseAvatarDataUrl(body.avatarData);
      if (!parsed) {
        return NextResponse.json(
          { error: "Foto harus gambar JPG, PNG, atau WebP maksimal 2 MB." },
          { status: 400 }
        );
      }
      if (!getSupabaseStorageConfig()) {
        return NextResponse.json(
          { error: "Penyimpanan foto belum siap." },
          { status: 500 }
        );
      }
      const ext =
        parsed.mimeType === "image/png"
          ? "png"
          : parsed.mimeType === "image/webp"
            ? "webp"
            : "jpg";
      avatarPath = `avatars/${user.id}/${existing.id}-${crypto.randomUUID()}.${ext}`;
      const uploaded = await uploadStorageImage(
        avatarPath,
        parsed.mimeType,
        parsed.buffer
      );
      if (!uploaded) {
        return NextResponse.json(
          { error: "Gagal mengunggah foto profil." },
          { status: 502 }
        );
      }
    }

    const result = await updateCharacter(user.id, existing.id, {
      fullName: body?.fullName,
      physicalDescription: body?.physicalDescription,
      personality: body?.personality,
      mentalState: body?.mentalState,
      relationship: body?.relationship,
      nationality: body?.nationality,
      otherDescription: body?.otherDescription,
      avatarPath,
    });
    if (!result) {
      if (avatarPath) await deleteStoragePath(avatarPath).catch(() => null);
      return NextResponse.json(
        { error: "Karakter tidak ditemukan." },
        { status: 404 }
      );
    }
    // Foto lama dibersihkan supaya tidak menumpuk sampah di storage.
    if (
      result.oldAvatarPath &&
      result.oldAvatarPath !== result.character.avatarPath
    ) {
      await deleteStoragePath(result.oldAvatarPath).catch(() => null);
    }
    const presence = await getPresence(
      user.id,
      result.character.id,
      result.character.rhythm
    );
    return NextResponse.json({ character: result.character, presence });
  } catch (error) {
    console.error("Characters PATCH error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan perubahan teman AI." },
      { status: 500 }
    );
  }
}
