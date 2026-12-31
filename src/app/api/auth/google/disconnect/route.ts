import { NextRequest, NextResponse } from "next/server";
import {
  clearRefreshCookie,
  decryptTokenPayload,
  isServerOAuthConfigured,
  REFRESH_COOKIE_NAME,
} from "@/lib/server/googleOAuth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (isServerOAuthConfigured()) {
    const encodedCookie = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    const payload = encodedCookie ? decryptTokenPayload(encodedCookie) : null;
    if (payload?.refreshToken) {
      try {
        await fetch(
          `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(payload.refreshToken)}`,
          { method: "POST", cache: "no-store" }
        );
      } catch {
        // Best-effort revoke; still clear local cookie
      }
    }
  }

  const res = NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  clearRefreshCookie(res);
  return res;
}
