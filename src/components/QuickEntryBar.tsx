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
  Sparkles,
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
import { formatKRW } from "@/lib/format";
import { parseQuickEntry } from "@/lib/parser";

interface QuickEntryBarProps {
  categories: CategoryMeta[];
  transactions: Transaction[];
  onAdd: (
    tx: Omit<Transaction, "id" | "createdAt" | "updatedAt">
  ) => Promise<Transaction>;
  onOpenManual: () => void;
  onOpenCategoryManager: () => void;
}

const DEFAULT_EXAMPLES = [
  "투썸 아아 4500",
  "점심 국밥 9500",
  "지하철 1500",
  "어제 초밥 1.8만",
  "+18.5만 급여",
] as const;

export function QuickEntryBar({
  categories,
  transactions,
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

  // Support URL deep-link quick entry: /?q=투썸+아아+4500 (Samsung Routines / Shortcuts)
  useEffect(() => {
    if (typeof window === "undefined") return;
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
  }, []);

  // Global "/" shortcut to jump straight to quick entry
  useEffect(() => {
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
  }, []);

  // Compute top frequent real manual entries as 1-tap smart suggestions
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
      .slice(0, 5)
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
        date: parsed.date,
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

  return (
    <section
      aria-label="3초 빠른 입력"
      className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/40 p-4 shadow-md shadow-slate-900/[0.04] transition-all dark:border-blue-500/20 dark:bg-gradient-to-b dark:from-[#151D2E] dark:to-[#111622] dark:shadow-lg dark:shadow-black/25 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-blue-600/10 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
            <Sparkles className="h-3 w-3" />
            3초 자연어 입력
          </span>
          <span className="hidden text-xs text-slate-500 dark:text-slate-400 sm:inline">
            금액·날짜·카테고리를 한 줄로 입력하고 Enter를 누르세요
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenManual}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
          상세 입력
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="group relative flex items-center rounded-xl border border-slate-200 bg-slate-50/70 transition-all focus-within:border-blue-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/12 dark:border-slate-700/80 dark:bg-[#0B0F18] dark:focus-within:border-blue-500 dark:focus-within:bg-[#0E131F] dark:focus-within:ring-blue-500/15">
          <input
            ref={inputRef}
            type="text"
            value={rawInput}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder='예: "투썸 아아 4500"  "어제 초밥 1.8만"  "+18.5만 급여"'
            className="h-13 w-full bg-transparent pl-4 pr-28 text-[15px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500 sm:h-14 sm:text-base"
            autoComplete="off"
          />

          <div className="absolute right-2 flex items-center gap-1.5">
            {rawInput && (
              <button
                type="button"
                onClick={() => handleInputChange("")}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="입력 지우기"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {!rawInput && (
              <kbd className="hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500 sm:inline-block">
                /
              </kbd>
            )}
            <button
              type="submit"
              disabled={!parsed.valid || submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
            >
              <span>기록</span>
              <CornerDownLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </form>

      {rawInput.trim() ? (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2.5 text-xs dark:border-slate-800/80 dark:bg-[#0C1019]">
            <button
              type="button"
              onClick={handleToggleType}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                effectiveType === "income"
                  ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400"
                  : "bg-rose-500/12 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
              }`}
              title="클릭하여 수입/지출 전환"
            >
              {effectiveType === "income" ? (
                <ArrowDownLeft className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" />
              )}
              {effectiveType === "income" ? "수입" : "지출"}
            </button>

            <span
              className={`font-mono-num text-sm font-bold ${
                !parsed.valid
                  ? "text-slate-400 dark:text-slate-500"
                  : effectiveType === "income"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-900 dark:text-white"
              }`}
            >
              {parsed.valid
                ? `${effectiveType === "income" ? "+" : "-"}${formatKRW(parsed.amount)}`
                : "금액을 입력하세요 (예: 4500, 1.5만)"}
            </span>

            <span className="text-slate-300 dark:text-slate-700">·</span>

            <button
              type="button"
              onClick={() => setShowCatPicker((prev) => !prev)}
              style={getCategoryBadgeStyle(categoryMeta.color)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-all hover:opacity-85"
              title="클릭하여 카테고리 변경"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: categoryMeta.color }}
              />
              {categoryMeta.label}
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-200/60 px-2 py-1 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Calendar className="h-3 w-3" />
              {parsed.dateLabel}
            </span>

            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <Tag className="h-3 w-3 text-slate-400" />
              <span className="max-w-[180px] truncate font-medium">
                {parsed.memo}
              </span>
            </span>

            {parsed.matchedKeyword && !overrideCategory && (
              <span className="ml-auto hidden text-[11px] text-slate-400 dark:text-slate-500 md:inline">
                자동 매칭: &ldquo;{parsed.matchedKeyword}&rdquo;
              </span>
            )}
          </div>

          {showCatPicker && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-[#0D121D]">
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                      active
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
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
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:border-blue-500 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-blue-400 dark:hover:text-blue-400"
              >
                <Settings2 className="h-3 w-3" />
                카테고리 편집
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            {smartSuggestions.isSmart ? "자주 쓰는 입력:" : "빠른 예시:"}
          </span>
          {smartSuggestions.chips.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => handleApplyExample(example)}
              className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-all hover:border-blue-500/40 hover:bg-blue-50/70 hover:text-blue-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400 dark:hover:border-blue-500/40 dark:hover:bg-blue-500/10 dark:hover:text-blue-300"
            >
              {example}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
