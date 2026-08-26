import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getUserId } from "@/lib/uid";

export const dynamic = "force-dynamic";

const SELECT = `
  select id, relation, name, allergy_selected as "allergySelected", preferences, created_at as "createdAt"
  from public.rosemary_family_members
`;

export async function GET() {
  try {
    const userId = await getUserId();
    const { rows } = await pool.query(`${SELECT} where user_id = $1 order by created_at asc`, [userId]);
    return NextResponse.json({ family: rows });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const userId = await getUserId();
    const body = (await req.json()) as { relation?: unknown };
    const relation = typeof body.relation === "string" ? body.relation.trim() : "";
    if (!relation) return NextResponse.json({ error: "続柄を選択してください" }, { status: 400 });

    const { rows } = await pool.query(
      `insert into public.rosemary_family_members (user_id, relation)
       values ($1, $2)
       returning id, relation, name, allergy_selected as "allergySelected", preferences, created_at as "createdAt"`,
      [userId, relation]
    );
    return NextResponse.json({ member: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "データベースに接続できませんでした";
}
