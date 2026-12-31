import type { SyncSnapshot } from "@/types/ledger";
import { parseRemoteSnapshot } from "./merge";

const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const SYNC_FILE_NAME = "sem-ledger-sync.json";
const TOKEN_STORAGE_KEY = "sem-ledger-drive-token";

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken(overrideConfig?: {
    prompt?: string;
    hint?: string;
  }): void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    hint?: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: { type: string; message?: string }) => void;
  }): GisTokenClient;
  revoke?(token: string, callback?: () => void): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export interface ServerRefreshResult {
  mode: "server" | "client";
  authenticated: boolean;
  accessToken: string | null;
  email: string | null;
  expired?: boolean;
  networkError?: boolean;
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveAuthError";
  }
}

export function getGoogleClientId(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();
}

export function isDriveConfigured(): boolean {
  return getGoogleClientId().length > 0;
}

export function getCachedAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(TOKEN_STORAGE_KEY) ??
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    // Keep 90-second safety margin before actual expiry
    if (
      typeof parsed.accessToken === "string" &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt - 90_000 > Date.now()
    ) {
      return parsed.accessToken;
    }
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function saveAccessToken(accessToken: string, expiresInSec: number) {
  if (typeof window === "undefined") return;
  const payload: StoredToken = {
    accessToken,
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
  }
}

export function clearAccessToken(revokeInBrowser = false) {
  if (typeof window === "undefined") return;
  const token = getCachedAccessToken();
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  if (revokeInBrowser && token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // Ignore revoke network errors
    }
  }
}

let inFlightRefresh: Promise<ServerRefreshResult> | null = null;
let cachedOAuthMode: "server" | "client" | null = null;

export function getDetectedOAuthMode(): "server" | "client" | null {
  return cachedOAuthMode;
}

export async function refreshServerAccessToken(): Promise<ServerRefreshResult> {
  if (typeof window === "undefined") {
    return { mode: "client", authenticated: false, accessToken: null, email: null };
  }
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async (): Promise<ServerRefreshResult> => {
    try {
      const res = await fetch("/api/auth/google/refresh", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!res.ok) {
        return {
          mode: cachedOAuthMode ?? "server",
          authenticated: false,
          accessToken: null,
          email: null,
          networkError: true,
        };
      }

      const data = (await res.json()) as {
        configured?: boolean;
        mode?: "server" | "client";
        authenticated?: boolean;
        accessToken?: string;
        expiresIn?: number;
        email?: string | null;
        expired?: boolean;
      };

      const mode: "server" | "client" =
        data.mode === "server" || data.configured ? "server" : "client";
      cachedOAuthMode = mode;

      if (data.authenticated && data.accessToken) {
        saveAccessToken(data.accessToken, data.expiresIn ?? 3500);
        return {
          mode,
          authenticated: true,
          accessToken: data.accessToken,
          email: data.email ?? null,
        };
      }

      return {
        mode,
        authenticated: false,
        accessToken: null,
        email: null,
        expired: Boolean(data.expired),
      };
    } catch {
      return {
        mode: cachedOAuthMode ?? "client",
        authenticated: false,
        accessToken: null,
        email: null,
        networkError: true,
      };
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function disconnectServerSession(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await fetch("/api/auth/google/disconnect", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    // Best-effort disconnect when offline
  }
}

export function startServerOAuthRedirect(hintEmail?: string | null) {
  if (typeof window === "undefined") return;
  const query = hintEmail ? `?hint=${encodeURIComponent(hintEmail)}` : "";
  window.location.assign(`/api/auth/google/start${query}`);
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment required"));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => {
        gisLoadPromise = null;
        reject(new Error("Google 로그인 스크립트를 불러오지 못했습니다."));
      });
      return;
    }

    const script = document.createElement("script");
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error("네트워크 연결을 확인한 뒤 다시 시도해 주세요."));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveAccessToken(
  prompt: "" | "select_account" | "consent" = "select_account",
  hintEmail?: string | null
): Promise<string> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error("NEXT_PUBLIC_GOOGLE_CLIENT_ID가 설정되지 않았습니다.");
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error("Google Identity Services를 초기화하지 못했습니다.");
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      ...(hintEmail ? { hint: hintEmail } : {}),
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new DriveAuthError(
              resp.error_description ||
                resp.error ||
                "Google 인증이 취소되었습니다."
            )
          );
          return;
        }
        saveAccessToken(resp.access_token, resp.expires_in ?? 3500);
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(
          new DriveAuthError(
            err.type === "popup_closed"
              ? "Google 로그인 창이 닫혔습니다."
              : err.message || "Google 인증 창을 열지 못했습니다."
          )
        );
      },
    });

    client.requestAccessToken({
      prompt,
      ...(hintEmail ? { hint: hintEmail } : {}),
    });
  });
}

async function driveFetch(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearAccessToken(false);
    throw new DriveAuthError("Google 인증이 만료되었습니다. 다시 연결해 주세요.");
  }
  return res;
}

export async function fetchDriveUserEmail(
  token: string
): Promise<string | null> {
  try {
    const res = await driveFetch(
      "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)",
      token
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

export async function findSyncFileId(token: string): Promise<string | null> {
  const q = encodeURIComponent(
    `name='${SYNC_FILE_NAME}' and 'appDataFolder' in parents and trashed=false`
  );
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&pageSize=1`;
  const res = await driveFetch(url, token);
  if (!res.ok) {
    throw new Error(`Drive 파일 조회 실패 (${res.status})`);
  }
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

export async function downloadSyncSnapshot(
  token: string,
  fileId: string
): Promise<SyncSnapshot | null> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await driveFetch(url, token);
  if (!res.ok) {
    throw new Error(`Drive 데이터 다운로드 실패 (${res.status})`);
  }
  const raw = (await res.json()) as unknown;
  return parseRemoteSnapshot(raw);
}

export async function uploadSyncSnapshot(
  token: string,
  existingFileId: string | null,
  snapshot: SyncSnapshot
): Promise<string> {
  const jsonBody = JSON.stringify(snapshot);

  if (existingFileId) {
    const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id`;
    const res = await driveFetch(url, token, {
      method: "PATCH",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: jsonBody,
    });
    if (!res.ok) {
      throw new Error(`Drive 동기화 저장 실패 (${res.status})`);
    }
    return existingFileId;
  }

  // Create new file inside hidden appDataFolder via multipart upload
  const boundary = "sem_ledger_sync_boundary";
  const metadata = JSON.stringify({
    name: SYNC_FILE_NAME,
    parents: ["appDataFolder"],
    mimeType: "application/json",
  });

  const multipartBody = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    metadata,
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    jsonBody,
    `--${boundary}--`,
  ].join("\r\n");

  const url =
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
  const res = await driveFetch(url, token, {
    method: "POST",
    headers: {
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    throw new Error(`Drive 동기화 파일 생성 실패 (${res.status})`);
  }
  const created = (await res.json()) as { id: string };
  return created.id;
}
