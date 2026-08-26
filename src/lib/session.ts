import { SignJWT, jwtVerify } from "jose";

/** 6桁パスワードを通した端末に置く合鍵。1年間有効。 */
export const GATE_COOKIE = "rosemary_pass";
export const GATE_MAX_AGE = 60 * 60 * 24 * 365;

/** 端末を識別するID。個人ごとにデータを分けるためだけに使う（本人確認ではない）。 */
export const UID_COOKIE = "rosemary_uid";
export const UID_MAX_AGE = 60 * 60 * 24 * 365 * 5;

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) throw new Error("SESSION_SECRET is not configured");
  return new TextEncoder().encode(value);
}

export function signGateToken(): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("rosemary")
    .setIssuedAt()
    .setExpirationTime(`${GATE_MAX_AGE}s`)
    .sign(secret());
}

export async function verifyGateToken(token: string): Promise<boolean> {
  try {
    await jwtVerify(token, secret(), { audience: "rosemary" });
    return true;
  } catch {
    return false;
  }
}
