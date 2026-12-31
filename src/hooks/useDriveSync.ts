"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DriveSyncState,
  StorageAdapter,
  SyncSnapshot,
} from "@/types/ledger";
import {
  clearAccessToken,
  disconnectServerSession,
  downloadSyncSnapshot,
  DriveAuthError,
  fetchDriveUserEmail,
  findSyncFileId,
  getCachedAccessToken,
  getDetectedOAuthMode,
  isDriveConfigured,
  refreshServerAccessToken,
  requestDriveAccessToken,
  startServerOAuthRedirect,
  uploadSyncSnapshot,
} from "@/lib/sync/googleDrive";
import { mergeSyncSnapshots } from "@/lib/sync/merge";

interface UseDriveSyncOptions {
  adapter: StorageAdapter;
  localMutationTick: number;
  buildLocalSnapshot: () => Promise<{
    snapshot: SyncSnapshot;
    hasSampleFlag: boolean;
  }>;
  applySyncedSnapshot: (snapshot: SyncSnapshot) => Promise<void>;
  onToast: (message: string) => void;
}

const DEBOUNCE_MS = 3_000;
const VISIBILITY_COOLDOWN_MS = 25_000;

function mapOAuthErrorReason(reason: string | null): string {
  switch (reason) {
    case "cancelled":
      return "Google 로그인이 취소되었습니다.";
    case "invalid_state":
      return "보안 상태 검증에 실패했습니다. 다시 연결해 주세요.";
    case "missing_refresh_token":
      return "자동 갱신 토큰을 받지 못했습니다. 다시 연결해 주세요.";
    case "not_configured":
      return "서버 OAuth 설정(GOOGLE_CLIENT_SECRET)이 필요합니다.";
    default:
      return "Google Drive 연결 중 오류가 발생했습니다.";
  }
}

export function useDriveSync({
  adapter,
  localMutationTick,
  buildLocalSnapshot,
  applySyncedSnapshot,
  onToast,
}: UseDriveSyncOptions) {
  const configured = isDriveConfigured();
  const [state, setState] = useState<DriveSyncState>({
    configured,
    connected: false,
    status: "disconnected",
    userEmail: null,
    lastSyncedAt: null,
    errorMessage: null,
  });

  const syncingRef = useRef(false);
  const fileIdRef = useRef<string | null>(null);
  const lastSyncRef = useRef<number>(0);
  const mountedRef = useRef(false);

  const performSyncWithToken = useCallback(
    async (
      token: string,
      silent: boolean,
      allowSilentRetry = true
    ): Promise<boolean> => {
      if (syncingRef.current) return false;
      syncingRef.current = true;

      setState((prev) => ({
        ...prev,
        connected: true,
        status: "syncing",
        errorMessage: null,
      }));

      try {
        // 1. Find or verify remote sync file
        let fileId = fileIdRef.current;
        if (!fileId) {
          fileId = await findSyncFileId(token);
          fileIdRef.current = fileId;
        }

        // 2. Download remote snapshot if exists
        let remote: SyncSnapshot | null = null;
        if (fileId) {
          try {
            remote = await downloadSyncSnapshot(token, fileId);
          } catch (err) {
            // If file was externally deleted (404), re-query and treat as missing
            if (err instanceof Error && err.message.includes("404")) {
              fileId = null;
              fileIdRef.current = null;
              remote = null;
            } else {
              throw err;
            }
          }
        }

        // 3. Build local snapshot & merge without conflicts
        const { snapshot: local, hasSampleFlag } = await buildLocalSnapshot();
        const { merged, localChanged, remoteNeedsUpdate } = mergeSyncSnapshots(
          local,
          remote,
          { localHasSampleFlag: hasSampleFlag }
        );

        // 4. Persist merged changes locally if remote had newer edits
        if (localChanged) {
          await applySyncedSnapshot(merged);
        }

        // 5. Upload merged snapshot to Drive if needed
        if (remoteNeedsUpdate || !fileId) {
          const savedFileId = await uploadSyncSnapshot(token, fileId, merged);
          fileIdRef.current = savedFileId;
          await adapter.setMeta("driveFileId", savedFileId);
        }

        const syncedAt = Date.now();
        lastSyncRef.current = syncedAt;
        await adapter.setMeta("driveLastSyncedAt", syncedAt);

        setState((prev) => ({
          ...prev,
          connected: true,
          status: "synced",
          lastSyncedAt: syncedAt,
          errorMessage: null,
        }));

        if (!silent) {
          onToast("Google Drive와 동기화되었습니다.");
        }
        return true;
      } catch (err) {
        if (err instanceof DriveAuthError) {
          // Transparently retry once with server Refresh Token before giving up
          if (allowSilentRetry && navigator.onLine) {
            syncingRef.current = false;
            const refreshed = await refreshServerAccessToken();
            if (refreshed.authenticated && refreshed.accessToken) {
              if (refreshed.email) {
                await adapter.setMeta("driveUserEmail", refreshed.email);
                setState((prev) => ({
                  ...prev,
                  userEmail: refreshed.email ?? prev.userEmail,
                }));
              }
              return performSyncWithToken(refreshed.accessToken, silent, false);
            }
          }

          setState((prev) => ({
            ...prev,
            status: "token-expired",
            errorMessage: err.message,
          }));
        } else {
          const msg =
            err instanceof Error
              ? err.message
              : "동기화 중 오류가 발생했습니다.";
          setState((prev) => ({
            ...prev,
            status: "error",
            errorMessage: msg,
          }));
          if (!silent) {
            onToast(msg);
          }
        }
        return false;
      } finally {
        syncingRef.current = false;
      }
    },
    [adapter, buildLocalSnapshot, applySyncedSnapshot, onToast]
  );

  // Obtain a valid access token silently (local cache -> server HttpOnly refresh cookie)
  const acquireSilentToken = useCallback(async (): Promise<{
    token: string | null;
    email: string | null;
    networkError?: boolean;
  }> => {
    const cached = getCachedAccessToken();
    if (cached) {
      return { token: cached, email: null };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { token: null, email: null, networkError: true };
    }
    const refreshed = await refreshServerAccessToken();
    if (refreshed.authenticated && refreshed.accessToken) {
      if (refreshed.email) {
        await adapter.setMeta("driveUserEmail", refreshed.email);
      }
      return { token: refreshed.accessToken, email: refreshed.email };
    }
    return {
      token: null,
      email: null,
      networkError: refreshed.networkError,
    };
  }, [adapter]);

  // Restore saved connection state on mount & handle OAuth redirect callback
  useEffect(() => {
    if (!configured) return;
    let active = true;

    const init = async () => {
      // Check OAuth callback query parameters (?drive_auth=success|error)
      let authCallbackStatus: string | null = null;
      let authCallbackReason: string | null = null;
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        authCallbackStatus = params.get("drive_auth");
        authCallbackReason = params.get("reason");
        if (authCallbackStatus) {
          params.delete("drive_auth");
          params.delete("reason");
          const nextSearch = params.toString();
          const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
          window.history.replaceState(null, "", nextUrl);
        }
      }

      const [connected, email, lastSynced, savedFileId] = await Promise.all([
        adapter.getMeta<boolean>("driveConnected"),
        adapter.getMeta<string>("driveUserEmail"),
        adapter.getMeta<number>("driveLastSyncedAt"),
        adapter.getMeta<string>("driveFileId"),
      ]);

      if (!active) return;
      mountedRef.current = true;
      fileIdRef.current = savedFileId ?? null;
      lastSyncRef.current = lastSynced ?? 0;

      if (authCallbackStatus === "error") {
        const msg = mapOAuthErrorReason(authCallbackReason);
        onToast(msg);
        setState({
          configured: true,
          connected: Boolean(connected),
          status: connected ? "token-expired" : "disconnected",
          userEmail: email ?? null,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: msg,
        });
        return;
      }

      if (authCallbackStatus === "success") {
        setState({
          configured: true,
          connected: true,
          status: "syncing",
          userEmail: email ?? null,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: null,
        });

        const refreshed = await refreshServerAccessToken();
        if (!active) return;

        if (refreshed.authenticated && refreshed.accessToken) {
          const resolvedEmail =
            refreshed.email ??
            (await fetchDriveUserEmail(refreshed.accessToken)) ??
            email ??
            null;
          await Promise.all([
            adapter.setMeta("driveConnected", true),
            adapter.setMeta("driveUserEmail", resolvedEmail),
          ]);
          if (!active) return;
          setState((prev) => ({
            ...prev,
            connected: true,
            userEmail: resolvedEmail,
            errorMessage: null,
          }));
          void performSyncWithToken(refreshed.accessToken, false);
        } else {
          setState((prev) => ({
            ...prev,
            connected: Boolean(connected),
            status: connected ? "token-expired" : "disconnected",
            errorMessage: "토큰 갱신에 실패했습니다. 다시 연결해 주세요.",
          }));
        }
        return;
      }

      // Probe server refresh session (also detects whether server OAuth mode is enabled)
      const cachedToken = getCachedAccessToken();
      if (!connected) {
        // Even if IndexedDB was cleared, an existing HttpOnly refresh cookie can seamlessly restore sync
        const probe = await refreshServerAccessToken();
        if (!active) return;
        if (probe.authenticated && probe.accessToken) {
          await Promise.all([
            adapter.setMeta("driveConnected", true),
            adapter.setMeta("driveUserEmail", probe.email ?? null),
          ]);
          if (!active) return;
          setState({
            configured: true,
            connected: true,
            status: "synced",
            userEmail: probe.email ?? null,
            lastSyncedAt: lastSynced ?? null,
            errorMessage: null,
          });
          void performSyncWithToken(probe.accessToken, true);
          return;
        }

        setState({
          configured: true,
          connected: false,
          status: "disconnected",
          userEmail: null,
          lastSyncedAt: null,
          errorMessage: null,
        });
        return;
      }

      if (cachedToken) {
        // Also detect server mode in background without blocking initial sync
        void refreshServerAccessToken();
        setState({
          configured: true,
          connected: true,
          status: "synced",
          userEmail: email ?? null,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: null,
        });
        void performSyncWithToken(cachedToken, true);
        return;
      }

      // Token missing/expired in browser cache -> silently refresh via HttpOnly Refresh Token cookie!
      const refreshed = await refreshServerAccessToken();
      if (!active) return;

      if (refreshed.authenticated && refreshed.accessToken) {
        const resolvedEmail = refreshed.email ?? email ?? null;
        if (resolvedEmail && resolvedEmail !== email) {
          await adapter.setMeta("driveUserEmail", resolvedEmail);
        }
        setState({
          configured: true,
          connected: true,
          status: "synced",
          userEmail: resolvedEmail,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: null,
        });
        void performSyncWithToken(refreshed.accessToken, true);
      } else if (refreshed.networkError) {
        // Offline launch: keep connected state calmly without flashing expired warning
        setState({
          configured: true,
          connected: true,
          status: "synced",
          userEmail: email ?? null,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: null,
        });
      } else {
        setState({
          configured: true,
          connected: true,
          status: "token-expired",
          userEmail: email ?? null,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: null,
        });
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [configured, adapter, performSyncWithToken, onToast]);

  const connect = useCallback(async () => {
    if (!configured) {
      onToast("Google Client ID가 설정되지 않았습니다.");
      return;
    }

    setState((prev) => ({
      ...prev,
      status: "connecting",
      errorMessage: null,
    }));

    // Determine whether server Refresh Token OAuth is configured
    let oauthMode = getDetectedOAuthMode();
    if (!oauthMode) {
      const probe = await refreshServerAccessToken();
      oauthMode = probe.mode;
      if (probe.authenticated && probe.accessToken) {
        const resolvedEmail =
          probe.email ??
          (await fetchDriveUserEmail(probe.accessToken)) ??
          state.userEmail ??
          null;
        await Promise.all([
          adapter.setMeta("driveConnected", true),
          adapter.setMeta("driveUserEmail", resolvedEmail),
        ]);
        setState((prev) => ({
          ...prev,
          connected: true,
          userEmail: resolvedEmail,
          errorMessage: null,
        }));
        await performSyncWithToken(probe.accessToken, false);
        return;
      }
    }

    if (oauthMode === "server") {
      // Full OAuth 2.0 Authorization Code flow -> stores Refresh Token in encrypted HttpOnly cookie
      startServerOAuthRedirect(state.userEmail);
      return;
    }

    // Graceful fallback: Client-only GIS flow (when GOOGLE_CLIENT_SECRET is not configured yet)
    try {
      const promptMode = state.connected ? "" : "select_account";
      const token = await requestDriveAccessToken(promptMode, state.userEmail);
      const email =
        (await fetchDriveUserEmail(token)) ?? state.userEmail ?? null;

      await Promise.all([
        adapter.setMeta("driveConnected", true),
        adapter.setMeta("driveUserEmail", email),
      ]);

      setState((prev) => ({
        ...prev,
        connected: true,
        userEmail: email,
        errorMessage: null,
      }));

      await performSyncWithToken(token, false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Google Drive 연결에 실패했습니다.";
      setState((prev) => ({
        ...prev,
        status: prev.connected ? "token-expired" : "disconnected",
        errorMessage: msg,
      }));
    }
  }, [
    configured,
    state.connected,
    state.userEmail,
    adapter,
    performSyncWithToken,
    onToast,
  ]);

  const syncNow = useCallback(async () => {
    if (!configured) return;
    const { token, email } = await acquireSilentToken();
    if (!token) {
      await connect();
      return;
    }
    if (email) {
      setState((prev) => ({ ...prev, userEmail: email }));
    }
    await performSyncWithToken(token, false);
  }, [configured, acquireSilentToken, connect, performSyncWithToken]);

  const disconnect = useCallback(async () => {
    clearAccessToken(getDetectedOAuthMode() !== "server");
    await disconnectServerSession();
    fileIdRef.current = null;
    await Promise.all([
      adapter.setMeta("driveConnected", false),
      adapter.setMeta("driveUserEmail", null),
      adapter.setMeta("driveFileId", null),
    ]);
    setState({
      configured,
      connected: false,
      status: "disconnected",
      userEmail: null,
      lastSyncedAt: null,
      errorMessage: null,
    });
    onToast(
      "Google Drive 연결을 해제했습니다. 로컬 데이터는 안전하게 유지됩니다."
    );
  }, [adapter, configured, onToast]);

  // Debounced auto-sync (3s) after local edits (with silent Refresh Token renewal!)
  useEffect(() => {
    if (!mountedRef.current || localMutationTick === 0) return;
    if (!state.connected) return;

    const timer = window.setTimeout(() => {
      if (!navigator.onLine) return;
      void (async () => {
        const { token, email, networkError } = await acquireSilentToken();
        if (token) {
          if (email) {
            setState((prev) => ({ ...prev, userEmail: email }));
          }
          await performSyncWithToken(token, true);
        } else if (!networkError) {
          setState((prev) =>
            prev.connected && prev.status !== "token-expired"
              ? { ...prev, status: "token-expired" }
              : prev
          );
        }
      })();
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [localMutationTick, state.connected, acquireSilentToken, performSyncWithToken]);

  // Auto-pull when returning to tab or coming back online (with silent Refresh Token renewal!)
  useEffect(() => {
    if (!state.connected) return;

    const handleResume = () => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      if (Date.now() - lastSyncRef.current < VISIBILITY_COOLDOWN_MS) return;

      void (async () => {
        const { token, email, networkError } = await acquireSilentToken();
        if (token) {
          if (email) {
            setState((prev) => ({ ...prev, userEmail: email }));
          }
          await performSyncWithToken(token, true);
        } else if (!networkError) {
          setState((prev) =>
            prev.connected ? { ...prev, status: "token-expired" } : prev
          );
        }
      })();
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("online", handleResume);
    return () => {
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("online", handleResume);
    };
  }, [state.connected, acquireSilentToken, performSyncWithToken]);

  return {
    state,
    connect,
    syncNow,
    disconnect,
  };
}
