"use client";

import { useState, type ReactNode } from "react";
import {
  Banknote,
  Check,
  Pencil,
  PiggyBank,
  Wallet2,
  X,
} from "lucide-react";
import type { MonthlySummary } from "@/lib/analytics";
import { formatCompactKRW, formatKRW, toMonthKey } from "@/lib/format";

interface KpiCardsProps {
  summary: MonthlySummary;
  monthlyBudget: number;
  upcomingFixedExpense?: number;
  noSpendDays?: number;
  onUpdateBudget: (budget: number) => Promise<void>;
  desktopQuickEntry?: ReactNode;
}

export function KpiCards({
  summary,
  monthlyBudget,
  upcomingFixedExpense = 0,
  noSpendDays = 0,
  onUpdateBudget,
  desktopQuickEntry,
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

  const dailySafeToSpend =
    summary.remainingDays > 0 && summary.remainingBudget > 0
      ? Math.max(
          0,
          Math.floor(
            (summary.remainingBudget -
              (isCurrentMonth ? upcomingFixedExpense : 0)) /
              summary.remainingDays
          )
        )
      : 0;

  const topCategories = summary.categoryBreakdown.slice(0, 5);
  const topLabelSummary = summary.categoryBreakdown
    .slice(0, 3)
    .map((c) => `${c.label} ${Math.round(c.percentage)}%`)
    .join(" · ");

  const budgetEditRow = (
    <div className="mt-1.5 flex items-center gap-1.5">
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
        className="font-mono-num h-8 w-full rounded-lg border border-[var(--sem-accent)] bg-[var(--sem-bg)] px-2 text-xs font-bold text-[var(--sem-text)] focus:outline-none"
        autoFocus
      />
      <button
        type="button"
        onClick={() => void saveBudget()}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]"
        aria-label="예산 저장"
      >
        <Check className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setEditingBudget(false)}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--sem-sub)] text-[var(--sem-muted)]"
        aria-label="취소"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <section
      aria-label="월간 핵심 지표"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch"
    >
      {/* 1. Primary Hero Card (Solid Matte, Zero Gradients) */}
      <div className="flex flex-col justify-between gap-3.5 rounded-2xl border border-[var(--sem-border-strong)] bg-[var(--sem-hero)] p-4 sm:p-5 lg:col-span-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--sem-muted)]">
              {monthPrefix} 총 지출
            </span>
            {summary.expenseDeltaPct !== null ? (
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums"
                style={
                  summary.expenseDeltaPct <= 0
                    ? {
                        backgroundColor: "var(--sem-inc-bg)",
                        color: "var(--sem-inc)",
                      }
                    : {
                        backgroundColor: "var(--sem-exp-bg)",
                        color: "var(--sem-exp)",
                      }
                }
              >
                전월 {summary.expenseDeltaPct > 0 ? "+" : ""}
                {summary.expenseDeltaPct}%
              </span>
            ) : (
              <span className="text-[11px] text-[var(--sem-muted)]">
                일 평균 {formatKRW(summary.avgDailyExpense)}
              </span>
            )}
          </div>

          <p className="font-mono-num mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--sem-text)] sm:text-3xl">
            {formatKRW(summary.totalExpense)}
          </p>
        </div>

        {/* Category Spectrum Bar (Apple Card style, crisp solid segments) */}
        <div className="space-y-1.5">
          {topCategories.length > 0 ? (
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--sem-sub)]">
              {topCategories.map((cat) => (
                <div
                  key={cat.category}
                  style={{
                    width: `${Math.max(3, cat.percentage)}%`,
                    backgroundColor: cat.color,
                  }}
                  className="h-full border-r border-[var(--sem-hero)] last:border-r-0"
                  title={`${cat.label} ${cat.percentage}%`}
                />
              ))}
            </div>
          ) : (
            <div className="h-2 w-full rounded-full bg-[var(--sem-sub)]" />
          )}
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--sem-muted)]">
            <span className="truncate">
              {topLabelSummary || `일 평균 ${formatKRW(summary.avgDailyExpense)}`}
            </span>
            <button
              type="button"
              onClick={startEdit}
              className="font-mono-num inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--sem-accent-text)] hover:underline"
              title="월 예산 수정"
            >
              예산 {summary.budgetRatio}%
              <Pencil className="h-2.5 w-2.5" />
            </button>
          </div>
        </div>

        {/* Mobile Embedded Budget Edit */}
        {editingBudget && <div className="lg:hidden">{budgetEditRow}</div>}

        {/* Mobile Compact 3 Semantic Tiles inside Hero (0-scroll Calendar in first viewport!) */}
        <div className="grid grid-cols-3 gap-1.5 pt-0.5 lg:hidden">
          <div className="rounded-xl bg-[var(--sem-sub)] px-2.5 py-2">
            <span className="text-[11px] text-[var(--sem-muted)]">수입</span>
            <p className="font-mono-num mt-0.5 truncate text-xs font-bold text-[var(--sem-inc)]">
              +{formatCompactKRW(summary.totalIncome)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--sem-sub)] px-2.5 py-2">
            <span className="text-[11px] text-[var(--sem-muted)]">남은 돈</span>
            <p
              className="font-mono-num mt-0.5 truncate text-xs font-bold"
              style={{
                color:
                  summary.netFlow < 0 ? "var(--sem-exp)" : "var(--sem-text)",
              }}
            >
              {summary.netFlow >= 0 ? "+" : "-"}
              {formatCompactKRW(Math.abs(summary.netFlow))}
            </p>
          </div>
          <button
            type="button"
            onClick={startEdit}
            className="rounded-xl bg-[var(--sem-sub)] px-2.5 py-2 text-left"
            title="탭하여 월 예산 수정"
          >
            <span className="text-[11px] text-[var(--sem-muted)]">
              {dailySafeToSpend > 0 ? "일 권장" : "잔여 예산"}
            </span>
            <p className="font-mono-num mt-0.5 truncate text-xs font-bold text-[var(--sem-accent-text)]">
              {dailySafeToSpend > 0
                ? formatCompactKRW(dailySafeToSpend)
                : formatCompactKRW(summary.remainingBudget)}
            </p>
          </button>
        </div>
      </div>

      {/* 2. Desktop Right 7 Cols: 3 Crisp Semantic-Icon KPI Cards + Desktop Quick Entry */}
      <div className="hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-between lg:gap-3">
        <div className="grid grid-cols-3 gap-3">
          {/* Income */}
          <div className="rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--sem-muted)]">
                {monthPrefix} 수입
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--sem-inc-bg)] text-[var(--sem-inc)]">
                <Banknote className="h-4 w-4" />
              </span>
            </div>
            <p className="font-mono-num mt-2 text-lg font-bold tracking-tight text-[var(--sem-inc)]">
              {formatKRW(summary.totalIncome)}
            </p>
            <p className="mt-1 text-[11px] text-[var(--sem-muted)]">
              {savingsRate !== null
                ? `수지율 ${savingsRate}% · ${summary.transactionCount}건`
                : `총 ${summary.transactionCount}건 기록`}
            </p>
          </div>

          {/* Net Cash Flow */}
          <div className="rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--sem-muted)]">
                남은 돈
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--sem-accent-bg)] text-[var(--sem-accent-text)]">
                <Wallet2 className="h-4 w-4" />
              </span>
            </div>
            <p
              className="font-mono-num mt-2 text-lg font-bold tracking-tight"
              style={{
                color:
                  summary.netFlow < 0 ? "var(--sem-exp)" : "var(--sem-text)",
              }}
            >
              {formatKRW(summary.netFlow, true)}
            </p>
            <p className="mt-1 text-[11px] text-[var(--sem-muted)]">
              무지출 {noSpendDays}일 · 일 평균 {formatCompactKRW(summary.avgDailyExpense)}
            </p>
          </div>

          {/* Daily Safe-to-Spend & Editable Budget */}
          <div className="rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-3.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sem-muted)] hover:text-[var(--sem-text)]"
                title="월 목표 예산 수정"
              >
                <span>
                  {dailySafeToSpend > 0
                    ? "하루 권장"
                    : summary.remainingBudget < 0
                      ? "예산 초과"
                      : "잔여 예산"}
                </span>
                <Pencil className="h-2.5 w-2.5" />
              </button>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--sem-sub)] text-[var(--sem-text)]">
                <PiggyBank className="h-4 w-4" />
              </span>
            </div>

            {editingBudget ? (
              budgetEditRow
            ) : (
              <>
                <p
                  className="font-mono-num mt-2 text-lg font-bold tracking-tight"
                  style={{
                    color:
                      summary.remainingBudget < 0
                        ? "var(--sem-exp)"
                        : "var(--sem-accent-text)",
                  }}
                >
                  {dailySafeToSpend > 0
                    ? formatKRW(dailySafeToSpend)
                    : formatKRW(summary.remainingBudget)}
                </p>
                <p className="font-mono-num mt-1 truncate text-[11px] text-[var(--sem-muted)]">
                  {upcomingFixedExpense > 0 && isCurrentMonth
                    ? `예정 고정비 ${formatCompactKRW(upcomingFixedExpense)} 반영`
                    : `예산 ${formatCompactKRW(monthlyBudget)} · 잔여 ${formatCompactKRW(summary.remainingBudget)}`}
                </p>
              </>
            )}
          </div>
        </div>

        {desktopQuickEntry}
      </div>
    </section>
  );
}
