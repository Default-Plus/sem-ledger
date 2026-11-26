export type TransactionType = "expense" | "income";

export type ExpenseCategoryId =
  | "food"
  | "cafe"
  | "transport"
  | "shopping"
  | "leisure"
  | "subscription"
  | "social"
  | "living"
  | "etc_expense";

export type IncomeCategoryId =
  | "parttime"
  | "freelance"
  | "allowance"
  | "etc_income";

export type CategoryId = ExpenseCategoryId | IncomeCategoryId;

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  type: TransactionType;
  color: string;
  bgClass: string;
  textClass: string;
  keywords: string[];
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

export interface LedgerBackup {
  version: 1;
  exportedAt: string;
  provider: StorageProviderId;
  settings: BudgetSettings;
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
  getMeta<T>(key: string): Promise<T | null>;
  setMeta<T>(key: string, value: T): Promise<void>;
}
