"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { FinanceBoard } from "@/components/finance/finance-board";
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

export default function FinancePage() {
  const { workspace } = useAuth();
  const todayDateKey = useMemo(
    () => formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE),
    [],
  );
  const [monthKey, setMonthKey] = useState(() => todayDateKey.slice(0, 7));
  const [overview, setOverview] = useState<MonthlyFinanceOverview | null>(null);
  const [patients, setPatients] = useState<SelectablePatientOption[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFinance = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    try {
      const [ov, pts] = await Promise.all([
        getMonthlyFinanceOverview(workspace.organization.id, monthKey, {
          todayDateKey,
        }),
        listSelectablePatientsForAgenda(workspace.organization.id),
      ]);
      setOverview(ov);
      setPatients(pts);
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
