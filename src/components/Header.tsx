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

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#0D111A]/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-slate-800/40 bg-[#0B0F1A] shadow-sm shadow-slate-900/20 dark:border-slate-700/70"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 512 512"
              className="h-full w-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="semHdrBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#141C2E" />
                  <stop offset="55%" stopColor="#0B0F1A" />
                  <stop offset="100%" stopColor="#06080F" />
                </linearGradient>
                <linearGradient id="semHdrPlat" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#CBD5E1" />
                </linearGradient>
                <linearGradient id="semHdrBlue" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#60A5FA" />
                  <stop offset="100%" stopColor="#2563EB" />
                </linearGradient>
                <linearGradient id="semHdrMint" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#6EE7B7" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>
              <rect width="512" height="512" fill="url(#semHdrBg)" />
              <circle cx="154" cy="186" r="36" fill="url(#semHdrPlat)" fillOpacity="0.32" />
              <rect x="218" y="150" width="172" height="72" rx="36" fill="url(#semHdrPlat)" />
              <rect x="122" y="290" width="172" height="72" rx="36" fill="url(#semHdrBlue)" />
              <circle cx="358" cy="326" r="36" fill="url(#semHdrMint)" />
            </svg>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Sem
              </span>
              {driveSync.status === "syncing" ||
              driveSync.status === "connecting" ? (
                <span className="hidden items-center gap-1 rounded-full border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-400 sm:inline-flex">
                  <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                  동기화 중
                </span>
              ) : driveSync.status === "synced" ? (
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="hidden items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400 sm:inline-flex"
                  title="클릭하여 지금 동기화"
                >
                  <Cloud className="h-2.5 w-2.5" />
                  Drive 동기화됨
                </button>
              ) : driveSync.status === "token-expired" ? (
                <button
                  type="button"
                  onClick={onReconnectDrive}
                  className="hidden items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400 sm:inline-flex"
                  title="클릭하여 Google Drive 재연결"
                >
                  <CloudOff className="h-2.5 w-2.5" />
                  Drive 재연결
                </button>
              ) : driveSync.status === "error" ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="hidden items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/12 px-2 py-0.5 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-500/20 dark:text-rose-400 sm:inline-flex"
                >
                  <CloudOff className="h-2.5 w-2.5" />
                  동기화 확인
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="hidden items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400 sm:inline-flex"
                  title="설정에서 Google Drive 동기화 연결 가능"
                >
                  <Database className="h-2.5 w-2.5" />
                  {providerLabel}
                </button>
              )}
            </div>
            <span className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:block">
              3초 퀵 입력 · 오프라인 로컬 가계부
            </span>
          </div>
        </div>

        {/* Month Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900/70">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="이전 달"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[92px] text-center text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatMonthLabel(selectedMonth)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="다음 달"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onChangeMonth(currentMonth)}
              className="ml-0.5 rounded-lg bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-700"
            >
              이번 달
            </button>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white shadow-xs shadow-blue-600/25 transition-all hover:bg-blue-700 active:scale-[0.98]"
              aria-label="Sem 앱 설치"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">앱 설치</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition-all hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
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
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 transition-all hover:border-blue-400/60 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
            aria-label="월간 리포트 내보내기"
            title="월간 리포트"
          >
            <FileText className="h-4 w-4" />
            <span className="hidden sm:inline">리포트</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 text-xs font-semibold text-slate-700 transition-all hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800"
            aria-label="설정 및 백업"
          >
            <Settings2 className="h-4 w-4" />
            <span className="hidden sm:inline">설정·백업</span>
          </button>
        </div>
      </div>
    </header>
  );
}
