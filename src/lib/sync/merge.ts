import type {
  CategoryMeta,
  DeletedRecord,
  RecurringRule,
  SyncSnapshot,
  Transaction,
} from "@/types/ledger";
import { ensureFallbackCategories } from "../categories";

const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export interface MergeResult {
  merged: SyncSnapshot;
  localChanged: boolean;
  remoteNeedsUpdate: boolean;
}

function sortTransactions(txs: Transaction[]): Transaction[] {
  return [...txs].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );
}

function isSampleOnlySnapshot(
  snapshot: SyncSnapshot,
  localHasSampleFlag: boolean
): boolean {
  if (!localHasSampleFlag) return false;
  if (snapshot.deletedIds.length > 0) return false;
  return (
    snapshot.transactions.length > 0 &&
    snapshot.transactions.every((tx) => tx.id.startsWith("sample-"))
  );
}

function serializeForCompare(snapshot: SyncSnapshot): string {
  return JSON.stringify({
    settings: snapshot.settings,
    categories: snapshot.categories,
    recurringRules: snapshot.recurringRules ?? [],
    transactions: sortTransactions(snapshot.transactions).map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      category: t.category,
      memo: t.memo,
      date: t.date,
      updatedAt: t.updatedAt,
    })),
    deletedIds: [...snapshot.deletedIds].sort((a, b) =>
      a.id.localeCompare(b.id)
    ),
  });
}

/**
 * Conflict-free record-level Last-Write-Wins (LWW) merge with delete tombstones.
 * Safely merges offline edits from multiple devices (e.g. mobile + desktop)
 * without overwriting unrelated transactions.
 */
export function mergeSyncSnapshots(
  local: SyncSnapshot,
  remote: SyncSnapshot | null,
  options: { localHasSampleFlag?: boolean; now?: number } = {}
): MergeResult {
  const now = options.now ?? Date.now();
  const localHasSampleFlag = options.localHasSampleFlag ?? false;

  // Case 1: Remote file does not exist yet — push local as initial cloud state
  if (!remote) {
    return {
      merged: {
        ...local,
        updatedAt: Math.max(local.updatedAt, now),
        categories: ensureFallbackCategories(local.categories),
        transactions: sortTransactions(local.transactions),
      },
      localChanged: false,
      remoteNeedsUpdate: true,
    };
  }

  // Case 2: Local is still untouched first-visit sample data, while remote has real cloud data
  if (
    isSampleOnlySnapshot(local, localHasSampleFlag) &&
    (remote.transactions.length > 0 || remote.deletedIds.length > 0)
  ) {
    const adopted: SyncSnapshot = {
      ...remote,
      categories: ensureFallbackCategories(remote.categories),
      transactions: sortTransactions(remote.transactions),
    };
    return {
      merged: adopted,
      localChanged: true,
      remoteNeedsUpdate: false,
    };
  }

  // 1. Merge tombstones (latest deletedAt wins per ID, prune > 90d old)
  const cutoff = now - TOMBSTONE_RETENTION_MS;
  const deletedMap = new Map<string, number>();
  for (const rec of [...local.deletedIds, ...remote.deletedIds]) {
    if (rec.deletedAt < cutoff) continue;
    const prev = deletedMap.get(rec.id) ?? 0;
    if (rec.deletedAt > prev) {
      deletedMap.set(rec.id, rec.deletedAt);
    }
  }

  // 2. Merge transactions by ID (latest updatedAt wins)
  const txMap = new Map<string, Transaction>();
  for (const tx of [...remote.transactions, ...local.transactions]) {
    const existing = txMap.get(tx.id);
    if (!existing || tx.updatedAt > existing.updatedAt) {
      txMap.set(tx.id, tx);
    }
  }

  // 3. Reconcile transactions against tombstones
  const finalTransactions: Transaction[] = [];
  for (const [id, tx] of txMap.entries()) {
    const deletedAt = deletedMap.get(id);
    if (deletedAt !== undefined && deletedAt >= tx.updatedAt) {
      // Deleted more recently than last edit -> keep deleted
      continue;
    }
    if (deletedAt !== undefined && tx.updatedAt > deletedAt) {
      // Restored (e.g. undo) after deletion -> clear tombstone
      deletedMap.delete(id);
    }
    finalTransactions.push(tx);
  }

  const finalDeletedIds: DeletedRecord[] = Array.from(deletedMap.entries())
    .map(([id, deletedAt]) => ({ id, deletedAt }))
    .sort((a, b) => a.id.localeCompare(b.id));

  // 4. Settings LWW
  const useRemoteSettings = remote.settingsUpdatedAt > local.settingsUpdatedAt;
  const mergedSettings = useRemoteSettings ? remote.settings : local.settings;
  const mergedSettingsUpdatedAt = Math.max(
    local.settingsUpdatedAt,
    remote.settingsUpdatedAt
  );

  // 5. Categories LWW
  let mergedCategories: CategoryMeta[];
  if (remote.categoriesUpdatedAt > local.categoriesUpdatedAt) {
    mergedCategories = ensureFallbackCategories(remote.categories);
  } else if (local.categoriesUpdatedAt > remote.categoriesUpdatedAt) {
    mergedCategories = ensureFallbackCategories(local.categories);
  } else {
    // Same timestamp (e.g. initial): union by id preserving order
    const catMap = new Map<string, CategoryMeta>();
    for (const c of [...remote.categories, ...local.categories]) {
      catMap.set(c.id, c);
    }
    mergedCategories = ensureFallbackCategories(Array.from(catMap.values()));
  }
  const mergedCategoriesUpdatedAt = Math.max(
    local.categoriesUpdatedAt,
    remote.categoriesUpdatedAt
  );

  // 6. Recurring rules LWW
  const localRecTs = local.recurringUpdatedAt ?? 0;
  const remoteRecTs = remote.recurringUpdatedAt ?? 0;
  const mergedRecurringRules: RecurringRule[] =
    remoteRecTs > localRecTs
      ? (remote.recurringRules ?? [])
      : (local.recurringRules ?? remote.recurringRules ?? []);
  const mergedRecurringUpdatedAt = Math.max(localRecTs, remoteRecTs);

  const merged: SyncSnapshot = {
    version: 2,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt, now),
    settings: mergedSettings,
    settingsUpdatedAt: mergedSettingsUpdatedAt,
    categories: mergedCategories,
    categoriesUpdatedAt: mergedCategoriesUpdatedAt,
    recurringRules: mergedRecurringRules,
    recurringUpdatedAt: mergedRecurringUpdatedAt,
    transactions: sortTransactions(finalTransactions),
    deletedIds: finalDeletedIds,
  };

  const mergedSig = serializeForCompare(merged);
  const localSig = serializeForCompare(local);
  const remoteSig = serializeForCompare(remote);

  return {
    merged,
    localChanged: mergedSig !== localSig,
    remoteNeedsUpdate: mergedSig !== remoteSig,
  };
}

export function parseRemoteSnapshot(raw: unknown): SyncSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.transactions)) return null;

  const transactions = obj.transactions.filter((item): item is Transaction => {
    if (!item || typeof item !== "object") return false;
    const t = item as Record<string, unknown>;
    return (
      typeof t.id === "string" &&
      (t.type === "expense" || t.type === "income") &&
      typeof t.amount === "number" &&
      t.amount > 0 &&
      typeof t.category === "string" &&
      typeof t.memo === "string" &&
      typeof t.date === "string"
    );
  });

  const categories = Array.isArray(obj.categories)
    ? obj.categories.filter((item): item is CategoryMeta => {
        if (!item || typeof item !== "object") return false;
        const c = item as Record<string, unknown>;
        return (
          typeof c.id === "string" &&
          typeof c.label === "string" &&
          typeof c.shortLabel === "string" &&
          (c.type === "expense" || c.type === "income") &&
          typeof c.color === "string" &&
          Array.isArray(c.keywords)
        );
      })
    : [];

  const deletedIds = Array.isArray(obj.deletedIds)
    ? obj.deletedIds.filter((item): item is DeletedRecord => {
        if (!item || typeof item !== "object") return false;
        const d = item as Record<string, unknown>;
        return typeof d.id === "string" && typeof d.deletedAt === "number";
      })
    : [];

  const recurringRules = Array.isArray(obj.recurringRules)
    ? obj.recurringRules.filter((item): item is RecurringRule => {
        if (!item || typeof item !== "object") return false;
        const r = item as Record<string, unknown>;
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
    : [];

  const rawSettings = obj.settings as Record<string, unknown> | undefined;
  const monthlyBudget =
    rawSettings &&
    typeof rawSettings.monthlyBudget === "number" &&
    rawSettings.monthlyBudget >= 0
      ? rawSettings.monthlyBudget
      : 650_000;

  return {
    version: 2,
    updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : Date.now(),
    settings: { monthlyBudget, currency: "KRW" },
    settingsUpdatedAt:
      typeof obj.settingsUpdatedAt === "number" ? obj.settingsUpdatedAt : 0,
    categories: ensureFallbackCategories(categories),
    categoriesUpdatedAt:
      typeof obj.categoriesUpdatedAt === "number" ? obj.categoriesUpdatedAt : 0,
    recurringRules,
    recurringUpdatedAt:
      typeof obj.recurringUpdatedAt === "number" ? obj.recurringUpdatedAt : 0,
    transactions: transactions.map((tx) => ({
      ...tx,
      createdAt: typeof tx.createdAt === "number" ? tx.createdAt : Date.now(),
      updatedAt: typeof tx.updatedAt === "number" ? tx.updatedAt : Date.now(),
    })),
    deletedIds,
  };
}
