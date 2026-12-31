"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  CornerDownLeft,
  Plus,
  Settings2,
  Tag,
  X,
} from "lucide-react";
import type {
  CategoryId,
  CategoryMeta,
  Transaction,
  TransactionType,
} from "@/types/ledger";
import {
  getCategoriesByType,
  getCategoryBadgeStyle,
  getDefaultCategory,
  resolveCategory,
} from "@/lib/categories";
import { formatKRW, toDateString } from "@/lib/format";
import { parseQuickEntry } from "@/lib/parser";

interface QuickEntryBarProps {
  categories: CategoryMeta[];
  transactions: Transaction[];
  selectedDate?: string;
  variant?: "desktop" | "mobile-dock";
  onAdd: (
    tx: Omit<Transaction, "id" | "createdAt" | "updatedAt">
  ) => Promise<Transaction>;
  onOpenManual: (prefillDate?: string) => void;
  onOpenCategoryManager: () => void;
}

const DEFAULT_EXAMPLES = [
  "투썸 아아 4500",
  "점심 국밥 9500",
  "지하철 1500",
  "어제 초밥 1.8만",
] as const;

function shortMonthDay(dateStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${m}/${d}`;
}

export function QuickEntryBar({
  categories,
  transactions,
  selectedDate,
  variant = "desktop",
  onAdd,
  onOpenManual,
  onOpenCategoryManager,
}: QuickEntryBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rawInput, setRawInput] = useState("");
  const [overrideType, setOverrideType] = useState<TransactionType | null>(null);
  const [overrideCategory, setOverrideCategory] = useState<CategoryId | null>(
    null
  );
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [useTodayOverride, setUseTodayOverride] = useState(false);

  const todayStr = useMemo(() => toDateString(new Date()), []);
  const targetDate =
    !useTodayOverride && selectedDate ? selectedDate : todayStr;
  const isCustomTargetDate = targetDate !== todayStr;

  // Reset today override when user selects a different calendar date
  useEffect(() => {
    setUseTodayOverride(false);
  }, [selectedDate]);

  // Support URL deep-link quick entry: /?q=투썸+아아+4500 (desktop handles or mobile dock when visible)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const isDesktopViewport = window.matchMedia("(min-width: 1024px)").matches;
    if (
      (variant === "desktop" && !isDesktopViewport) ||
      (variant === "mobile-dock" && isDesktopViewport)
    ) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const q = params.get("q")?.trim();
    if (q) {
      setRawInput(q);
      inputRef.current?.focus();
      params.delete("q");
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }, [variant]);

  // Global "/" shortcut on desktop
  useEffect(() => {
    if (variant !== "desktop") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (e.key === "/" && !isEditing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [variant]);

  // Frequent manual entries (exclude sample & auto-generated recurring)
  const smartSuggestions = useMemo(() => {
    const realTxs = transactions.filter(
      (tx) => !tx.id.startsWith("sample-") && !tx.id.startsWith("rec_")
    );
    if (realTxs.length < 3) {
      return { isSmart: false, chips: [...DEFAULT_EXAMPLES] };
    }

    const counts = new Map<
      string,
      { label: string; count: number; latest: number }
    >();
    for (const tx of realTxs) {
      const sign = tx.type === "income" ? "+" : "";
      const key = `${tx.type}|${tx.memo}|${tx.amount}`;
      const label = `${tx.memo} ${sign}${tx.amount}`;
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
        prev.latest = Math.max(prev.latest, tx.createdAt);
      } else {
        counts.set(key, { label, count: 1, latest: tx.createdAt });
      }
    }

    const top = Array.from(counts.values())
      .sort((a, b) => b.count - a.count || b.latest - a.latest)
      .slice(0, 4)
      .map((item) => item.label);

    return {
      isSmart: top.length > 0,
      chips: top.length > 0 ? top : [...DEFAULT_EXAMPLES],
    };
  }, [transactions]);

  const parsed = useMemo(
    () => parseQuickEntry(rawInput, categories),
    [rawInput, categories]
  );

  // If user didn't explicitly type a date token (parser returned today), default to selected calendar date
  const effectiveDate =
    parsed.dateLabel === "오늘" && isCustomTargetDate
      ? targetDate
      : parsed.date;
  const effectiveDateLabel =
    parsed.dateLabel === "오늘" && isCustomTargetDate
      ? shortMonthDay(targetDate)
      : parsed.dateLabel;

  const effectiveType: TransactionType = overrideType ?? parsed.type;
  const effectiveCategory: CategoryId = useMemo(() => {
    if (overrideCategory) {
      const found = categories.find((c) => c.id === overrideCategory);
      if (found && found.type === effectiveType) return found.id;
    }
    const parsedCat = categories.find((c) => c.id === parsed.category);
    if (parsedCat && parsedCat.type === effectiveType) {
      return parsedCat.id;
    }
    return getDefaultCategory(effectiveType);
  }, [overrideCategory, parsed.category, effectiveType, categories]);

  const categoryMeta = resolveCategory(
    categories,
    effectiveCategory,
    effectiveType
  );
  const availableCategories = useMemo(
    () => getCategoriesByType(categories, effectiveType),
    [categories, effectiveType]
  );

  const handleInputChange = (val: string) => {
    setRawInput(val);
    if (!val.trim()) {
      setOverrideType(null);
      setOverrideCategory(null);
      setShowCatPicker(false);
    }
  };

  const handleToggleType = () => {
    const next: TransactionType =
      effectiveType === "expense" ? "income" : "expense";
    setOverrideType(next);
    setOverrideCategory(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.valid || submitting) return;

    setSubmitting(true);
    try {
      await onAdd({
        type: effectiveType,
        amount: parsed.amount,
        category: effectiveCategory,
        memo: parsed.memo,
        date: effectiveDate,
        rawInput: rawInput.trim(),
      });
      setRawInput("");
      setOverrideType(null);
      setOverrideCategory(null);
      setShowCatPicker(false);
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyExample = (example: string) => {
    setRawInput(example);
    setOverrideType(null);
    setOverrideCategory(null);
    setShowCatPicker(false);
    inputRef.current?.focus();
  };

  const previewStrip = rawInput.trim() ? (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-sub)] px-3 py-2 text-xs">
        <button
          type="button"
          onClick={handleToggleType}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold transition-opacity hover:opacity-85"
          style={{
            backgroundColor:
              effectiveType === "income"
                ? "var(--sem-inc-bg)"
                : "var(--sem-exp-bg)",
            color:
              effectiveType === "income" ? "var(--sem-inc)" : "var(--sem-exp)",
          }}
          title="클릭하여 수입/지출 전환"
        >
          {effectiveType === "income" ? (
            <ArrowDownLeft className="h-3 w-3" />
          ) : (
            <ArrowUpRight className="h-3 w-3" />
          )}
          {effectiveType === "income" ? "수입" : "지출"}
        </button>

        <span
          className="font-mono-num text-sm font-bold"
          style={{
            color: !parsed.valid
              ? "var(--sem-muted)"
              : effectiveType === "income"
                ? "var(--sem-inc)"
                : "var(--sem-text)",
          }}
        >
          {parsed.valid
            ? `${effectiveType === "income" ? "+" : "-"}${formatKRW(parsed.amount)}`
            : "금액 입력 (예: 4500, 1.5만)"}
        </span>

        <button
          type="button"
          onClick={() => setShowCatPicker((prev) => !prev)}
          style={getCategoryBadgeStyle(categoryMeta.color)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold transition-opacity hover:opacity-85"
          title="클릭하여 카테고리 변경"
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: categoryMeta.color }}
          />
          {categoryMeta.label}
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>

        <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--sem-card)] px-2 py-0.5 font-medium text-[var(--sem-muted)]">
          <Calendar className="h-3 w-3" />
          {effectiveDateLabel}
        </span>

        <span className="inline-flex items-center gap-1 text-[var(--sem-text)]">
          <Tag className="h-3 w-3 text-[var(--sem-muted)]" />
          <span className="max-w-[140px] truncate font-medium">
            {parsed.memo}
          </span>
        </span>
      </div>

      {showCatPicker && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-2">
          {availableCategories.map((cat) => {
            const active = cat.id === effectiveCategory;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setOverrideCategory(cat.id);
                  setShowCatPicker(false);
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-90"
                style={
                  active
                    ? {
                        backgroundColor: "var(--sem-sel-bg)",
                        color: "var(--sem-sel-fg)",
                      }
                    : {
                        backgroundColor: "var(--sem-sub)",
                        color: "var(--sem-text)",
                      }
                }
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--sem-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--sem-muted)] hover:text-[var(--sem-text)]"
          >
            <Settings2 className="h-3 w-3" />
            편집
          </button>
        </div>
      )}
    </div>
  ) : null;

  // =========================================================================
  // MOBILE BOTTOM THUMB-ZONE DOCK (Hoober 75% Thumb + Fitts's Law D -> 0)
  // =========================================================================
  if (variant === "mobile-dock") {
    return (
      <div
        aria-label="모바일 빠른 입력 독"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[var(--sem-border-strong)] bg-[var(--sem-hdr)] px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
      >
        <div className="mx-auto max-w-lg space-y-2">
          {previewStrip}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenManual(targetDate)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--sem-border)] bg-[var(--sem-card)] text-[var(--sem-muted)] active:scale-95"
              aria-label="상세 입력 열기"
              title="상세 입력"
            >
              <Plus className="h-4 w-4" />
            </button>

            <div className="relative flex flex-1 items-center rounded-full border border-[var(--sem-border-strong)] bg-[var(--sem-card)] px-3 transition-colors focus-within:border-[var(--sem-accent)]">
              <button
                type="button"
                onClick={() => setUseTodayOverride((v) => !v)}
                className="mr-1.5 shrink-0 rounded-full bg-[var(--sem-accent-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--sem-accent-text)]"
                title={
                  isCustomTargetDate
                    ? "탭하여 오늘 날짜로 전환"
                    : "선택된 날짜에 기록"
                }
              >
                {shortMonthDay(targetDate)}
              </button>
              <input
                ref={inputRef}
                type="text"
                value={rawInput}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder="점심 국밥 9500 · +18만 급여"
                className="h-11 w-full bg-transparent pr-6 text-sm font-medium text-[var(--sem-text)] placeholder:text-[var(--sem-muted)] focus:outline-none"
                autoComplete="off"
              />
              {rawInput && (
                <button
                  type="button"
                  onClick={() => handleInputChange("")}
                  className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-[var(--sem-muted)]"
                  aria-label="입력 지우기"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!parsed.valid || submitting}
              className="flex h-11 shrink-0 items-center justify-center rounded-full bg-[var(--sem-accent)] px-4 text-xs font-bold text-[var(--sem-accent-fg)] transition-all active:scale-95 disabled:opacity-35"
            >
              기록
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DESKTOP INLINE BENTO QUICK ENTRY (Zero Sparkles, Zero Slogan)
  // =========================================================================
  return (
    <section
      aria-label="빠른 입력"
      className="rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-3.5"
    >
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex flex-1 items-center rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3 transition-colors focus-within:border-[var(--sem-accent)]">
          {isCustomTargetDate && (
            <button
              type="button"
              onClick={() => setUseTodayOverride(true)}
              className="mr-2 inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--sem-accent-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--sem-accent-text)]"
              title="클릭하여 오늘 날짜로 변경"
            >
              {shortMonthDay(targetDate)}
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={rawInput}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={`${shortMonthDay(targetDate)} 빠른 입력 · 예: 점심 국밥 9500, +18.5만 급여`}
            className="h-10 w-full bg-transparent pr-10 text-sm font-medium text-[var(--sem-text)] placeholder:text-[var(--sem-muted)] focus:outline-none"
            autoComplete="off"
          />
          <div className="absolute right-2 flex items-center gap-1">
            {rawInput ? (
              <button
                type="button"
                onClick={() => handleInputChange("")}
                className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
                aria-label="입력 지우기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="rounded-md bg-[var(--sem-sub)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--sem-muted)]">
                /
              </kbd>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={!parsed.valid || submitting}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--sem-accent)] px-3.5 text-xs font-bold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <span>기록</span>
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </form>

      <div className="mt-2.5">
        {previewStrip ?? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--sem-muted)]">
                {smartSuggestions.isSmart ? "자주 씀" : "예시"}
              </span>
              {smartSuggestions.chips.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => handleApplyExample(example)}
                  className="rounded-full bg-[var(--sem-sub)] px-2.5 py-1 text-[11px] font-medium text-[var(--sem-muted)] transition-colors hover:text-[var(--sem-text)]"
                >
                  {example}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenManual(targetDate)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--sem-muted)] transition-colors hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
            >
              <Plus className="h-3.5 w-3.5" />
              상세 입력
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
