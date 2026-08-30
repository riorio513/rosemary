import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * バーコード番号から商品名を引く。無料・無登録で使える Open Food Facts を利用。
 * 日本の商品は登録が少なく、見つからないことも多い（その場合は name: null を返す）。
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const digits = code.replace(/[^0-9]/g, "");
  if (!digits) return NextResponse.json({ name: null });

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${digits}.json?fields=product_name,product_name_ja,brands`,
      {
        headers: { "User-Agent": "rosemary-fridge-app/1.0 (https://rosemary-henna.vercel.app)" },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return NextResponse.json({ name: null });
    const data = (await res.json()) as {
      status?: number;
      product?: { product_name?: string; product_name_ja?: string; brands?: string };
    };
    if (data.status !== 1 || !data.product) return NextResponse.json({ name: null });

    const p = data.product;
    let name = (p.product_name_ja || p.product_name || "").trim();
    if (name && p.brands) name = `${name}（${p.brands.split(",")[0].trim()}）`;
    return NextResponse.json({ name: name || null });
  } catch {
    return NextResponse.json({ name: null });
  }
}
