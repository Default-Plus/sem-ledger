"use client";

import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Database,
  Download,
  FileText,
  Moon,
  RefreshCw,
  Settings2,
  Sun,
} from "lucide-react";
import { formatMonthLabel, shiftMonthKey, toMonthKey } from "@/lib/format";
import type { ThemeMode } from "@/hooks/useTheme";
import type { DriveSyncState } from "@/types/ledger";

interface HeaderProps {
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  mounted: boolean;
  onOpenSettings: () => void;
  onOpenReport: () => void;
  providerLabel: string;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  driveSync: DriveSyncState;
  onSyncNow: () => void;
  onReconnectDrive: () => void;
}

export function Header({
  selectedMonth,
  onChangeMonth,
  theme,
  onToggleTheme,
  mounted,
  onOpenSettings,
  onOpenReport,
  providerLabel,
  canInstallPwa,
  onInstallPwa,
  driveSync,
  onSyncNow,
  onReconnectDrive,
}: HeaderProps) {
  const currentMonth = toMonthKey(new Date());
  const isCurrentMonth = selectedMonth === currentMonth;

  const syncDotColor =
    driveSync.status === "synced"
      ? "var(--sem-inc)"
      : driveSync.status === "syncing" || driveSync.status === "connecting"
        ? "var(--sem-accent)"
        : driveSync.status === "token-expired"
          ? "#f59e0b"
          : driveSync.status === "error"
            ? "var(--sem-exp)"
            : "var(--sem-muted)";

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--sem-border)] bg-[var(--sem-hdr)] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:h-15 sm:gap-3 sm:px-6">
        {/* Brand + Quiet Sync Indicator (No AI Slogan) */}
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--sem-border-strong)] bg-[#0B0F1A]"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 512 512"
              className="h-full w-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect width="512" height="512" fill="#0B0F1A" />
              <circle cx="154" cy="186" r="36" fill="#CBD5E1" fillOpacity="0.35" />
              <rect x="218" y="150" width="172" height="72" rx="36" fill="#F8FAFC" />
              <rect x="122" y="290" width="172" height="72" rx="36" fill="#3B82F6" />
              <circle cx="358" cy="326" r="36" fill="#10B981" />
            </svg>
          </div>

          <span className="hidden text-base font-bold tracking-tight text-[var(--sem-text)] sm:inline">
            Sem
          </span>

          {/* Mobile subtle sync dot */}
          <button
            type="button"
            onClick={
              driveSync.status === "token-expired"
                ? onReconnectDrive
                : driveSync.status === "synced"
                  ? onSyncNow
                  : onOpenSettings
            }
            className="inline-flex h-6 w-6 items-center justify-center rounded-full sm:hidden"
            title={
              driveSync.status === "synced"
                ? "Drive 동기화됨 (탭하여 지금 동기화)"
                : driveSync.status === "token-expired"
                  ? "Drive 재연결"
                  : "동기화 설정"
            }
            aria-label="동기화 상태"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                driveSync.status === "syncing" ||
                driveSync.status === "connecting"
                  ? "animate-pulse"
                  : ""
              }`}
              style={{ backgroundColor: syncDotColor }}
            />
          </button>

          {/* Desktop subtle sync status pill */}
          {driveSync.status === "syncing" ||
          driveSync.status === "connecting" ? (
            <span className="hidden items-center gap-1 rounded-full bg-[var(--sem-accent-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sem-accent-text)] sm:inline-flex">
              <RefreshCw className="h-2.5 w-2.5 animate-spin" />
              동기화 중
            </span>
          ) : driveSync.status === "synced" ? (
            <button
              type="button"
              onClick={onSyncNow}
              className="hidden items-center gap-1.5 rounded-full bg-[var(--sem-inc-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sem-inc)] transition-opacity hover:opacity-80 sm:inline-flex"
              title="클릭하여 지금 동기화"
            >
              <Cloud className="h-2.5 w-2.5" />
              Drive 동기화됨
            </button>
          ) : driveSync.status === "token-expired" ? (
            <button
              type="button"
              onClick={onReconnectDrive}
              className="hidden items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-600 transition-opacity hover:opacity-85 dark:text-amber-400 sm:inline-flex"
              title="클릭하여 Google Drive 재연결"
            >
              <CloudOff className="h-2.5 w-2.5" />
              Drive 재연결
            </button>
          ) : driveSync.status === "error" ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="hidden items-center gap-1 rounded-full bg-[var(--sem-exp-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sem-exp)] transition-opacity hover:opacity-85 sm:inline-flex"
            >
              <CloudOff className="h-2.5 w-2.5" />
              동기화 확인
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSettings}
              className="hidden items-center gap-1 rounded-full bg-[var(--sem-sub)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sem-muted)] transition-colors hover:text-[var(--sem-text)] sm:inline-flex"
              title="설정에서 Google Drive 동기화 연결 가능"
            >
              <Database className="h-2.5 w-2.5" />
              {providerLabel}
            </button>
          )}
        </div>

        {/* Center Month Switcher */}
        <div className="flex items-center gap-0.5 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-0.5 sm:gap-1 sm:p-1">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sem-muted)] transition-colors hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
            aria-label="이전 달"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[82px] text-center text-xs font-bold tabular-nums text-[var(--sem-text)] sm:min-w-[94px] sm:text-sm">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sem-muted)] transition-colors hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
            aria-label="다음 달"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onChangeMonth(currentMonth)}
              className="ml-0.5 rounded-lg bg-[var(--sem-accent)] px-2 py-1 text-[11px] font-semibold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90"
            >
              오늘
            </button>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="flex h-8 items-center gap-1.5 rounded-xl bg-[var(--sem-accent)] px-2.5 text-xs font-semibold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90 sm:h-9 sm:px-3"
              aria-label="Sem 앱 설치"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">앱 설치</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] text-[var(--sem-muted)] transition-colors hover:border-[var(--sem-border-strong)] hover:text-[var(--sem-text)] sm:h-9 sm:w-9"
            aria-label="다크/라이트 모드 전환"
            title="테마 전환"
          >
            {mounted ? (
              theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )
            ) : (
              <span className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="flex h-8 items-center gap-1.5 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] px-2.5 text-xs font-semibold text-[var(--sem-text)] transition-colors hover:border-[var(--sem-border-strong)] hover:bg-[var(--sem-sub)] sm:h-9 sm:px-3"
            aria-label="월간 리포트 내보내기"
            title="월간 리포트"
          >
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">리포트</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-8 items-center gap-1.5 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] px-2.5 text-xs font-semibold text-[var(--sem-text)] transition-colors hover:border-[var(--sem-border-strong)] hover:bg-[var(--sem-sub)] sm:h-9 sm:px-3"
            aria-label="설정 및 백업"
            title="설정 · 테마 · 백업"
          >
            <Settings2 className="h-4 w-4" />
            <span className="hidden sm:inline">설정</span>
          </button>
        </div>
      </div>
    </header>
  );
}
