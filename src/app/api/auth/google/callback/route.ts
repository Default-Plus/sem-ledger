import { NextRequest, NextResponse } from "next/server";
import {
  clearStateCookie,
  decryptTokenPayload,
  fetchGoogleUserEmailServer,
  getAppOrigin,
  getCallbackUri,
  getServerGoogleConfig,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  STATE_COOKIE_NAME,
  verifyOAuthState,
} from "@/lib/server/googleOAuth";

export const dynamic = "force-dynamic";

interface GoogleTokenEndpointResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

export async function GET(req: NextRequest) {
  const origin = getAppOrigin(req);
  const { clientId, clientSecret, configured } = getServerGoogleConfig();

  const fail = (reason: string) => {
    const res = NextResponse.redirect(
      `${origin}/?drive_auth=error&reason=${encodeURIComponent(reason)}`
    );
    clearStateCookie(res);
    res.headers.set("Cache-Control", "no-store");
    return res;
  };

  if (!configured) {
    return fail("not_configured");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return fail(oauthError === "access_denied" ? "cancelled" : oauthError);
  }

  const code = req.nextUrl.searchParams.get("code") ?? "";
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const expectedState = req.cookies.get(STATE_COOKIE_NAME)?.value ?? "";

  if (!code || !verifyOAuthState(expectedState, state)) {
    return fail("invalid_state");
  }

  try {
    const body = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getCallbackUri(req),
      grant_type: "authorization_code",
    });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });

    const data = (await tokenRes.json()) as GoogleTokenEndpointResponse;
    if (!tokenRes.ok || !data.access_token) {
      return fail(data.error || "token_exchange_failed");
    }

    // Reuse existing refresh token if Google omitted it on a repeat grant
    const existingRaw = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    const existingPayload = existingRaw
      ? decryptTokenPayload(existingRaw)
      : null;

    const refreshToken = data.refresh_token || existingPayload?.refreshToken;
    if (!refreshToken) {
      return fail("missing_refresh_token");
    }

    const email =
      (await fetchGoogleUserEmailServer(data.access_token)) ??
      existingPayload?.email ??
      null;

    const res = NextResponse.redirect(`${origin}/?drive_auth=success`);
    clearStateCookie(res);
    setRefreshCookie(res, {
      refreshToken,
      email,
      issuedAt: Date.now(),
    });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch {
    return fail("network_error");
  }
}
