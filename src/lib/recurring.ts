import type {
  DeletedRecord,
  RecurringRule,
  Transaction,
} from "@/types/ledger";
import { getDaysInMonth, toMonthKey } from "./format";

export function buildRecurringTxId(ruleId: string, monthKey: string): string {
  return `rec_${ruleId}_${monthKey}`;
}

export function resolveScheduledDate(
  monthKey: string,
  dayOfMonth: number
): string {
  const maxDay = getDaysInMonth(monthKey);
  const clamped = Math.max(1, Math.min(maxDay, Math.round(dayOfMonth)));
  return `${monthKey}-${String(clamped).padStart(2, "0")}`;
}

export function createRecurringRule(input: {
  type: RecurringRule["type"];
  amount: number;
  category: string;
  memo: string;
  dayOfMonth: number;
}): RecurringRule {
  const now = Date.now();
  const id = `rule_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    type: input.type,
    amount: Math.round(input.amount),
    category: input.category,
    memo: input.memo.trim(),
    dayOfMonth: Math.max(1, Math.min(31, Math.round(input.dayOfMonth))),
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Materializes active recurring rules whose scheduled day has arrived in the current month.
 * Uses deterministic IDs (`rec_<ruleId>_<YYYY-MM>`) and respects tombstones so multi-device
 * sync never creates duplicate entries or resurrects user-deleted recurring transactions.
 */
export function collectDueRecurringTransactions(
  rules: RecurringRule[],
  existingTransactions: Transaction[],
  deletedIds: DeletedRecord[],
  now: Date = new Date()
): { newTransactions: Transaction[]; updatedRules: RecurringRule[] } {
  const currentMonth = toMonthKey(now);
  const todayDay = now.getDate();
  const existingIdSet = new Set(existingTransactions.map((t) => t.id));
  const deletedIdSet = new Set(deletedIds.map((d) => d.id));
  const maxDay = getDaysInMonth(currentMonth);

  const newTransactions: Transaction[] = [];
  let rulesMutated = false;

  const updatedRules = rules.map((rule) => {
    if (!rule.active) return rule;
    const effectiveDay = Math.min(rule.dayOfMonth, maxDay);
    if (effectiveDay > todayDay) return rule;
    if (rule.lastAppliedMonth === currentMonth) return rule;

    const txId = buildRecurringTxId(rule.id, currentMonth);
    if (existingIdSet.has(txId) || deletedIdSet.has(txId)) {
      rulesMutated = true;
      return { ...rule, lastAppliedMonth: currentMonth };
    }

    const ts = now.getTime();
    newTransactions.push({
      id: txId,
      type: rule.type,
      amount: rule.amount,
      category: rule.category,
      memo: rule.memo,
      date: resolveScheduledDate(currentMonth, rule.dayOfMonth),
      createdAt: ts,
      updatedAt: ts,
    });
    rulesMutated = true;
    return {
      ...rule,
      lastAppliedMonth: currentMonth,
      updatedAt: ts,
    };
  });

  return {
    newTransactions,
    updatedRules: rulesMutated ? updatedRules : rules,
  };
}

/**
 * Computes total remaining scheduled recurring expenses for the target month
 * that have not yet been materialized as transactions.
 */
export function computeUpcomingFixedExpense(
  rules: RecurringRule[],
  existingTransactions: Transaction[],
  monthKey: string,
  now: Date = new Date()
): number {
  const currentMonth = toMonthKey(now);
  if (monthKey !== currentMonth) return 0;

  const existingIds = new Set(existingTransactions.map((t) => t.id));
  let total = 0;

  for (const rule of rules) {
    if (!rule.active || rule.type !== "expense") continue;
    const txId = buildRecurringTxId(rule.id, monthKey);
    if (existingIds.has(txId) || rule.lastAppliedMonth === monthKey) continue;
    total += rule.amount;
  }

  return total;
}
