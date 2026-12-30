import type {
  CategoryMeta,
  LedgerBackup,
  RecurringRule,
  StorageAdapter,
} from "@/types/ledger";
import { IndexedDBAdapter } from "./indexeddb";

let activeAdapter: StorageAdapter | null = null;

export function getStorageAdapter(): StorageAdapter {
  if (!activeAdapter) {
    activeAdapter = new IndexedDBAdapter();
  }
  return activeAdapter;
}

export async function createBackupPayload(
  adapter: StorageAdapter
): Promise<LedgerBackup> {
  const [transactions, settings, categories, recurringRules] =
    await Promise.all([
      adapter.listTransactions(),
      adapter.getSettings(),
      adapter.getCategories(),
      adapter.getRecurringRules(),
    ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    provider: adapter.id,
    settings,
    categories,
    recurringRules,
    transactions,
  };
}

export function validateBackupPayload(raw: unknown): LedgerBackup | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1 || !Array.isArray(obj.transactions)) return null;

  const validTxs = obj.transactions.filter(
    (tx): tx is LedgerBackup["transactions"][number] => {
      if (!tx || typeof tx !== "object") return false;
      const t = tx as Record<string, unknown>;
      return (
        typeof t.id === "string" &&
        (t.type === "expense" || t.type === "income") &&
        typeof t.amount === "number" &&
        t.amount > 0 &&
        typeof t.category === "string" &&
        typeof t.memo === "string" &&
        typeof t.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(t.date)
      );
    }
  );

  const validCategories = Array.isArray(obj.categories)
    ? obj.categories.filter((cat): cat is CategoryMeta => {
        if (!cat || typeof cat !== "object") return false;
        const c = cat as Record<string, unknown>;
        return (
          typeof c.id === "string" &&
          typeof c.label === "string" &&
          typeof c.shortLabel === "string" &&
          (c.type === "expense" || c.type === "income") &&
          typeof c.color === "string" &&
          Array.isArray(c.keywords)
        );
      })
    : undefined;

  const validRecurring = Array.isArray(obj.recurringRules)
    ? obj.recurringRules.filter((rule): rule is RecurringRule => {
        if (!rule || typeof rule !== "object") return false;
        const r = rule as Record<string, unknown>;
        return (
          typeof r.id === "string" &&
          (r.type === "expense" || r.type === "income") &&
          typeof r.amount === "number" &&
          r.amount > 0 &&
          typeof r.category === "string" &&
          typeof r.memo === "string" &&
          typeof r.dayOfMonth === "number"
        );
      })
    : undefined;

  const rawSettings = obj.settings as Record<string, unknown> | undefined;
  const monthlyBudget =
    rawSettings &&
    typeof rawSettings.monthlyBudget === "number" &&
    rawSettings.monthlyBudget >= 0
      ? rawSettings.monthlyBudget
      : 650_000;

  return {
    version: 1,
    exportedAt:
      typeof obj.exportedAt === "string"
        ? obj.exportedAt
        : new Date().toISOString(),
    provider: "indexeddb",
    settings: {
      monthlyBudget,
      currency: "KRW",
    },
    ...(validCategories && validCategories.length > 0
      ? { categories: validCategories }
      : {}),
    ...(validRecurring ? { recurringRules: validRecurring } : {}),
    transactions: validTxs.map((tx) => ({
      ...tx,
      createdAt: typeof tx.createdAt === "number" ? tx.createdAt : Date.now(),
      updatedAt: typeof tx.updatedAt === "number" ? tx.updatedAt : Date.now(),
    })),
  };
}
