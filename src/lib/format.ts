import type { CategoryMeta, Transaction } from "@/types/ledger";
import { DEFAULT_CATEGORIES, resolveCategory } from "./categories";

export function formatKRW(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat("ko-KR").format(abs);
  if (showSign) {
    if (amount > 0) return `+${formatted}원`;
    if (amount < 0) return `-${formatted}원`;
  }
  return `${amount < 0 ? "-" : ""}${formatted}원`;
}

export function formatCompactKRW(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 100_000_000) {
    return `${sign}${(abs / 100_000_000).toFixed(1).replace(/\.0$/, "")}억`;
  }
  if (abs >= 10_000) {
    return `${sign}${(abs / 10_000).toFixed(1).replace(/\.0$/, "")}만`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}천`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Zero-truncation calendar cell formatter for 7-column mobile & desktop grids.
 * Keeps output strictly within 3-5 characters so ellipsis ("10.1...") never occurs:
 * - Income gets "+" prefix; expense omits "-" and relies on semantic color.
 * - Amounts >= 100,000 round to integer 만 (e.g. 100,900 -> "10만", 1,450,000 -> "+145만").
 * - Amounts 10,000..99,999 keep 1 decimal stripping .0 (e.g. 68,000 -> "6.8만", 30,000 -> "3만").
 */
export function formatCalendarAmount(
  amount: number,
  type: "expense" | "income"
): string {
  const abs = Math.abs(Math.round(amount));
  const prefix = type === "income" ? "+" : "";
  if (abs >= 100_000_000) {
    const v =
      abs >= 1_000_000_000
        ? String(Math.round(abs / 100_000_000))
        : (abs / 100_000_000).toFixed(1).replace(/\.0$/, "");
    return `${prefix}${v}억`;
  }
  if (abs >= 100_000) {
    return `${prefix}${Math.round(abs / 10_000)}만`;
  }
  if (abs >= 10_000) {
    return `${prefix}${(abs / 10_000).toFixed(1).replace(/\.0$/, "")}만`;
  }
  if (abs >= 1_000) {
    return `${prefix}${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}천`;
  }
  return `${prefix}${abs}`;
}

export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return toMonthKey(date);
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  return `${yStr}년 ${Number(mStr)}월`;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function formatDateGroupLabel(
  dateStr: string,
  referenceDate: Date = new Date()
): string {
  const today = toDateString(referenceDate);
  const yesterdayDate = new Date(referenceDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = toDateString(yesterdayDate);

  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = WEEKDAYS[dt.getDay()];

  if (dateStr === today) return `오늘 · ${m}월 ${d}일 (${wd})`;
  if (dateStr === yesterday) return `어제 · ${m}월 ${d}일 (${wd})`;
  return `${m}월 ${d}일 (${wd})`;
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = WEEKDAYS[dt.getDay()];
  return `${m}/${d} (${wd})`;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function transactionsToCSV(
  transactions: Transaction[],
  categories: CategoryMeta[] = DEFAULT_CATEGORIES
): string {
  const header = ["날짜", "구분", "카테고리", "금액", "메모"];
  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .map((tx) => {
      const cat = resolveCategory(categories, tx.category, tx.type).label;
      const typeLabel = tx.type === "income" ? "수입" : "지출";
      const escapedMemo = `"${tx.memo.replace(/"/g, '""')}"`;
      return [tx.date, typeLabel, cat, String(tx.amount), escapedMemo].join(",");
    });
  return "\uFEFF" + [header.join(","), ...rows].join("\n");
}
