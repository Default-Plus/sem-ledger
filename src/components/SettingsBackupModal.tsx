"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  BudgetSettings,
  LedgerBackup,
  Transaction,
} from "@/types/ledger";
import { toDateString, transactionsToCSV } from "@/lib/format";

interface SettingsBackupModalProps {
  open: boolean;
  onClose: () => void;
  settings: BudgetSettings;
  totalCount: number;
  transactions: Transaction[];
  onUpdateBudget: (monthlyBudget: number) => Promise<void>;
  onExportBackup: () => Promise<LedgerBackup>;
  onImportBackup: (raw: unknown, mode: "merge" | "replace") => Promise<number>;
  onClearAll: () => Promise<void>;
  onLoadSamples: () => Promise<void>;
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function SettingsBackupModal({
  open,
  onClose,
  settings,
  totalCount,
  transactions,
  onUpdateBudget,
  onExportBackup,
  onImportBackup,
  onClearAll,
  onLoadSamples,
}: SettingsBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [budgetInput, setBudgetInput] = useState(String(settings.monthlyBudget));
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [confirmClear, setConfirmClear] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(budgetInput.replace(/,/g, "")));
    if (Number.isFinite(num) && num >= 0) {
      await onUpdateBudget(num);
    }
  };

  const handleDownloadJson = async () => {
    const backup = await onExportBackup();
    const stamp = toDateString(new Date());
    downloadBlob(
      JSON.stringify(backup, null, 2),
      `sem-ledger-backup-${stamp}.json`,
      "application/json"
    );
  };

  const handleDownloadCsv = () => {
    const csv = transactionsToCSV(transactions);
    const stamp = toDateString(new Date());
    downloadBlob(
      csv,
      `sem-ledger-${stamp}.csv`,
      "text/csv;charset=utf-8;"
    );
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      await onImportBackup(parsed, importMode);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "JSON 파일을 읽는 중 오류가 발생했습니다."
      );
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="설정 및 백업"
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#121826] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              설정 및 데이터 백업
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Local-First 저장소 관리 및 JSON/CSV 내보내기
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5">
          {/* 1. Monthly Budget */}
          <form
            onSubmit={handleSaveBudget}
            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#0C1019]"
          >
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              월 목표 예산 (원)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                type="number"
                min={0}
                step={10000}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className="font-mono-num h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                저장
              </button>
            </div>
          </form>

          {/* 2. Storage Adapter Architecture Status */}
          <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                스토리지 어댑터 (`StorageAdapter`)
              </span>
              <span className="font-mono-num text-[11px] text-slate-400">
                총 {totalCount}건 저장됨
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Local IndexedDB (Dexie)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      오프라인 동작 · 외부 서버 전송 없음
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  활성
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-dashed border-slate-200 px-3 py-2 dark:border-slate-800">
                <div className="flex items-center gap-2.5 opacity-75">
                  <Cloud className="h-4 w-4 text-slate-400" />
                  <div>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Google Drive API / Supabase Sync
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-500">
                      어댑터 인터페이스 분리 완료 · 추후 클라우드 연동 확장 가능
                    </p>
                  </div>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  확장 슬롯
                </span>
              </div>
            </div>
          </div>

          {/* 3. Export & Import */}
          <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
            <h4 className="mb-3 text-xs font-bold text-slate-700 dark:text-slate-200">
              백업 및 복원
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleDownloadJson()}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 text-blue-500" />
                JSON 백업 다운로드
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                CSV 엑셀 내보내기
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 dark:bg-[#0C1019]">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-400">
                  복원 방식:
                </span>
                <button
                  type="button"
                  onClick={() => setImportMode("merge")}
                  className={`rounded-md px-2 py-0.5 font-semibold ${
                    importMode === "merge"
                      ? "bg-blue-600 text-white"
                      : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  병합
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode("replace")}
                  className={`rounded-md px-2 py-0.5 font-semibold ${
                    importMode === "replace"
                      ? "bg-blue-600 text-white"
                      : "text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  덮어쓰기
                </button>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <Upload className="h-3.5 w-3.5" />
                JSON 불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelected}
                className="hidden"
              />
            </div>

            {errorMsg && (
              <p className="mt-2 text-xs font-medium text-rose-500">
                {errorMsg}
              </p>
            )}
          </div>

          {/* 4. Demo / Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={async () => {
                await onLoadSamples();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              샘플 데이터 채우기
            </button>

            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAll();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  정말 전체 삭제
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                전체 초기화
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
