"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  ImageDown,
  Printer,
  Sparkles,
  X,
} from "lucide-react";
import type { CategoryMeta, Transaction } from "@/types/ledger";
import { resolveCategory } from "@/lib/categories";
import { formatKRW, formatMonthLabel, shiftMonthKey } from "@/lib/format";
import {
  buildMonthlyReport,
  getAvailableMonths,
  monthlyReportToCSV,
  monthlyReportToMarkdown,
  renderReportSummaryCardPng,
} from "@/lib/report";

interface MonthlyReportModalProps {
  open: boolean;
  initialMonth: string;
  transactions: Transaction[];
  categories: CategoryMeta[];
  monthlyBudget: number;
  onClose: () => void;
  onToast: (message: string) => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function MonthlyReportModal({
  open,
  initialMonth,
  transactions,
  categories,
  monthlyBudget,
  onClose,
  onToast,
}: MonthlyReportModalProps) {
  const [reportMonth, setReportMonth] = useState(initialMonth);
  const [copiedMd, setCopiedMd] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  useEffect(() => {
    if (open) {
      setReportMonth(initialMonth);
      setCopiedMd(false);
    }
  }, [open, initialMonth]);

  const availableMonths = useMemo(
    () => getAvailableMonths(transactions),
    [transactions]
  );

  const report = useMemo(
    () =>
      buildMonthlyReport(
        transactions,
        reportMonth,
        monthlyBudget,
        categories
      ),
    [transactions, reportMonth, monthlyBudget, categories]
  );

  if (!open) return null;

  const { summary } = report;

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportPng = async () => {
    if (exportingPng) return;
    setExportingPng(true);
    try {
      const blob = await renderReportSummaryCardPng(report);
      downloadBlob(blob, `sem-report-${report.monthKey}.png`);
      onToast(`${report.monthLabel} 요약 카드 PNG가 저장되었습니다.`);
    } catch {
      onToast("이미지 생성 중 오류가 발생했습니다.");
    } finally {
      setExportingPng(false);
    }
  };

  const handleExportCsv = () => {
    const csv = monthlyReportToCSV(report, categories);
    downloadBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
      `sem-report-${report.monthKey}.csv`
    );
    onToast(`${report.monthLabel} 리포트 CSV가 저장되었습니다.`);
  };

  const handleDownloadMarkdown = () => {
    const md = monthlyReportToMarkdown(report, categories);
    downloadBlob(
      new Blob([md], { type: "text/markdown;charset=utf-8;" }),
      `sem-report-${report.monthKey}.md`
    );
    onToast(`${report.monthLabel} 마크다운 보고서가 저장되었습니다.`);
  };

  const handleCopyMarkdown = async () => {
    const md = monthlyReportToMarkdown(report, categories);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      onToast("마크다운 보고서가 클립보드에 복사되었습니다.");
      window.setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      onToast("클립보드 복사에 실패했습니다.");
    }
  };

  return (
    <>
      {/* Interactive Modal (hidden during print) */}
      <div
        className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="월간 재무 리포트 내보내기"
      >
        <div
          className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111622] sm:rounded-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                <FileText className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  월간 재무 리포트
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  원하는 월을 선택해 PDF·이미지·CSV·마크다운 보고서로 내보내세요
                </p>
              </div>
            </div>

            {/* Month Picker */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/70 p-1 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() =>
                    setReportMonth((m) => shiftMonthKey(m, -1))
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  aria-label="이전 달"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[88px] text-center text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatMonthLabel(reportMonth)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setReportMonth((m) => shiftMonthKey(m, 1))
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  aria-label="다음 달"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Available Months Quick Chips + Export Actions */}
          <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-[#0C1019]">
            {availableMonths.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold text-slate-400">
                  기록 있는 월:
                </span>
                {availableMonths.slice(0, 8).map((mk) => (
                  <button
                    key={mk}
                    type="button"
                    onClick={() => setReportMonth(mk)}
                    className={`font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      mk === reportMonth
                        ? "bg-slate-900 text-white dark:bg-blue-600 dark:text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-blue-500/60"
                    }`}
                  >
                    {mk.replace("-", ".")}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98]"
              >
                <Printer className="h-3.5 w-3.5" />
                PDF 보고서 저장
              </button>
              <button
                type="button"
                onClick={() => void handleExportPng()}
                disabled={exportingPng}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ImageDown className="h-3.5 w-3.5 text-indigo-500" />
                {exportingPng ? "생성 중..." : "요약 카드 PNG"}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                월별 CSV
              </button>
              <button
                type="button"
                onClick={() => void handleCopyMarkdown()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copiedMd ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                )}
                {copiedMd ? "복사됨" : "마크다운 복사"}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 text-slate-400" />
                .md 저장
              </button>
            </div>
          </div>

          {/* Live Preview Body */}
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0C1019]">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  총 지출
                </span>
                <p className="font-mono-num mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {formatKRW(summary.totalExpense)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {summary.expenseDeltaPct !== null
                    ? `전월 대비 ${summary.expenseDeltaPct > 0 ? "+" : ""}${summary.expenseDeltaPct}%`
                    : "전월 비교 없음"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0C1019]">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  총 수입
                </span>
                <p className="font-mono-num mt-1 text-base font-bold text-emerald-600 dark:text-emerald-400">
                  {formatKRW(summary.totalIncome)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {report.savingsRate !== null
                    ? `수지율 ${report.savingsRate}%`
                    : "수입 없음"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0C1019]">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  순현금흐름
                </span>
                <p
                  className={`font-mono-num mt-1 text-base font-bold ${
                    summary.netFlow >= 0
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatKRW(summary.netFlow, true)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  무지출 {report.noSpendDays}일
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0C1019]">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  예산 사용률
                </span>
                <p className="font-mono-num mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {summary.budgetRatio}%
                </p>
                <p className="font-mono-num mt-0.5 text-[11px] text-slate-400">
                  일 평균 {formatKRW(summary.avgDailyExpense)}
                </p>
              </div>
            </div>

            {/* Auto Insights */}
            {report.insights.length > 0 && (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/6 p-4 dark:border-blue-500/25 dark:bg-blue-500/10">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  월간 결산 인사이트
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {report.insights.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-blue-500" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Category Breakdown + Top Expenses 2-Col */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Expense Categories */}
              <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <h4 className="mb-3 text-xs font-bold text-slate-900 dark:text-white">
                  카테고리별 지출 비중
                </h4>
                {summary.categoryBreakdown.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    지출 내역이 없습니다.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {summary.categoryBreakdown.map((item) => (
                      <div key={item.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {item.label}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {item.count}건 · {item.percentage}%
                            </span>
                          </div>
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                            {formatKRW(item.amount)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, item.percentage)}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top 5 Expenses & Income Sources */}
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                  <h4 className="mb-3 text-xs font-bold text-slate-900 dark:text-white">
                    주요 지출 TOP 5
                  </h4>
                  {report.topExpenses.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      지출 내역이 없습니다.
                    </p>
                  ) : (
                    <ol className="space-y-2">
                      {report.topExpenses.map((tx, idx) => {
                        const cat = resolveCategory(
                          categories,
                          tx.category,
                          tx.type
                        );
                        return (
                          <li
                            key={tx.id}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                  {tx.memo}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {tx.date} · {cat.label}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono-num shrink-0 font-bold text-slate-900 dark:text-white">
                              {formatKRW(tx.amount)}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>

                {report.incomeBreakdown.length > 0 && (
                  <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                    <h4 className="mb-2.5 text-xs font-bold text-slate-900 dark:text-white">
                      수입원 구성
                    </h4>
                    <div className="space-y-1.5">
                      {report.incomeBreakdown.map((item) => (
                        <div
                          key={item.category}
                          className="flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {item.label}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {item.percentage}%
                            </span>
                          </div>
                          <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                            +{formatKRW(item.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Transaction Ledger Preview */}
            <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
              <div className="mb-2.5 flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  {report.monthLabel} 전체 거래 내역 ({report.monthTransactions.length}건)
                </h4>
                <span className="text-[11px] text-slate-400">
                  PDF·CSV·마크다운 내보내기에 전체 포함
                </span>
              </div>
              {report.monthTransactions.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  선택한 월에 기록된 내역이 없습니다.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-white text-[11px] text-slate-400 dark:bg-[#111622]">
                      <tr className="border-b border-slate-200/80 dark:border-slate-800">
                        <th className="py-2 font-semibold">날짜</th>
                        <th className="py-2 font-semibold">카테고리</th>
                        <th className="py-2 font-semibold">메모</th>
                        <th className="py-2 text-right font-semibold">금액</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {report.monthTransactions.map((tx) => {
                        const cat = resolveCategory(
                          categories,
                          tx.category,
                          tx.type
                        );
                        return (
                          <tr key={tx.id}>
                            <td className="font-mono-num py-2 text-slate-500 dark:text-slate-400">
                              {tx.date.slice(5)}
                            </td>
                            <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                              {cat.label}
                            </td>
                            <td className="max-w-[200px] truncate py-2 text-slate-900 dark:text-slate-100">
                              {tx.memo}
                            </td>
                            <td
                              className={`font-mono-num py-2 text-right font-semibold ${
                                tx.type === "income"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-slate-900 dark:text-white"
                              }`}
                            >
                              {tx.type === "income" ? "+" : "-"}
                              {formatKRW(tx.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated A4 Print / PDF Sheet (only visible when printing) */}
      <article className="print-report-sheet hidden bg-white text-slate-900">
        <header className="flex items-end justify-between border-b-2 border-slate-900 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-blue-600">
              SEM · MONTHLY FINANCIAL REPORT
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900">
              {report.monthLabel} 월간 재무 리포트
            </h1>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>생성일: {report.generatedAt}</p>
            <p>총 {summary.transactionCount}건 · 무지출 {report.noSpendDays}일</p>
          </div>
        </header>

        {/* Print KPI Strip */}
        <section className="mt-5 grid grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-[10px] font-semibold text-slate-500">총 지출</p>
            <p className="font-mono-num mt-1 text-base font-bold text-slate-900">
              {formatKRW(summary.totalExpense)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-[10px] font-semibold text-slate-500">총 수입</p>
            <p className="font-mono-num mt-1 text-base font-bold text-emerald-700">
              {formatKRW(summary.totalIncome)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-[10px] font-semibold text-slate-500">순현금흐름</p>
            <p className="font-mono-num mt-1 text-base font-bold text-blue-700">
              {formatKRW(summary.netFlow, true)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-[10px] font-semibold text-slate-500">월 예산 사용률</p>
            <p className="font-mono-num mt-1 text-base font-bold text-slate-900">
              {summary.budgetRatio}% ({formatKRW(report.monthlyBudget)})
            </p>
          </div>
        </section>

        {/* Print Insights */}
        {report.insights.length > 0 && (
          <section className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <h2 className="text-xs font-bold text-slate-900">핵심 요약</h2>
            <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
              {report.insights.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Print Category Breakdown + Top 5 */}
        <section className="mt-5 grid grid-cols-2 gap-4 break-inside-avoid">
          <div className="rounded-lg border border-slate-200 p-3.5">
            <h2 className="mb-2.5 text-xs font-bold text-slate-900">
              카테고리별 지출
            </h2>
            {summary.categoryBreakdown.length === 0 ? (
              <p className="py-3 text-xs text-slate-400">지출 내역 없음</p>
            ) : (
              <table className="w-full text-xs">
                <tbody>
                  {summary.categoryBreakdown.map((item) => (
                    <tr
                      key={item.category}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="py-1.5 font-medium text-slate-800">
                        {item.label} ({item.count}건)
                      </td>
                      <td className="font-mono-num py-1.5 text-right text-slate-500">
                        {item.percentage}%
                      </td>
                      <td className="font-mono-num py-1.5 text-right font-bold text-slate-900">
                        {formatKRW(item.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-3.5">
            <h2 className="mb-2.5 text-xs font-bold text-slate-900">
              주요 지출 TOP 5
            </h2>
            {report.topExpenses.length === 0 ? (
              <p className="py-3 text-xs text-slate-400">지출 내역 없음</p>
            ) : (
              <table className="w-full text-xs">
                <tbody>
                  {report.topExpenses.map((tx, idx) => (
                    <tr
                      key={tx.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="py-1.5 text-slate-800">
                        {idx + 1}. {tx.memo}
                      </td>
                      <td className="font-mono-num py-1.5 text-right text-slate-500">
                        {tx.date.slice(5)}
                      </td>
                      <td className="font-mono-num py-1.5 text-right font-bold text-slate-900">
                        {formatKRW(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Print Full Transaction Table */}
        <section className="mt-6">
          <h2 className="mb-2 text-xs font-bold text-slate-900">
            전체 거래 내역 ({report.monthTransactions.length}건)
          </h2>
          {report.monthTransactions.length === 0 ? (
            <p className="py-4 text-xs text-slate-400">
              선택한 월에 기록된 거래 내역이 없습니다.
            </p>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-left text-[11px] text-slate-600">
                  <th className="px-2 py-1.5">날짜</th>
                  <th className="px-2 py-1.5">구분</th>
                  <th className="px-2 py-1.5">카테고리</th>
                  <th className="px-2 py-1.5">메모</th>
                  <th className="px-2 py-1.5 text-right">금액</th>
                </tr>
              </thead>
              <tbody>
                {report.monthTransactions.map((tx) => {
                  const cat = resolveCategory(categories, tx.category, tx.type);
                  return (
                    <tr
                      key={tx.id}
                      className="break-inside-avoid border-b border-slate-100"
                    >
                      <td className="font-mono-num px-2 py-1.5 text-slate-600">
                        {tx.date}
                      </td>
                      <td className="px-2 py-1.5">
                        {tx.type === "income" ? "수입" : "지출"}
                      </td>
                      <td className="px-2 py-1.5">{cat.label}</td>
                      <td className="px-2 py-1.5 font-medium text-slate-900">
                        {tx.memo}
                      </td>
                      <td className="font-mono-num px-2 py-1.5 text-right font-semibold">
                        {tx.type === "income" ? "+" : "-"}
                        {formatKRW(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </article>
    </>
  );
}
