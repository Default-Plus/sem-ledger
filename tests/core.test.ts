import test from "node:test";
import assert from "node:assert/strict";
import { parseQuickEntry } from "../src/lib/parser";
import { DEFAULT_CATEGORIES } from "../src/lib/categories";
import { mergeSyncSnapshots } from "../src/lib/sync/merge";
import {
  buildRecurringTxId,
  collectDueRecurringTransactions,
  computeUpcomingFixedExpense,
  resolveScheduledDate,
} from "../src/lib/recurring";
import { formatCalendarAmount } from "../src/lib/format";
import {
  buildMonthlyReport,
  monthlyReportToCSV,
  monthlyReportToMarkdown,
} from "../src/lib/report";
import {
  createOAuthState,
  decryptTokenPayload,
  encryptTokenPayload,
  verifyOAuthState,
} from "../src/lib/server/googleOAuth";
import type { RecurringRule, SyncSnapshot, Transaction } from "../src/types/ledger";

// ---------------------------------------------------------------------------
// 1. Korean Quick-Entry Parser Tests
// ---------------------------------------------------------------------------

test("parser: basic Korean expense & auto category", () => {
  const ref = new Date(2026, 11, 30); // 2026-12-30
  const res = parseQuickEntry("투썸 아아 4500", DEFAULT_CATEGORIES, ref);
  assert.equal(res.valid, true);
  assert.equal(res.type, "expense");
  assert.equal(res.amount, 4500);
  assert.equal(res.category, "cafe");
  assert.equal(res.date, "2026-12-30");
  assert.equal(res.memo, "투썸 아아");
});

test("parser: compound Korean units and income sign", () => {
  const ref = new Date(2026, 11, 30);
  const res = parseQuickEntry("+18만5천 주말알바", DEFAULT_CATEGORIES, ref);
  assert.equal(res.valid, true);
  assert.equal(res.type, "income");
  assert.equal(res.amount, 185_000);
  assert.equal(res.category, "parttime");
  assert.equal(res.memo, "주말알바");
});

test("parser: ignores brand digits like GS25", () => {
  const ref = new Date(2026, 11, 30);
  const res = parseQuickEntry("GS25 생수 1200", DEFAULT_CATEGORIES, ref);
  assert.equal(res.valid, true);
  assert.equal(res.amount, 1200);
  assert.equal(res.category, "living");
  assert.equal(res.memo, "GS25 생수");
});

test("parser: year-boundary wrap (entering 12/28 on Jan 2 resolves to previous year)", () => {
  const jan2 = new Date(2027, 0, 2); // 2027-01-02
  const res = parseQuickEntry("12/28 초밥 1.8만", DEFAULT_CATEGORIES, jan2);
  assert.equal(res.valid, true);
  assert.equal(res.amount, 18_000);
  assert.equal(res.date, "2026-12-28");
  assert.equal(res.category, "food");
});

test("parser: invalid date like 2/30 does not overflow into March", () => {
  const ref = new Date(2026, 1, 15); // 2026-02-15
  const res = parseQuickEntry("2/30 커피 4500", DEFAULT_CATEGORIES, ref);
  assert.equal(res.valid, true);
  assert.equal(res.amount, 4500);
  // Falls back to today rather than silently overflowing to 2026-03-02
  assert.equal(res.date, "2026-02-15");
});

test("parser: hashtag overrides category explicitly", () => {
  const ref = new Date(2026, 11, 30);
  const res = parseQuickEntry("선물 3.5만 #모임", DEFAULT_CATEGORIES, ref);
  assert.equal(res.valid, true);
  assert.equal(res.amount, 35_000);
  assert.equal(res.category, "social");
  assert.equal(res.memo, "선물");
});

test("parser: expense wins on equal-length income/expense keyword tie", () => {
  const ref = new Date(2026, 11, 30);
  const res = parseQuickEntry("알바 점심 9500", DEFAULT_CATEGORIES, ref);
  assert.equal(res.valid, true);
  assert.equal(res.type, "expense");
  assert.equal(res.category, "food");
  assert.equal(res.amount, 9500);
});

// ---------------------------------------------------------------------------
// 2. Sync LWW Merge & Tombstone Tests
// ---------------------------------------------------------------------------

function makeSnapshot(partial: Partial<SyncSnapshot>): SyncSnapshot {
  return {
    version: 2,
    updatedAt: 1000,
    settings: { monthlyBudget: 650_000, currency: "KRW" },
    settingsUpdatedAt: 1000,
    categories: DEFAULT_CATEGORIES,
    categoriesUpdatedAt: 1000,
    recurringRules: [],
    recurringUpdatedAt: 1000,
    transactions: [],
    deletedIds: [],
    ...partial,
  };
}

function makeTx(id: string, amount: number, updatedAt: number): Transaction {
  return {
    id,
    type: "expense",
    amount,
    category: "food",
    memo: `memo-${id}`,
    date: "2026-12-20",
    createdAt: updatedAt,
    updatedAt,
  };
}

test("merge: combines distinct offline edits & keeps newer updatedAt", () => {
  const local = makeSnapshot({
    transactions: [makeTx("tx-1", 5000, 2000), makeTx("tx-local", 3000, 2100)],
  });
  const remote = makeSnapshot({
    transactions: [makeTx("tx-1", 9000, 3000), makeTx("tx-remote", 7000, 2200)],
  });

  const { merged, localChanged, remoteNeedsUpdate } = mergeSyncSnapshots(
    local,
    remote,
    { now: 5000 }
  );
  assert.equal(localChanged, true);
  assert.equal(remoteNeedsUpdate, true);
  assert.equal(merged.transactions.length, 3);
  assert.equal(
    merged.transactions.find((t) => t.id === "tx-1")?.amount,
    9000
  );
});

test("merge: tombstone propagates delete and undo resurrects with newer updatedAt", () => {
  const local = makeSnapshot({
    transactions: [makeTx("tx-del", 4000, 1000), makeTx("tx-undo", 6000, 4000)],
    deletedIds: [],
  });
  const remote = makeSnapshot({
    transactions: [],
    deletedIds: [
      { id: "tx-del", deletedAt: 2500 },
      { id: "tx-undo", deletedAt: 2500 },
    ],
  });

  const { merged } = mergeSyncSnapshots(local, remote, { now: 5000 });
  assert.equal(
    merged.transactions.some((t) => t.id === "tx-del"),
    false
  );
  assert.equal(
    merged.transactions.some((t) => t.id === "tx-undo"),
    true
  );
  assert.equal(
    merged.deletedIds.some((d) => d.id === "tx-undo"),
    false
  );
});

test("merge: untouched sample-only local adopts real remote data cleanly", () => {
  const local = makeSnapshot({
    transactions: [makeTx("sample-1", 4500, 9999)],
  });
  const remote = makeSnapshot({
    transactions: [makeTx("real-1", 12000, 1000)],
  });

  const { merged, localChanged, remoteNeedsUpdate } = mergeSyncSnapshots(
    local,
    remote,
    { localHasSampleFlag: true, now: 10_000 }
  );
  assert.equal(localChanged, true);
  assert.equal(remoteNeedsUpdate, false);
  assert.deepEqual(
    merged.transactions.map((t) => t.id),
    ["real-1"]
  );
});

// ---------------------------------------------------------------------------
// 3. Recurring Rules & Monthly Report Tests
// ---------------------------------------------------------------------------

test("recurring: clamps day 31 to Feb 28 and respects tombstones", () => {
  assert.equal(resolveScheduledDate("2026-02", 31), "2026-02-28");

  const rule: RecurringRule = {
    id: "r1",
    type: "expense",
    amount: 14_900,
    category: "subscription",
    memo: "유튜브 프리미엄",
    dayOfMonth: 31,
    active: true,
    createdAt: 1000,
    updatedAt: 1000,
  };

  const feb28 = new Date(2026, 1, 28);
  const firstRun = collectDueRecurringTransactions([rule], [], [], feb28);
  assert.equal(firstRun.newTransactions.length, 1);
  assert.equal(firstRun.newTransactions[0].date, "2026-02-28");
  assert.equal(
    firstRun.newTransactions[0].id,
    buildRecurringTxId("r1", "2026-02")
  );

  // If user manually deleted it, do not recreate
  const afterDelete = collectDueRecurringTransactions(
    [rule],
    [],
    [{ id: buildRecurringTxId("r1", "2026-02"), deletedAt: 2000 }],
    feb28
  );
  assert.equal(afterDelete.newTransactions.length, 0);
});

test("recurring: computes upcoming fixed expense for remaining month", () => {
  const rules: RecurringRule[] = [
    {
      id: "r-done",
      type: "expense",
      amount: 10_000,
      category: "subscription",
      memo: "완료됨",
      dayOfMonth: 5,
      active: true,
      lastAppliedMonth: "2026-12",
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: "r-due",
      type: "expense",
      amount: 62_000,
      category: "transport",
      memo: "정기권",
      dayOfMonth: 25,
      active: true,
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];

  const dec10 = new Date(2026, 11, 10);
  const upcoming = computeUpcomingFixedExpense(rules, [], "2026-12", dec10);
  assert.equal(upcoming, 62_000);
});

test("report: generates insights, Markdown, and CSV cleanly", () => {
  const txs: Transaction[] = [
    {
      id: "1",
      type: "income",
      amount: 500_000,
      category: "parttime",
      memo: "급여",
      date: "2026-12-05",
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: "2",
      type: "expense",
      amount: 120_000,
      category: "food",
      memo: "식비",
      date: "2026-12-10",
      createdAt: 2000,
      updatedAt: 2000,
    },
  ];

  const report = buildMonthlyReport(
    txs,
    "2026-12",
    650_000,
    DEFAULT_CATEGORIES,
    new Date(2026, 11, 30)
  );
  assert.equal(report.summary.totalExpense, 120_000);
  assert.equal(report.summary.totalIncome, 500_000);
  assert.equal(report.savingsRate, 76);
  assert.deepEqual(
    report.monthTransactions.map((t) => t.date),
    ["2026-12-05", "2026-12-10"]
  );
  assert.ok(report.insights.length >= 2);

  const md = monthlyReportToMarkdown(report, DEFAULT_CATEGORIES);
  assert.ok(md.includes("2026년 12월 월간 재무 리포트"));
  assert.ok(md.includes("120,000원"));
  assert.equal(md.includes("초과"), false);
  assert.equal(
    report.insights.some((line) => line.includes("예산")),
    false
  );

  const csv = monthlyReportToCSV(report, DEFAULT_CATEGORIES);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("상세 거래 내역"));
});

// ---------------------------------------------------------------------------
// 5. Server OAuth Cookie Encryption & CSRF State Tests
// ---------------------------------------------------------------------------

test("oauth crypto: AES-256-GCM round-trip, wrong key & tamper rejection", () => {
  const secret = "test-google-client-secret-value";
  const payload = {
    refreshToken: "1//0gTEST_REFRESH_TOKEN_VALUE_123456",
    email: "user@example.com",
    issuedAt: 1700000000000,
  };

  const encrypted = encryptTokenPayload(payload, secret);
  assert.equal(encrypted.includes(payload.refreshToken), false);

  const decrypted = decryptTokenPayload(encrypted, secret);
  assert.deepEqual(decrypted, payload);

  // Wrong secret must fail authentication tag verification
  assert.equal(decryptTokenPayload(encrypted, "wrong-secret"), null);

  // Tampering with ciphertext byte must fail authentication tag verification
  const tampered =
    encrypted.slice(0, -2) + (encrypted.endsWith("AA") ? "BB" : "AA");
  assert.equal(decryptTokenPayload(tampered, secret), null);
});

test("oauth state: constant-time verification succeeds only on exact match", () => {
  const state = createOAuthState();
  assert.ok(state.length >= 24);
  assert.equal(verifyOAuthState(state, state), true);
  assert.equal(verifyOAuthState(state, state + "x"), false);
  assert.equal(verifyOAuthState(state, ""), false);
});

// ---------------------------------------------------------------------------
// 6. Zero-Truncation Calendar Formatter Tests
// ---------------------------------------------------------------------------

test("formatCalendarAmount: prevents mobile ellipsis across realistic KRW ranges", () => {
  assert.equal(formatCalendarAmount(100_900, "expense"), "10만");
  assert.equal(formatCalendarAmount(120_000, "expense"), "12만");
  assert.equal(formatCalendarAmount(68_000, "expense"), "6.8만");
  assert.equal(formatCalendarAmount(30_000, "expense"), "3만");
  assert.equal(formatCalendarAmount(9_500, "expense"), "9.5천");
  assert.equal(formatCalendarAmount(420_000, "income"), "+42만");
  assert.equal(formatCalendarAmount(1_450_000, "income"), "+145만");
});
