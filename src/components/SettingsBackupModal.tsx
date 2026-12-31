"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  FileSpreadsheet,
  Palette,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Smartphone,
  Tags,
  Trash2,
  Unlink,
  Upload,
  X,
} from "lucide-react";
import { PALETTE_PRESETS, type PaletteId } from "@/hooks/useTheme";
import type {
  BudgetSettings,
  CategoryId,
  CategoryMeta,
  DriveSyncState,
  LedgerBackup,
  RecurringRule,
  Transaction,
  TransactionType,
} from "@/types/ledger";
import {
  CATEGORY_COLOR_PALETTE,
  getCategoriesByType,
  getDefaultCategory,
  resolveCategory,
} from "@/lib/categories";
import { formatKRW, toDateString, transactionsToCSV } from "@/lib/format";

export type SettingsTab = "general" | "recurring" | "categories";

interface SettingsBackupModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  palette: PaletteId;
  onChangePalette: (palette: PaletteId) => void;
  settings: BudgetSettings;
  categories: CategoryMeta[];
  recurringRules: RecurringRule[];
  totalCount: number;
  transactions: Transaction[];
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  onInstallPwa: () => void;
  driveSync: DriveSyncState;
  onConnectDrive: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onDisconnectDrive: () => Promise<void>;
  onUpdateBudget: (monthlyBudget: number) => Promise<void>;
  onAddCategory: (input: {
    label: string;
    shortLabel?: string;
    type: TransactionType;
    color: string;
    keywords: string[];
  }) => Promise<CategoryMeta>;
  onUpdateCategory: (
    id: CategoryId,
    patch: {
      label: string;
      shortLabel?: string;
      color: string;
      keywords: string[];
    }
  ) => Promise<void>;
  onDeleteCategory: (id: CategoryId) => Promise<void>;
  onResetCategories: () => Promise<void>;
  onAddRecurringRule: (input: {
    type: TransactionType;
    amount: number;
    category: CategoryId;
    memo: string;
    dayOfMonth: number;
    applyImmediately?: boolean;
  }) => Promise<void>;
  onToggleRecurringRule: (id: string) => Promise<void>;
  onDeleteRecurringRule: (id: string) => Promise<void>;
  onApplyRecurringRuleNow: (id: string) => Promise<void>;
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

function formatSyncTime(ts: number | null): string {
  if (!ts) return "아직 동기화 기록 없음";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "방금 전 동기화됨";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}분 전 동기화됨`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd} ${hh}:${mi} 동기화됨`;
}

export function SettingsBackupModal({
  open,
  initialTab = "general",
  onClose,
  palette,
  onChangePalette,
  settings,
  categories,
  recurringRules,
  totalCount,
  transactions,
  canInstallPwa,
  isPwaInstalled,
  onInstallPwa,
  driveSync,
  onConnectDrive,
  onSyncNow,
  onDisconnectDrive,
  onUpdateBudget,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onResetCategories,
  onAddRecurringRule,
  onToggleRecurringRule,
  onDeleteRecurringRule,
  onApplyRecurringRuleNow,
  onExportBackup,
  onImportBackup,
  onClearAll,
  onLoadSamples,
}: SettingsBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [budgetInput, setBudgetInput] = useState(String(settings.monthlyBudget));
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [confirmClear, setConfirmClear] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Category manager state
  const [catTypeTab, setCatTypeTab] = useState<TransactionType>("expense");
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState<string>(CATEGORY_COLOR_PALETTE[2]);
  const [newKeywords, setNewKeywords] = useState("");

  const [editingCatId, setEditingCatId] = useState<CategoryId | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editColor, setEditColor] = useState<string>(CATEGORY_COLOR_PALETTE[0]);
  const [editKeywords, setEditKeywords] = useState("");
  const [confirmDeleteCatId, setConfirmDeleteCatId] =
    useState<CategoryId | null>(null);

  // Recurring rules form state
  const [showAddRuleForm, setShowAddRuleForm] = useState(false);
  const [ruleType, setRuleType] = useState<TransactionType>("expense");
  const [ruleMemo, setRuleMemo] = useState("");
  const [ruleAmount, setRuleAmount] = useState("");
  const [ruleDay, setRuleDay] = useState("1");
  const [ruleCategory, setRuleCategory] = useState<CategoryId>("subscription");
  const [ruleApplyNow, setRuleApplyNow] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setBudgetInput(String(settings.monthlyBudget));
      setConfirmClear(false);
      setErrorMsg(null);
      setEditingCatId(null);
      setConfirmDeleteCatId(null);
      setShowAddForm(false);
      setShowAddRuleForm(false);
      const defaultExp =
        getCategoriesByType(categories, "expense").find(
          (c) => c.id === "subscription"
        ) ?? getCategoriesByType(categories, "expense")[0];
      setRuleType("expense");
      setRuleCategory(defaultExp?.id ?? getDefaultCategory("expense"));
    }
  }, [open, initialTab, settings.monthlyBudget, categories]);

  const recurringTotals = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const r of recurringRules) {
      if (!r.active) continue;
      if (r.type === "expense") expense += r.amount;
      else income += r.amount;
    }
    return { expense, income };
  }, [recurringRules]);

  const ruleCategories = useMemo(
    () => getCategoriesByType(categories, ruleType),
    [categories, ruleType]
  );

  const txCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      map.set(tx.category, (map.get(tx.category) ?? 0) + 1);
    }
    return map;
  }, [transactions]);

  const visibleCategories = useMemo(
    () => getCategoriesByType(categories, catTypeTab),
    [categories, catTypeTab]
  );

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
    const csv = transactionsToCSV(transactions, categories);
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

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const kwList = newKeywords
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await onAddCategory({
      label: newLabel.trim(),
      type: catTypeTab,
      color: newColor,
      keywords: kwList,
    });
    setNewLabel("");
    setNewKeywords("");
    setShowAddForm(false);
  };

  const startEditCategory = (cat: CategoryMeta) => {
    setEditingCatId(cat.id);
    setEditLabel(cat.label);
    setEditColor(cat.color);
    setEditKeywords(cat.keywords.join(", "));
    setConfirmDeleteCatId(null);
    setShowAddForm(false);
  };

  const handleSaveCategoryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatId || !editLabel.trim()) return;
    const kwList = editKeywords
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await onUpdateCategory(editingCatId, {
      label: editLabel.trim(),
      color: editColor,
      keywords: kwList,
    });
    setEditingCatId(null);
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(ruleAmount.replace(/,/g, "")));
    const numericDay = Math.max(1, Math.min(31, Number(ruleDay) || 1));
    if (!ruleMemo.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }
    await onAddRecurringRule({
      type: ruleType,
      amount: numericAmount,
      category: ruleCategory,
      memo: ruleMemo.trim(),
      dayOfMonth: numericDay,
      applyImmediately: ruleApplyNow,
    });
    setRuleMemo("");
    setRuleAmount("");
    setRuleApplyNow(false);
    setShowAddRuleForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="설정 및 카테고리 관리"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[var(--sem-border-strong)] bg-[var(--sem-card)] text-[var(--sem-text)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[var(--sem-border)] px-5 pt-5 pb-3.5">
          <div>
            <h3 className="text-base font-bold text-[var(--sem-text)]">
              설정 · 카테고리 · 백업
            </h3>
            <p className="text-xs text-[var(--sem-muted)]">
              색감 프리셋, 예산, 고정비 및 데이터 관리
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="px-5 pt-3.5">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--sem-sub)] p-1">
            {(
              [
                { id: "general", label: "일반 · 백업", icon: Database },
                {
                  id: "recurring",
                  label: `고정비 (${recurringRules.length})`,
                  icon: Repeat,
                },
                {
                  id: "categories",
                  label: `카테고리 (${categories.length})`,
                  icon: Tags,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--sem-card)",
                          color: "var(--sem-text)",
                        }
                      : { color: "var(--sem-muted)" }
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === "general" ? (
            <div className="space-y-4">
              {/* 0. Color Palette Preset Picker (4 Solid Matte Palettes) */}
              <div className="rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Palette className="h-3.5 w-3.5 text-[var(--sem-muted)]" />
                    <span className="text-xs font-bold text-[var(--sem-text)]">
                      색감 프리셋
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--sem-muted)]">
                    즉시 반영 · 기기별 저장
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PALETTE_PRESETS.map((preset) => {
                    const active = palette === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onChangePalette(preset.id)}
                        className="flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all"
                        style={
                          active
                            ? {
                                borderColor: "var(--sem-accent)",
                                backgroundColor: "var(--sem-accent-bg)",
                              }
                            : {
                                borderColor: "var(--sem-border)",
                                backgroundColor: "var(--sem-card)",
                              }
                        }
                      >
                        <span className="mt-0.5 flex shrink-0 -space-x-1">
                          <span
                            className="h-4 w-4 rounded-full border border-black/15 dark:border-white/20"
                            style={{ backgroundColor: preset.swatches[0] }}
                          />
                          <span
                            className="h-4 w-4 rounded-full border border-black/15 dark:border-white/20"
                            style={{ backgroundColor: preset.swatches[1] }}
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-1 text-xs font-bold text-[var(--sem-text)]">
                            <span className="truncate">{preset.name}</span>
                            {active && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--sem-accent-text)]" />
                            )}
                          </span>
                          <span className="mt-0.5 block truncate text-[10px] text-[var(--sem-muted)]">
                            {preset.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PWA Install Status Card */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] p-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--sem-accent-bg)] text-[var(--sem-accent-text)]">
                    <Smartphone className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[var(--sem-text)]">
                      웹앱(PWA) 설치
                    </p>
                    <p className="text-[11px] text-[var(--sem-muted)]">
                      {isPwaInstalled
                        ? "앱 모드로 실행 중입니다."
                        : canInstallPwa
                          ? "홈 화면·앱 서랍에 독립 앱으로 설치할 수 있습니다."
                          : "브라우저 메뉴의 ‘앱 설치’ 또는 주소창 설치 아이콘을 눌러 설치하세요."}
                    </p>
                  </div>
                </div>
                {isPwaInstalled ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--sem-inc-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sem-inc)]">
                    <CheckCircle2 className="h-3 w-3" />
                    설치됨
                  </span>
                ) : canInstallPwa ? (
                  <button
                    type="button"
                    onClick={onInstallPwa}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--sem-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                  >
                    <Download className="h-3.5 w-3.5" />
                    설치
                  </button>
                ) : null}
              </div>

              {/* 1. Monthly Budget */}
              <form
                onSubmit={handleSaveBudget}
                className="rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] p-4"
              >
                <label className="block text-xs font-bold text-[var(--sem-text)]">
                  월 목표 예산 (원)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    className="font-mono-num h-9 flex-1 rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-sm font-bold text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--sem-accent)] px-3.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                  >
                    저장
                  </button>
                </div>
              </form>

              {/* 2. Storage Adapter Architecture Status */}
              <div className="rounded-xl border border-[var(--sem-border)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--sem-text)]">
                    스토리지 어댑터 (StorageAdapter)
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--sem-muted)]">
                    총 {totalCount}건 저장됨
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-lg border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Database className="h-4 w-4 text-[var(--sem-inc)]" />
                      <div>
                        <p className="text-xs font-bold text-[var(--sem-text)]">
                          Local IndexedDB (Dexie)
                        </p>
                        <p className="text-[11px] text-[var(--sem-muted)]">
                          오프라인 동작 · 외부 서버 전송 없음
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--sem-inc-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--sem-inc)]">
                      <CheckCircle2 className="h-3 w-3" />
                      활성
                    </span>
                  </div>

                  {/* Google Drive Cloud Sync Panel */}
                  <div
                    className="rounded-lg border p-3"
                    style={
                      driveSync.connected
                        ? driveSync.status === "token-expired"
                          ? {
                              borderColor: "rgba(245, 158, 11, 0.4)",
                              backgroundColor: "rgba(245, 158, 11, 0.08)",
                            }
                          : driveSync.status === "error"
                            ? {
                                borderColor: "var(--sem-exp)",
                                backgroundColor: "var(--sem-exp-bg)",
                              }
                            : {
                                borderColor: "var(--sem-accent)",
                                backgroundColor: "var(--sem-accent-bg)",
                              }
                        : {
                            borderColor: "var(--sem-border)",
                            backgroundColor: "var(--sem-bg)",
                          }
                    }
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {driveSync.status === "token-expired" ||
                        driveSync.status === "error" ? (
                          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                        ) : (
                          <Cloud
                            className="mt-0.5 h-4 w-4 shrink-0"
                            style={{
                              color: driveSync.connected
                                ? "var(--sem-accent-text)"
                                : "var(--sem-muted)",
                            }}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--sem-text)]">
                            Google Drive 동기화 (AppData)
                          </p>
                          {!driveSync.configured ? (
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--sem-muted)]">
                              <code className="rounded bg-[var(--sem-sub)] px-1 py-0.5 font-mono text-[10px]">
                                NEXT_PUBLIC_GOOGLE_CLIENT_ID
                              </code>{" "}
                              환경변수를 설정하면 폰 ↔ PC 자동 병합 동기화가 활성화됩니다.
                            </p>
                          ) : driveSync.connected ? (
                            <div className="mt-0.5 space-y-0.5">
                              {driveSync.userEmail && (
                                <p className="truncate text-[11px] font-medium text-[var(--sem-text)]">
                                  {driveSync.userEmail}
                                </p>
                              )}
                              <p className="text-[11px] text-[var(--sem-muted)]">
                                {driveSync.status === "syncing"
                                  ? "Google Drive와 변경 사항 병합 중..."
                                  : driveSync.status === "token-expired"
                                    ? "인증 세션이 만료되었습니다. 재연결해 주세요."
                                    : formatSyncTime(driveSync.lastSyncedAt)}
                              </p>
                            </div>
                          ) : (
                            <p className="mt-0.5 text-[11px] text-[var(--sem-muted)]">
                              내 드라이브 숨김 폴더(appDataFolder)에만 저장 · 변경 후 3초 자동 병합
                            </p>
                          )}
                        </div>
                      </div>

                      {driveSync.configured && !driveSync.connected && (
                        <button
                          type="button"
                          onClick={() => void onConnectDrive()}
                          disabled={driveSync.status === "connecting"}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--sem-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90 disabled:opacity-60"
                        >
                          {driveSync.status === "connecting" ? (
                            <RefreshCw className="h-3 w-3 animate-spin" />
                          ) : (
                            <Cloud className="h-3 w-3" />
                          )}
                          연결
                        </button>
                      )}
                    </div>

                    {driveSync.errorMessage && (
                      <p className="mt-2 text-[11px] font-medium text-[var(--sem-exp)]">
                        {driveSync.errorMessage}
                      </p>
                    )}

                    {driveSync.configured && driveSync.connected && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--sem-border)] pt-2.5">
                        {driveSync.status === "token-expired" ? (
                          <button
                            type="button"
                            onClick={() => void onConnectDrive()}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Google 재연결
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onSyncNow()}
                            disabled={driveSync.status === "syncing"}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sem-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90 disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                driveSync.status === "syncing"
                                  ? "animate-spin"
                                  : ""
                              }`}
                            />
                            지금 동기화
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDisconnectDrive()}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
                        >
                          <Unlink className="h-3 w-3" />
                          연결 해제
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Export & Import */}
              <div className="rounded-xl border border-[var(--sem-border)] p-4">
                <h4 className="mb-3 text-xs font-bold text-[var(--sem-text)]">
                  백업 및 복원
                </h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadJson()}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3 py-2.5 text-xs font-semibold text-[var(--sem-text)] transition-colors hover:bg-[var(--sem-sub)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--sem-accent-text)]" />
                    JSON 백업 다운로드
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3 py-2.5 text-xs font-semibold text-[var(--sem-text)] transition-colors hover:bg-[var(--sem-sub)]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--sem-inc)]" />
                    CSV 엑셀 내보내기
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--sem-bg)] p-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-[var(--sem-muted)]">
                      복원 방식:
                    </span>
                    <button
                      type="button"
                      onClick={() => setImportMode("merge")}
                      className="rounded-md px-2 py-0.5 font-semibold"
                      style={
                        importMode === "merge"
                          ? {
                              backgroundColor: "var(--sem-accent)",
                              color: "var(--sem-accent-fg)",
                            }
                          : { color: "var(--sem-muted)" }
                      }
                    >
                      병합
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportMode("replace")}
                      className="rounded-md px-2 py-0.5 font-semibold"
                      style={
                        importMode === "replace"
                          ? {
                              backgroundColor: "var(--sem-accent)",
                              color: "var(--sem-accent-fg)",
                            }
                          : { color: "var(--sem-muted)" }
                      }
                    >
                      덮어쓰기
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sem-sel-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-sel-fg)] hover:opacity-90"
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
                  <p className="mt-2 text-xs font-medium text-[var(--sem-exp)]">
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* 4. Demo / Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sem-border)] pt-4">
                <button
                  type="button"
                  onClick={async () => {
                    await onLoadSamples();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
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
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)]"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--sem-exp)] hover:bg-[var(--sem-exp-bg)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    전체 초기화
                  </button>
                )}
              </div>
            </div>
          ) : activeTab === "recurring" ? (
            /* RECURRING RULES TAB */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] p-3.5">
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-[var(--sem-text)]">
                    월 고정비 · 구독 자동 반복
                  </p>
                  <p className="font-mono-num text-[11px] text-[var(--sem-muted)]">
                    고정 지출 {formatKRW(recurringTotals.expense)}
                    {recurringTotals.income > 0
                      ? ` · 고정 수입 +${formatKRW(recurringTotals.income)}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddRuleForm((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--sem-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  고정 항목 추가
                </button>
              </div>

              {showAddRuleForm && (
                <form
                  onSubmit={handleCreateRule}
                  className="space-y-3 rounded-xl border border-[var(--sem-border-strong)] bg-[var(--sem-bg)] p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="inline-flex rounded-lg bg-[var(--sem-sub)] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setRuleType("expense");
                          const first = getCategoriesByType(
                            categories,
                            "expense"
                          )[0];
                          setRuleCategory(
                            first?.id ?? getDefaultCategory("expense")
                          );
                        }}
                        className="rounded-md px-2.5 py-1 font-semibold"
                        style={
                          ruleType === "expense"
                            ? {
                                backgroundColor: "var(--sem-card)",
                                color: "var(--sem-exp)",
                              }
                            : { color: "var(--sem-muted)" }
                        }
                      >
                        고정 지출
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRuleType("income");
                          const first = getCategoriesByType(
                            categories,
                            "income"
                          )[0];
                          setRuleCategory(
                            first?.id ?? getDefaultCategory("income")
                          );
                        }}
                        className="rounded-md px-2.5 py-1 font-semibold"
                        style={
                          ruleType === "income"
                            ? {
                                backgroundColor: "var(--sem-card)",
                                color: "var(--sem-inc)",
                              }
                            : { color: "var(--sem-muted)" }
                        }
                      >
                        고정 수입
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddRuleForm(false)}
                      className="text-[var(--sem-muted)] hover:text-[var(--sem-text)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={ruleMemo}
                      onChange={(e) => setRuleMemo(e.target.value)}
                      placeholder="항목명 (예: 유튜브 프리미엄, 기후동행카드)"
                      className="h-9 rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-xs font-medium text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <input
                        type="number"
                        required
                        min={1}
                        value={ruleAmount}
                        onChange={(e) => setRuleAmount(e.target.value)}
                        placeholder="금액 (원)"
                        className="font-mono-num h-9 flex-1 rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-xs font-bold text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                      />
                      <div className="flex items-center gap-1 rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-2 text-xs">
                        <span className="text-[11px] text-[var(--sem-muted)]">
                          매월
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={ruleDay}
                          onChange={(e) => setRuleDay(e.target.value)}
                          className="font-mono-num w-9 bg-transparent text-center font-bold text-[var(--sem-text)] focus:outline-none"
                        />
                        <span className="text-[11px] text-[var(--sem-muted)]">
                          일
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {ruleCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setRuleCategory(cat.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                        style={
                          ruleCategory === cat.id
                            ? {
                                backgroundColor: "var(--sem-sel-bg)",
                                color: "var(--sem-sel-fg)",
                              }
                            : {
                                backgroundColor: "var(--sem-sub)",
                                color: "var(--sem-text)",
                              }
                        }
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--sem-muted)]">
                      <input
                        type="checkbox"
                        checked={ruleApplyNow}
                        onChange={(e) => setRuleApplyNow(e.target.checked)}
                        className="rounded border-[var(--sem-border)]"
                      />
                      이번 달 내역에 즉시 반영
                    </label>
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--sem-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                    >
                      등록
                    </button>
                  </div>
                </form>
              )}

              {recurringRules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--sem-border)] px-4 py-10 text-center">
                  <p className="text-xs font-semibold text-[var(--sem-text)]">
                    등록된 고정비·구독이 없습니다
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--sem-muted)]">
                    통신비·정기권·구독료를 등록하면 매월 지정일에 자동 기록되고 남은 예정 고정비가 하루 권장 예산에 반영됩니다.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {recurringRules.map((rule) => {
                    const cat = resolveCategory(
                      categories,
                      rule.category,
                      rule.type
                    );
                    return (
                      <li
                        key={rule.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3.5 py-2.5 transition-opacity ${
                          rule.active ? "" : "opacity-55"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="truncate text-xs font-bold text-[var(--sem-text)]">
                              {rule.memo}
                            </span>
                            <span className="font-mono-num rounded bg-[var(--sem-sub)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--sem-muted)]">
                              매월 {rule.dayOfMonth}일
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--sem-muted)]">
                            {cat.label}
                            {rule.lastAppliedMonth
                              ? ` · 최근 반영 ${rule.lastAppliedMonth}`
                              : " · 대기 중"}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className="font-mono-num text-xs font-bold"
                            style={{
                              color:
                                rule.type === "income"
                                  ? "var(--sem-inc)"
                                  : "var(--sem-text)",
                            }}
                          >
                            {rule.type === "income" ? "+" : "-"}
                            {formatKRW(rule.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onApplyRecurringRuleNow(rule.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sem-muted)] hover:bg-[var(--sem-accent-bg)] hover:text-[var(--sem-accent-text)]"
                            title="선택한 월에 지금 반영"
                            aria-label={`${rule.memo} 지금 반영`}
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onToggleRecurringRule(rule.id)}
                            className="rounded-md px-2 py-1 text-[10px] font-bold"
                            style={
                              rule.active
                                ? {
                                    backgroundColor: "var(--sem-inc-bg)",
                                    color: "var(--sem-inc)",
                                  }
                                : {
                                    backgroundColor: "var(--sem-sub)",
                                    color: "var(--sem-muted)",
                                  }
                            }
                          >
                            {rule.active ? "활성" : "중지"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteRecurringRule(rule.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sem-muted)] hover:bg-[var(--sem-exp-bg)] hover:text-[var(--sem-exp)]"
                            aria-label={`${rule.memo} 삭제`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : (
            /* CATEGORY MANAGER TAB */
            <div className="space-y-4">
              {/* Sub-bar: Expense / Income toggle + Add button */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[var(--sem-border)] bg-[var(--sem-sub)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setCatTypeTab("expense");
                      setEditingCatId(null);
                      setConfirmDeleteCatId(null);
                    }}
                    className="rounded-md px-3 py-1 font-semibold transition-all"
                    style={
                      catTypeTab === "expense"
                        ? {
                            backgroundColor: "var(--sem-card)",
                            color: "var(--sem-exp)",
                          }
                        : { color: "var(--sem-muted)" }
                    }
                  >
                    지출
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCatTypeTab("income");
                      setEditingCatId(null);
                      setConfirmDeleteCatId(null);
                    }}
                    className="rounded-md px-3 py-1 font-semibold transition-all"
                    style={
                      catTypeTab === "income"
                        ? {
                            backgroundColor: "var(--sem-card)",
                            color: "var(--sem-inc)",
                          }
                        : { color: "var(--sem-muted)" }
                    }
                  >
                    수입
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm((prev) => !prev);
                    setEditingCatId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--sem-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  새 카테고리
                </button>
              </div>

              {/* Add New Category Form */}
              {showAddForm && (
                <form
                  onSubmit={handleCreateCategory}
                  className="space-y-3 rounded-xl border border-[var(--sem-border-strong)] bg-[var(--sem-bg)] p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--sem-text)]">
                      새 {catTypeTab === "expense" ? "지출" : "수입"} 카테고리 추가
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="text-[var(--sem-muted)] hover:text-[var(--sem-text)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    required
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="카테고리 이름 (예: 반려동물, 자기계발)"
                    className="h-9 w-full rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-xs font-medium text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                    autoFocus
                  />

                  <input
                    type="text"
                    value={newKeywords}
                    onChange={(e) => setNewKeywords(e.target.value)}
                    placeholder="자동 매칭 키워드 (쉼표 구분, 예: 사료, 간식, 병원)"
                    className="h-9 w-full rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-xs text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORY_COLOR_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setNewColor(hex)}
                          style={{ backgroundColor: hex }}
                          className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${
                            newColor === hex
                              ? "scale-110 ring-2 ring-[var(--sem-text)] ring-offset-2 ring-offset-[var(--sem-bg)]"
                              : "opacity-80 hover:opacity-100"
                          }`}
                          aria-label={`색상 ${hex}`}
                        >
                          {newColor === hex && (
                            <Check className="h-3 w-3 text-white" strokeWidth={3} />
                          )}
                        </button>
                      ))}
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--sem-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                    >
                      추가
                    </button>
                  </div>
                </form>
              )}

              {/* Category List */}
              <ul className="space-y-2">
                {visibleCategories.map((cat) => {
                  const isEditing = editingCatId === cat.id;
                  const isConfirmDelete = confirmDeleteCatId === cat.id;
                  const count = txCountByCategory.get(cat.id) ?? 0;

                  if (isEditing) {
                    return (
                      <li
                        key={cat.id}
                        className="rounded-xl border border-[var(--sem-accent)] bg-[var(--sem-bg)] p-3"
                      >
                        <form
                          onSubmit={handleSaveCategoryEdit}
                          className="space-y-2.5"
                        >
                          <input
                            type="text"
                            required
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-xs font-semibold text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                            autoFocus
                          />
                          <input
                            type="text"
                            value={editKeywords}
                            onChange={(e) => setEditKeywords(e.target.value)}
                            placeholder="자동 분류 키워드 (쉼표로 구분)"
                            className="h-9 w-full rounded-lg border border-[var(--sem-border)] bg-[var(--sem-card)] px-3 text-xs text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5">
                              {CATEGORY_COLOR_PALETTE.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => setEditColor(hex)}
                                  style={{ backgroundColor: hex }}
                                  className={`flex h-5 w-5 items-center justify-center rounded-full ${
                                    editColor === hex
                                      ? "scale-110 ring-2 ring-[var(--sem-text)] ring-offset-1 ring-offset-[var(--sem-bg)]"
                                      : "opacity-75 hover:opacity-100"
                                  }`}
                                >
                                  {editColor === hex && (
                                    <Check
                                      className="h-2.5 w-2.5 text-white"
                                      strokeWidth={3}
                                    />
                                  )}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)]"
                              >
                                취소
                              </button>
                              <button
                                type="submit"
                                className="rounded-lg bg-[var(--sem-accent)] px-3 py-1 text-xs font-semibold text-[var(--sem-accent-fg)] hover:opacity-90"
                              >
                                저장
                              </button>
                            </div>
                          </div>
                        </form>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={cat.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="truncate text-xs font-bold text-[var(--sem-text)]">
                            {cat.label}
                          </span>
                          {cat.isSystemFallback && (
                            <span className="rounded bg-[var(--sem-sub)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--sem-muted)]">
                              기본
                            </span>
                          )}
                          {count > 0 && (
                            <span className="font-mono-num text-[11px] text-[var(--sem-muted)]">
                              {count}건
                            </span>
                          )}
                        </div>
                        {cat.keywords.length > 0 && (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--sem-muted)]">
                            {cat.keywords.slice(0, 6).join(", ")}
                            {cat.keywords.length > 6
                              ? ` +${cat.keywords.length - 6}`
                              : ""}
                          </p>
                        )}
                      </div>

                      {isConfirmDelete ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteCategory(cat.id);
                              setConfirmDeleteCatId(null);
                            }}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                            title={
                              count > 0
                                ? `기존 ${count}건은 기타 카테고리로 이동됩니다`
                                : "카테고리 삭제"
                            }
                          >
                            {count > 0 ? `삭제(${count}건 이동)` : "삭제"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCatId(null)}
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)]"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditCategory(cat)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
                            aria-label={`${cat.label} 수정`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {!cat.isSystemFallback && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCatId(cat.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sem-muted)] hover:bg-[var(--sem-exp-bg)] hover:text-[var(--sem-exp)]"
                              aria-label={`${cat.label} 삭제`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div className="flex items-center justify-between border-t border-[var(--sem-border)] pt-3 text-[11px] text-[var(--sem-muted)]">
                <span>키워드를 추가하면 빠른 입력 시 자동 분류됩니다.</span>
                <button
                  type="button"
                  onClick={() => void onResetCategories()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  기본값 복원
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
