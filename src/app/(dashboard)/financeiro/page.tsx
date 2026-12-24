"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { FinanceBoard } from "@/components/finance/finance-board";
import type { ClinicExpenseDoc } from "@/lib/firebase/types";
import {
  listClinicExpensesForMonth,
  type ExpenseMonthlySummary,
} from "@/modules/finance/expenses";
import {
  getMonthlyFinanceOverview,
  type MonthlyFinanceOverview,
} from "@/modules/finance/service";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";
import {
  listSelectablePatientsForAgenda,
  type SelectablePatientOption,
} from "@/modules/scheduling/service";

const EMPTY_EXPENSE_SUMMARY: ExpenseMonthlySummary = {
  totalExpensesCents: 0,
  deductibleExpensesCents: 0,
  nonDeductibleExpensesCents: 0,
  activeCount: 0,
  fixedCount: 0,
  archivedCount: 0,
};

export default function FinancePage() {
  const { workspace } = useAuth();
  const todayDateKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );
  const [monthKey, setMonthKey] = useState(() => todayDateKey.slice(0, 7));
  const [overview, setOverview] = useState<MonthlyFinanceOverview | null>(null);
  const [expenses, setExpenses] = useState<ClinicExpenseDoc[]>([]);
  const [expenseSummary, setExpenseSummary] = useState<ExpenseMonthlySummary>(
    EMPTY_EXPENSE_SUMMARY,
  );
  const [patients, setPatients] = useState<SelectablePatientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const loadFinance = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    try {
      const [ov, expRes, pts] = await Promise.all([
        getMonthlyFinanceOverview(workspace.organization.id, monthKey, {
          todayDateKey,
        }),
        listClinicExpensesForMonth(workspace.organization.id, monthKey, {
          includeArchived: true,
        }),
        listSelectablePatientsForAgenda(workspace.organization.id),
      ]);
      setOverview(ov);
      setExpenses(expRes.expenses);
      setExpenseSummary(expRes.summary);
      setPatients(pts);
      setRefreshVersion((v) => v + 1);
    } finally {
      setLoading(false);
    }
  }, [workspace, monthKey, todayDateKey]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  if (!workspace) return null;

  return (
    <FinanceBoard
      userId={workspace.user.id}
      organizationId={workspace.organization.id}
      todayDateKey={todayDateKey}
      monthKey={monthKey}
      onChangeMonth={setMonthKey}
      overview={overview}
      expenses={expenses}
      expenseSummary={expenseSummary}
      refreshVersion={refreshVersion}
      loading={loading}
      patients={patients}
      defaultSessionPriceCents={workspace.settings.defaultSessionPriceCents}
      pixKey={workspace.settings.pixKey}
      pixRecipientName={workspace.settings.pixRecipientName}
      whatsappBillingTemplate={workspace.settings.whatsappBillingTemplate}
      onReload={loadFinance}
    />
  );
}
