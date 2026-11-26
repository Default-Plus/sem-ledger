export type {
  BudgetSettings,
  LedgerBackup,
  StorageAdapter,
  StorageProviderId,
} from "@/types/ledger";

/**
 * Storage Adapter Extension Points:
 *
 * All persistence flows through `StorageAdapter`.
 * Currently backed by `IndexedDBAdapter` (zero-config, offline-first).
 *
 * To add cloud sync later without touching UI components:
 * 1. Google Drive API: Implement `GoogleDriveAdapter implements StorageAdapter`
 *    using Drive `appDataFolder` JSON sync + local IndexedDB cache.
 * 2. Supabase: Implement `SupabaseAdapter implements StorageAdapter`
 *    mapping `transactions` & `budget_settings` tables with RLS.
 */
export const DEFAULT_BUDGET_SETTINGS = {
  monthlyBudget: 650_000,
  currency: "KRW" as const,
};
