import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getUserId } from "@/lib/uid";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await getUserId();
    const { id } = await params;
    const body = (await req.json()) as { allergySelected?: unknown; preferences?: unknown; name?: unknown };
    const allergySelected = Array.isArray(body.allergySelected)
      ? body.allergySelected.filter((v): v is string => typeof v === "string")
      : [];
    const preferences = typeof body.preferences === "string" ? body.preferences.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";

    const { rows } = await pool.query(
      `update public.rosemary_family_members
         set allergy_selected = $3, preferences = $4, name = $5
       where id = $1 and user_id = $2
       returning id, relation, name, allergy_selected as "allergySelected", preferences, created_at as "createdAt"`,
      [id, userId, allergySelected, preferences, name]
    );
    if (rows.length === 0) return NextResponse.json({ error: "見つかりませんでした" }, { status: 404 });
    return NextResponse.json({ member: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await getUserId();
    const { id } = await params;
    await pool.query(`delete from public.rosemary_family_members where id = $1 and user_id = $2`, [id, userId]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "データベースに接続できませんでした";
}
