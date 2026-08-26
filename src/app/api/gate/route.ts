import { cookies } from "next/headers";
import { createHash, timingSafeEqual } from "crypto";
import { GATE_COOKIE, GATE_MAX_AGE, signGateToken } from "@/lib/session";

export const dynamic = "force-dynamic";

/** 記号や空白は無視して比べる */
const normalize = (v: string) => v.replace(/[^0-9a-zA-Z]/g, "").toLowerCase();

function safeEqual(a: string, b: string) {
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
}

export async function POST(request: Request) {
  const expected = process.env.ACCESS_CODE;
  if (!expected) {
    return Response.json({ error: "サーバーの設定が終わっていません" }, { status: 500 });
  }

  const body = (await request.json().catch(() => ({}))) as { code?: unknown };
  const input = normalize(typeof body.code === "string" ? body.code.slice(0, 64) : "");

  if (!input || !safeEqual(input, normalize(expected))) {
    // 総当たりを鈍らせる
    await new Promise((r) => setTimeout(r, 800));
    return Response.json({ error: "パスワードが違うようです" }, { status: 401 });
  }

  const store = await cookies();
  store.set(GATE_COOKIE, await signGateToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: GATE_MAX_AGE,
    path: "/",
  });
  return Response.json({ ok: true });
}
