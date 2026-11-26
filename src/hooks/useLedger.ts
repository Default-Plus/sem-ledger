"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  BudgetSettings,
  LedgerBackup,
  Transaction,
} from "@/types/ledger";
import {
  createBackupPayload,
  getStorageAdapter,
  validateBackupPayload,
} from "@/lib/storage";
import { DEFAULT_BUDGET_SETTINGS } from "@/lib/storage/adapter";
import { buildSampleTransactions } from "@/lib/storage/indexeddb";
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
    const [txs, loadedSettings, seededFlag] = await Promise.all([
      adapter.listTransactions(),
      adapter.getSettings(),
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
      const hasSample = (await adapter.getMeta<boolean>("hasSampleData")) ?? false;
      setTransactions(txs);
      setIsSampleMode(hasSample && txs.some((t) => t.id.startsWith("sample-")));
    }

    setSettings(loadedSettings);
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
      // If user logs a transaction in a different month, jump to that month
      const txMonth = tx.date.slice(0, 7);
      if (txMonth !== selectedMonth) {
        setSelectedMonth(txMonth);
      }
      showToast(`${tx.memo} (${tx.type === "income" ? "+" : "-"}${tx.amount.toLocaleString("ko-KR")}원) 저장됨`);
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
      showToast(`월 예산이 ${monthlyBudget.toLocaleString("ko-KR")}원으로 설정되었습니다.`);
    },
    [adapter, settings, showToast]
  );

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
      computeMonthlySummary(transactions, selectedMonth, settings.monthlyBudget),
    [transactions, selectedMonth, settings.monthlyBudget]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  return {
    adapter,
    transactions,
    monthTransactions,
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
    exportBackup,
    importBackup,
    clearAllData,
    loadSampleData,
  };
}
