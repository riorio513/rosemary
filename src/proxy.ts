import { NextResponse, type NextRequest } from "next/server";
import { GATE_COOKIE, UID_COOKIE, UID_MAX_AGE, verifyGateToken } from "@/lib/session";

/** パスワード入力画面と、その受け口だけは素通しにする */
const PUBLIC_PATHS = new Set(["/gate", "/api/gate"]);

function withUid(request: NextRequest, response: NextResponse) {
  if (!request.cookies.get(UID_COOKIE)) {
    response.cookies.set(UID_COOKIE, crypto.randomUUID(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: UID_MAX_AGE,
      path: "/",
    });
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 変更系のリクエストはオリジンの一致を求める（外部サイトからの書き換え除け）
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin) {
      let host = "";
      try {
        host = new URL(origin).host;
      } catch {
        return NextResponse.json({ error: "不正なリクエストです" }, { status: 403 });
      }
      if (host !== request.nextUrl.host) {
        return NextResponse.json({ error: "不正なリクエストです" }, { status: 403 });
      }
    }
  }

  if (PUBLIC_PATHS.has(pathname)) return withUid(request, NextResponse.next());

  const token = request.cookies.get(GATE_COOKIE)?.value;
  if (token && (await verifyGateToken(token))) return withUid(request, NextResponse.next());

  if (pathname.startsWith("/api/")) {
    return withUid(request, NextResponse.json({ error: "パスワードの入力が必要です" }, { status: 401 }));
  }

  const url = request.nextUrl.clone();
  url.pathname = "/gate";
  url.search = "";
  return withUid(request, NextResponse.redirect(url));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
