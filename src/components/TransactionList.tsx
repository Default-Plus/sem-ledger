"use client";

import { useMemo, useState } from "react";
import {
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { CategoryId, CategoryMeta, Transaction } from "@/types/ledger";
import { getCategoryBadgeStyle, resolveCategory } from "@/lib/categories";
import {
  formatDateGroupLabel,
  formatKRW,
  formatShortDate,
} from "@/lib/format";

interface TransactionListProps {
  transactions: Transaction[];
  categories: CategoryMeta[];
  selectedDate: string | null;
  selectedCategory: CategoryId | null;
  onClearDate: () => void;
  onClearCategory: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => Promise<void>;
  onOpenManual: () => void;
}

export function TransactionList({
  transactions,
  categories,
  selectedDate,
  selectedCategory,
  onClearDate,
  onClearCategory,
  onEdit,
  onDelete,
  onOpenManual,
}: TransactionListProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "expense" | "income">(
    "all"
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (selectedDate && tx.date !== selectedDate) return false;
      if (selectedCategory && tx.category !== selectedCategory) return false;
      if (q) {
        const catLabel = resolveCategory(
          categories,
          tx.category,
          tx.type
        ).label.toLowerCase();
        if (
          !tx.memo.toLowerCase().includes(q) &&
          !catLabel.includes(q) &&
          !String(tx.amount).includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [transactions, categories, typeFilter, selectedDate, selectedCategory, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  return (
    <section
      aria-label="거래 내역"
      className="rounded-2xl border border-slate-200/90 bg-white shadow-sm shadow-slate-900/[0.02] dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none"
    >
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200/80 p-4 dark:border-slate-800/80 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            거래 내역
          </h2>
          <span className="font-mono-num rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {filtered.length}건
          </span>

          {/* Active Chart Filters */}
          {selectedDate && (
            <button
              type="button"
              onClick={onClearDate}
              className="inline-flex items-center gap-1 rounded-md bg-blue-500/12 px-2 py-0.5 text-xs font-semibold text-blue-600 hover:bg-blue-500/20 dark:text-blue-400"
            >
              {formatShortDate(selectedDate)}
              <X className="h-3 w-3" />
            </button>
          )}
          {selectedCategory && (
            <button
              type="button"
              onClick={onClearCategory}
              className="inline-flex items-center gap-1 rounded-md bg-violet-500/12 px-2 py-0.5 text-xs font-semibold text-violet-600 hover:bg-violet-500/20 dark:text-violet-400"
            >
              {resolveCategory(categories, selectedCategory).label}
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative flex-1 sm:w-48 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="메모, 카테고리 검색"
              className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-[#0B0F18] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="검색 지우기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Type Segmented Filter */}
          <div className="flex rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
            {(
              [
                { id: "all", label: "전체" },
                { id: "expense", label: "지출" },
                { id: "income", label: "수입" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 font-semibold transition-all ${
                  typeFilter === tab.id
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grouped Transaction Rows */}
      {grouped.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800/80 dark:text-slate-500">
            <ReceiptText className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
            표시할 거래 내역이 없습니다
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            상단 3초 입력창에 바로 기록하거나 필터를 해제해 보세요.
          </p>
          <button
            type="button"
            onClick={onOpenManual}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            새 내역 추가
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {grouped.map(([date, items]) => {
            const dayExpense = items
              .filter((t) => t.type === "expense")
              .reduce((s, t) => s + t.amount, 0);
            const dayIncome = items
              .filter((t) => t.type === "income")
              .reduce((s, t) => s + t.amount, 0);

            return (
              <div key={date} className="px-4 py-3 sm:px-5">
                {/* Date Group Header */}
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {formatDateGroupLabel(date)}
                  </span>
                  <div className="font-mono-num flex items-center gap-2.5 text-[11px] font-medium">
                    {dayIncome > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{formatKRW(dayIncome)}
                      </span>
                    )}
                    {dayExpense > 0 && (
                      <span className="text-slate-500 dark:text-slate-400">
                        -{formatKRW(dayExpense)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Rows */}
                <ul className="space-y-1">
                  {items.map((tx) => {
                    const cat = resolveCategory(categories, tx.category, tx.type);
                    return (
                      <li
                        key={tx.id}
                        className="group flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/45"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            style={getCategoryBadgeStyle(cat.color)}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                          >
                            {cat.shortLabel.slice(0, 2)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {tx.memo}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span>{cat.label}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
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

                          <div className="flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                              aria-label={`${tx.memo} 수정`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDelete(tx.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                              aria-label={`${tx.memo} 삭제`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
