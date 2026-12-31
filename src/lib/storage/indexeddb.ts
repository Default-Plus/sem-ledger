import Dexie, { type Table } from "dexie";
import type {
  BudgetSettings,
  CategoryMeta,
  RecurringRule,
  StorageAdapter,
  Transaction,
} from "@/types/ledger";
import { DEFAULT_BUDGET_SETTINGS } from "./adapter";
import {
  DEFAULT_CATEGORIES,
  ensureFallbackCategories,
} from "../categories";
import { shiftMonthKey, toDateString, toMonthKey } from "../format";

interface MetaRecord {
  key: string;
  value: unknown;
}

class SemLedgerDB extends Dexie {
  transactions!: Table<Transaction, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super("sem-ledger-db");
    this.version(1).stores({
      transactions: "&id, date, type, category, createdAt",
      meta: "&key",
    });
  }
}

let dbInstance: SemLedgerDB | null = null;

function getDB(): SemLedgerDB {
  if (!dbInstance) {
    dbInstance = new SemLedgerDB();
  }
  return dbInstance;
}

export function buildSampleTransactions(now: Date = new Date()): Transaction[] {
  const currentMonth = toMonthKey(now);
  const prevMonth = shiftMonthKey(currentMonth, -1);
  const todayDay = now.getDate();

  const clampDay = (day: number) =>
    day <= todayDay
      ? `${currentMonth}-${String(day).padStart(2, "0")}`
      : `${prevMonth}-${String(day).padStart(2, "0")}`;

  const baseTs = now.getTime();

  const samples: Omit<Transaction, "id" | "createdAt" | "updatedAt">[] = [
    // Current month income
    {
      type: "income",
      amount: 320_000,
      category: "parttime",
      memo: "급여 정산",
      date: clampDay(5),
    },
    {
      type: "income",
      amount: 250_000,
      category: "freelance",
      memo: "프리랜서 프로젝트 정산",
      date: clampDay(14),
    },
    {
      type: "income",
      amount: 160_000,
      category: "parttime",
      memo: "추가 근무 수당",
      date: clampDay(21),
    },
    // Current month expenses
    {
      type: "expense",
      amount: 62_000,
      category: "transport",
      memo: "대중교통 정기권 충전",
      date: clampDay(1),
    },
    {
      type: "expense",
      amount: 14_900,
      category: "subscription",
      memo: "영상 스트리밍 구독",
      date: clampDay(3),
    },
    {
      type: "expense",
      amount: 28_000,
      category: "subscription",
      memo: "개발·생산성 툴 구독",
      date: clampDay(4),
    },
    {
      type: "expense",
      amount: 9_500,
      category: "food",
      memo: "점심 식사",
      date: clampDay(6),
    },
    {
      type: "expense",
      amount: 4_500,
      category: "cafe",
      memo: "아이스 아메리카노",
      date: clampDay(7),
    },
    {
      type: "expense",
      amount: 34_000,
      category: "social",
      memo: "지인 저녁 모임",
      date: clampDay(9),
    },
    {
      type: "expense",
      amount: 15_000,
      category: "leisure",
      memo: "영화 관람",
      date: clampDay(11),
    },
    {
      type: "expense",
      amount: 58_000,
      category: "shopping",
      memo: "의류 쇼핑",
      date: clampDay(13),
    },
    {
      type: "expense",
      amount: 6_800,
      category: "living",
      memo: "편의점 생수 및 간식",
      date: clampDay(15),
    },
    {
      type: "expense",
      amount: 11_000,
      category: "food",
      memo: "저녁 국밥",
      date: clampDay(17),
    },
    {
      type: "expense",
      amount: 5_500,
      category: "cafe",
      memo: "카페 라떼",
      date: clampDay(19),
    },
    {
      type: "expense",
      amount: 18_500,
      category: "living",
      memo: "생활용품 구매",
      date: clampDay(22),
    },
    {
      type: "expense",
      amount: 12_500,
      category: "food",
      memo: "점심 돈까스",
      date: toDateString(now),
    },
    {
      type: "expense",
      amount: 4_500,
      category: "cafe",
      memo: "오후 커피",
      date: toDateString(now),
    },
    // Previous month expenses (for MoM comparison)
    {
      type: "income",
      amount: 480_000,
      category: "parttime",
      memo: "전월 급여",
      date: `${prevMonth}-10`,
    },
    {
      type: "expense",
      amount: 62_000,
      category: "transport",
      memo: "대중교통 정기권 충전",
      date: `${prevMonth}-02`,
    },
    {
      type: "expense",
      amount: 145_000,
      category: "food",
      memo: "전월 식비 합산",
      date: `${prevMonth}-15`,
    },
    {
      type: "expense",
      amount: 84_000,
      category: "social",
      memo: "모임 지출",
      date: `${prevMonth}-19`,
    },
    {
      type: "expense",
      amount: 42_900,
      category: "subscription",
      memo: "월간 정기 구독",
      date: `${prevMonth}-24`,
    },
  ];

  return samples.map((item, idx) => ({
    ...item,
    id: `sample-${idx + 1}`,
    createdAt: baseTs - (samples.length - idx) * 60_000,
    updatedAt: baseTs - (samples.length - idx) * 60_000,
  }));
}

export class IndexedDBAdapter implements StorageAdapter {
  readonly id = "indexeddb" as const;
  readonly label = "Local IndexedDB";
  readonly description = "브라우저 로컬 저장소 · 오프라인 0ms 응답";

  async listTransactions(): Promise<Transaction[]> {
    const db = getDB();
    const rows = await db.transactions.toArray();
    return rows.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
    );
  }

  async upsertTransaction(tx: Transaction): Promise<void> {
    const db = getDB();
    await db.transactions.put(tx);
  }

  async deleteTransaction(id: string): Promise<void> {
    const db = getDB();
    await db.transactions.delete(id);
  }

  async bulkImport(
    transactions: Transaction[],
    mode: "merge" | "replace"
  ): Promise<void> {
    const db = getDB();
    await db.transaction("rw", db.transactions, async () => {
      if (mode === "replace") {
        await db.transactions.clear();
      }
      if (transactions.length > 0) {
        await db.transactions.bulkPut(transactions);
      }
    });
  }

  async clearAll(): Promise<void> {
    const db = getDB();
    await db.transactions.clear();
  }

  async getSettings(): Promise<BudgetSettings> {
    const saved = await this.getMeta<BudgetSettings>("budgetSettings");
    return saved ?? DEFAULT_BUDGET_SETTINGS;
  }

  async saveSettings(settings: BudgetSettings): Promise<void> {
    await this.setMeta("budgetSettings", settings);
  }

  async getCategories(): Promise<CategoryMeta[]> {
    const saved = await this.getMeta<CategoryMeta[]>("categories");
    if (!saved || !Array.isArray(saved) || saved.length === 0) {
      return DEFAULT_CATEGORIES.map((c) => ({ ...c, keywords: [...c.keywords] }));
    }
    return ensureFallbackCategories(saved);
  }

  async saveCategories(categories: CategoryMeta[]): Promise<void> {
    await this.setMeta("categories", ensureFallbackCategories(categories));
  }

  async getRecurringRules(): Promise<RecurringRule[]> {
    const saved = await this.getMeta<RecurringRule[]>("recurringRules");
    return Array.isArray(saved) ? saved : [];
  }

  async saveRecurringRules(rules: RecurringRule[]): Promise<void> {
    await this.setMeta("recurringRules", rules);
  }

  async getMeta<T>(key: string): Promise<T | null> {
    const db = getDB();
    const record = await db.meta.get(key);
    return record ? (record.value as T) : null;
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    const db = getDB();
    await db.meta.put({ key, value });
  }
}
