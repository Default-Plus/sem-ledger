"use client";

import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Pencil,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  Wallet2,
  X,
} from "lucide-react";
import type { MonthlySummary } from "@/lib/analytics";
import { formatKRW, toMonthKey } from "@/lib/format";

interface KpiCardsProps {
  summary: MonthlySummary;
  monthlyBudget: number;
  upcomingFixedExpense?: number;
  onUpdateBudget: (budget: number) => Promise<void>;
}

export function KpiCards({
  summary,
  monthlyBudget,
  upcomingFixedExpense = 0,
  onUpdateBudget,
}: KpiCardsProps) {
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));

  const currentMonthKey = toMonthKey(new Date());
  const isCurrentMonth = summary.monthKey === currentMonthKey;
  const monthPrefix = isCurrentMonth
    ? "이번 달"
    : `${Number(summary.monthKey.slice(5, 7))}월`;

  const startEdit = () => {
    setBudgetDraft(String(monthlyBudget));
    setEditingBudget(true);
  };

  const saveBudget = async () => {
    const parsed = Number(budgetDraft.replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed >= 0) {
      await onUpdateBudget(Math.round(parsed));
    }
    setEditingBudget(false);
  };

  const savingsRate =
    summary.totalIncome > 0
      ? Math.round(
          ((summary.totalIncome - summary.totalExpense) / summary.totalIncome) *
            100
        )
      : null;

  const progressCapped = Math.min(100, Math.max(0, summary.budgetRatio));
  const budgetBarColor =
    summary.budgetRatio >= 100
      ? "bg-rose-500"
      : summary.budgetRatio >= 80
        ? "bg-amber-500"
        : "bg-blue-600 dark:bg-blue-500";

  const totalFlow = summary.totalIncome + summary.totalExpense;
  const incomeShare =
    totalFlow > 0 ? Math.round((summary.totalIncome / totalFlow) * 100) : 50;

  return (
    <section
      aria-label="월간 핵심 지표"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* 1. Monthly Expense */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-sm shadow-slate-900/[0.02] transition-colors dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {monthPrefix} 지출
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-500 dark:bg-rose-500/15 dark:text-rose-400">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
        <p className="font-mono-num mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {formatKRW(summary.totalExpense)}
        </p>
        <div className="mt-2.5 flex items-center justify-between text-xs">
          {summary.expenseDeltaPct !== null ? (
            <span
              className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold ${
                summary.expenseDeltaPct <= 0
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
              }`}
            >
              {summary.expenseDeltaPct <= 0 ? (
                <TrendingDown className="h-3 w-3" />
              ) : (
                <TrendingUp className="h-3 w-3" />
              )}
              전월 대비 {summary.expenseDeltaPct > 0 ? "+" : ""}
              {summary.expenseDeltaPct}%
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              전월 비교 없음
            </span>
          )}
          <span className="font-mono-num text-slate-500 dark:text-slate-400">
            일 평균 {formatKRW(summary.avgDailyExpense)}
          </span>
        </div>
      </div>

      {/* 2. Monthly Income */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-sm shadow-slate-900/[0.02] transition-colors dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {monthPrefix} 수입
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <ArrowDownRight className="h-4 w-4" />
          </span>
        </div>
        <p className="font-mono-num mt-2.5 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
          {formatKRW(summary.totalIncome)}
        </p>
        <div className="mt-2.5 flex items-center justify-between text-xs">
          {savingsRate !== null ? (
            <span
              className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold ${
                savingsRate >= 0
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
              }`}
            >
              수지율 {savingsRate}%
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              수입 미등록
            </span>
          )}
          <span className="text-slate-500 dark:text-slate-400">
            총 {summary.transactionCount}건 기록
          </span>
        </div>
      </div>

      {/* 3. Net Cash Flow */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-sm shadow-slate-900/[0.02] transition-colors dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            순현금흐름
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Wallet2 className="h-4 w-4" />
          </span>
        </div>
        <p
          className={`font-mono-num mt-2.5 text-2xl font-bold tracking-tight ${
            summary.netFlow >= 0
              ? "text-slate-900 dark:text-white"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          {formatKRW(summary.netFlow, true)}
        </p>
        {/* Dual Balance Bar */}
        <div className="mt-3">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${incomeShare}%` }}
            />
            <div
              className="h-full bg-rose-500/80 transition-all duration-500"
              style={{ width: `${100 - incomeShare}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span>수입 {incomeShare}%</span>
            <span>지출 {100 - incomeShare}%</span>
          </div>
        </div>
      </div>

      {/* 4. Monthly Budget & Daily Safe-to-Spend */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-sm shadow-slate-900/[0.02] transition-colors dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              월 예산
            </span>
            {!editingBudget && (
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="월 예산 수정"
              >
                <span className="font-mono-num">
                  {formatKRW(monthlyBudget)}
                </span>
                <Pencil className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            <PiggyBank className="h-4 w-4" />
          </span>
        </div>

        {editingBudget ? (
          <div className="mt-2.5 flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              step={10000}
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveBudget();
                if (e.key === "Escape") setEditingBudget(false);
              }}
              className="font-mono-num h-8 w-full rounded-lg border border-blue-500 bg-slate-50 px-2.5 text-sm font-bold text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-white"
              autoFocus
            />
            <button
              type="button"
              onClick={() => void saveBudget()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              aria-label="예산 저장"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setEditingBudget(false)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
              aria-label="취소"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <p
              className={`font-mono-num text-2xl font-bold tracking-tight ${
                summary.remainingBudget < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {summary.remainingBudget >= 0
                ? formatKRW(summary.remainingBudget)
                : `-${formatKRW(Math.abs(summary.remainingBudget))}`}
            </p>
            <span className="font-mono-num text-xs font-semibold text-slate-500 dark:text-slate-400">
              {summary.budgetRatio}%
            </span>
          </div>
        )}

        {/* Progress Bar */}
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${budgetBarColor}`}
              style={{ width: `${progressCapped}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {upcomingFixedExpense > 0 && isCurrentMonth
                ? `예정 고정비 ${formatKRW(upcomingFixedExpense)}`
                : summary.remainingBudget >= 0
                  ? "잔여 예산"
                  : "예산 초과"}
            </span>
            {summary.remainingDays > 0 && summary.remainingBudget > 0 ? (
              <span className="font-mono-num font-medium text-blue-600 dark:text-blue-400">
                하루 권장{" "}
                {formatKRW(
                  Math.max(
                    0,
                    Math.floor(
                      (summary.remainingBudget -
                        (isCurrentMonth ? upcomingFixedExpense : 0)) /
                        summary.remainingDays
                    )
                  )
                )}
              </span>
            ) : (
              <span>
                {summary.remainingDays > 0
                  ? `${summary.remainingDays}일 남음`
                  : "마감된 달"}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
