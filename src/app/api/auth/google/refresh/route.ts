import { NextRequest, NextResponse } from "next/server";
import {
  clearRefreshCookie,
  decryptTokenPayload,
  fetchGoogleUserEmailServer,
  getServerGoogleConfig,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from "@/lib/server/googleOAuth";

export const dynamic = "force-dynamic";

interface GoogleRefreshResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

export async function POST(req: NextRequest) {
  const { clientId, clientSecret, configured } = getServerGoogleConfig();

  if (!configured) {
    return NextResponse.json(
      { configured: false, mode: "client", authenticated: false },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const encodedCookie = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!encodedCookie) {
    return NextResponse.json(
      { configured: true, mode: "server", authenticated: false },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload = decryptTokenPayload(encodedCookie);
  if (!payload) {
    const res = NextResponse.json(
      { configured: true, mode: "server", authenticated: false, expired: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    clearRefreshCookie(res);
    return res;
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: payload.refreshToken,
      grant_type: "refresh_token",
    });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });

    const data = (await tokenRes.json()) as GoogleRefreshResponse;

    if (!tokenRes.ok || !data.access_token) {
      const revoked =
        data.error === "invalid_grant" || data.error === "unauthorized_client";
      const res = NextResponse.json(
        {
          configured: true,
          mode: "server",
          authenticated: false,
          expired: revoked,
          error: data.error_description || data.error || "refresh_failed",
        },
        { status: revoked ? 200 : 502, headers: { "Cache-Control": "no-store" } }
      );
      if (revoked) {
        clearRefreshCookie(res);
      }
      return res;
    }

    const email =
      payload.email ||
      (await fetchGoogleUserEmailServer(data.access_token)) ||
      null;

    const res = NextResponse.json(
      {
        configured: true,
        mode: "server",
        authenticated: true,
        accessToken: data.access_token,
        expiresIn: data.expires_in ?? 3500,
        email,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );

    // Persist rotated refresh_token or newly discovered email
    if (
      (data.refresh_token && data.refresh_token !== payload.refreshToken) ||
      (email && email !== payload.email)
    ) {
      setRefreshCookie(res, {
        refreshToken: data.refresh_token || payload.refreshToken,
        email,
        issuedAt: Date.now(),
      });
    }

    return res;
  } catch {
    return NextResponse.json(
      {
        configured: true,
        mode: "server",
        authenticated: false,
        error: "network_error",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
