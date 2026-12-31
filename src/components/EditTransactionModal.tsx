"use client";

import { useEffect, useState } from "react";
import { Settings2, X } from "lucide-react";
import type {
  CategoryId,
  CategoryMeta,
  Transaction,
  TransactionType,
} from "@/types/ledger";
import { getCategoriesByType, getDefaultCategory } from "@/lib/categories";
import { toDateString } from "@/lib/format";

interface EditTransactionModalProps {
  open: boolean;
  transaction: Transaction | null;
  categories: CategoryMeta[];
  defaultDate?: string;
  onClose: () => void;
  onSaveNew: (
    tx: Omit<Transaction, "id" | "createdAt" | "updatedAt">
  ) => Promise<Transaction>;
  onUpdate: (tx: Transaction) => Promise<void>;
  onOpenCategoryManager: () => void;
}

const QUICK_AMOUNTS = [1_000, 5_000, 10_000, 50_000] as const;

export function EditTransactionModal({
  open,
  transaction,
  categories: allCategories,
  defaultDate,
  onClose,
  onSaveNew,
  onUpdate,
  onOpenCategoryManager,
}: EditTransactionModalProps) {
  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<CategoryId>("food");
  const [memo, setMemo] = useState("");
  const [date, setDate] = useState(() => defaultDate ?? toDateString(new Date()));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (transaction) {
      setType(transaction.type);
      setAmount(String(transaction.amount));
      setCategory(transaction.category);
      setMemo(transaction.memo);
      setDate(transaction.date);
    } else {
      const expenseCats = getCategoriesByType(allCategories, "expense");
      setType("expense");
      setAmount("");
      setCategory(expenseCats[0]?.id ?? getDefaultCategory("expense"));
      setMemo("");
      setDate(defaultDate ?? toDateString(new Date()));
    }
  }, [open, transaction, defaultDate, allCategories]);

  if (!open) return null;

  const categories = getCategoriesByType(allCategories, type);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const list = getCategoriesByType(allCategories, nextType);
    if (!list.some((c) => c.id === category)) {
      setCategory(list[0]?.id ?? getDefaultCategory(nextType));
    }
  };

  const handleAddQuickAmount = (delta: number) => {
    const current = Number(amount.replace(/,/g, "")) || 0;
    setAmount(String(current + delta));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(amount.replace(/,/g, "")));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || saving) return;

    const finalMemo =
      memo.trim() ||
      categories.find((c) => c.id === category)?.label ||
      "내역";

    setSaving(true);
    try {
      if (transaction) {
        await onUpdate({
          ...transaction,
          type,
          amount: numericAmount,
          category,
          memo: finalMemo,
          date,
        });
      } else {
        await onSaveNew({
          type,
          amount: numericAmount,
          category,
          memo: finalMemo,
          date,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={transaction ? "거래 내역 수정" : "거래 내역 추가"}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-[var(--sem-border-strong)] bg-[var(--sem-card)] p-5 text-[var(--sem-text)] shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--sem-text)]">
            {transaction ? "내역 수정" : "상세 내역 추가"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--sem-sub)] p-1">
            <button
              type="button"
              onClick={() => handleTypeChange("expense")}
              className="rounded-lg py-2 text-xs font-bold transition-all"
              style={
                type === "expense"
                  ? {
                      backgroundColor: "var(--sem-card)",
                      color: "var(--sem-exp)",
                    }
                  : { color: "var(--sem-muted)" }
              }
            >
              지출
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange("income")}
              className="rounded-lg py-2 text-xs font-bold transition-all"
              style={
                type === "income"
                  ? {
                      backgroundColor: "var(--sem-card)",
                      color: "var(--sem-inc)",
                    }
                  : { color: "var(--sem-muted)" }
              }
            >
              수입
            </button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--sem-muted)]">
              금액 (원)
            </label>
            <input
              type="number"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="font-mono-num h-11 w-full rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3.5 text-lg font-bold text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
            />
            <div className="mt-2 flex gap-1.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleAddQuickAmount(val)}
                  className="font-mono-num flex-1 rounded-lg border border-[var(--sem-border)] bg-[var(--sem-sub)] py-1 text-[11px] font-semibold text-[var(--sem-muted)] transition-colors hover:border-[var(--sem-border-strong)] hover:text-[var(--sem-text)]"
                >
                  +{val >= 10_000 ? `${val / 10_000}만` : `${val / 1_000}천`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--sem-muted)]">
                카테고리
              </label>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCategoryManager();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sem-accent-text)] hover:underline"
              >
                <Settings2 className="h-3 w-3" />
                추가·수정
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const active = cat.id === category;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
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
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sem-muted)]">
                메모
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="예: 투썸 아아"
                className="h-10 w-full rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3 text-sm text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--sem-muted)]">
                날짜
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="font-mono-num h-10 w-full rounded-xl border border-[var(--sem-border)] bg-[var(--sem-bg)] px-3 text-sm text-[var(--sem-text)] focus:border-[var(--sem-accent)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold text-[var(--sem-muted)] hover:bg-[var(--sem-sub)] hover:text-[var(--sem-text)]"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving || !amount || Number(amount) <= 0}
              className="rounded-xl bg-[var(--sem-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {transaction ? "변경 사항 저장" : "기록하기"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
