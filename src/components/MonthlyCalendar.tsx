"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { MonthlySummary } from "@/lib/analytics";
import type { CategoryId, CategoryMeta, Transaction } from "@/types/ledger";
import { getCategoryBadgeStyle, resolveCategory } from "@/lib/categories";
import {
  formatCalendarAmount,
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
  summary: MonthlySummary;
  categories: CategoryMeta[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onSelectCategory?: (category: CategoryId | null) => void;
  onAddOnDate: (date: string) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
}

const WEEKDAY_HEADERS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function MonthlyCalendar({
  monthKey,
  transactions,
  summary,
  categories,
  selectedDate,
  onSelectDate,
  onSelectCategory,
  onAddOnDate,
  onEdit,
  onDelete,
}: MonthlyCalendarProps) {
  const [inspectorTab, setInspectorTab] = useState<"day" | "analytics">("day");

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

  const heavyThreshold = useMemo(() => {
    return Math.max(50_000, Math.round(summary.avgDailyExpense * 1.8));
  }, [summary.avgDailyExpense]);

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

  const maxDaily = useMemo(
    () => Math.max(10_000, ...summary.dailySeries.map((pt) => pt.expense)),
    [summary.dailySeries]
  );

  const selectedShortDay = useMemo(() => {
    const [, m, d] = selectedDate.split("-").map(Number);
    return `${m}/${d}`;
  }, [selectedDate]);

  return (
    <section
      aria-label="월간 소비 캘린더"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch"
    >
      {/* Left 7 Cols: Zero-Truncation 7-Column Calendar Hero */}
      <div className="rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] px-1.5 py-3 sm:p-5 lg:col-span-7">
        {/* Clean Header (No AI Tutorial Subtitle) */}
        <div className="mb-3 flex items-center justify-between gap-2 px-1.5 sm:mb-4 sm:px-0">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--sem-accent-bg)] text-[var(--sem-accent-text)]">
              <CalendarDays className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-bold text-[var(--sem-text)]">
              {month}월 소비 캘린더
            </h2>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--sem-inc-bg)] px-2 py-0.5 font-semibold text-[var(--sem-inc)]">
              <CheckCircle2 className="h-3 w-3" />
              무지출 {noSpendDays}일
            </span>
            <span className="hidden items-center gap-2 text-[var(--sem-muted)] sm:inline-flex">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--sem-inc)]" />
                수입
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--sem-exp)]" />
                고지출
              </span>
            </span>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[11px] font-semibold sm:mb-1.5 sm:gap-1.5">
          {WEEKDAY_HEADERS.map((label, idx) => (
            <div
              key={label}
              className="py-1"
              style={{
                color:
                  idx === 0
                    ? "var(--sem-exp)"
                    : idx === 6
                      ? "var(--sem-accent-text)"
                      : "var(--sem-muted)",
              }}
            >
              {label}
            </div>
          ))}
        </div>

        {/* 7-Column Days Grid — Zero Ellipsis Formatting */}
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
          {calendarCells.map((cell, idx) => {
            if (!cell.date || cell.day === null) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[54px] rounded-xl sm:min-h-[68px]"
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
            const isHeavy = expense >= heavyThreshold;

            const cellBg = isSelected
              ? "var(--sem-sel-bg)"
              : isHeavy
                ? "var(--sem-exp-bg)"
                : "var(--sem-cell)";
            const cellBorder = isSelected
              ? "var(--sem-sel-bg)"
              : isToday
                ? "var(--sem-accent)"
                : "var(--sem-border)";
            const dayColor = isSelected
              ? "var(--sem-sel-fg)"
              : cell.weekday === 0
                ? "var(--sem-exp)"
                : cell.weekday === 6
                  ? "var(--sem-accent-text)"
                  : "var(--sem-text)";

            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => {
                  onSelectDate(cell.date!);
                  setInspectorTab("day");
                }}
                style={{
                  backgroundColor: cellBg,
                  borderColor: cellBorder,
                }}
                className="group relative flex min-h-[54px] flex-col items-center justify-between rounded-xl border px-0.5 py-1 text-center transition-colors sm:min-h-[68px] sm:items-start sm:p-1.5 sm:text-left"
              >
                <div className="flex w-full items-center justify-center sm:justify-between">
                  <span
                    className={`font-mono-num text-[11px] leading-none sm:text-xs ${
                      isSelected || isToday ? "font-bold" : "font-medium"
                    }`}
                    style={{ color: dayColor }}
                  >
                    {cell.day}
                  </span>
                  {isNoSpend && (
                    <span
                      className="hidden h-1.5 w-1.5 rounded-full sm:inline-block"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--sem-sel-sub)"
                          : "var(--sem-inc)",
                        opacity: 0.5,
                      }}
                      title="무지출 데이"
                    />
                  )}
                </div>

                {/* Smart Zero-Truncation Amounts (Max 3-5 chars, never ellipsis!) */}
                <div className="font-mono-num w-full space-y-0.5 leading-tight">
                  {income > 0 && (
                    <p
                      className="whitespace-nowrap text-[10.5px] font-semibold tracking-[-0.04em] sm:text-[11px] sm:tracking-tight"
                      style={{
                        color: isSelected
                          ? "var(--sem-sel-sub)"
                          : "var(--sem-inc)",
                      }}
                    >
                      {formatCalendarAmount(income, "income")}
                    </p>
                  )}
                  {expense > 0 && (
                    <p
                      className={`whitespace-nowrap text-[10.5px] tracking-[-0.04em] sm:text-[11px] sm:tracking-tight ${
                        isHeavy || isSelected ? "font-bold" : "font-medium"
                      }`}
                      style={{
                        color: isSelected
                          ? "var(--sem-sel-sub)"
                          : isHeavy
                            ? "var(--sem-exp)"
                            : "var(--sem-muted)",
                      }}
                    >
                      {formatCalendarAmount(expense, "expense")}
                    </p>
                  )}
                  {isNoSpend && (
                    <span
                      className="mx-auto block h-1.5 w-1.5 rounded-full sm:hidden"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--sem-sel-sub)"
                          : "var(--sem-inc)",
                        opacity: 0.45,
                      }}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right 5 Cols: Contextual Day Inspector + Progressive Monthly Analytics */}
      <div className="flex flex-col rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-4 sm:p-5 lg:col-span-5">
        {/* Desktop Inspector Mode Switcher (Progressive Disclosure) */}
        <div className="mb-4 hidden grid-cols-2 rounded-xl bg-[var(--sem-sub)] p-1 text-xs font-semibold lg:grid">
          <button
            type="button"
            onClick={() => setInspectorTab("day")}
            className="rounded-lg py-1.5 transition-colors"
            style={
              inspectorTab === "day"
                ? {
                    backgroundColor: "var(--sem-card)",
                    color: "var(--sem-text)",
                  }
                : { color: "var(--sem-muted)" }
            }
          >
            {selectedShortDay} 내역 ({selectedBucket.items.length})
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab("analytics")}
            className="rounded-lg py-1.5 transition-colors"
            style={
              inspectorTab === "analytics"
                ? {
                    backgroundColor: "var(--sem-card)",
                    color: "var(--sem-text)",
                  }
                : { color: "var(--sem-muted)" }
            }
          >
            월간 분석
          </button>
        </div>

        {inspectorTab === "day" ? (
          <>
            <div className="flex items-start justify-between gap-2 border-b border-[var(--sem-border)] pb-3.5">
              <div>
                <span className="inline-block rounded-md bg-[var(--sem-accent-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--sem-accent-text)]">
                  {formatDateGroupLabel(selectedDate)}
                </span>
                <div className="font-mono-num mt-1.5 flex items-center gap-2.5 text-xs font-bold">
                  {selectedBucket.income > 0 && (
                    <span className="text-[var(--sem-inc)]">
                      +{formatKRW(selectedBucket.income)}
                    </span>
                  )}
                  <span className="text-[var(--sem-text)]">
                    {selectedBucket.expense > 0
                      ? `-${formatKRW(selectedBucket.expense)}`
                      : selectedBucket.income === 0
                        ? "무지출 데이"
                        : "지출 없음"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAddOnDate(selectedDate)}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[var(--sem-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                기록
              </button>
            </div>

            <div className="mt-3 flex-1">
              {selectedBucket.items.length === 0 ? (
                <div className="flex min-h-[140px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--sem-border)] px-4 py-6 text-center">
                  <p className="text-xs font-semibold text-[var(--sem-text)]">
                    기록된 내역이 없습니다
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--sem-muted)]">
                    {selectedDate <= todayStr
                      ? "지출 없이 보낸 하루입니다."
                      : "예정된 지출이나 수입을 미리 남겨둘 수 있습니다."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--sem-border)]">
                  {selectedBucket.items.map((tx) => {
                    const cat = resolveCategory(
                      categories,
                      tx.category,
                      tx.type
                    );
                    return (
                      <li
                        key={tx.id}
                        className="group flex items-center justify-between gap-2.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            style={getCategoryBadgeStyle(cat.color)}
                            className="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-bold"
                          >
                            {cat.shortLabel}
                          </span>
                          <span className="truncate text-sm font-medium text-[var(--sem-text)]">
                            {tx.memo}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className="font-mono-num text-sm font-bold"
                            style={{
                              color:
                                tx.type === "income"
                                  ? "var(--sem-inc)"
                                  : "var(--sem-text)",
                            }}
                          >
                            {tx.type === "income" ? "+" : "-"}
                            {formatKRW(tx.amount)}
                          </span>
                          <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
                              aria-label={`${tx.memo} 수정`}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDelete(tx.id)}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--sem-muted)] hover:bg-[var(--sem-exp-bg)] hover:text-[var(--sem-exp)]"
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
          </>
        ) : (
          /* Desktop Progressive Disclosure: Monthly Category Breakdown + Mini Daily Rhythm */
          <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-bold text-[var(--sem-text)]">
                  카테고리별 지출 비중
                </h3>
                <span className="font-mono-num text-[11px] text-[var(--sem-muted)]">
                  총 {formatKRW(summary.totalExpense)}
                </span>
              </div>

              {summary.categoryBreakdown.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--sem-muted)]">
                  지출 데이터가 없습니다.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {summary.categoryBreakdown.slice(0, 6).map((item) => (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => onSelectCategory?.(item.category)}
                      className="block w-full space-y-1 text-left transition-opacity hover:opacity-80"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--sem-text)]">
                          {item.label}{" "}
                          <span className="font-normal text-[var(--sem-muted)]">
                            {item.percentage}%
                          </span>
                        </span>
                        <span className="font-mono-num font-bold text-[var(--sem-text)]">
                          {formatKRW(item.amount)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--sem-sub)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, item.percentage)}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-[var(--sem-border)] pt-3">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[var(--sem-text)]">
                  일별 지출 리듬
                </span>
                <span className="font-mono-num text-[11px] text-[var(--sem-muted)]">
                  평균 {formatCompactKRW(summary.avgDailyExpense)}
                </span>
              </div>
              <div className="flex h-16 items-end gap-[3px]">
                {summary.dailySeries.map((pt) => {
                  const pct =
                    pt.expense > 0
                      ? Math.max(8, Math.round((pt.expense / maxDaily) * 100))
                      : 0;
                  const isSel = pt.date === selectedDate;
                  return (
                    <button
                      key={pt.date}
                      type="button"
                      onClick={() => {
                        onSelectDate(pt.date);
                        setInspectorTab("day");
                      }}
                      title={`${pt.day}일 · ${formatKRW(pt.expense)}`}
                      className="flex h-full flex-1 items-end"
                    >
                      <span
                        className="w-full rounded-t-xs transition-opacity hover:opacity-80"
                        style={{
                          height: pt.expense > 0 ? `${pct}%` : "2px",
                          backgroundColor: isSel
                            ? "var(--sem-accent)"
                            : pt.expense > 0
                              ? "var(--sem-border-strong)"
                              : "var(--sem-sub)",
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
