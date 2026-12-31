import { NextRequest, NextResponse } from "next/server";
import {
  createOAuthState,
  DRIVE_SCOPE,
  getAppOrigin,
  getCallbackUri,
  getServerGoogleConfig,
  setStateCookie,
} from "@/lib/server/googleOAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { clientId, configured } = getServerGoogleConfig();
  const origin = getAppOrigin(req);

  if (!configured) {
    return NextResponse.redirect(
      `${origin}/?drive_auth=error&reason=not_configured`
    );
  }

  const state = createOAuthState();
  const redirectUri = getCallbackUri(req);
  const loginHint = req.nextUrl.searchParams.get("hint")?.trim() || "";

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: DRIVE_SCOPE,
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "true",
    state,
  });

  if (loginHint) {
    params.set("login_hint", loginHint);
  }

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  const res = NextResponse.redirect(authUrl);
  setStateCookie(res, state);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
