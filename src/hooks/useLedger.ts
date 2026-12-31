"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  BudgetSettings,
  CategoryId,
  CategoryMeta,
  DeletedRecord,
  LedgerBackup,
  RecurringRule,
  SyncSnapshot,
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
import {
  buildRecurringTxId,
  collectDueRecurringTransactions,
  computeUpcomingFixedExpense,
  createRecurringRule,
  resolveScheduledDate,
} from "@/lib/recurring";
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
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [settings, setSettings] = useState<BudgetSettings>(
    DEFAULT_BUDGET_SETTINGS
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    toMonthKey(new Date())
  );
  const [loading, setLoading] = useState(true);
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [localMutationTick, setLocalMutationTick] = useState(0);

  const bumpLocalMutation = useCallback(() => {
    setLocalMutationTick((n) => n + 1);
  }, []);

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
    const [
      txs,
      loadedSettings,
      loadedCategories,
      loadedRules,
      deletedIds,
      seededFlag,
    ] = await Promise.all([
      adapter.listTransactions(),
      adapter.getSettings(),
      adapter.getCategories(),
      adapter.getRecurringRules(),
      adapter.getMeta<DeletedRecord[]>("deletedIds"),
      adapter.getMeta<boolean>("initialized"),
    ]);

    let activeTxs = txs;
    let activeRules = loadedRules;

    if (!seededFlag && activeTxs.length === 0) {
      const samples = buildSampleTransactions();
      await adapter.bulkImport(samples, "replace");
      await adapter.setMeta("initialized", true);
      await adapter.setMeta("hasSampleData", true);
      activeTxs = samples;
      setIsSampleMode(true);
    } else {
      const hasSample =
        (await adapter.getMeta<boolean>("hasSampleData")) ?? false;
      setIsSampleMode(
        hasSample && activeTxs.some((t) => t.id.startsWith("sample-"))
      );
    }

    // Auto-materialize due recurring rules for the current month
    if (activeRules.length > 0) {
      const { newTransactions, updatedRules } = collectDueRecurringTransactions(
        activeRules,
        activeTxs,
        deletedIds ?? []
      );
      if (newTransactions.length > 0) {
        await adapter.bulkImport(newTransactions, "merge");
        await adapter.saveRecurringRules(updatedRules);
        await adapter.setMeta("recurringUpdatedAt", Date.now());
        activeTxs = [...newTransactions, ...activeTxs].sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
        );
        activeRules = updatedRules;
        bumpLocalMutation();
        showToast(
          `고정비·구독 ${newTransactions.length}건이 자동 반영되었습니다.`
        );
      } else if (updatedRules !== activeRules) {
        await adapter.saveRecurringRules(updatedRules);
        activeRules = updatedRules;
      }
    }

    setTransactions(activeTxs);
    setSettings(loadedSettings);
    setCategories(loadedCategories);
    setRecurringRules(activeRules);
    setLoading(false);
  }, [adapter, bumpLocalMutation, showToast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const recordDeletion = useCallback(
    async (ids: string[], deletedAt: number) => {
      const existing =
        (await adapter.getMeta<DeletedRecord[]>("deletedIds")) ?? [];
      const map = new Map<string, number>();
      for (const rec of existing) {
        map.set(rec.id, rec.deletedAt);
      }
      for (const id of ids) {
        map.set(id, deletedAt);
      }
      const next: DeletedRecord[] = Array.from(map.entries()).map(
        ([id, ts]) => ({ id, deletedAt: ts })
      );
      await adapter.setMeta("deletedIds", next);
    },
    [adapter]
  );

  const removeDeletionTombstone = useCallback(
    async (id: string) => {
      const existing =
        (await adapter.getMeta<DeletedRecord[]>("deletedIds")) ?? [];
      const next = existing.filter((rec) => rec.id !== id);
      if (next.length !== existing.length) {
        await adapter.setMeta("deletedIds", next);
      }
    },
    [adapter]
  );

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
      bumpLocalMutation();
      showToast(
        `${tx.memo} (${tx.type === "income" ? "+" : "-"}${tx.amount.toLocaleString("ko-KR")}원) 저장됨`
      );
      return tx;
    },
    [adapter, selectedMonth, bumpLocalMutation, showToast]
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
      bumpLocalMutation();
      showToast("내역이 수정되었습니다.");
    },
    [adapter, bumpLocalMutation, showToast]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const target = transactions.find((t) => t.id === id);
      const now = Date.now();
      await adapter.deleteTransaction(id);
      await recordDeletion([id], now);
      setTransactions((prev) => prev.filter((item) => item.id !== id));
      bumpLocalMutation();
      if (target) {
        showToast(`"${target.memo}" 삭제됨`, target);
      }
    },
    [adapter, transactions, recordDeletion, bumpLocalMutation, showToast]
  );

  const undoDelete = useCallback(async () => {
    if (!toast?.undoTx) return;
    const restored: Transaction = {
      ...toast.undoTx,
      updatedAt: Date.now(),
    };
    await adapter.upsertTransaction(restored);
    await removeDeletionTombstone(restored.id);
    setTransactions((prev) =>
      [restored, ...prev].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
      )
    );
    bumpLocalMutation();
    setToast(null);
  }, [adapter, toast, removeDeletionTombstone, bumpLocalMutation]);

  const updateBudget = useCallback(
    async (monthlyBudget: number) => {
      const next: BudgetSettings = { ...settings, monthlyBudget };
      await adapter.saveSettings(next);
      await adapter.setMeta("settingsUpdatedAt", Date.now());
      setSettings(next);
      bumpLocalMutation();
      showToast(
        `월 예산이 ${monthlyBudget.toLocaleString("ko-KR")}원으로 설정되었습니다.`
      );
    },
    [adapter, settings, bumpLocalMutation, showToast]
  );

  const addCategory = useCallback(
    async (input: {
      label: string;
      shortLabel?: string;
      type: TransactionType;
      color: string;
      keywords: string[];
    }) => {
      const created = createCustomCategory(input);
      const fallbackId = getDefaultCategory(input.type);
      const next = [...categories];
      const fallbackIdx = next.findIndex((c) => c.id === fallbackId);
      if (fallbackIdx >= 0) {
        next.splice(fallbackIdx, 0, created);
      } else {
        next.push(created);
      }
      await adapter.saveCategories(next);
      await adapter.setMeta("categoriesUpdatedAt", Date.now());
      setCategories(next);
      bumpLocalMutation();
      showToast(`"${created.label}" 카테고리가 추가되었습니다.`);
      return created;
    },
    [adapter, categories, bumpLocalMutation, showToast]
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
      await adapter.setMeta("categoriesUpdatedAt", Date.now());
      setCategories(next);
      bumpLocalMutation();
      showToast(`"${label}" 카테고리가 수정되었습니다.`);
    },
    [adapter, categories, bumpLocalMutation, showToast]
  );

  const deleteCategory = useCallback(
    async (id: CategoryId) => {
      const target = categories.find((c) => c.id === id);
      if (!target || target.isSystemFallback) return;

      const fallbackId = getDefaultCategory(target.type);
      const affected = transactions.filter((tx) => tx.category === id);
      const now = Date.now();

      if (affected.length > 0) {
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
      await adapter.setMeta("categoriesUpdatedAt", now);
      setCategories(next);
      bumpLocalMutation();
      showToast(
        affected.length > 0
          ? `"${target.label}" 삭제됨 (${affected.length}건은 기타로 이동)`
          : `"${target.label}" 카테고리가 삭제되었습니다.`
      );
    },
    [adapter, categories, transactions, bumpLocalMutation, showToast]
  );

  const resetCategories = useCallback(async () => {
    const defaults = DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      keywords: [...c.keywords],
    }));
    await adapter.saveCategories(defaults);
    await adapter.setMeta("categoriesUpdatedAt", Date.now());
    setCategories(defaults);
    bumpLocalMutation();
    showToast("기본 카테고리로 복원되었습니다.");
  }, [adapter, bumpLocalMutation, showToast]);

  // Recurring Rules CRUD
  const addRecurringRule = useCallback(
    async (input: {
      type: TransactionType;
      amount: number;
      category: CategoryId;
      memo: string;
      dayOfMonth: number;
      applyImmediately?: boolean;
    }) => {
      const created = createRecurringRule(input);
      let nextRules = [...recurringRules, created].sort(
        (a, b) => a.dayOfMonth - b.dayOfMonth
      );
      const now = Date.now();

      if (input.applyImmediately) {
        const monthKey = toMonthKey(new Date());
        const txId = buildRecurringTxId(created.id, monthKey);
        const tx: Transaction = {
          id: txId,
          type: created.type,
          amount: created.amount,
          category: created.category,
          memo: created.memo,
          date: resolveScheduledDate(monthKey, created.dayOfMonth),
          createdAt: now,
          updatedAt: now,
        };
        await adapter.upsertTransaction(tx);
        setTransactions((prev) =>
          [tx, ...prev.filter((t) => t.id !== txId)].sort(
            (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
          )
        );
        nextRules = nextRules.map((r) =>
          r.id === created.id
            ? { ...r, lastAppliedMonth: monthKey, updatedAt: now }
            : r
        );
      }

      await adapter.saveRecurringRules(nextRules);
      await adapter.setMeta("recurringUpdatedAt", now);
      setRecurringRules(nextRules);
      bumpLocalMutation();
      showToast(
        input.applyImmediately
          ? `"${created.memo}" 고정 항목 등록 및 이번 달 반영 완료`
          : `"${created.memo}" 고정 항목이 등록되었습니다 (매월 ${created.dayOfMonth}일).`
      );
    },
    [adapter, recurringRules, bumpLocalMutation, showToast]
  );

  const toggleRecurringRule = useCallback(
    async (id: string) => {
      const now = Date.now();
      const nextRules = recurringRules.map((r) =>
        r.id === id ? { ...r, active: !r.active, updatedAt: now } : r
      );
      await adapter.saveRecurringRules(nextRules);
      await adapter.setMeta("recurringUpdatedAt", now);
      setRecurringRules(nextRules);
      bumpLocalMutation();
    },
    [adapter, recurringRules, bumpLocalMutation]
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      const target = recurringRules.find((r) => r.id === id);
      const nextRules = recurringRules.filter((r) => r.id !== id);
      await adapter.saveRecurringRules(nextRules);
      await adapter.setMeta("recurringUpdatedAt", Date.now());
      setRecurringRules(nextRules);
      bumpLocalMutation();
      if (target) {
        showToast(`"${target.memo}" 고정 항목이 삭제되었습니다.`);
      }
    },
    [adapter, recurringRules, bumpLocalMutation, showToast]
  );

  const applyRecurringRuleNow = useCallback(
    async (id: string) => {
      const rule = recurringRules.find((r) => r.id === id);
      if (!rule) return;
      const monthKey = selectedMonth;
      const txId = buildRecurringTxId(rule.id, monthKey);
      const now = Date.now();

      const tx: Transaction = {
        id: txId,
        type: rule.type,
        amount: rule.amount,
        category: rule.category,
        memo: rule.memo,
        date: resolveScheduledDate(monthKey, rule.dayOfMonth),
        createdAt: now,
        updatedAt: now,
      };
      await adapter.upsertTransaction(tx);
      await removeDeletionTombstone(txId);
      setTransactions((prev) =>
        [tx, ...prev.filter((t) => t.id !== txId)].sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
        )
      );

      const nextRules = recurringRules.map((r) => {
        if (r.id !== id) return r;
        const nextApplied =
          !r.lastAppliedMonth || monthKey >= r.lastAppliedMonth
            ? monthKey
            : r.lastAppliedMonth;
        return { ...r, lastAppliedMonth: nextApplied, updatedAt: now };
      });
      await adapter.saveRecurringRules(nextRules);
      await adapter.setMeta("recurringUpdatedAt", now);
      setRecurringRules(nextRules);
      bumpLocalMutation();
      showToast(`"${rule.memo}" 내역이 ${monthKey}에 반영되었습니다.`);
    },
    [
      adapter,
      recurringRules,
      selectedMonth,
      removeDeletionTombstone,
      bumpLocalMutation,
      showToast,
    ]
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
      const now = Date.now();
      if (mode === "replace") {
        const existing = await adapter.listTransactions();
        const incomingIds = new Set(validated.transactions.map((t) => t.id));
        const removedIds = existing
          .filter((t) => !incomingIds.has(t.id))
          .map((t) => t.id);
        if (removedIds.length > 0) {
          await recordDeletion(removedIds, now);
        }
      }
      await adapter.bulkImport(validated.transactions, mode);
      await adapter.saveSettings(validated.settings);
      await adapter.setMeta("settingsUpdatedAt", now);
      if (validated.categories && validated.categories.length > 0) {
        await adapter.saveCategories(validated.categories);
        await adapter.setMeta("categoriesUpdatedAt", now);
      }
      if (validated.recurringRules) {
        await adapter.saveRecurringRules(validated.recurringRules);
        await adapter.setMeta("recurringUpdatedAt", now);
      }
      await adapter.setMeta("hasSampleData", false);
      await reload();
      bumpLocalMutation();
      showToast(
        `${validated.transactions.length}건의 내역을 ${mode === "replace" ? "복원" : "병합"}했습니다.`
      );
      return validated.transactions.length;
    },
    [adapter, recordDeletion, reload, bumpLocalMutation, showToast]
  );

  const clearAllData = useCallback(async () => {
    const existing = await adapter.listTransactions();
    const nonSampleIds = existing
      .filter((t) => !t.id.startsWith("sample-"))
      .map((t) => t.id);
    if (nonSampleIds.length > 0) {
      await recordDeletion(nonSampleIds, Date.now());
    }
    await adapter.clearAll();
    await adapter.setMeta("initialized", true);
    await adapter.setMeta("hasSampleData", false);
    setTransactions([]);
    setIsSampleMode(false);
    bumpLocalMutation();
    showToast("모든 내역이 초기화되었습니다.");
  }, [adapter, recordDeletion, bumpLocalMutation, showToast]);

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

  // Sync integration helpers (do NOT bump localMutationTick on remote apply)
  const buildLocalSnapshot = useCallback(async (): Promise<{
    snapshot: SyncSnapshot;
    hasSampleFlag: boolean;
  }> => {
    const [
      txs,
      loadedSettings,
      loadedCategories,
      loadedRules,
      deletedIds,
      settingsUpdatedAt,
      categoriesUpdatedAt,
      recurringUpdatedAt,
      hasSampleFlag,
    ] = await Promise.all([
      adapter.listTransactions(),
      adapter.getSettings(),
      adapter.getCategories(),
      adapter.getRecurringRules(),
      adapter.getMeta<DeletedRecord[]>("deletedIds"),
      adapter.getMeta<number>("settingsUpdatedAt"),
      adapter.getMeta<number>("categoriesUpdatedAt"),
      adapter.getMeta<number>("recurringUpdatedAt"),
      adapter.getMeta<boolean>("hasSampleData"),
    ]);

    return {
      snapshot: {
        version: 2,
        updatedAt: Date.now(),
        settings: loadedSettings,
        settingsUpdatedAt: settingsUpdatedAt ?? 0,
        categories: loadedCategories,
        categoriesUpdatedAt: categoriesUpdatedAt ?? 0,
        recurringRules: loadedRules,
        recurringUpdatedAt: recurringUpdatedAt ?? 0,
        transactions: txs,
        deletedIds: deletedIds ?? [],
      },
      hasSampleFlag: hasSampleFlag ?? false,
    };
  }, [adapter]);

  const applySyncedSnapshot = useCallback(
    async (snapshot: SyncSnapshot) => {
      await adapter.bulkImport(snapshot.transactions, "replace");
      await adapter.saveSettings(snapshot.settings);
      await adapter.saveCategories(snapshot.categories);
      if (snapshot.recurringRules) {
        await adapter.saveRecurringRules(snapshot.recurringRules);
      }
      await Promise.all([
        adapter.setMeta("deletedIds", snapshot.deletedIds),
        adapter.setMeta("settingsUpdatedAt", snapshot.settingsUpdatedAt),
        adapter.setMeta("categoriesUpdatedAt", snapshot.categoriesUpdatedAt),
        adapter.setMeta("recurringUpdatedAt", snapshot.recurringUpdatedAt ?? 0),
        adapter.setMeta("initialized", true),
        adapter.setMeta(
          "hasSampleData",
          snapshot.transactions.length > 0 &&
            snapshot.transactions.every((t) => t.id.startsWith("sample-"))
        ),
      ]);
      await reload();
    },
    [adapter, reload]
  );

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

  const upcomingFixedExpense = useMemo(
    () =>
      computeUpcomingFixedExpense(
        recurringRules,
        transactions,
        selectedMonth
      ),
    [recurringRules, transactions, selectedMonth]
  );

  return {
    adapter,
    transactions,
    monthTransactions,
    categories,
    recurringRules,
    upcomingFixedExpense,
    settings,
    selectedMonth,
    setSelectedMonth,
    summary,
    loading,
    isSampleMode,
    toast,
    showToast,
    dismissToast: () => setToast(null),
    localMutationTick,
    buildLocalSnapshot,
    applySyncedSnapshot,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    undoDelete,
    updateBudget,
    addCategory,
    updateCategory,
    deleteCategory,
    resetCategories,
    addRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    applyRecurringRuleNow,
    exportBackup,
    importBackup,
    clearAllData,
    loadSampleData,
  };
}
