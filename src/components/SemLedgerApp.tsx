"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ListFilter,
  RotateCcw,
  X,
} from "lucide-react";
import type { CategoryId, Transaction } from "@/types/ledger";
import { useDriveSync } from "@/hooks/useDriveSync";
import { useLedger } from "@/hooks/useLedger";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { useTheme } from "@/hooks/useTheme";
import { getDaysInMonth, toDateString, toMonthKey } from "@/lib/format";
import { Header } from "./Header";
import { QuickEntryBar } from "./QuickEntryBar";
import { KpiCards } from "./KpiCards";
import { SpendingCharts } from "./SpendingCharts";
import { MonthlyCalendar } from "./MonthlyCalendar";
import { MonthlyReportModal } from "./MonthlyReportModal";
import { TransactionList } from "./TransactionList";
import { EditTransactionModal } from "./EditTransactionModal";
import {
  SettingsBackupModal,
  type SettingsTab,
} from "./SettingsBackupModal";

type MobileTab = "calendar" | "analytics" | "list";
type DesktopLowerTab = "list" | "charts";

export function SemLedgerApp() {
  const { theme, toggleTheme, palette, setPalette, mounted } = useTheme();
  const ledger = useLedger();
  const pwa = usePwaInstall();
  const drive = useDriveSync({
    adapter: ledger.adapter,
    localMutationTick: ledger.localMutationTick,
    buildLocalSnapshot: ledger.buildLocalSnapshot,
    applySyncedSnapshot: ledger.applySyncedSnapshot,
    onToast: ledger.showToast,
  });

  const [mobileTab, setMobileTab] = useState<MobileTab>("calendar");
  const [desktopLowerTab, setDesktopLowerTab] =
    useState<DesktopLowerTab>("list");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [calendarDate, setCalendarDate] = useState<string>(() =>
    toDateString(new Date())
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(
    null
  );
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<string | undefined>(
    undefined
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [reportOpen, setReportOpen] = useState(false);

  const noSpendDays = useMemo(() => {
    const currentMonthKey = toMonthKey(new Date());
    if (ledger.selectedMonth > currentMonthKey) return 0;
    const daysInMonth = getDaysInMonth(ledger.selectedMonth);
    const maxDay =
      ledger.selectedMonth === currentMonthKey
        ? new Date().getDate()
        : daysInMonth;
    const spendDates = new Set<string>();
    for (const tx of ledger.monthTransactions) {
      if (tx.type === "expense") spendDates.add(tx.date);
    }
    let count = 0;
    for (let d = 1; d <= maxDay; d++) {
      const ds = `${ledger.selectedMonth}-${String(d).padStart(2, "0")}`;
      if (!spendDates.has(ds)) count++;
    }
    return count;
  }, [ledger.selectedMonth, ledger.monthTransactions]);

  const openSettings = (tab: SettingsTab = "general") => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const handleMonthChange = (monthKey: string) => {
    ledger.setSelectedMonth(monthKey);
    setSelectedDate(null);
    setSelectedCategory(null);
    const today = new Date();
    if (monthKey === toMonthKey(today)) {
      setCalendarDate(toDateString(today));
    } else {
      setCalendarDate(`${monthKey}-01`);
    }
  };

  const handleSelectCategoryFromInspector = (cat: CategoryId | null) => {
    setSelectedCategory(cat);
    setDesktopLowerTab("list");
    setMobileTab("list");
  };

  const openNewManualModal = (prefillDate?: string) => {
    setEditingTx(null);
    setModalDefaultDate(prefillDate);
    setEditModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalDefaultDate(undefined);
    setEditModalOpen(true);
  };

  const handleDeleteCategory = async (id: CategoryId) => {
    if (selectedCategory === id) {
      setSelectedCategory(null);
    }
    await ledger.deleteCategory(id);
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-16">
      <div className={reportOpen ? "no-print" : undefined}>
        <Header
          selectedMonth={ledger.selectedMonth}
          onChangeMonth={handleMonthChange}
          theme={theme}
          onToggleTheme={toggleTheme}
          mounted={mounted}
          onOpenSettings={() => openSettings("general")}
          onOpenReport={() => setReportOpen(true)}
          providerLabel={ledger.adapter.label}
          canInstallPwa={pwa.canInstall}
          onInstallPwa={() => void pwa.triggerInstall()}
          driveSync={drive.state}
          onSyncNow={() => void drive.syncNow()}
          onReconnectDrive={() => void drive.connect()}
        />

        <main className="mx-auto max-w-6xl space-y-4 px-3 pt-4 sm:space-y-5 sm:px-6 sm:pt-5">
          {ledger.isSampleMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sem-border-strong)] bg-[var(--sem-card)] px-4 py-2.5 text-xs text-[var(--sem-muted)]">
              <span>
                체험용 샘플 데이터가 표시 중입니다. 실사용을 시작할 때 비우고
                새로 기록할 수 있습니다.
              </span>
              <button
                type="button"
                onClick={() => void ledger.clearAllData()}
                className="rounded-lg bg-[var(--sem-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sem-accent-fg)] transition-opacity hover:opacity-90"
              >
                샘플 비우고 시작하기
              </button>
            </div>
          )}

          {ledger.loading ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="h-44 animate-pulse rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] lg:col-span-5" />
              <div className="h-44 animate-pulse rounded-2xl border border-[var(--sem-border)] bg-[var(--sem-card)] lg:col-span-7" />
            </div>
          ) : (
            <>
              {/* 1+3 Solid Matte Bento (Desktop includes inline QuickEntryBar; Mobile compacts to 1 card!) */}
              <KpiCards
                summary={ledger.summary}
                monthlyBudget={ledger.settings.monthlyBudget}
                upcomingFixedExpense={ledger.upcomingFixedExpense}
                noSpendDays={noSpendDays}
                onUpdateBudget={ledger.updateBudget}
                desktopQuickEntry={
                  <QuickEntryBar
                    variant="desktop"
                    categories={ledger.categories}
                    transactions={ledger.transactions}
                    selectedDate={calendarDate}
                    onAdd={ledger.addTransaction}
                    onOpenManual={(d) => openNewManualModal(d)}
                    onOpenCategoryManager={() => openSettings("categories")}
                  />
                }
              />

              {/* Mobile Segmented Switcher (Calendar First -> Progressive Analytics & Full Search) */}
              <div className="grid grid-cols-3 rounded-xl bg-[var(--sem-sub)] p-1 text-xs font-bold lg:hidden">
                {(
                  [
                    { id: "calendar", label: "소비 캘린더", icon: CalendarDays },
                    { id: "analytics", label: "월간 분석", icon: BarChart3 },
                    { id: "list", label: "전체 내역", icon: ListFilter },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = mobileTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMobileTab(tab.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg py-2 transition-colors"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--sem-card)",
                              color: "var(--sem-text)",
                            }
                          : { color: "var(--sem-muted)" }
                      }
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Main Hero Stage: Calendar (Always visible on Desktop; default tab on Mobile) */}
              <div className={mobileTab === "calendar" ? "block" : "hidden lg:block"}>
                <MonthlyCalendar
                  monthKey={ledger.selectedMonth}
                  transactions={ledger.monthTransactions}
                  summary={ledger.summary}
                  categories={ledger.categories}
                  selectedDate={calendarDate}
                  onSelectDate={setCalendarDate}
                  onSelectCategory={handleSelectCategoryFromInspector}
                  onAddOnDate={(date) => openNewManualModal(date)}
                  onEdit={openEditModal}
                  onDelete={ledger.deleteTransaction}
                />
              </div>

              {/* Desktop Lower Progressive Section Header */}
              <div className="hidden items-center justify-between pt-1 lg:flex">
                <div className="inline-flex rounded-xl border border-[var(--sem-border)] bg-[var(--sem-card)] p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setDesktopLowerTab("list")}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors"
                    style={
                      desktopLowerTab === "list"
                        ? {
                            backgroundColor: "var(--sem-sel-bg)",
                            color: "var(--sem-sel-fg)",
                          }
                        : { color: "var(--sem-muted)" }
                    }
                  >
                    <ListFilter className="h-3.5 w-3.5" />
                    전체 내역 · 검색 ({ledger.monthTransactions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopLowerTab("charts")}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition-colors"
                    style={
                      desktopLowerTab === "charts"
                        ? {
                            backgroundColor: "var(--sem-sel-bg)",
                            color: "var(--sem-sel-fg)",
                          }
                        : { color: "var(--sem-muted)" }
                    }
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    상세 차트 분석
                  </button>
                </div>
              </div>

              {/* Analytics Charts (Mobile 'analytics' tab OR Desktop 'charts' tab) */}
              <div
                className={
                  mobileTab === "analytics"
                    ? desktopLowerTab === "charts"
                      ? "block"
                      : "block lg:hidden"
                    : desktopLowerTab === "charts"
                      ? "hidden lg:block"
                      : "hidden"
                }
              >
                <SpendingCharts
                  summary={ledger.summary}
                  selectedDate={selectedDate}
                  selectedCategory={selectedCategory}
                  onSelectDate={(d) => {
                    setSelectedDate(d);
                    if (d) {
                      setCalendarDate(d);
                    }
                  }}
                  onSelectCategory={(c) => {
                    setSelectedCategory(c);
                    if (c) {
                      setDesktopLowerTab("list");
                      setMobileTab("list");
                    }
                  }}
                />
              </div>

              {/* Full Searchable Ledger (Mobile 'list' tab OR Desktop 'list' tab) */}
              <div
                className={
                  mobileTab === "list"
                    ? desktopLowerTab === "list"
                      ? "block"
                      : "block lg:hidden"
                    : desktopLowerTab === "list"
                      ? "hidden lg:block"
                      : "hidden"
                }
              >
                <TransactionList
                  transactions={ledger.monthTransactions}
                  categories={ledger.categories}
                  selectedDate={selectedDate}
                  selectedCategory={selectedCategory}
                  onClearDate={() => setSelectedDate(null)}
                  onClearCategory={() => setSelectedCategory(null)}
                  onEdit={openEditModal}
                  onDelete={ledger.deleteTransaction}
                  onOpenManual={() => openNewManualModal(calendarDate)}
                />
              </div>
            </>
          )}
        </main>

        {/* Mobile Bottom Thumb-Zone Quick Entry Dock (Hoober 75% Thumb + Fitts's Law) */}
        <QuickEntryBar
          variant="mobile-dock"
          categories={ledger.categories}
          transactions={ledger.transactions}
          selectedDate={calendarDate}
          onAdd={ledger.addTransaction}
          onOpenManual={(d) => openNewManualModal(d)}
          onOpenCategoryManager={() => openSettings("categories")}
        />

        <EditTransactionModal
          open={editModalOpen}
          transaction={editingTx}
          categories={ledger.categories}
          defaultDate={modalDefaultDate}
          onClose={() => setEditModalOpen(false)}
          onSaveNew={ledger.addTransaction}
          onUpdate={ledger.updateTransaction}
          onOpenCategoryManager={() => openSettings("categories")}
        />

        <SettingsBackupModal
          open={settingsOpen}
          initialTab={settingsTab}
          onClose={() => setSettingsOpen(false)}
          palette={palette}
          onChangePalette={setPalette}
          settings={ledger.settings}
          categories={ledger.categories}
          recurringRules={ledger.recurringRules}
          totalCount={ledger.transactions.length}
          transactions={ledger.transactions}
          canInstallPwa={pwa.canInstall}
          isPwaInstalled={pwa.isInstalled}
          onInstallPwa={() => void pwa.triggerInstall()}
          driveSync={drive.state}
          onConnectDrive={drive.connect}
          onSyncNow={drive.syncNow}
          onDisconnectDrive={drive.disconnect}
          onUpdateBudget={ledger.updateBudget}
          onAddCategory={ledger.addCategory}
          onUpdateCategory={ledger.updateCategory}
          onDeleteCategory={handleDeleteCategory}
          onResetCategories={ledger.resetCategories}
          onAddRecurringRule={ledger.addRecurringRule}
          onToggleRecurringRule={ledger.toggleRecurringRule}
          onDeleteRecurringRule={ledger.deleteRecurringRule}
          onApplyRecurringRuleNow={ledger.applyRecurringRuleNow}
          onExportBackup={ledger.exportBackup}
          onImportBackup={ledger.importBackup}
          onClearAll={ledger.clearAllData}
          onLoadSamples={ledger.loadSampleData}
        />

        {ledger.toast && (
          <div
            role="status"
            className="no-print fixed right-4 bottom-20 z-50 flex items-center gap-3 rounded-xl border border-[var(--sem-border-strong)] bg-[var(--sem-sel-bg)] px-4 py-3 text-xs font-medium text-[var(--sem-sel-fg)] shadow-xl lg:right-5 lg:bottom-5"
          >
            <span>{ledger.toast.message}</span>
            {ledger.toast.undoTx && (
              <button
                type="button"
                onClick={() => void ledger.undoDelete()}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--sem-accent)] px-2.5 py-1 text-[11px] font-bold text-[var(--sem-accent-fg)]"
              >
                <RotateCcw className="h-3 w-3" />
                실행 취소
              </button>
            )}
            <button
              type="button"
              onClick={ledger.dismissToast}
              className="opacity-70 hover:opacity-100"
              aria-label="알림 닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <MonthlyReportModal
        open={reportOpen}
        initialMonth={ledger.selectedMonth}
        transactions={ledger.transactions}
        categories={ledger.categories}
        monthlyBudget={ledger.settings.monthlyBudget}
        onClose={() => setReportOpen(false)}
        onToast={ledger.showToast}
      />
    </div>
  );
}
