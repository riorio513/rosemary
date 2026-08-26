import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getUserId } from "@/lib/uid";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await getUserId();
    const { id } = await params;
    await pool.query(`delete from public.rosemary_items where id = $1 and user_id = $2`, [id, userId]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "データベースに接続できませんでした";
}
