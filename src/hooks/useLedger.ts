"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  BudgetSettings,
  CategoryId,
  CategoryMeta,
  LedgerBackup,
  Transaction,
  TransactionType,
} from "@/types/ledger";
import {
  createBackupPayload,
  getStorageAdapter,
  validateBackupPayload,
} from "@/lib/storage";
import { DEFAULT_BUDGET_SETTINGS } from "@/lib/storage/adapter";
import { buildSampleTransactions } from "@/lib/storage/indexeddb";
import {
  createCustomCategory,
  DEFAULT_CATEGORIES,
  deriveShortLabel,
  getDefaultCategory,
} from "@/lib/categories";
import { computeMonthlySummary } from "@/lib/analytics";
import { toMonthKey } from "@/lib/format";

export interface ToastState {
  id: number;
  message: string;
  undoTx?: Transaction;
}

export function useLedger() {
  const adapter = useMemo(() => getStorageAdapter(), []);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<CategoryMeta[]>(
    () => DEFAULT_CATEGORIES
  );
  const [settings, setSettings] = useState<BudgetSettings>(
    DEFAULT_BUDGET_SETTINGS
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    toMonthKey(new Date())
  );
  const [loading, setLoading] = useState(true);
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, undoTx?: Transaction) => {
    const id = Date.now();
    setToast({ id, message, undoTx });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const reload = useCallback(async () => {
    const [txs, loadedSettings, loadedCategories, seededFlag] =
      await Promise.all([
        adapter.listTransactions(),
        adapter.getSettings(),
        adapter.getCategories(),
        adapter.getMeta<boolean>("initialized"),
      ]);

    if (!seededFlag && txs.length === 0) {
      const samples = buildSampleTransactions();
      await adapter.bulkImport(samples, "replace");
      await adapter.setMeta("initialized", true);
      await adapter.setMeta("hasSampleData", true);
      setTransactions(samples);
      setIsSampleMode(true);
    } else {
      const hasSample =
        (await adapter.getMeta<boolean>("hasSampleData")) ?? false;
      setTransactions(txs);
      setIsSampleMode(hasSample && txs.some((t) => t.id.startsWith("sample-")));
    }

    setSettings(loadedSettings);
    setCategories(loadedCategories);
    setLoading(false);
  }, [adapter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addTransaction = useCallback(
    async (
      input: Omit<Transaction, "id" | "createdAt" | "updatedAt">
    ): Promise<Transaction> => {
      const now = Date.now();
      const tx: Transaction = {
        ...input,
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `tx-${now}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: now,
        updatedAt: now,
      };
      await adapter.upsertTransaction(tx);
      setTransactions((prev) =>
        [tx, ...prev].sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
        )
      );
      const txMonth = tx.date.slice(0, 7);
      if (txMonth !== selectedMonth) {
        setSelectedMonth(txMonth);
      }
      showToast(
        `${tx.memo} (${tx.type === "income" ? "+" : "-"}${tx.amount.toLocaleString("ko-KR")}원) 저장됨`
      );
      return tx;
    },
    [adapter, selectedMonth, showToast]
  );

  const updateTransaction = useCallback(
    async (tx: Transaction) => {
      const updated: Transaction = { ...tx, updatedAt: Date.now() };
      await adapter.upsertTransaction(updated);
      setTransactions((prev) =>
        prev
          .map((item) => (item.id === updated.id ? updated : item))
          .sort(
            (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
          )
      );
      showToast("내역이 수정되었습니다.");
    },
    [adapter, showToast]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const target = transactions.find((t) => t.id === id);
      await adapter.deleteTransaction(id);
      setTransactions((prev) => prev.filter((item) => item.id !== id));
      if (target) {
        showToast(`"${target.memo}" 삭제됨`, target);
      }
    },
    [adapter, transactions, showToast]
  );

  const undoDelete = useCallback(async () => {
    if (!toast?.undoTx) return;
    const restored = toast.undoTx;
    await adapter.upsertTransaction(restored);
    setTransactions((prev) =>
      [restored, ...prev].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      )
    );
    setToast(null);
  }, [adapter, toast]);

  const updateBudget = useCallback(
    async (monthlyBudget: number) => {
      const next: BudgetSettings = { ...settings, monthlyBudget };
      await adapter.saveSettings(next);
      setSettings(next);
      showToast(
        `월 예산이 ${monthlyBudget.toLocaleString("ko-KR")}원으로 설정되었습니다.`
      );
    },
    [adapter, settings, showToast]
  );

  // Category CRUD
  const addCategory = useCallback(
    async (input: {
      label: string;
      shortLabel?: string;
      type: TransactionType;
      color: string;
      keywords: string[];
    }) => {
      const created = createCustomCategory(input);
      // Insert right before the system fallback of the same type for neat ordering
      const fallbackId = getDefaultCategory(input.type);
      const next = [...categories];
      const fallbackIdx = next.findIndex((c) => c.id === fallbackId);
      if (fallbackIdx >= 0) {
        next.splice(fallbackIdx, 0, created);
      } else {
        next.push(created);
      }
      await adapter.saveCategories(next);
      setCategories(next);
      showToast(`"${created.label}" 카테고리가 추가되었습니다.`);
      return created;
    },
    [adapter, categories, showToast]
  );

  const updateCategory = useCallback(
    async (
      id: CategoryId,
      patch: {
        label: string;
        shortLabel?: string;
        color: string;
        keywords: string[];
      }
    ) => {
      const label = patch.label.trim();
      if (!label) return;
      const shortLabel = patch.shortLabel?.trim() || deriveShortLabel(label);
      const keywords = patch.keywords.map((k) => k.trim()).filter(Boolean);

      const next = categories.map((cat) =>
        cat.id === id
          ? {
              ...cat,
              label,
              shortLabel,
              color: patch.color,
              keywords,
            }
          : cat
      );
      await adapter.saveCategories(next);
      setCategories(next);
      showToast(`"${label}" 카테고리가 수정되었습니다.`);
    },
    [adapter, categories, showToast]
  );

  const deleteCategory = useCallback(
    async (id: CategoryId) => {
      const target = categories.find((c) => c.id === id);
      if (!target || target.isSystemFallback) return;

      const fallbackId = getDefaultCategory(target.type);
      const affected = transactions.filter((tx) => tx.category === id);

      if (affected.length > 0) {
        const now = Date.now();
        const reassigned = affected.map((tx) => ({
          ...tx,
          category: fallbackId,
          updatedAt: now,
        }));
        await adapter.bulkImport(reassigned, "merge");
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.category === id
              ? { ...tx, category: fallbackId, updatedAt: now }
              : tx
          )
        );
      }

      const next = categories.filter((c) => c.id !== id);
      await adapter.saveCategories(next);
      setCategories(next);
      showToast(
        affected.length > 0
          ? `"${target.label}" 삭제됨 (${affected.length}건은 기타로 이동)`
          : `"${target.label}" 카테고리가 삭제되었습니다.`
      );
    },
    [adapter, categories, transactions, showToast]
  );

  const resetCategories = useCallback(async () => {
    const defaults = DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      keywords: [...c.keywords],
    }));
    await adapter.saveCategories(defaults);
    setCategories(defaults);
    showToast("기본 카테고리로 복원되었습니다.");
  }, [adapter, showToast]);

  const exportBackup = useCallback(async (): Promise<LedgerBackup> => {
    return createBackupPayload(adapter);
  }, [adapter]);

  const importBackup = useCallback(
    async (raw: unknown, mode: "merge" | "replace"): Promise<number> => {
      const validated = validateBackupPayload(raw);
      if (!validated) {
        throw new Error("올바른 Sem JSON 백업 파일이 아닙니다.");
      }
      await adapter.bulkImport(validated.transactions, mode);
      await adapter.saveSettings(validated.settings);
      if (validated.categories && validated.categories.length > 0) {
        await adapter.saveCategories(validated.categories);
      }
      await adapter.setMeta("hasSampleData", false);
      await reload();
      showToast(
        `${validated.transactions.length}건의 내역을 ${mode === "replace" ? "복원" : "병합"}했습니다.`
      );
      return validated.transactions.length;
    },
    [adapter, reload, showToast]
  );

  const clearAllData = useCallback(async () => {
    await adapter.clearAll();
    await adapter.setMeta("initialized", true);
    await adapter.setMeta("hasSampleData", false);
    setTransactions([]);
    setIsSampleMode(false);
    showToast("모든 내역이 초기화되었습니다.");
  }, [adapter, showToast]);

  const loadSampleData = useCallback(async () => {
    const samples = buildSampleTransactions();
    await adapter.bulkImport(samples, "replace");
    await adapter.setMeta("initialized", true);
    await adapter.setMeta("hasSampleData", true);
    setTransactions(samples);
    setIsSampleMode(true);
    setSelectedMonth(toMonthKey(new Date()));
    showToast("샘플 데이터가 로드되었습니다.");
  }, [adapter, showToast]);

  const summary = useMemo(
    () =>
      computeMonthlySummary(
        transactions,
        selectedMonth,
        settings.monthlyBudget,
        categories
      ),
    [transactions, selectedMonth, settings.monthlyBudget, categories]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  return {
    adapter,
    transactions,
    monthTransactions,
    categories,
    settings,
    selectedMonth,
    setSelectedMonth,
    summary,
    loading,
    isSampleMode,
    toast,
    dismissToast: () => setToast(null),
    addTransaction,
    updateTransaction,
    deleteTransaction,
    undoDelete,
    updateBudget,
    addCategory,
    updateCategory,
    deleteCategory,
    resetCategories,
    exportBackup,
    importBackup,
    clearAllData,
    loadSampleData,
  };
}
