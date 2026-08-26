import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getUserId } from "@/lib/uid";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const userId = await getUserId();
    const { rows } = await pool.query(
      `select id, name from public.rosemary_tools where user_id = $1 order by created_at asc`,
      [userId]
    );
    return NextResponse.json({ tools: rows });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await getUserId();
    const body = (await req.json()) as { name?: unknown };
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "名前を入力してください" }, { status: 400 });

    const { rows } = await pool.query(
      `insert into public.rosemary_tools (user_id, name) values ($1, $2) returning id, name`,
      [userId, name]
    );
    return NextResponse.json({ tool: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "データベースに接続できませんでした";
}
