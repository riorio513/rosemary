import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getUserId } from "@/lib/uid";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const userId = await getUserId();
    const { rows } = await pool.query(
      `select allergy_selected as "allergySelected", notif_on as "notifOn"
       from public.rosemary_settings where user_id = $1`,
      [userId]
    );
    const settings = rows[0] ?? { allergySelected: [], notifOn: false };
    return NextResponse.json({ settings });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const userId = await getUserId();
    const body = (await req.json()) as { allergySelected?: unknown; notifOn?: unknown };
    const allergySelected = Array.isArray(body.allergySelected)
      ? body.allergySelected.filter((v): v is string => typeof v === "string")
      : [];
    const notifOn = Boolean(body.notifOn);

    const { rows } = await pool.query(
      `insert into public.rosemary_settings (user_id, allergy_selected, notif_on, updated_at)
       values ($1, $2, $3, now())
       on conflict (user_id) do update
         set allergy_selected = excluded.allergy_selected,
             notif_on = excluded.notif_on,
             updated_at = now()
       returning allergy_selected as "allergySelected", notif_on as "notifOn"`,
      [userId, allergySelected, notifOn]
    );
    return NextResponse.json({ settings: rows[0] });
  } catch (e) {
    return NextResponse.json({ error: message(e) }, { status: 500 });
  }
}

function message(e: unknown) {
  return e instanceof Error ? e.message : "データベースに接続できませんでした";
}
