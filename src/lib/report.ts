import type { CategoryId, CategoryMeta, Transaction } from "@/types/ledger";
import {
  computeMonthlySummary,
  type CategoryBreakdownItem,
  type MonthlySummary,
} from "./analytics";
import { DEFAULT_CATEGORIES, resolveCategory } from "./categories";
import {
  formatKRW,
  formatMonthLabel,
  getDaysInMonth,
  toDateString,
  toMonthKey,
} from "./format";

export interface MonthlyReportData {
  monthKey: string;
  monthLabel: string;
  generatedAt: string;
  summary: MonthlySummary;
  monthlyBudget: number;
  savingsRate: number | null;
  noSpendDays: number;
  elapsedDays: number;
  peakSpendingDay: { date: string; day: number; amount: number } | null;
  topExpenses: Transaction[];
  incomeBreakdown: CategoryBreakdownItem[];
  monthTransactions: Transaction[];
  insights: string[];
}

export function getAvailableMonths(
  transactions: Transaction[],
  now: Date = new Date()
): string[] {
  const set = new Set<string>([toMonthKey(now)]);
  for (const tx of transactions) {
    if (tx.date.length >= 7) {
      set.add(tx.date.slice(0, 7));
    }
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function buildMonthlyReport(
  allTransactions: Transaction[],
  monthKey: string,
  monthlyBudget: number,
  categories: CategoryMeta[] = DEFAULT_CATEGORIES,
  now: Date = new Date()
): MonthlyReportData {
  const summary = computeMonthlySummary(
    allTransactions,
    monthKey,
    monthlyBudget,
    categories,
    now
  );

  const monthTransactions = allTransactions
    .filter((tx) => tx.date.startsWith(monthKey))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const daysInMonth = getDaysInMonth(monthKey);
  const currentMonthKey = toMonthKey(now);
  const elapsedDays =
    monthKey === currentMonthKey
      ? now.getDate()
      : monthKey < currentMonthKey
        ? daysInMonth
        : 0;

  let noSpendDays = 0;
  let peakSpendingDay: { date: string; day: number; amount: number } | null =
    null;

  for (const pt of summary.dailySeries) {
    if (pt.day <= elapsedDays && pt.expense === 0) {
      noSpendDays++;
    }
    if (
      pt.expense > 0 &&
      (!peakSpendingDay || pt.expense > peakSpendingDay.amount)
    ) {
      peakSpendingDay = { date: pt.date, day: pt.day, amount: pt.expense };
    }
  }

  const savingsRate =
    summary.totalIncome > 0
      ? Math.round(
          ((summary.totalIncome - summary.totalExpense) / summary.totalIncome) *
            100
        )
      : null;

  const topExpenses = monthTransactions
    .filter((tx) => tx.type === "expense")
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const incomeTotals = new Map<CategoryId, { amount: number; count: number }>();
  for (const tx of monthTransactions) {
    if (tx.type !== "income") continue;
    const prev = incomeTotals.get(tx.category) ?? { amount: 0, count: 0 };
    incomeTotals.set(tx.category, {
      amount: prev.amount + tx.amount,
      count: prev.count + 1,
    });
  }

  const incomeBreakdown: CategoryBreakdownItem[] = Array.from(
    incomeTotals.entries()
  )
    .map(([category, { amount, count }]) => {
      const meta = resolveCategory(categories, category, "income");
      return {
        category: meta.id,
        label: meta.label,
        shortLabel: meta.shortLabel,
        color: meta.color,
        amount,
        percentage:
          summary.totalIncome > 0
            ? Math.round((amount / summary.totalIncome) * 1000) / 10
            : 0,
        count,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Rule-based analytical insights (0ms, zero external API — neutral & constructive, no budget-overspend nagging)
  const insights: string[] = [];

  if (summary.categoryBreakdown.length > 0) {
    const top = summary.categoryBreakdown[0];
    if (summary.categoryBreakdown.length >= 2) {
      const second = summary.categoryBreakdown[1];
      const topTwoPct = Math.round((top.percentage + second.percentage) * 10) / 10;
      insights.push(
        `지출 비중 1위는 ${top.label}(${top.percentage}%, ${formatKRW(top.amount)} · ${top.count}건)이며, 상위 2개 항목(${top.label}·${second.label})이 전체의 ${topTwoPct}%를 차지했습니다.`
      );
    } else {
      insights.push(
        `가장 지출 비중이 높은 항목은 ${top.label}(${top.percentage}%, ${formatKRW(top.amount)} · ${top.count}건)입니다.`
      );
    }
  }

  if (summary.expenseDeltaPct !== null) {
    if (summary.expenseDeltaPct < 0) {
      insights.push(
        `전월(${formatKRW(summary.prevMonthExpense)}) 대비 지출이 ${Math.abs(summary.expenseDeltaPct)}% 감소했습니다.`
      );
    } else if (summary.expenseDeltaPct > 0) {
      insights.push(
        `전월(${formatKRW(summary.prevMonthExpense)}) 대비 지출이 ${summary.expenseDeltaPct}% 증가했습니다.`
      );
    } else {
      insights.push(`전월과 동일한 수준의 지출을 유지하고 있습니다.`);
    }
  }

  // Weekend vs Weekday average spending pattern
  if (elapsedDays > 0 && summary.totalExpense > 0) {
    let weekdaySpend = 0;
    let weekdayCount = 0;
    let weekendSpend = 0;
    let weekendCount = 0;

    for (const pt of summary.dailySeries) {
      if (pt.day > elapsedDays) break;
      const [y, m, d] = pt.date.split("-").map(Number);
      const dow = new Date(y, m - 1, d).getDay();
      if (dow === 0 || dow === 6) {
        weekendSpend += pt.expense;
        weekendCount++;
      } else {
        weekdaySpend += pt.expense;
        weekdayCount++;
      }
    }

    const avgWeekday = weekdayCount > 0 ? Math.round(weekdaySpend / weekdayCount) : 0;
    const avgWeekend = weekendCount > 0 ? Math.round(weekendSpend / weekendCount) : 0;

    if (avgWeekday > 0 && avgWeekend > 0) {
      if (avgWeekend >= avgWeekday * 1.25) {
        const ratio = (avgWeekend / avgWeekday).toFixed(1);
        insights.push(
          `주말 일 평균 지출(${formatKRW(avgWeekend)})이 평일(${formatKRW(avgWeekday)})보다 ${ratio}배 높았습니다.`
        );
      } else if (avgWeekday >= avgWeekend * 1.25) {
        const ratio = (avgWeekday / avgWeekend).toFixed(1);
        insights.push(
          `평일 일 평균 지출(${formatKRW(avgWeekday)})이 주말(${formatKRW(avgWeekend)})보다 ${ratio}배 높았습니다.`
        );
      }
    }
  }

  if (savingsRate !== null && summary.netFlow > 0) {
    insights.push(
      `총 수입(${formatKRW(summary.totalIncome)}) 중 ${savingsRate}%(+${formatKRW(summary.netFlow)})를 순저축으로 남겼습니다.`
    );
  }

  if (elapsedDays > 0) {
    const peakText = peakSpendingDay
      ? ` 최대 지출일은 ${peakSpendingDay.day}일(${formatKRW(peakSpendingDay.amount)})입니다.`
      : "";
    insights.push(
      `경과 ${elapsedDays}일 중 무지출 데이는 ${noSpendDays}일이며, 일 평균 ${formatKRW(summary.avgDailyExpense)}을 지출했습니다.${peakText}`
    );
  }

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    generatedAt: toDateString(now),
    summary,
    monthlyBudget,
    savingsRate,
    noSpendDays,
    elapsedDays,
    peakSpendingDay,
    topExpenses,
    incomeBreakdown,
    monthTransactions,
    insights,
  };
}

export function monthlyReportToMarkdown(
  report: MonthlyReportData,
  categories: CategoryMeta[] = DEFAULT_CATEGORIES
): string {
  const { summary } = report;
  const lines: string[] = [];

  lines.push(`# ${report.monthLabel} 월간 재무 리포트 (Sem)`);
  lines.push(`> 생성일: ${report.generatedAt} · 총 ${summary.transactionCount}건 기록`);
  lines.push("");

  lines.push("## 1. 핵심 요약");
  lines.push("| 항목 | 금액 / 지표 |");
  lines.push("| :--- | ---: |");
  lines.push(`| **총 지출** | ${formatKRW(summary.totalExpense)} |`);
  lines.push(`| **총 수입** | ${formatKRW(summary.totalIncome)} |`);
  lines.push(`| **순현금흐름** | ${formatKRW(summary.netFlow, true)} |`);
  lines.push(`| **일 평균 지출** | ${formatKRW(summary.avgDailyExpense)} |`);
  lines.push(`| **무지출 데이** | ${report.noSpendDays}일 / ${report.elapsedDays}일 |`);
  if (report.savingsRate !== null) {
    lines.push(`| **수지율** | ${report.savingsRate}% |`);
  }
  lines.push("");

  if (report.insights.length > 0) {
    lines.push("## 2. 핵심 인사이트");
    for (const insight of report.insights) {
      lines.push(`- ${insight}`);
    }
    lines.push("");
  }

  if (summary.categoryBreakdown.length > 0) {
    lines.push("## 3. 카테고리별 지출");
    lines.push("| 카테고리 | 건수 | 비중 | 금액 |");
    lines.push("| :--- | ---: | ---: | ---: |");
    for (const item of summary.categoryBreakdown) {
      lines.push(
        `| ${item.label} | ${item.count}건 | ${item.percentage}% | ${formatKRW(item.amount)} |`
      );
    }
    lines.push("");
  }

  if (report.incomeBreakdown.length > 0) {
    lines.push("## 4. 수입원 구성");
    lines.push("| 카테고리 | 건수 | 비중 | 금액 |");
    lines.push("| :--- | ---: | ---: | ---: |");
    for (const item of report.incomeBreakdown) {
      lines.push(
        `| ${item.label} | ${item.count}건 | ${item.percentage}% | +${formatKRW(item.amount)} |`
      );
    }
    lines.push("");
  }

  if (report.topExpenses.length > 0) {
    lines.push("## 5. 주요 지출 TOP 5");
    report.topExpenses.forEach((tx, idx) => {
      const cat = resolveCategory(categories, tx.category, tx.type).label;
      lines.push(
        `${idx + 1}. **${tx.memo}** (${cat}, ${tx.date}) — ${formatKRW(tx.amount)}`
      );
    });
    lines.push("");
  }

  lines.push("## 6. 전체 거래 내역");
  if (report.monthTransactions.length === 0) {
    lines.push("- 기록된 거래 내역이 없습니다.");
  } else {
    lines.push("| 날짜 | 구분 | 카테고리 | 메모 | 금액 |");
    lines.push("| :--- | :---: | :--- | :--- | ---: |");
    for (const tx of report.monthTransactions) {
      const cat = resolveCategory(categories, tx.category, tx.type).label;
      const typeLabel = tx.type === "income" ? "수입" : "지출";
      const signed =
        tx.type === "income"
          ? `+${formatKRW(tx.amount)}`
          : `-${formatKRW(tx.amount)}`;
      lines.push(
        `| ${tx.date} | ${typeLabel} | ${cat} | ${tx.memo.replace(/\|/g, "\\|")} | ${signed} |`
      );
    }
  }

  return lines.join("\n");
}

function csvCell(val: string | number): string {
  const str = String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function monthlyReportToCSV(
  report: MonthlyReportData,
  categories: CategoryMeta[] = DEFAULT_CATEGORIES
): string {
  const { summary } = report;
  const rows: string[] = [];

  rows.push([`[Sem 월간 재무 리포트]`, report.monthLabel, `생성일: ${report.generatedAt}`].map(csvCell).join(","));
  rows.push("");
  rows.push(["구분", "금액/수치", "비고"].map(csvCell).join(","));
  rows.push(["총 지출", summary.totalExpense, summary.expenseDeltaPct !== null ? `전월 대비 ${summary.expenseDeltaPct}%` : ""].map(csvCell).join(","));
  rows.push(["총 수입", summary.totalIncome, report.savingsRate !== null ? `수지율 ${report.savingsRate}%` : ""].map(csvCell).join(","));
  rows.push(["순현금흐름", summary.netFlow, ""].map(csvCell).join(","));
  rows.push(["일 평균 지출", summary.avgDailyExpense, `무지출 데이 ${report.noSpendDays}일`].map(csvCell).join(","));
  rows.push("");

  rows.push(["[카테고리별 지출 집계]"].map(csvCell).join(","));
  rows.push(["카테고리", "건수", "비중(%)", "금액"].map(csvCell).join(","));
  for (const item of summary.categoryBreakdown) {
    rows.push([item.label, item.count, item.percentage, item.amount].map(csvCell).join(","));
  }
  rows.push("");

  rows.push(["[상세 거래 내역]"].map(csvCell).join(","));
  rows.push(["날짜", "구분", "카테고리", "금액", "메모"].map(csvCell).join(","));
  for (const tx of report.monthTransactions) {
    const cat = resolveCategory(categories, tx.category, tx.type).label;
    const typeLabel = tx.type === "income" ? "수입" : "지출";
    rows.push([tx.date, typeLabel, cat, tx.amount, tx.memo].map(csvCell).join(","));
  }

  return "\uFEFF" + rows.join("\n");
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

/**
 * Pure client-side HTML5 Canvas renderer (zero external deps, crisp 2x PNG)
 * Generates an obsidian fintech monthly summary card (1080 x 1350).
 */
export async function renderReportSummaryCardPng(
  report: MonthlyReportData
): Promise<Blob> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback font stack
    }
  }

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D 컨텍스트를 생성하지 못했습니다.");
  }

  const fontStack =
    '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Segoe UI", "Malgun Gothic", sans-serif';

  // 1. Obsidian Dark Background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, "#101727");
  bgGrad.addColorStop(0.5, "#090D16");
  bgGrad.addColorStop(1, "#06080F");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle top-left blue ambient glow
  const glow = ctx.createRadialGradient(220, 140, 20, 220, 140, 560);
  glow.addColorStop(0, "rgba(59, 130, 246, 0.16)");
  glow.addColorStop(1, "rgba(59, 130, 246, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const PAD = 72;

  // 2. Top Brand Row (AD3 Mini Logo + Sem + Tag)
  drawRoundedRect(ctx, PAD, 68, 56, 56, 16);
  ctx.fillStyle = "#0F172A";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // AD3 4-shape glyph inside 56x56 box
  ctx.fillStyle = "rgba(226,232,240,0.32)";
  ctx.beginPath();
  ctx.arc(PAD + 17, 68 + 20, 4.5, 0, Math.PI * 2);
  ctx.fill();

  drawRoundedRect(ctx, PAD + 25, 68 + 15.5, 19, 9, 4.5);
  ctx.fillStyle = "#F8FAFC";
  ctx.fill();

  drawRoundedRect(ctx, PAD + 12.5, 68 + 31.5, 19, 9, 4.5);
  ctx.fillStyle = "#3B82F6";
  ctx.fill();

  ctx.fillStyle = "#10B981";
  ctx.beginPath();
  ctx.arc(PAD + 39, 68 + 36, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = `700 30px ${fontStack}`;
  ctx.fillText("Sem", PAD + 74, 106);

  // Right Pill: MONTHLY REPORT
  drawRoundedRect(ctx, W - PAD - 216, 76, 216, 40, 20);
  ctx.fillStyle = "rgba(59, 130, 246, 0.14)";
  ctx.fill();
  ctx.strokeStyle = "rgba(59, 130, 246, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#60A5FA";
  ctx.font = `700 18px ${fontStack}`;
  ctx.textAlign = "center";
  ctx.fillText("MONTHLY REPORT", W - PAD - 108, 102);
  ctx.textAlign = "left";

  // 3. Report Title & Sub-caption
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 54px ${fontStack}`;
  ctx.fillText(`${report.monthLabel} 결산`, PAD, 212);

  ctx.fillStyle = "#94A3B8";
  ctx.font = `500 24px ${fontStack}`;
  ctx.fillText(
    `총 ${report.summary.transactionCount}건 기록  ·  무지출 ${report.noSpendDays}일  ·  일 평균 ${formatKRW(report.summary.avgDailyExpense)}`,
    PAD,
    258
  );

  // 4. 2x2 KPI Grid
  const cardW = (W - PAD * 2 - 24) / 2;
  const cardH = 152;
  const kpiTop = 304;
  const { summary } = report;

  const kpis = [
    {
      label: "이번 달 총 지출",
      value: formatKRW(summary.totalExpense),
      valueColor: "#FFFFFF",
      sub:
        summary.expenseDeltaPct !== null
          ? `전월 대비 ${summary.expenseDeltaPct > 0 ? "+" : ""}${summary.expenseDeltaPct}%`
          : "전월 비교 내역 없음",
      subColor:
        summary.expenseDeltaPct !== null && summary.expenseDeltaPct <= 0
          ? "#34D399"
          : "#F87171",
    },
    {
      label: "이번 달 총 수입",
      value: formatKRW(summary.totalIncome),
      valueColor: "#34D399",
      sub:
        report.savingsRate !== null
          ? `수지율 ${report.savingsRate}%`
          : "수입 내역 없음",
      subColor: "#94A3B8",
    },
    {
      label: "순현금흐름",
      value: formatKRW(summary.netFlow, true),
      valueColor: summary.netFlow >= 0 ? "#60A5FA" : "#FB7185",
      sub: summary.netFlow >= 0 ? "흑자 마감" : "적자 주의",
      subColor: "#94A3B8",
    },
    {
      label: "일 평균 · 무지출",
      value: formatKRW(summary.avgDailyExpense),
      valueColor: "#FFFFFF",
      sub: `무지출 ${report.noSpendDays}일 / 경과 ${report.elapsedDays}일`,
      subColor: "#34D399",
    },
  ];

  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = PAD + col * (cardW + 24);
    const y = kpiTop + row * (cardH + 20);

    drawRoundedRect(ctx, x, y, cardW, cardH, 24);
    ctx.fillStyle = "rgba(17, 22, 34, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 20px ${fontStack}`;
    ctx.fillText(kpi.label, x + 28, y + 44);

    ctx.fillStyle = kpi.valueColor;
    ctx.font = `800 38px ${fontStack}`;
    ctx.fillText(truncateCanvasText(ctx, kpi.value, cardW - 56), x + 28, y + 96);

    ctx.fillStyle = kpi.subColor;
    ctx.font = `600 19px ${fontStack}`;
    ctx.fillText(truncateCanvasText(ctx, kpi.sub, cardW - 56), x + 28, y + 130);
  });

  // 5. Category Breakdown Card
  const catY = 660;
  const catH = 380;
  drawRoundedRect(ctx, PAD, catY, W - PAD * 2, catH, 26);
  ctx.fillStyle = "rgba(17, 22, 34, 0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = `700 24px ${fontStack}`;
  ctx.fillText("카테고리별 지출 TOP 5", PAD + 32, catY + 50);

  const topCats = summary.categoryBreakdown.slice(0, 5);
  if (topCats.length === 0) {
    ctx.fillStyle = "#64748B";
    ctx.font = `500 22px ${fontStack}`;
    ctx.fillText("기록된 지출 내역이 없습니다.", PAD + 32, catY + 120);
  } else {
    const barMaxW = W - PAD * 2 - 64;
    topCats.forEach((cat, idx) => {
      const rowY = catY + 96 + idx * 54;
      // Color dot
      ctx.fillStyle = cat.color;
      ctx.beginPath();
      ctx.arc(PAD + 40, rowY, 7, 0, Math.PI * 2);
      ctx.fill();

      // Label + %
      ctx.fillStyle = "#E2E8F0";
      ctx.font = `600 21px ${fontStack}`;
      ctx.fillText(`${cat.label}  ${cat.percentage}%`, PAD + 60, rowY + 7);

      // Right Amount
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 21px ${fontStack}`;
      ctx.textAlign = "right";
      ctx.fillText(formatKRW(cat.amount), W - PAD - 32, rowY + 7);
      ctx.textAlign = "left";

      // Progress track
      drawRoundedRect(ctx, PAD + 32, rowY + 18, barMaxW, 10, 5);
      ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
      ctx.fill();

      const fillW = Math.max(12, (barMaxW * Math.min(100, cat.percentage)) / 100);
      drawRoundedRect(ctx, PAD + 32, rowY + 18, fillW, 10, 5);
      ctx.fillStyle = cat.color;
      ctx.fill();
    });
  }

  // 6. Key Insights Card
  const insY = 1064;
  const insH = 180;
  drawRoundedRect(ctx, PAD, insY, W - PAD * 2, insH, 24);
  ctx.fillStyle = "rgba(59, 130, 246, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(59, 130, 246, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#60A5FA";
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText("SUMMARY INSIGHTS", PAD + 30, insY + 42);

  const lines = report.insights.slice(0, 3);
  lines.forEach((line, idx) => {
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `500 20px ${fontStack}`;
    ctx.fillText(
      truncateCanvasText(ctx, `• ${line}`, W - PAD * 2 - 60),
      PAD + 30,
      insY + 84 + idx * 36
    );
  });

  // 7. Footer
  ctx.fillStyle = "#475569";
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText("sem-ledger.vercel.app  ·  Local-First Personal Ledger", PAD, H - 46);
  ctx.textAlign = "right";
  ctx.fillText(`Generated ${report.generatedAt}`, W - PAD, H - 46);
  ctx.textAlign = "left";

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG 이미지 생성에 실패했습니다."));
    }, "image/png");
  });
}
