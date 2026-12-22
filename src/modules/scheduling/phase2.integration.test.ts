import crypto from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { seedPlans } from "@/lib/firebase/seed";
import { LocalDocumentStore } from "@/lib/firebase/store";
import type { RecurrenceRuleDoc, SessionDoc } from "@/lib/firebase/types";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import { createPatient, updatePatientStatus } from "@/modules/patients/service";
import { getUtcRangeForDateKeys } from "./date-utils";
import {
  cancelSession,
  changeSessionStatus,
  createSessionOrSeries,
  getAgendaDashboardSummary,
  InvalidSessionOperationError,
  listSessionsInRange,
  markWhatsAppReminderSent,
  rescheduleSession,
  ScheduleConflictError,
  SessionNotFoundError,
  updateSession,
} from "./service";

describe("Phase 2 Firebase/Firestore integration: Scheduling, recurrence, series edits, rescheduling, conflicts & tenant isolation", () => {
  const testMasterKey = crypto.randomBytes(32).toString("hex");
  let store: LocalDocumentStore;
  let tenantA: { userId: string; organizationId: string };
  let tenantB: { userId: string; organizationId: string };
  let patientAId: string;
  let archivedPatientAId: string;

  beforeAll(async () => {
    process.env.MENTALISTY_BACKEND_MODE = "local";
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    process.env.ENCRYPTION_MASTER_KEY_V1 = testMasterKey;

    store = new LocalDocumentStore(null);
    await seedPlans(store);

    const userAId = crypto.randomUUID();
    const orgA = await ensurePersonalOrganizationForUser(
      { userId: userAId, userName: "Dra. Laura Psicóloga", userEmail: "laura@phase2.test" },
      store,
    );
    tenantA = { userId: userAId, organizationId: orgA.organizationId };

    const userBId = crypto.randomUUID();
    const orgB = await ensurePersonalOrganizationForUser(
      { userId: userBId, userName: "Dr. Bruno Outro", userEmail: "bruno@phase2.test" },
      store,
    );
    tenantB = { userId: userBId, organizationId: orgB.organizationId };

    const p1 = await createPatient(
      tenantA,
      {
        fullName: "Camila Souza",
        socialName: "Cami",
        birthDate: "1995-04-10",
        cpf: "",
        email: "cami@test.com",
        phoneWhatsapp: "(11) 98888-2222",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "200,00",
        defaultModality: "ONLINE",
        telehealthUrl: "https://meet.google.com/cami-fixo",
      },
      store,
    );
    patientAId = p1.id;

    const p2 = await createPatient(
      tenantA,
      {
        fullName: "Paciente Arquivado",
        socialName: "",
        birthDate: "",
        cpf: "",
        email: "",
        phoneWhatsapp: "",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "",
        defaultModality: "IN_PERSON",
        telehealthUrl: "",
      },
      store,
    );
    archivedPatientAId = p2.id;
    await updatePatientStatus(tenantA, archivedPatientAId, "ARCHIVED", store);
  });

  it("creates single sessions, detects conflicts, blocks archived patients, and supports rescheduling with history", async () => {
    await expect(
      createSessionOrSeries(
        tenantA,
        {
          patientId: archivedPatientAId,
          date: "2026-12-22",
          startTime: "09:00",
          durationMin: 50,
          modality: "IN_PERSON",
          priceBrl: "180,00",
          recurrence: "NONE",
        },
        store,
      ),
    ).rejects.toThrow(InvalidSessionOperationError);

    const created = await createSessionOrSeries(
      tenantA,
      {
        patientId: patientAId,
        date: "2026-12-22",
        startTime: "10:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "",
        priceBrl: "200,00",
        recurrence: "NONE",
      },
      store,
    );
    expect(created.createdCount).toBe(1);
    const sessionId = created.sessionIds[0];

    const range = getUtcRangeForDateKeys("2026-12-22", "2026-12-22");
    const dayItems = await listSessionsInRange(tenantA.organizationId, range, store);
    expect(dayItems).toHaveLength(1);
    expect(dayItems[0].telehealthUrl).toBe("https://meet.google.com/cami-fixo");
    expect(dayItems[0].priceCents).toBe(20000);

    await expect(
      createSessionOrSeries(
        tenantA,
        {
          patientId: patientAId,
          date: "2026-12-22",
          startTime: "10:30",
          durationMin: 50,
          modality: "ONLINE",
          priceBrl: "200,00",
          recurrence: "NONE",
        },
        store,
      ),
    ).rejects.toThrow(ScheduleConflictError);

    await changeSessionStatus(tenantA, sessionId, "CONFIRMED", store);
    const { sentAt } = await markWhatsAppReminderSent(tenantA, sessionId, store);
    expect(sentAt).toBeInstanceOf(Date);

    const { newSessionId } = await rescheduleSession(
      tenantA,
      sessionId,
      { newDate: "2026-12-23", newStartTime: "15:00" },
      store,
    );
    expect(newSessionId).not.toBe(sessionId);

    const originalDoc = await store.getDoc<SessionDoc>(
      `organizations/${tenantA.organizationId}/sessions/${sessionId}`,
    );
    expect(originalDoc?.status).toBe("RESCHEDULED");
    expect(originalDoc?.rescheduledToSessionId).toBe(newSessionId);

    // Freed slot can now be booked
    const reused = await createSessionOrSeries(
      tenantA,
      {
        patientId: patientAId,
        date: "2026-12-22",
        startTime: "10:00",
        durationMin: 50,
        modality: "IN_PERSON",
        priceBrl: "210,00",
        recurrence: "NONE",
      },
      store,
    );
    expect(reused.createdCount).toBe(1);

    await changeSessionStatus(tenantA, newSessionId, "NO_SHOW_CHARGED", store);
    const summary = await getAgendaDashboardSummary(
      tenantA.organizationId,
      "2026-12-22",
      store,
    );
    expect(summary.todaySessions).toHaveLength(1);
    expect(summary.weekTotalCount).toBe(2);
  });

  it("materializes weekly/biweekly series, handles SINGLE vs THIS_AND_FOLLOWING edits/cancellations, and enforces multi-tenant isolation", async () => {
    const weekly = await createSessionOrSeries(
      tenantA,
      {
        patientId: patientAId,
        date: "2027-01-05",
        startTime: "14:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "https://meet.google.com/serie",
        priceBrl: "190,00",
        recurrence: "WEEKLY",
        occurrencesCount: 4,
      },
      store,
    );
    expect(weekly.createdCount).toBe(4);
    expect(weekly.recurrenceRuleId).toBeTruthy();

    await changeSessionStatus(tenantA, weekly.sessionIds[0], "COMPLETED", store);

    const editRes = await updateSession(
      tenantA,
      weekly.sessionIds[1],
      {
        date: "2027-01-12",
        startTime: "16:00",
        durationMin: 60,
        modality: "ONLINE",
        telehealthUrl: "https://meet.google.com/serie-v2",
        priceBrl: "220,00",
        scope: "THIS_AND_FOLLOWING",
      },
      store,
    );
    expect(editRes.updatedCount).toBe(3);

    const janRange = getUtcRangeForDateKeys("2027-01-01", "2027-01-31");
    const janSessions = await listSessionsInRange(
      tenantA.organizationId,
      janRange,
      store,
    );
    expect(janSessions).toHaveLength(4);
    expect(janSessions[0].startTime).toBe("14:00");
    expect(janSessions[0].status).toBe("COMPLETED");
    expect(janSessions[1].startTime).toBe("16:00");
    expect(janSessions[3].priceCents).toBe(22000);

    const cancelRes = await cancelSession(
      tenantA,
      weekly.sessionIds[2],
      "THIS_AND_FOLLOWING",
      store,
    );
    expect(cancelRes.canceledCount).toBe(2);

    const ruleDoc = await store.getDoc<RecurrenceRuleDoc>(
      `organizations/${tenantA.organizationId}/recurrence_rules/${weekly.recurrenceRuleId}`,
    );
    expect(ruleDoc?.isActive).toBe(false);

    const biweekly = await createSessionOrSeries(
      tenantA,
      {
        patientId: patientAId,
        date: "2027-02-02",
        startTime: "11:00",
        durationMin: 50,
        modality: "IN_PERSON",
        priceBrl: "200,00",
        recurrence: "BIWEEKLY",
        endsOn: "2027-03-05",
      },
      store,
    );
    expect(biweekly.createdCount).toBe(3);

    // Tenant B isolation
    const listB = await listSessionsInRange(tenantB.organizationId, janRange, store);
    expect(listB).toHaveLength(0);

    await expect(
      createSessionOrSeries(
        tenantB,
        {
          patientId: patientAId,
          date: "2027-04-01",
          startTime: "10:00",
          durationMin: 50,
          modality: "ONLINE",
          priceBrl: "150,00",
          recurrence: "NONE",
        },
        store,
      ),
    ).rejects.toThrow(InvalidSessionOperationError);

    await expect(
      changeSessionStatus(tenantB, weekly.sessionIds[1], "CANCELED", store),
    ).rejects.toThrow(SessionNotFoundError);

    await expect(
      cancelSession(tenantB, weekly.sessionIds[1], "SINGLE", store),
    ).rejects.toThrow(SessionNotFoundError);

    await expect(
      rescheduleSession(
        tenantB,
        weekly.sessionIds[1],
        { newDate: "2027-04-10", newStartTime: "12:00" },
        store,
      ),
    ).rejects.toThrow(SessionNotFoundError);

    const logs = await listRecentAuditLogs(tenantA.organizationId, 30, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("SESSION_CREATED");
    expect(actions).toContain("RECURRENCE_CREATED");
    expect(actions).toContain("SESSION_UPDATED");
    expect(actions).toContain("SESSION_STATUS_CHANGED");
    expect(actions).toContain("SESSION_RESCHEDULED");
    expect(actions).toContain("SESSION_CANCELED");
  });
});
