"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DriveSyncState,
  StorageAdapter,
  SyncSnapshot,
} from "@/types/ledger";
import {
  clearAccessToken,
  downloadSyncSnapshot,
  DriveAuthError,
  fetchDriveUserEmail,
  findSyncFileId,
  getCachedAccessToken,
  isDriveConfigured,
  requestDriveAccessToken,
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
    async (token: string, silent: boolean): Promise<boolean> => {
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

  // Restore saved connection state on mount
  useEffect(() => {
    if (!configured) return;
    let active = true;

    const init = async () => {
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

      if (!connected) {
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

      const token = getCachedAccessToken();
      if (token) {
        setState({
          configured: true,
          connected: true,
          status: "synced",
          userEmail: email ?? null,
          lastSyncedAt: lastSynced ?? null,
          errorMessage: null,
        });
        void performSyncWithToken(token, true);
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
  }, [configured, adapter, performSyncWithToken]);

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

    try {
      const promptMode = state.connected ? "" : "select_account";
      const token = await requestDriveAccessToken(promptMode);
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
  }, [configured, state.connected, state.userEmail, adapter, performSyncWithToken, onToast]);

  const syncNow = useCallback(async () => {
    if (!configured) return;
    const token = getCachedAccessToken();
    if (!token) {
      await connect();
      return;
    }
    await performSyncWithToken(token, false);
  }, [configured, connect, performSyncWithToken]);

  const disconnect = useCallback(async () => {
    clearAccessToken();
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
    onToast("Google Drive 연결을 해제했습니다. 로컬 데이터는 안전하게 유지됩니다.");
  }, [adapter, configured, onToast]);

  // Debounced auto-sync (3s) after local edits
  useEffect(() => {
    if (!mountedRef.current || localMutationTick === 0) return;
    if (!state.connected) return;
    const token = getCachedAccessToken();
    if (!token) {
      setState((prev) =>
        prev.connected && prev.status !== "token-expired"
          ? { ...prev, status: "token-expired" }
          : prev
      );
      return;
    }

    const timer = window.setTimeout(() => {
      const freshToken = getCachedAccessToken();
      if (freshToken && navigator.onLine) {
        void performSyncWithToken(freshToken, true);
      }
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [localMutationTick, state.connected, performSyncWithToken]);

  // Auto-pull when returning to tab or coming back online
  useEffect(() => {
    if (!state.connected) return;

    const handleResume = () => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      if (Date.now() - lastSyncRef.current < VISIBILITY_COOLDOWN_MS) return;
      const token = getCachedAccessToken();
      if (token) {
        void performSyncWithToken(token, true);
      } else {
        setState((prev) =>
          prev.connected ? { ...prev, status: "token-expired" } : prev
        );
      }
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("online", handleResume);
    return () => {
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("online", handleResume);
    };
  }, [state.connected, performSyncWithToken]);

  return {
    state,
    connect,
    syncNow,
    disconnect,
  };
}
