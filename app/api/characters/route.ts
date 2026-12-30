import { NextResponse } from "next/server";
import {
  createCharacter,
  getCharacter,
  listCharacters,
} from "@/lib/characters";
import { getWorldState } from "@/lib/world";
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
      const world = await getWorldState(user.id, character.id);
      return NextResponse.json({ character, world });
    }
    const characters = await listCharacters(user.id);
    const withWorld = await Promise.all(
      characters.map(async (character) => ({
        ...character,
        world: await getWorldState(user.id, character.id),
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
