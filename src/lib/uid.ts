import { cookies } from "next/headers";
import { UID_COOKIE } from "@/lib/session";

/** この端末を識別するID（Cookieに保存済み）。個人ごとにデータを分けるためだけに使う。 */
export async function getUserId(): Promise<string> {
  const store = await cookies();
  const value = store.get(UID_COOKIE)?.value;
  if (!value) throw new Error("端末IDが見つかりません。ページを再読み込みしてください");
  return value;
}
