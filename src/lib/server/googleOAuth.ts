import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
export const REFRESH_COOKIE_NAME = "sem_drive_rt";
export const STATE_COOKIE_NAME = "sem_drive_oauth_state";
const COOKIE_PATH = "/api/auth/google";
const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days
const STATE_COOKIE_MAX_AGE = 60 * 10; // 10 minutes

export interface RefreshCookiePayload {
  refreshToken: string;
  email?: string | null;
  issuedAt: number;
}

export function getServerGoogleConfig() {
  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  const cookieSecret = (process.env.DRIVE_COOKIE_SECRET ?? "").trim();
  return {
    clientId,
    clientSecret,
    cookieSecret,
    configured: clientId.length > 0 && clientSecret.length > 0,
  };
}

export function isServerOAuthConfigured(): boolean {
  return getServerGoogleConfig().configured;
}

export function deriveCookieKey(secretMaterial: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`sem-ledger-drive-cookie-v1:${secretMaterial}`, "utf8")
    .digest();
}

function getActiveCookieKey(): Buffer {
  const { clientSecret, cookieSecret } = getServerGoogleConfig();
  const material = cookieSecret || clientSecret;
  if (!material) {
    throw new Error("Missing GOOGLE_CLIENT_SECRET for cookie encryption");
  }
  return deriveCookieKey(material);
}

export function encryptTokenPayload(
  payload: RefreshCookiePayload,
  secretMaterial?: string
): string {
  const key = secretMaterial
    ? deriveCookieKey(secretMaterial)
    : getActiveCookieKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString("base64url");
}

export function decryptTokenPayload(
  encoded: string,
  secretMaterial?: string
): RefreshCookiePayload | null {
  try {
    const raw = Buffer.from(encoded, "base64url");
    if (raw.length < 12 + 16 + 2) return null;
    const key = secretMaterial
      ? deriveCookieKey(secretMaterial)
      : getActiveCookieKey();
    const iv = raw.subarray(0, 12);
    const authTag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as Partial<
      RefreshCookiePayload
    >;
    if (
      typeof parsed.refreshToken !== "string" ||
      parsed.refreshToken.length < 10
    ) {
      return null;
    }
    return {
      refreshToken: parsed.refreshToken,
      email: typeof parsed.email === "string" ? parsed.email : null,
      issuedAt:
        typeof parsed.issuedAt === "number" ? parsed.issuedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function createOAuthState(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function verifyOAuthState(expected: string, actual: string): boolean {
  if (!expected || !actual) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getAppOrigin(req: NextRequest): string {
  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    const proto = forwardedProto || "https";
    return `${proto}://${forwardedHost}`;
  }
  return req.nextUrl.origin;
}

export function getCallbackUri(req: NextRequest): string {
  return `${getAppOrigin(req)}/api/auth/google/callback`;
}

export function setRefreshCookie(
  res: NextResponse,
  payload: RefreshCookiePayload
) {
  const value = encryptTokenPayload(payload);
  res.cookies.set(REFRESH_COOKIE_NAME, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: REFRESH_COOKIE_MAX_AGE,
  });
}

export function clearRefreshCookie(res: NextResponse) {
  res.cookies.set(REFRESH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: 0,
  });
}

export function setStateCookie(res: NextResponse, state: string) {
  res.cookies.set(STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: STATE_COOKIE_MAX_AGE,
  });
}

export function clearStateCookie(res: NextResponse) {
  res.cookies.set(STATE_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: 0,
  });
}

export async function fetchGoogleUserEmailServer(
  accessToken: string
): Promise<string | null> {
  try {
    const res = await fetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user?: { emailAddress?: string };
    };
    return data.user?.emailAddress ?? null;
  } catch {
    return null;
  }
}
