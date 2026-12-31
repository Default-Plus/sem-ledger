import type {
  CategoryId,
  CategoryMeta,
  ParsedEntry,
  TransactionType,
} from "@/types/ledger";
import {
  DEFAULT_CATEGORIES,
  getDefaultCategory,
  resolveCategory,
} from "./categories";
import { formatShortDate, toDateString } from "./format";

interface AmountMatch {
  amount: number;
  sign: "+" | "-" | null;
  matchedText: string;
  index: number;
}

function buildSafeDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  // Prevent silent JS Date overflow (e.g. Feb 30 -> Mar 2)
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

function resolveYearForMonthDay(month: number, day: number, now: Date): Date | null {
  const currentYear = now.getFullYear();
  const candidate = buildSafeDate(currentYear, month, day);
  if (!candidate) return null;

  // If the parsed date is > 180 days in the future (e.g. typing "12/28" on Jan 2),
  // assume the user meant the previous calendar year.
  const diffDays =
    (candidate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
  if (diffDays > 180) {
    return buildSafeDate(currentYear - 1, month, day) ?? candidate;
  }
  return candidate;
}

function parseKoreanDate(
  input: string,
  now: Date
): { date: string; cleaned: string } {
  let cleaned = input;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Relative Korean keywords
  if (/(?:^|\s)(그저께|엊그제|그제)(?=\s|$)/.test(cleaned)) {
    target.setDate(target.getDate() - 2);
    cleaned = cleaned.replace(/(?:^|\s)(그저께|엊그제|그제)(?=\s|$)/, " ");
    return { date: toDateString(target), cleaned };
  }

  if (/(?:^|\s)어제(?=\s|$)/.test(cleaned)) {
    target.setDate(target.getDate() - 1);
    cleaned = cleaned.replace(/(?:^|\s)어제(?=\s|$)/, " ");
    return { date: toDateString(target), cleaned };
  }

  if (/(?:^|\s)오늘(?=\s|$)/.test(cleaned)) {
    cleaned = cleaned.replace(/(?:^|\s)오늘(?=\s|$)/, " ");
    return { date: toDateString(target), cleaned };
  }

  // Explicit MM월 DD일
  const korMonthDay = cleaned.match(/(?:^|\s)(\d{1,2})월\s*(\d{1,2})일(?=\s|$)/);
  if (korMonthDay) {
    const m = Number(korMonthDay[1]);
    const d = Number(korMonthDay[2]);
    const dt = resolveYearForMonthDay(m, d, now);
    if (dt) {
      cleaned = cleaned.replace(korMonthDay[0], " ");
      return { date: toDateString(dt), cleaned };
    }
  }

  // Explicit MM/DD
  const slashMonthDay = cleaned.match(
    /(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/
  );
  if (slashMonthDay) {
    const m = Number(slashMonthDay[1]);
    const d = Number(slashMonthDay[2]);
    const dt = resolveYearForMonthDay(m, d, now);
    if (dt) {
      cleaned = cleaned.replace(slashMonthDay[0], " ");
      return { date: toDateString(dt), cleaned };
    }
  }

  // Explicit DD일
  const onlyDay = cleaned.match(/(?:^|\s)(\d{1,2})일(?=\s|$)/);
  if (onlyDay) {
    const d = Number(onlyDay[1]);
    const dt = buildSafeDate(now.getFullYear(), now.getMonth() + 1, d);
    if (dt) {
      cleaned = cleaned.replace(onlyDay[0], " ");
      return { date: toDateString(dt), cleaned };
    }
  }

  return { date: toDateString(target), cleaned };
}

function extractAmount(input: string): AmountMatch | null {
  const candidates: (AmountMatch & { priority: number })[] = [];

  // 1. Compound Korean units: e.g. +18만5천원, 1만2천, 1만5000
  const compoundRegex =
    /(?:^|\s)([+-])?(\d+(?:\.\d+)?)만\s*(\d+(?:\.\d+)?)(천)?원?(?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = compoundRegex.exec(input)) !== null) {
    const sign = (m[1] as "+" | "-" | undefined) ?? null;
    const man = parseFloat(m[2]) * 10_000;
    const rest = m[4] ? parseFloat(m[3]) * 1_000 : parseFloat(m[3]);
    const amount = Math.round(man + rest);
    if (amount > 0) {
      candidates.push({
        amount,
        sign,
        matchedText: m[0].trim(),
        index: m.index,
        priority: 4,
      });
    }
  }

  // 2. Single Korean unit: e.g. 1.5만원, 25만, 5.5천원, +18.5만
  const unitRegex = /(?:^|\s)([+-])?(\d+(?:\.\d+)?)(만|천)원?(?=\s|$)/g;
  while ((m = unitRegex.exec(input)) !== null) {
    const sign = (m[1] as "+" | "-" | undefined) ?? null;
    const multiplier = m[3] === "만" ? 10_000 : 1_000;
    const amount = Math.round(parseFloat(m[2]) * multiplier);
    if (amount > 0) {
      candidates.push({
        amount,
        sign,
        matchedText: m[0].trim(),
        index: m.index,
        priority: 3,
      });
    }
  }

  // 3. Numeric with optional commas / 원: e.g. 4500, 9,500원, +180000, -12,000
  const numRegex = /(?:^|\s)([+-])?(\d{1,3}(?:,\d{3})+|\d+)(원)?(?=\s|$)/g;
  while ((m = numRegex.exec(input)) !== null) {
    const sign = (m[1] as "+" | "-" | undefined) ?? null;
    const rawNum = m[2].replace(/,/g, "");
    const amount = Number(rawNum);
    const hasWon = Boolean(m[3]);
    if (amount > 0 && Number.isFinite(amount)) {
      candidates.push({
        amount,
        sign,
        matchedText: m[0].trim(),
        index: m.index,
        priority: hasWon || sign ? 2 : 1,
      });
    }
  }

  if (candidates.length === 0) return null;

  // Prefer higher priority; on tie, prefer the last occurrence (natural Korean order: "투썸 아아 4500")
  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.index - a.index;
  });

  const best = candidates[0];
  return {
    amount: best.amount,
    sign: best.sign,
    matchedText: best.matchedText,
    index: best.index,
  };
}

function detectCategoryFromText(
  text: string,
  forcedType: TransactionType | null,
  categories: CategoryMeta[]
): { category: CategoryId; matchedKeyword: string | null; inferredType: TransactionType } {
  const lower = text.toLowerCase();

  // Check #tag first
  const tagMatch = text.match(/#([^\s]+)/);
  if (tagMatch) {
    const tag = tagMatch[1].toLowerCase();
    for (const cat of categories) {
      if (forcedType && cat.type !== forcedType) continue;
      if (
        cat.label.toLowerCase().includes(tag) ||
        cat.shortLabel.toLowerCase().includes(tag) ||
        cat.keywords.some((kw) => kw.toLowerCase() === tag)
      ) {
        return {
          category: cat.id,
          matchedKeyword: `#${tagMatch[1]}`,
          inferredType: cat.type,
        };
      }
    }
  }

  let bestExpense: { id: CategoryId; keyword: string; score: number } | null =
    null;
  let bestIncome: { id: CategoryId; keyword: string; score: number } | null =
    null;

  for (const cat of categories) {
    // Also allow matching the category's own label/shortLabel directly
    const searchable = [cat.label, cat.shortLabel, ...cat.keywords];
    for (const kw of searchable) {
      const kwLower = kw.trim().toLowerCase();
      if (!kwLower) continue;
      if (lower.includes(kwLower)) {
        const score = kwLower.length;
        if (cat.type === "expense") {
          if (!bestExpense || score > bestExpense.score) {
            bestExpense = { id: cat.id, keyword: kw, score };
          }
        } else {
          if (!bestIncome || score > bestIncome.score) {
            bestIncome = { id: cat.id, keyword: kw, score };
          }
        }
      }
    }
  }

  if (forcedType === "income") {
    if (bestIncome) {
      return {
        category: bestIncome.id,
        matchedKeyword: bestIncome.keyword,
        inferredType: "income",
      };
    }
    return {
      category: getDefaultCategory("income"),
      matchedKeyword: null,
      inferredType: "income",
    };
  }

  if (forcedType === "expense") {
    if (bestExpense) {
      return {
        category: bestExpense.id,
        matchedKeyword: bestExpense.keyword,
        inferredType: "expense",
      };
    }
    return {
      category: getDefaultCategory("expense"),
      matchedKeyword: null,
      inferredType: "expense",
    };
  }

  // No forced sign: expense wins on equal keyword length tie (e.g. "알바 점심 9500" -> expense)
  if (bestIncome && (!bestExpense || bestIncome.score > bestExpense.score)) {
    return {
      category: bestIncome.id,
      matchedKeyword: bestIncome.keyword,
      inferredType: "income",
    };
  }

  if (bestExpense) {
    return {
      category: bestExpense.id,
      matchedKeyword: bestExpense.keyword,
      inferredType: "expense",
    };
  }

  return {
    category: getDefaultCategory("expense"),
    matchedKeyword: null,
    inferredType: "expense",
  };
}

/**
 * Parses a Korean natural-language quick ledger entry in 0ms client-side.
 * Examples:
 *  - "투썸 아아 4500"
 *  - "어제 초밥 1.8만"
 *  - "+18.5만 주말알바"
 *  - "11/24 넷플릭스 13500"
 */
export function parseQuickEntry(
  rawInput: string,
  categories: CategoryMeta[] = DEFAULT_CATEGORIES,
  referenceDate: Date = new Date()
): ParsedEntry {
  const trimmed = rawInput.trim();
  const defaultDate = toDateString(referenceDate);

  if (!trimmed) {
    return {
      valid: false,
      type: "expense",
      amount: 0,
      category: "etc_expense",
      memo: "",
      date: defaultDate,
      dateLabel: formatShortDate(defaultDate),
      matchedKeyword: null,
      hasExplicitType: false,
    };
  }

  // Step 1: Parse date first so date numbers aren't parsed as amounts
  const { date, cleaned: withoutDate } = parseKoreanDate(
    trimmed,
    referenceDate
  );

  // Step 2: Check explicit leading sign or income/expense keywords
  let forcedType: TransactionType | null = null;
  let working = withoutDate;

  if (/^\+\s*/.test(working)) {
    forcedType = "income";
  } else if (/^-\s*/.test(working)) {
    forcedType = "expense";
  } else if (/(?:^|\s)(수입|입금)(?=\s|$)/.test(working)) {
    forcedType = "income";
  } else if (/(?:^|\s)(지출|소비)(?=\s|$)/.test(working)) {
    forcedType = "expense";
  }

  // Step 3: Extract amount
  const amountMatch = extractAmount(working);
  if (amountMatch?.sign === "+") {
    forcedType = "income";
  } else if (amountMatch?.sign === "-") {
    forcedType = "expense";
  }

  if (amountMatch) {
    // Remove only the matched amount occurrence
    const escaped = amountMatch.matchedText.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );
    working = working.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`), " ");
  }

  // Step 4: Detect category & type from remaining text
  const { category, matchedKeyword, inferredType } = detectCategoryFromText(
    working,
    forcedType,
    categories
  );

  // Step 5: Clean memo
  const cleanedMemo = working
    .replace(/#[^\s]+/g, " ")
    .replace(/^[+-]\s*/, "")
    .replace(/(?:^|\s)(수입|지출)(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const finalType = forcedType ?? inferredType;
  const resolvedCat = resolveCategory(categories, category, finalType);
  const finalMemo = cleanedMemo || resolvedCat.label;

  return {
    valid: Boolean(amountMatch && amountMatch.amount > 0),
    type: finalType,
    amount: amountMatch?.amount ?? 0,
    category,
    memo: finalMemo,
    date,
    dateLabel: formatShortDate(date),
    matchedKeyword,
    hasExplicitType: forcedType !== null,
  };
}
