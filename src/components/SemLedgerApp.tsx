"use client";

import { useState } from "react";
import { CalendarDays, LayoutGrid, RotateCcw, Sparkles, X } from "lucide-react";
import type { CategoryId, Transaction } from "@/types/ledger";
import { useDriveSync } from "@/hooks/useDriveSync";
import { useLedger } from "@/hooks/useLedger";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { useTheme } from "@/hooks/useTheme";
import { toDateString, toMonthKey } from "@/lib/format";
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

type ActiveView = "overview" | "calendar";

export function SemLedgerApp() {
  const { theme, toggleTheme, mounted } = useTheme();
  const ledger = useLedger();
  const pwa = usePwaInstall();
  const drive = useDriveSync({
    adapter: ledger.adapter,
    localMutationTick: ledger.localMutationTick,
    buildLocalSnapshot: ledger.buildLocalSnapshot,
    applySyncedSnapshot: ledger.applySyncedSnapshot,
    onToast: ledger.showToast,
  });

  const [activeView, setActiveView] = useState<ActiveView>("overview");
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
    <div className="min-h-screen pb-16">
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

        <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6">
          {ledger.isSampleMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-500/20 bg-blue-500/8 px-4 py-2.5 text-xs text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>
                  대시보드 체험용 샘플 데이터가 들어있습니다. 실사용을 시작할 때
                  비우고 새로 기록할 수 있습니다.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void ledger.clearAllData()}
                className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-700"
              >
                샘플 비우고 시작하기
              </button>
            </div>
          )}

          <QuickEntryBar
            categories={ledger.categories}
            transactions={ledger.transactions}
            onAdd={ledger.addTransaction}
            onOpenManual={() => openNewManualModal()}
            onOpenCategoryManager={() => openSettings("categories")}
          />

          {ledger.loading ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-32 animate-pulse rounded-2xl border border-slate-200/70 bg-white dark:border-slate-800 dark:bg-[#111622]"
                />
              ))}
            </div>
          ) : (
            <>
              <KpiCards
                summary={ledger.summary}
                monthlyBudget={ledger.settings.monthlyBudget}
                upcomingFixedExpense={ledger.upcomingFixedExpense}
                onUpdateBudget={ledger.updateBudget}
              />

              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-[#111622]">
                  <button
                    type="button"
                    onClick={() => setActiveView("overview")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                      activeView === "overview"
                        ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600 dark:text-white"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    차트 · 내역
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("calendar")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                      activeView === "calendar"
                        ? "bg-slate-900 text-white shadow-xs dark:bg-blue-600 dark:text-white"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    소비 캘린더
                  </button>
                </div>
                <span className="hidden text-xs text-slate-400 dark:text-slate-500 sm:inline">
                  {activeView === "calendar"
                    ? "날짜별 수입(+) · 지출(-)을 한눈에 확인하세요"
                    : "일별 추이 및 카테고리 비중을 클릭해 필터링할 수 있습니다"}
                </span>
              </div>

              {activeView === "calendar" ? (
                <MonthlyCalendar
                  monthKey={ledger.selectedMonth}
                  transactions={ledger.monthTransactions}
                  categories={ledger.categories}
                  selectedDate={calendarDate}
                  onSelectDate={setCalendarDate}
                  onAddOnDate={(date) => openNewManualModal(date)}
                  onEdit={openEditModal}
                  onDelete={ledger.deleteTransaction}
                />
              ) : (
                <>
                  <SpendingCharts
                    summary={ledger.summary}
                    selectedDate={selectedDate}
                    selectedCategory={selectedCategory}
                    onSelectDate={setSelectedDate}
                    onSelectCategory={setSelectedCategory}
                  />

                  <TransactionList
                    transactions={ledger.monthTransactions}
                    categories={ledger.categories}
                    selectedDate={selectedDate}
                    selectedCategory={selectedCategory}
                    onClearDate={() => setSelectedDate(null)}
                    onClearCategory={() => setSelectedCategory(null)}
                    onEdit={openEditModal}
                    onDelete={ledger.deleteTransaction}
                    onOpenManual={() => openNewManualModal()}
                  />
                </>
              )}
            </>
          )}
        </main>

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
            className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl dark:border-slate-700 dark:bg-slate-800"
          >
            <span>{ledger.toast.message}</span>
            {ledger.toast.undoTx && (
              <button
                type="button"
                onClick={() => void ledger.undoDelete()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500"
              >
                <RotateCcw className="h-3 w-3" />
                실행 취소
              </button>
            )}
            <button
              type="button"
              onClick={ledger.dismissToast}
              className="text-slate-400 hover:text-white"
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
