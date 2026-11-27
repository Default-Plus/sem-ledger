import type { CategoryId, CategoryMeta, Transaction } from "@/types/ledger";
import { DEFAULT_CATEGORIES, resolveCategory } from "./categories";
import { getDaysInMonth, shiftMonthKey, toDateString, toMonthKey } from "./format";

export interface CategoryBreakdownItem {
  category: CategoryId;
  label: string;
  shortLabel: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface DailySpendingPoint {
  day: number;
  date: string;
  expense: number;
  income: number;
  isToday: boolean;
}

export interface MonthlySummary {
  monthKey: string;
  totalExpense: number;
  totalIncome: number;
  netFlow: number;
  prevMonthExpense: number;
  expenseDeltaPct: number | null;
  budgetRatio: number;
  remainingBudget: number;
  dailySafeSpend: number;
  remainingDays: number;
  avgDailyExpense: number;
  transactionCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dailySeries: DailySpendingPoint[];
}

export function computeMonthlySummary(
  allTransactions: Transaction[],
  monthKey: string,
  monthlyBudget: number,
  categories: CategoryMeta[] = DEFAULT_CATEGORIES,
  now: Date = new Date()
): MonthlySummary {
  const monthTxs = allTransactions.filter((tx) =>
    tx.date.startsWith(monthKey)
  );
  const prevMonthKey = shiftMonthKey(monthKey, -1);
  const prevMonthTxs = allTransactions.filter(
    (tx) => tx.date.startsWith(prevMonthKey) && tx.type === "expense"
  );

  let totalExpense = 0;
  let totalIncome = 0;
  const catTotals = new Map<CategoryId, { amount: number; count: number }>();

  const daysInMonth = getDaysInMonth(monthKey);
  const todayStr = toDateString(now);
  const currentMonthKey = toMonthKey(now);

  const dailyMap = new Map<number, { expense: number; income: number }>();
  for (let d = 1; d <= daysInMonth; d++) {
    dailyMap.set(d, { expense: 0, income: 0 });
  }

  for (const tx of monthTxs) {
    const day = Number(tx.date.slice(8, 10));
    const bucket = dailyMap.get(day);
    if (tx.type === "expense") {
      totalExpense += tx.amount;
      if (bucket) bucket.expense += tx.amount;
      const existing = catTotals.get(tx.category) ?? { amount: 0, count: 0 };
      catTotals.set(tx.category, {
        amount: existing.amount + tx.amount,
        count: existing.count + 1,
      });
    } else {
      totalIncome += tx.amount;
      if (bucket) bucket.income += tx.amount;
    }
  }

  const prevMonthExpense = prevMonthTxs.reduce((sum, tx) => sum + tx.amount, 0);
  const expenseDeltaPct =
    prevMonthExpense > 0
      ? Math.round(((totalExpense - prevMonthExpense) / prevMonthExpense) * 100)
      : null;

  const budgetRatio =
    monthlyBudget > 0 ? Math.round((totalExpense / monthlyBudget) * 100) : 0;
  const remainingBudget = monthlyBudget - totalExpense;

  const elapsedDays =
    monthKey === currentMonthKey
      ? now.getDate()
      : monthKey < currentMonthKey
        ? daysInMonth
        : 1;

  const remainingDays =
    monthKey === currentMonthKey
      ? Math.max(1, daysInMonth - now.getDate() + 1)
      : monthKey > currentMonthKey
        ? daysInMonth
        : 0;

  const dailySafeSpend =
    remainingDays > 0 ? Math.max(0, Math.floor(remainingBudget / remainingDays)) : 0;

  const avgDailyExpense =
    elapsedDays > 0 ? Math.round(totalExpense / elapsedDays) : 0;

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(
    catTotals.entries()
  )
    .map(([category, { amount, count }]) => {
      const meta = resolveCategory(categories, category, "expense");
      return {
        category: meta.id,
        label: meta.label,
        shortLabel: meta.shortLabel,
        color: meta.color,
        amount,
        percentage:
          totalExpense > 0 ? Math.round((amount / totalExpense) * 1000) / 10 : 0,
        count,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const dailySeries: DailySpendingPoint[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${monthKey}-${String(d).padStart(2, "0")}`;
    const bucket = dailyMap.get(d)!;
    dailySeries.push({
      day: d,
      date,
      expense: bucket.expense,
      income: bucket.income,
      isToday: date === todayStr,
    });
  }

  return {
    monthKey,
    totalExpense,
    totalIncome,
    netFlow: totalIncome - totalExpense,
    prevMonthExpense,
    expenseDeltaPct,
    budgetRatio,
    remainingBudget,
    dailySafeSpend,
    remainingDays,
    avgDailyExpense,
    transactionCount: monthTxs.length,
    categoryBreakdown,
    dailySeries,
  };
}
