export type TransactionType = "expense" | "income";

export type CategoryId = string;

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  type: TransactionType;
  color: string;
  keywords: string[];
  isSystemFallback?: boolean;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: CategoryId;
  memo: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
  updatedAt: number;
  rawInput?: string;
}

export interface BudgetSettings {
  monthlyBudget: number;
  currency: "KRW";
}

export interface RecurringRule {
  id: string;
  type: TransactionType;
  amount: number;
  category: CategoryId;
  memo: string;
  dayOfMonth: number; // 1..31 (clamped to month end)
  active: boolean;
  lastAppliedMonth?: string; // YYYY-MM
  createdAt: number;
  updatedAt: number;
}

export interface LedgerBackup {
  version: 1;
  exportedAt: string;
  provider: StorageProviderId;
  settings: BudgetSettings;
  categories?: CategoryMeta[];
  recurringRules?: RecurringRule[];
  transactions: Transaction[];
}

export interface ParsedEntry {
  valid: boolean;
  type: TransactionType;
  amount: number;
  category: CategoryId;
  memo: string;
  date: string;
  dateLabel: string;
  matchedKeyword: string | null;
  hasExplicitType: boolean;
}

export type StorageProviderId = "indexeddb" | "google-drive" | "supabase";

export interface DeletedRecord {
  id: string;
  deletedAt: number;
}

export interface SyncSnapshot {
  version: 2;
  updatedAt: number;
  settings: BudgetSettings;
  settingsUpdatedAt: number;
  categories: CategoryMeta[];
  categoriesUpdatedAt: number;
  recurringRules?: RecurringRule[];
  recurringUpdatedAt?: number;
  transactions: Transaction[];
  deletedIds: DeletedRecord[];
}

export type DriveSyncStatus =
  | "disconnected"
  | "connecting"
  | "syncing"
  | "synced"
  | "token-expired"
  | "error";

export interface DriveSyncState {
  configured: boolean;
  connected: boolean;
  status: DriveSyncStatus;
  userEmail: string | null;
  lastSyncedAt: number | null;
  errorMessage: string | null;
}

export interface StorageAdapter {
  readonly id: StorageProviderId;
  readonly label: string;
  readonly description: string;
  listTransactions(): Promise<Transaction[]>;
  upsertTransaction(tx: Transaction): Promise<void>;
  deleteTransaction(id: string): Promise<void>;
  bulkImport(
    transactions: Transaction[],
    mode: "merge" | "replace"
  ): Promise<void>;
  clearAll(): Promise<void>;
  getSettings(): Promise<BudgetSettings>;
  saveSettings(settings: BudgetSettings): Promise<void>;
  getCategories(): Promise<CategoryMeta[]>;
  saveCategories(categories: CategoryMeta[]): Promise<void>;
  getRecurringRules(): Promise<RecurringRule[]>;
  saveRecurringRules(rules: RecurringRule[]): Promise<void>;
  getMeta<T>(key: string): Promise<T | null>;
  setMeta<T>(key: string, value: T): Promise<void>;
}
