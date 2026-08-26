import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getUserId } from "@/lib/uid";

export const dynamic = "force-dynamic";

const SELECT = `
  select id, name, category, expiry_type as "expiryType",
         to_char(expiry_date, 'YYYY-MM-DD') as "expiryDate",
         memo, created_at as "createdAt"
  from public.rosemary_items
`;

export async function GET() {
  try {
    const userId = await getUserId();
    const { rows } = await pool.query(`${SELECT} where user_id = $1 order by created_at asc`, [userId]);
    return NextResponse.json({ items: rows });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

type Incoming = {
  name?: unknown;
  category?: unknown;
  expiryType?: unknown;
  expiryDate?: unknown;
  memo?: unknown;
};

export async function POST(req: Request) {
  try {
    const userId = await getUserId();
    const body = (await req.json()) as Incoming;
    const name = str(body.name);
    if (!name) return NextResponse.json({ error: "品名を入力してください" }, { status: 400 });
    const category = str(body.category) || "その他";
    const expiryType = str(body.expiryType) || "不明";
    const expiryDate = expiryType === "不明" ? null : str(body.expiryDate) || null;
    const memo = str(body.memo);

    const { rows } = await pool.query(
      `insert into public.rosemary_items (user_id, name, category, expiry_type, expiry_date, memo)
       values ($1, $2, $3, $4, $5, $6)
       returning id, name, category, expiry_type as "expiryType",
                 to_char(expiry_date, 'YYYY-MM-DD') as "expiryDate", memo, created_at as "createdAt"`,
      [userId, name, category, expiryType, expiryDate, memo]
    );
    return NextResponse.json({ item: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

function str(v: unknown) {
  return typeof v === "string" ? v.trim() : "";
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "データベースに接続できませんでした";
}
