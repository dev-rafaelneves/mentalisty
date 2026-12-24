import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  ClinicExpenseDoc,
  FinancialEntryDoc,
  PatientDoc,
  ScheduleBlockDoc,
  SessionDoc,
} from "@/lib/firebase/types";
import { shiftMonthKey } from "@/modules/finance/validators";
import { expandScheduleBlocksForRange } from "@/modules/scheduling/blocks";
import {
  addDaysToDateKey,
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
  getWeekStartMonday,
} from "@/modules/scheduling/date-utils";

const MONTH_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

export interface AnalyticsMonthPoint {
  monthKey: string; // YYYY-MM
  monthShort: string; // e.g. "Dez/26"
  receivedCents: number;
  expensesCents: number;
  netCents: number;
}

export interface AttendanceAnalytics {
  completedCount: number;
  noShowChargedCount: number;
  noShowWaivedCount: number;
  canceledCount: number;
  evaluatedTotal: number; // completed + no_show_charged + no_show_waived
  attendanceRatePct: number;
  noShowRatePct: number;
}

export interface WeeklyOccupancyAnalytics {
  weekStartKey: string;
  weekEndKey: string;
  bookedMinutes: number;
  blockedMinutes: number;
  baseCapacityMinutes: number;
  availableMinutes: number;
  occupancyPct: number;
}

export interface InactivePatientAlertItem {
  patientId: string;
  fullName: string;
  socialName: string | null;
  phoneWhatsapp: string | null;
  lastSessionDateKey: string | null;
  daysSinceLastActivity: number;
}

export interface ClinicAnalyticsOverview {
  todayDateKey: string;
  inactivityDaysThreshold: number;
  monthlySeries12: AnalyticsMonthPoint[];
  monthlySeries6: AnalyticsMonthPoint[];
  attendance: AttendanceAnalytics;
  averageTicketCents: number;
  paidEntriesEvaluatedCount: number;
  weeklyOccupancy: WeeklyOccupancyAnalytics;
  inactiveActivePatients: InactivePatientAlertItem[];
}

function diffDaysBetweenDateKeys(earlierKey: string, laterKey: string): number {
  const [y1, m1, d1] = earlierKey.split("-").map(Number);
  const [y2, m2, d2] = laterKey.split("-").map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(0, Math.floor((ms2 - ms1) / (24 * 60 * 60 * 1000)));
}

function formatMonthShort(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const label = MONTH_SHORT_PT[(m || 1) - 1] ?? monthKey;
  return `${label}/${String(y).slice(-2)}`;
}

/**
 * Pure clinic analytics aggregator (100% Firebase Spark client-side):
 * - 6 & 12-month cash-basis revenue vs. Livro-Caixa expenses & net result
 * - Attendance vs. no-show rates
 * - Average ticket (R$)
 * - Current week schedule occupancy (booked hours vs. weekly capacity minus active blocks)
 * - Active patients without upcoming session for > X days (configurable threshold)
 */
export async function getClinicAnalyticsOverview(
  organizationId: string,
  options?: {
    todayDateKey?: string;
    inactivityDaysThreshold?: number;
    weeklyCapacityHours?: number;
  },
  store: MentalistyStore = getStore(),
): Promise<ClinicAnalyticsOverview> {
  const todayDateKey =
    options?.todayDateKey ?? formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
  const inactivityDaysThreshold = Math.max(
    1,
    options?.inactivityDaysThreshold ?? 14,
  );
  const baseCapacityMinutes = Math.round(
    Math.max(1, options?.weeklyCapacityHours ?? 30) * 60,
  );

  const [patients, sessions, blocks, entries, expenses] = await Promise.all([
    store.listCollection<PatientDoc>(`organizations/${organizationId}/patients`),
    store.listCollection<SessionDoc>(`organizations/${organizationId}/sessions`),
    store.listCollection<ScheduleBlockDoc>(
      `organizations/${organizationId}/schedule_blocks`,
    ),
    store.listCollection<FinancialEntryDoc>(
      `organizations/${organizationId}/financial_entries`,
    ),
    store.listCollection<ClinicExpenseDoc>(
      `organizations/${organizationId}/clinic_expenses`,
    ),
  ]);

  // 1. Build 12-month window ending at current month
  const currentMonthKey = todayDateKey.slice(0, 7);
  const monthKeys12: string[] = [];
  for (let delta = -11; delta <= 0; delta++) {
    monthKeys12.push(shiftMonthKey(currentMonthKey, delta));
  }
  const monthMap = new Map<string, AnalyticsMonthPoint>(
    monthKeys12.map((mk) => [
      mk,
      {
        monthKey: mk,
        monthShort: formatMonthShort(mk),
        receivedCents: 0,
        expensesCents: 0,
        netCents: 0,
      },
    ]),
  );

  let paidSumCents = 0;
  let paidCount = 0;

  for (const entry of entries) {
    if (entry.status !== "PAID") continue;
    const effectiveDate = entry.paidDate || entry.dueDate;
    const mk = effectiveDate.slice(0, 7);
    const point = monthMap.get(mk);
    if (point) {
      point.receivedCents += entry.amountCents;
    }
    paidSumCents += entry.amountCents;
    paidCount++;
  }

  for (const exp of expenses) {
    if (exp.archivedAt) continue;
    const mk = exp.paidDate.slice(0, 7);
    const point = monthMap.get(mk);
    if (point) {
      point.expensesCents += exp.amountCents;
    }
  }

  const monthlySeries12 = monthKeys12.map((mk) => {
    const pt = monthMap.get(mk)!;
    pt.netCents = pt.receivedCents - pt.expensesCents;
    return pt;
  });
  const monthlySeries6 = monthlySeries12.slice(-6);

  // 2. Attendance vs. No-shows + Weekly Occupancy + Per-patient activity index
  const weekStartKey = getWeekStartMonday(todayDateKey);
  const weekEndKey = addDaysToDateKey(weekStartKey, 6);

  let completedCount = 0;
  let noShowChargedCount = 0;
  let noShowWaivedCount = 0;
  let canceledCount = 0;
  let completedPriceSum = 0;
  let bookedMinutes = 0;

  const hasUpcomingSessionPatientIds = new Set<string>();
  const lastActivityDateByPatient = new Map<string, string>();

  for (const s of sessions) {
    const startDate = new Date(s.startsAt);
    const endDate = new Date(s.endsAt);
    const sDateKey = formatDateKeyInTz(startDate, DEFAULT_TIMEZONE);
    const durationMin = Math.max(
      0,
      Math.round((endDate.getTime() - startDate.getTime()) / 60000),
    );

    if (s.status === "COMPLETED") {
      completedCount++;
      completedPriceSum += s.priceCents;
    } else if (s.status === "NO_SHOW_CHARGED") {
      noShowChargedCount++;
    } else if (s.status === "NO_SHOW_WAIVED") {
      noShowWaivedCount++;
    } else if (s.status === "CANCELED") {
      canceledCount++;
    }

    // Current week occupancy counts active clinical slots
    if (
      sDateKey >= weekStartKey &&
      sDateKey <= weekEndKey &&
      (s.status === "SCHEDULED" ||
        s.status === "CONFIRMED" ||
        s.status === "COMPLETED")
    ) {
      bookedMinutes += durationMin;
    }

    // Retention tracking: upcoming vs last attended/recorded date
    if (
      (s.status === "SCHEDULED" || s.status === "CONFIRMED") &&
      sDateKey >= todayDateKey
    ) {
      hasUpcomingSessionPatientIds.add(s.patientId);
    }

    if (
      s.status === "COMPLETED" ||
      s.status === "NO_SHOW_CHARGED" ||
      s.status === "NO_SHOW_WAIVED"
    ) {
      const prev = lastActivityDateByPatient.get(s.patientId);
      if (!prev || sDateKey > prev) {
        lastActivityDateByPatient.set(s.patientId, sDateKey);
      }
    }
  }

  const evaluatedTotal =
    completedCount + noShowChargedCount + noShowWaivedCount;
  const attendanceRatePct =
    evaluatedTotal > 0 ? Math.round((completedCount / evaluatedTotal) * 100) : 0;
  const noShowRatePct =
    evaluatedTotal > 0
      ? Math.round(
          ((noShowChargedCount + noShowWaivedCount) / evaluatedTotal) * 100,
        )
      : 0;

  const averageTicketCents =
    paidCount > 0
      ? Math.round(paidSumCents / paidCount)
      : completedCount > 0
        ? Math.round(completedPriceSum / completedCount)
        : 0;

  // Weekly blocked minutes (each ALL_DAY_RANGE workday counts as 6h of clinic block; timed blocks use exact duration)
  const weekBlocks = expandScheduleBlocksForRange(
    blocks,
    weekStartKey,
    weekEndKey,
  );
  let blockedMinutes = 0;
  for (const occ of weekBlocks) {
    if (occ.isAllDay) {
      blockedMinutes += 360; // 6h typical clinical day
    } else {
      const mins = Math.max(
        0,
        Math.round((occ.endsAt.getTime() - occ.startsAt.getTime()) / 60000),
      );
      blockedMinutes += Math.min(mins, 480);
    }
  }
  const availableMinutes = Math.max(60, baseCapacityMinutes - blockedMinutes);
  const occupancyPct = Math.min(
    100,
    Math.round((bookedMinutes / availableMinutes) * 100),
  );

  // 3. Active patients with no upcoming session & inactive for >= threshold days
  const inactiveActivePatients: InactivePatientAlertItem[] = [];
  for (const patient of patients) {
    if (patient.status !== "ACTIVE") continue;
    if (hasUpcomingSessionPatientIds.has(patient.id)) continue;

    const lastSessionDateKey =
      lastActivityDateByPatient.get(patient.id) ?? null;
    const referenceDateKey =
      lastSessionDateKey ??
      formatDateKeyInTz(new Date(patient.createdAt), DEFAULT_TIMEZONE);
    const daysSinceLastActivity = diffDaysBetweenDateKeys(
      referenceDateKey,
      todayDateKey,
    );

    if (daysSinceLastActivity >= inactivityDaysThreshold) {
      inactiveActivePatients.push({
        patientId: patient.id,
        fullName: patient.fullName,
        socialName: patient.socialName ?? null,
        phoneWhatsapp: patient.phoneWhatsapp ?? null,
        lastSessionDateKey,
        daysSinceLastActivity,
      });
    }
  }

  inactiveActivePatients.sort(
    (a, b) => b.daysSinceLastActivity - a.daysSinceLastActivity,
  );

  return {
    todayDateKey,
    inactivityDaysThreshold,
    monthlySeries12,
    monthlySeries6,
    attendance: {
      completedCount,
      noShowChargedCount,
      noShowWaivedCount,
      canceledCount,
      evaluatedTotal,
      attendanceRatePct,
      noShowRatePct,
    },
    averageTicketCents,
    paidEntriesEvaluatedCount: paidCount,
    weeklyOccupancy: {
      weekStartKey,
      weekEndKey,
      bookedMinutes,
      blockedMinutes,
      baseCapacityMinutes,
      availableMinutes,
      occupancyPct,
    },
    inactiveActivePatients,
  };
}
