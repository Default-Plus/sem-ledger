"use client";

import { useState } from "react";
import { BarChart3, PieChart, X } from "lucide-react";
import type { MonthlySummary } from "@/lib/analytics";
import type { CategoryId } from "@/types/ledger";
import { formatCompactKRW, formatKRW } from "@/lib/format";

interface SpendingChartsProps {
  summary: MonthlySummary;
  selectedDate: string | null;
  selectedCategory: CategoryId | null;
  onSelectDate: (date: string | null) => void;
  onSelectCategory: (category: CategoryId | null) => void;
}

export function SpendingCharts({
  summary,
  selectedDate,
  selectedCategory,
  onSelectDate,
  onSelectCategory,
}: SpendingChartsProps) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [hoveredCat, setHoveredCat] = useState<CategoryId | null>(null);

  const maxDaily = Math.max(
    10_000,
    ...summary.dailySeries.map((pt) => pt.expense)
  );
  const avgLinePct =
    summary.avgDailyExpense > 0
      ? Math.min(95, (summary.avgDailyExpense / maxDaily) * 100)
      : 0;

  const activeDayPoint =
    hoveredDay !== null
      ? summary.dailySeries.find((d) => d.day === hoveredDay) ?? null
      : selectedDate
        ? summary.dailySeries.find((d) => d.date === selectedDate) ?? null
        : null;

  // Donut SVG geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const activeDonutCat = hoveredCat ?? selectedCategory;
  const activeCatItem = activeDonutCat
    ? summary.categoryBreakdown.find((c) => c.category === activeDonutCat) ??
      null
    : null;

  let cumulativeOffset = 0;

  return (
    <section
      aria-label="지출 분석 차트"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Left: Daily Spending Bar Chart */}
      <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-900/[0.02] dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                일별 지출 추이
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                막대를 클릭하면 해당 날짜 내역만 필터링됩니다
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeDayPoint ? (
              <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs dark:bg-slate-800/90">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {activeDayPoint.day}일
                </span>
                <span className="font-mono-num font-bold text-blue-600 dark:text-blue-400">
                  {formatKRW(activeDayPoint.expense)}
                </span>
                {activeDayPoint.income > 0 && (
                  <span className="font-mono-num text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    +{formatCompactKRW(activeDayPoint.income)}
                  </span>
                )}
              </div>
            ) : (
              <span className="font-mono-num text-xs text-slate-400 dark:text-slate-500">
                최고 {formatCompactKRW(maxDaily)}원
              </span>
            )}
            {selectedDate && (
              <button
                type="button"
                onClick={() => onSelectDate(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600/10 px-2 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-600/20 dark:text-blue-400"
              >
                필터 해제
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Bar Plot Area */}
        <div className="relative mt-auto flex h-44 items-end gap-[3px] pt-6 sm:gap-1">
          {/* Average Dashed Line */}
          {summary.avgDailyExpense > 0 && (
            <div
              className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-slate-300/90 dark:border-slate-700"
              style={{ bottom: `calc(${avgLinePct}% + 22px)` }}
            >
              <span className="font-mono-num absolute -top-4 right-0 rounded bg-white/90 px-1 text-[10px] font-medium text-slate-400 dark:bg-[#111622]/90 dark:text-slate-500">
                평균 {formatCompactKRW(summary.avgDailyExpense)}
              </span>
            </div>
          )}

          {summary.dailySeries.map((pt) => {
            const heightPct =
              pt.expense > 0
                ? Math.max(6, Math.round((pt.expense / maxDaily) * 100))
                : 0;
            const isSelected = selectedDate === pt.date;
            const isHovered = hoveredDay === pt.day;
            const showLabel =
              pt.day === 1 ||
              pt.day % 5 === 0 ||
              pt.day === summary.dailySeries.length;

            return (
              <button
                key={pt.date}
                type="button"
                onClick={() =>
                  onSelectDate(isSelected ? null : pt.date)
                }
                onMouseEnter={() => setHoveredDay(pt.day)}
                onMouseLeave={() => setHoveredDay(null)}
                className="group relative flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                aria-label={`${pt.day}일 지출 ${formatKRW(pt.expense)}`}
              >
                <div className="relative flex w-full flex-1 items-end justify-center pb-1">
                  <div
                    className={`w-full max-w-[14px] rounded-t-sm transition-all duration-300 ${
                      pt.expense === 0
                        ? "h-[2px] bg-slate-200/70 dark:bg-slate-800/80"
                        : isSelected
                          ? "bg-blue-600 shadow-sm shadow-blue-600/40 dark:bg-blue-400"
                          : isHovered
                            ? "bg-blue-500 dark:bg-blue-400"
                            : pt.isToday
                              ? "bg-indigo-500 dark:bg-indigo-400"
                              : "bg-slate-300/90 group-hover:bg-blue-500 dark:bg-slate-700 dark:group-hover:bg-blue-400"
                    }`}
                    style={
                      pt.expense > 0 ? { height: `${heightPct}%` } : undefined
                    }
                  />
                </div>
                <span
                  className={`font-mono-num h-4 text-[10px] leading-4 ${
                    isSelected || pt.isToday
                      ? "font-bold text-blue-600 dark:text-blue-400"
                      : showLabel
                        ? "text-slate-400 dark:text-slate-500"
                        : "text-transparent"
                  }`}
                >
                  {showLabel || isSelected || pt.isToday ? pt.day : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Category Breakdown Donut */}
      <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-900/[0.02] dark:border-slate-800/90 dark:bg-[#111622] dark:shadow-none lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
              <PieChart className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                카테고리별 지출
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                항목 클릭 시 내역 필터링
              </p>
            </div>
          </div>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="inline-flex items-center gap-1 rounded-lg bg-violet-500/10 px-2 py-1 text-[11px] font-semibold text-violet-600 hover:bg-violet-500/20 dark:text-violet-400"
            >
              해제
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {summary.categoryBreakdown.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            <p className="text-sm font-medium text-slate-400 dark:text-slate-500">
              이번 달 지출 내역이 없습니다
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">
              상단 입력창에서 첫 지출을 기록해 보세요
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center gap-4 sm:flex-row lg:flex-col xl:flex-row">
            {/* SVG Ring Chart */}
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 148 148"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label="카테고리별 지출 도넛 차트"
              >
                <circle
                  cx="74"
                  cy="74"
                  r={radius}
                  fill="none"
                  strokeWidth="16"
                  className="stroke-slate-100 dark:stroke-slate-800/80"
                />
                {summary.categoryBreakdown.map((item) => {
                  const segLength =
                    summary.totalExpense > 0
                      ? (item.amount / summary.totalExpense) * circumference
                      : 0;
                  const dashArray = `${Math.max(0, segLength - 2)} ${circumference}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += segLength;
                  const isActive =
                    !activeDonutCat || activeDonutCat === item.category;

                  return (
                    <circle
                      key={item.category}
                      cx="74"
                      cy="74"
                      r={radius}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={activeDonutCat === item.category ? 19 : 16}
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="butt"
                      className="cursor-pointer transition-all duration-300"
                      style={{ opacity: isActive ? 1 : 0.28 }}
                      onMouseEnter={() => setHoveredCat(item.category)}
                      onMouseLeave={() => setHoveredCat(null)}
                      onClick={() =>
                        onSelectCategory(
                          selectedCategory === item.category
                            ? null
                            : item.category
                        )
                      }
                    />
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="max-w-[84px] truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {activeCatItem ? activeCatItem.shortLabel : "총 지출"}
                </span>
                <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                  {activeCatItem
                    ? `${activeCatItem.percentage}%`
                    : `${formatCompactKRW(summary.totalExpense)}원`}
                </span>
              </div>
            </div>

            {/* Category Legend */}
            <div className="w-full flex-1 space-y-1.5 overflow-y-auto max-h-44 pr-1">
              {summary.categoryBreakdown.slice(0, 6).map((item) => {
                const isSelected = selectedCategory === item.category;
                return (
                  <button
                    key={item.category}
                    type="button"
                    onMouseEnter={() => setHoveredCat(item.category)}
                    onMouseLeave={() => setHoveredCat(null)}
                    onClick={() =>
                      onSelectCategory(isSelected ? null : item.category)
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-slate-100 dark:bg-slate-800"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {item.label}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500">
                        {item.percentage}%
                      </span>
                    </div>
                    <span className="font-mono-num shrink-0 font-semibold text-slate-900 dark:text-slate-100">
                      {formatKRW(item.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
