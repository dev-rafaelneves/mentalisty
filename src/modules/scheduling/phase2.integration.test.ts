import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { createAuthInstance } from "@/lib/auth";
import { closeDb, createDbBundle, getDb } from "@/lib/db";
import { runMigrations } from "@/lib/db/migrate";
import { recurrenceRules, sessions } from "@/lib/db/schema";
import { seedPlans } from "@/lib/db/seed";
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

describe("Phase 2 PostgreSQL (PGlite) integration: Scheduling, recurrence, series edits, rescheduling, conflicts & tenant isolation", () => {
  const testMasterKey = crypto.randomBytes(32).toString("hex");
  let tenantA: { userId: string; organizationId: string };
  let tenantB: { userId: string; organizationId: string };
  let patientAId: string;
  let archivedPatientAId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = "memory://";
    process.env.ENCRYPTION_ACTIVE_KEY_VERSION = "1";
    process.env.ENCRYPTION_MASTER_KEY_V1 = testMasterKey;
    process.env.BETTER_AUTH_SECRET =
      "test-secret-with-at-least-32-characters-long";
    process.env.BETTER_AUTH_URL = "http://localhost:3000";

    const bundle = createDbBundle("memory://");
    globalThis.__mentalistyDbBundle = bundle;
    await runMigrations(bundle);
    await seedPlans(bundle.db);

    const auth = createAuthInstance();
    const db = getDb();

    const signUpA = await auth.api.signUpEmail({
      body: {
        name: "Dra. Laura Psicóloga",
        email: "laura@phase2.test",
        password: "SenhaForte#2026",
      },
    });
    const orgA = await ensurePersonalOrganizationForUser(
      { userId: signUpA.user.id, userName: signUpA.user.name },
      db,
    );
    tenantA = { userId: signUpA.user.id, organizationId: orgA.organizationId };

    const signUpB = await auth.api.signUpEmail({
      body: {
        name: "Dr. Bruno Outro",
        email: "bruno@phase2.test",
        password: "OutraSenha#2026",
      },
    });
    const orgB = await ensurePersonalOrganizationForUser(
      { userId: signUpB.user.id, userName: signUpB.user.name },
      db,
    );
    tenantB = { userId: signUpB.user.id, organizationId: orgB.organizationId };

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
      db,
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
      db,
    );
    archivedPatientAId = p2.id;
    await updatePatientStatus(tenantA, archivedPatientAId, "ARCHIVED", db);
  });

  afterAll(async () => {
    await closeDb();
  });

  it("creates single sessions, detects conflicts, blocks archived patients, and supports rescheduling with history", async () => {
    const db = getDb();

    // Rejects archived patient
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
        db,
      ),
    ).rejects.toThrow(InvalidSessionOperationError);

    // Creates single session inheriting patient telehealthUrl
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
      db,
    );
    expect(created.createdCount).toBe(1);
    expect(created.recurrenceRuleId).toBeNull();
    const sessionId = created.sessionIds[0];

    const range = getUtcRangeForDateKeys("2026-12-22", "2026-12-22");
    const dayItems = await listSessionsInRange(tenantA.organizationId, range, db);
    expect(dayItems).toHaveLength(1);
    expect(dayItems[0].telehealthUrl).toBe("https://meet.google.com/cami-fixo");
    expect(dayItems[0].priceCents).toBe(20000);
    expect(dayItems[0].startTime).toBe("10:00");
    expect(dayItems[0].endTime).toBe("10:50");

    // Overlapping slot must throw ScheduleConflictError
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
        db,
      ),
    ).rejects.toThrow(ScheduleConflictError);

    // Clinical status transitions + WhatsApp reminder tracking
    await changeSessionStatus(tenantA, sessionId, "CONFIRMED", db);
    const { sentAt } = await markWhatsAppReminderSent(tenantA, sessionId, db);
    expect(sentAt).toBeInstanceOf(Date);

    // Reschedule preserves original as RESCHEDULED and links new session
    const { newSessionId } = await rescheduleSession(
      tenantA,
      sessionId,
      {
        newDate: "2026-12-23",
        newStartTime: "15:00",
      },
      db,
    );
    expect(newSessionId).not.toBe(sessionId);

    const [originalRow] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId));
    expect(originalRow.status).toBe("RESCHEDULED");
    expect(originalRow.rescheduledToSessionId).toBe(newSessionId);

    // Original slot 10:00 is now free because original session was RESCHEDULED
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
      db,
    );
    expect(reused.createdCount).toBe(1);

    // Mark newSessionId as NO_SHOW_CHARGED & verify dashboard summary
    await changeSessionStatus(tenantA, newSessionId, "NO_SHOW_CHARGED", db);
    const summary = await getAgendaDashboardSummary(
      tenantA.organizationId,
      "2026-12-22",
      db,
    );
    expect(summary.todaySessions).toHaveLength(1);
    expect(summary.weekTotalCount).toBe(2);
  });

  it("materializes weekly/biweekly series, handles SINGLE vs THIS_AND_FOLLOWING edits/cancellations, and enforces multi-tenant isolation", async () => {
    const db = getDb();

    // Weekly series of 4 sessions starting Jan 5, 2027 at 14:00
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
      db,
    );
    expect(weekly.createdCount).toBe(4);
    expect(weekly.recurrenceRuleId).toBeTruthy();

    // Complete occurrence #1 so it must NOT be altered when editing #2+
    await changeSessionStatus(tenantA, weekly.sessionIds[0], "COMPLETED", db);

    // Edit occurrence #2 with THIS_AND_FOLLOWING -> shifts #2, #3, #4 from 14:00 to 16:00 and price to 220,00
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
      db,
    );
    expect(editRes.updatedCount).toBe(3);

    const janRange = getUtcRangeForDateKeys("2027-01-01", "2027-01-31");
    const janSessions = await listSessionsInRange(
      tenantA.organizationId,
      janRange,
      db,
    );
    expect(janSessions).toHaveLength(4);
    // #1 untouched
    expect(janSessions[0].startTime).toBe("14:00");
    expect(janSessions[0].status).toBe("COMPLETED");
    // #2, #3, #4 shifted to 16:00 with 60 min & R$ 220
    expect(janSessions[1].startTime).toBe("16:00");
    expect(janSessions[1].durationMin).toBe(60);
    expect(janSessions[2].startTime).toBe("16:00");
    expect(janSessions[3].startTime).toBe("16:00");
    expect(janSessions[3].priceCents).toBe(22000);

    // Cancel #3 and #4 with THIS_AND_FOLLOWING (leaving #1 COMPLETED and #2 SCHEDULED)
    const cancelRes = await cancelSession(
      tenantA,
      weekly.sessionIds[2],
      "THIS_AND_FOLLOWING",
      db,
    );
    expect(cancelRes.canceledCount).toBe(2);

    const [ruleRow] = await db
      .select()
      .from(recurrenceRules)
      .where(eq(recurrenceRules.id, weekly.recurrenceRuleId!));
    expect(ruleRow.isActive).toBe(false);

    // Biweekly series bounded by endsOn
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
      db,
    );
    // Feb 2, Feb 16, Mar 2 -> 3 sessions
    expect(biweekly.createdCount).toBe(3);

    // Strict Multi-Tenant Isolation: Tenant B cannot see or mutate Tenant A's sessions
    const listB = await listSessionsInRange(tenantB.organizationId, janRange, db);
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
        db,
      ),
    ).rejects.toThrow(InvalidSessionOperationError);

    await expect(
      changeSessionStatus(tenantB, weekly.sessionIds[1], "CANCELED", db),
    ).rejects.toThrow(SessionNotFoundError);

    await expect(
      cancelSession(tenantB, weekly.sessionIds[1], "SINGLE", db),
    ).rejects.toThrow(SessionNotFoundError);

    await expect(
      rescheduleSession(tenantB, weekly.sessionIds[1], {
        newDate: "2027-04-10",
        newStartTime: "12:00",
      }, db),
    ).rejects.toThrow(SessionNotFoundError);

    await expect(
      markWhatsAppReminderSent(tenantB, weekly.sessionIds[1], db),
    ).rejects.toThrow(SessionNotFoundError);

    // Audit log recorded all scheduling operations
    const logs = await listRecentAuditLogs(tenantA.organizationId, 30, db);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("SESSION_CREATED");
    expect(actions).toContain("RECURRENCE_CREATED");
    expect(actions).toContain("SESSION_UPDATED");
    expect(actions).toContain("SESSION_STATUS_CHANGED");
    expect(actions).toContain("SESSION_RESCHEDULED");
    expect(actions).toContain("SESSION_CANCELED");
  });
});
