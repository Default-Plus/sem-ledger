"use client";

import { useMemo } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { CategoryMeta, Transaction } from "@/types/ledger";
import { getCategoryBadgeStyle, resolveCategory } from "@/lib/categories";
import {
  formatCompactKRW,
  formatDateGroupLabel,
  formatKRW,
  getDaysInMonth,
  toDateString,
  toMonthKey,
} from "@/lib/format";

interface MonthlyCalendarProps {
  monthKey: string;
  transactions: Transaction[];
  categories: CategoryMeta[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onAddOnDate: (date: string) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
}

const WEEKDAY_HEADERS = ["일", "월", "화", "수", "목", "금", "토"] as const;

function formatCellAmount(amount: number, sign: "+" | "-"): string {
  if (amount >= 1_000_000) {
    return `${sign}${formatCompactKRW(amount)}`;
  }
  return `${sign}${new Intl.NumberFormat("ko-KR").format(Math.round(amount))}`;
}

export function MonthlyCalendar({
  monthKey,
  transactions,
  categories,
  selectedDate,
  onSelectDate,
  onAddOnDate,
  onEdit,
  onDelete,
}: MonthlyCalendarProps) {
  const todayStr = useMemo(() => toDateString(new Date()), []);
  const currentMonthKey = useMemo(() => toMonthKey(new Date()), []);

  const [year, month] = useMemo(
    () => monthKey.split("-").map(Number),
    [monthKey]
  );

  const daysInMonth = useMemo(() => getDaysInMonth(monthKey), [monthKey]);
  const firstDayOfWeek = useMemo(
    () => new Date(year, month - 1, 1).getDay(),
    [year, month]
  );

  // Aggregate transactions by YYYY-MM-DD
  const byDate = useMemo(() => {
    const map = new Map<
      string,
      { income: number; expense: number; items: Transaction[] }
    >();
    for (const tx of transactions) {
      const entry = map.get(tx.date) ?? { income: 0, expense: 0, items: [] };
      if (tx.type === "income") {
        entry.income += tx.amount;
      } else {
        entry.expense += tx.amount;
      }
      entry.items.push(tx);
      map.set(tx.date, entry);
    }
    return map;
  }, [transactions]);

  // Count no-spend days (elapsed days in current/past month with 0 expense)
  const noSpendDays = useMemo(() => {
    if (monthKey > currentMonthKey) return 0;
    const maxDay =
      monthKey === currentMonthKey ? new Date().getDate() : daysInMonth;
    let count = 0;
    for (let d = 1; d <= maxDay; d++) {
      const dateStr = `${monthKey}-${String(d).padStart(2, "0")}`;
      const bucket = byDate.get(dateStr);
      if (!bucket || bucket.expense === 0) count++;
    }
    return count;
  }, [monthKey, currentMonthKey, daysInMonth, byDate]);

  const calendarCells = useMemo(() => {
    const cells: Array<{
      date: string | null;
      day: number | null;
      weekday: number;
    }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ date: null, day: null, weekday: i });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthKey}-${String(d).padStart(2, "0")}`;
      const weekday = (firstDayOfWeek + d - 1) % 7;
      cells.push({ date: dateStr, day: d, weekday });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailing; i++) {
      cells.push({ date: null, day: null, weekday: (cells.length + i) % 7 });
    }
    return cells;
  }, [firstDayOfWeek, daysInMonth, monthKey]);

  const selectedBucket = byDate.get(selectedDate) ?? {
    income: 0,
    expense: 0,
    items: [],
  };

  return (
    <section
      aria-label="월간 소비 캘린더"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Left: Toss-Style Calendar Grid */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm shadow-slate-900/[0.02] dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none sm:p-5 lg:col-span-7 xl:col-span-8">
        {/* Calendar Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
              <CalendarDays className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                소비 캘린더
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                날짜를 선택해 하루 수입·지출을 바로 확인하고 기록하세요
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-1 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              무지출 {noSpendDays}일
            </span>
            <span className="hidden items-center gap-2 text-slate-400 dark:text-slate-500 sm:inline-flex">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                수입
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                지출
              </span>
            </span>
          </div>
        </div>

        {/* Weekday Header Row */}
        <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-semibold">
          {WEEKDAY_HEADERS.map((label, idx) => (
            <div
              key={label}
              className={`py-1.5 ${
                idx === 0
                  ? "text-rose-500/85 dark:text-rose-400/85"
                  : idx === 6
                    ? "text-blue-500/85 dark:text-blue-400/85"
                    : "text-slate-400 dark:text-slate-500"
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.date || cell.day === null) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[68px] rounded-xl bg-slate-50/40 dark:bg-slate-900/25 sm:min-h-[82px]"
                />
              );
            }

            const bucket = byDate.get(cell.date);
            const income = bucket?.income ?? 0;
            const expense = bucket?.expense ?? 0;
            const isToday = cell.date === todayStr;
            const isSelected = cell.date === selectedDate;
            const isFuture = cell.date > todayStr;
            const isNoSpend = !isFuture && expense === 0 && income === 0;

            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => onSelectDate(cell.date!)}
                className={`group relative flex min-h-[68px] flex-col items-start justify-between rounded-xl border p-1.5 text-left transition-all sm:min-h-[82px] sm:p-2 ${
                  isSelected
                    ? "border-blue-500 bg-blue-50/80 ring-2 ring-blue-500/20 dark:border-blue-400 dark:bg-blue-500/12 dark:ring-blue-400/20"
                    : "border-slate-100 bg-slate-50/60 hover:border-slate-300/80 hover:bg-white dark:border-slate-800/70 dark:bg-[#0C1019] dark:hover:border-slate-700 dark:hover:bg-slate-900/90"
                }`}
              >
                {/* Day Number */}
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`font-mono-num inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold sm:h-6 sm:min-w-6 sm:text-xs ${
                      isToday
                        ? "bg-blue-600 text-white"
                        : cell.weekday === 0
                          ? "text-rose-500 dark:text-rose-400"
                          : cell.weekday === 6
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {cell.day}
                  </span>
                  {isNoSpend && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-400/70 dark:bg-emerald-500/60"
                      title="무지출 데이"
                    />
                  )}
                </div>

                {/* Toss-style stacked income & expense amounts (compact on mobile to avoid truncation) */}
                <div className="font-mono-num mt-1 w-full space-y-0.5 overflow-hidden text-right leading-tight">
                  {income > 0 && (
                    <>
                      <p className="truncate text-[10px] font-bold text-emerald-600 dark:text-emerald-400 sm:hidden">
                        +{formatCompactKRW(income)}
                      </p>
                      <p className="hidden truncate text-[11px] font-bold text-emerald-600 dark:text-emerald-400 sm:block">
                        {formatCellAmount(income, "+")}
                      </p>
                    </>
                  )}
                  {expense > 0 && (
                    <>
                      <p className="truncate text-[10px] font-semibold text-rose-500 dark:text-rose-400 sm:hidden">
                        -{formatCompactKRW(expense)}
                      </p>
                      <p className="hidden truncate text-[11px] font-semibold text-rose-500 dark:text-rose-400 sm:block">
                        {formatCellAmount(expense, "-")}
                      </p>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Selected Day Detail Panel */}
      <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-900/[0.02] dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none lg:col-span-5 xl:col-span-4">
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800/80">
          <div>
            <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
              선택한 날짜
            </p>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              {formatDateGroupLabel(selectedDate)}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onAddOnDate(selectedDate)}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            이 날 기록
          </button>
        </div>

        {/* Day Totals Strip */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-emerald-500/8 px-3 py-2.5 dark:bg-emerald-500/10">
            <span className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-400/80">
              수입
            </span>
            <p className="font-mono-num mt-0.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
              +{formatKRW(selectedBucket.income)}
            </p>
          </div>
          <div className="rounded-xl bg-rose-500/8 px-3 py-2.5 dark:bg-rose-500/10">
            <span className="text-[11px] font-medium text-rose-700/80 dark:text-rose-400/80">
              지출
            </span>
            <p className="font-mono-num mt-0.5 text-sm font-bold text-rose-600 dark:text-rose-400">
              -{formatKRW(selectedBucket.expense)}
            </p>
          </div>
        </div>

        {/* Day Transactions List */}
        <div className="mt-4 flex-1">
          {selectedBucket.items.length === 0 ? (
            <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                기록된 내역이 없습니다
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                {selectedDate <= todayStr
                  ? "지출 없이 보낸 하루예요!"
                  : "예정된 지출이나 수입을 미리 기록해 보세요."}
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {selectedBucket.items.map((tx) => {
                const cat = resolveCategory(categories, tx.category, tx.type);
                return (
                  <li
                    key={tx.id}
                    className="group flex items-center justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 transition-colors hover:border-slate-200 hover:bg-slate-50 dark:border-slate-800/70 dark:bg-[#0C1019] dark:hover:border-slate-700"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        style={getCategoryBadgeStyle(cat.color)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold"
                      >
                        {cat.shortLabel.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {tx.memo}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cat.label}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`font-mono-num text-sm font-bold ${
                          tx.type === "income"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {tx.type === "income" ? "+" : "-"}
                        {formatKRW(tx.amount)}
                      </span>
                      <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`${tx.memo} 수정`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDelete(tx.id)}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                          aria-label={`${tx.memo} 삭제`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
