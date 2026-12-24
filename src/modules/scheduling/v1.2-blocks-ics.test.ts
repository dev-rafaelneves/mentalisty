import { describe, expect, it } from "vitest";
import { listRecentAuditLogs } from "@/lib/audit";
import { MemoryDocumentStore } from "@/lib/firebase/store";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";
import { createPatient } from "@/modules/patients/service";
import {
  createScheduleBlockSchema,
  expandScheduleBlocksForRange,
} from "./blocks";
import { buildIcsCalendar, getPatientInitialsLabel } from "./ics";
import {
  createScheduleBlock,
  createSessionOrSeries,
  deleteScheduleBlock,
  listAgendaBlocksForRange,
  listSessionsInRange,
  ScheduleConflictError,
} from "./service";
import { getUtcRangeForDateKeys } from "./date-utils";

describe("v1.2 Fase 1 — Schedule Blocks & RFC 5545 .ics Export", () => {
  it("validates block schemas and expands ONE_OFF, ALL_DAY_RANGE, and WEEKLY_RECURRING occurrences", () => {
    expect(
      createScheduleBlockSchema.safeParse({
        type: "ONE_OFF",
        title: "Consulta médica",
        startsOn: "2026-08-10",
        startTimeLocal: "14:00",
        endTimeLocal: "13:00",
      }).success,
    ).toBe(false);

    expect(
      createScheduleBlockSchema.safeParse({
        type: "WEEKLY_RECURRING",
        title: "Almoço",
        startsOn: "2026-08-01",
        startTimeLocal: "12:00",
        endTimeLocal: "13:00",
        daysOfWeek: [],
      }).success,
    ).toBe(false);

    const expanded = expandScheduleBlocksForRange(
      [
        {
          id: "blk-1",
          organizationId: "org-1",
          psychologistId: "u-1",
          type: "WEEKLY_RECURRING",
          title: "Almoço",
          reason: null,
          startsOn: "2026-08-03",
          endsOn: null,
          startTimeLocal: "12:00",
          endTimeLocal: "13:00",
          daysOfWeek: [1, 3, 5], // Mon, Wed, Fri
          isActive: true,
          createdAt: "2026-08-01T00:00:00.000Z",
          updatedAt: "2026-08-01T00:00:00.000Z",
        },
        {
          id: "blk-2",
          organizationId: "org-1",
          psychologistId: "u-1",
          type: "ALL_DAY_RANGE",
          title: "Férias",
          reason: "Recesso",
          startsOn: "2026-08-08",
          endsOn: "2026-08-09",
          startTimeLocal: null,
          endTimeLocal: null,
          daysOfWeek: [],
          isActive: true,
          createdAt: "2026-08-01T00:00:00.000Z",
          updatedAt: "2026-08-01T00:00:00.000Z",
        },
      ],
      "2026-08-03",
      "2026-08-09",
    );

    // 3 lunch slots (Mon Aug 3, Wed Aug 5, Fri Aug 7) + 2 vacation days (Sat Aug 8, Sun Aug 9)
    expect(expanded).toHaveLength(5);
    expect(expanded.filter((e) => e.isAllDay)).toHaveLength(2);
    expect(expanded.filter((e) => e.title === "Almoço")).toHaveLength(3);
  });

  it("blocks conflicting sessions, warns on existing sessions when creating blocks, and exports CFP-safe .ics", async () => {
    const store = new MemoryDocumentStore();
    const userId = "uid-v12-psych";
    const { organizationId } = await ensurePersonalOrganizationForUser(
      {
        userId,
        userName: "Dr. Carlos Andrade",
        userEmail: "carlos@consultorio.com",
        emailVerified: true,
      },
      store,
    );
    const ctx = { userId, organizationId };

    const { id: patientId } = await createPatient(
      ctx,
      {
        fullName: "Maria Silva",
        socialName: "",
        birthDate: "1994-04-12",
        cpf: "",
        email: "maria@paciente.test",
        phoneWhatsapp: "(11) 99999-1111",
        emergencyContactName: "",
        emergencyContactPhone: "",
        emergencyContactRelation: "",
        payerIsPatient: true,
        payerName: "",
        payerCpf: "",
        billingMode: "PER_SESSION",
        defaultSessionPriceBrl: "180,00",
        defaultModality: "ONLINE",
        telehealthUrl: "https://meet.google.com/sala-maria",
      },
      store,
    );

    // 1. Schedule an existing session on Monday 2026-08-10 at 12:00
    await createSessionOrSeries(
      ctx,
      {
        patientId,
        date: "2026-08-10",
        startTime: "12:00",
        durationMin: 50,
        modality: "ONLINE",
        telehealthUrl: "https://meet.google.com/sala-maria",
        priceBrl: "180,00",
        recurrence: "NONE",
      },
      store,
    );

    // 2. Create recurring Mon-Fri 12:00-13:00 lunch block -> warns about the existing Aug 10 session
    const { block, affectedSessions } = await createScheduleBlock(
      ctx,
      {
        type: "WEEKLY_RECURRING",
        title: "Horário de Almoço",
        reason: "",
        startsOn: "2026-08-10",
        endsOn: "",
        startTimeLocal: "12:00",
        endTimeLocal: "13:00",
        daysOfWeek: [1, 2, 3, 4, 5],
      },
      store,
    );

    expect(affectedSessions).toHaveLength(1);
    expect(affectedSessions[0].patientName).toBe("Maria Silva");
    expect(affectedSessions[0].dateBr).toBe("10/08/2026");

    // 3. Trying to schedule a new session on Tuesday 2026-08-11 at 12:15 must throw ScheduleConflictError
    await expect(
      createSessionOrSeries(
        ctx,
        {
          patientId,
          date: "2026-08-11",
          startTime: "12:15",
          durationMin: 50,
          modality: "ONLINE",
          telehealthUrl: "",
          priceBrl: "180,00",
          recurrence: "NONE",
        },
        store,
      ),
    ).rejects.toThrow(ScheduleConflictError);

    // 4. Listing expanded blocks for the week returns 5 lunch occurrences
    const weekBlocks = await listAgendaBlocksForRange(
      organizationId,
      "2026-08-10",
      "2026-08-16",
      store,
    );
    expect(weekBlocks).toHaveLength(5);

    // 5. Deleting the block frees Tuesday 12:15 for booking
    await deleteScheduleBlock(ctx, block.id, store);
    await expect(
      createSessionOrSeries(
        ctx,
        {
          patientId,
          date: "2026-08-11",
          startTime: "12:15",
          durationMin: 50,
          modality: "ONLINE",
          telehealthUrl: "https://meet.google.com/sala-maria",
          priceBrl: "180,00",
          recurrence: "NONE",
        },
        store,
      ),
    ).resolves.toBeDefined();

    // 6. Export .ics in CFP initials privacy mode vs full_name mode
    const sessions = await listSessionsInRange(
      organizationId,
      getUtcRangeForDateKeys("2026-08-10", "2026-08-16"),
      store,
    );
    expect(sessions).toHaveLength(2);
    expect(getPatientInitialsLabel("Maria Silva")).toBe("M.S.");

    const icsInitials = buildIcsCalendar(sessions, {
      organizationName: "Consultório Carlos",
      privacyMode: "initials",
    });
    expect(icsInitials).toContain("BEGIN:VCALENDAR\r\n");
    expect(icsInitials).toContain("SUMMARY:Atendimento Clínico — M.S.");
    expect(icsInitials).not.toContain("Maria Silva");
    expect(icsInitials).toContain("https://meet.google.com/sala-maria");

    const icsFullName = buildIcsCalendar(sessions, {
      organizationName: "Consultório Carlos",
      privacyMode: "full_name",
    });
    expect(icsFullName).toContain("SUMMARY:Sessão — Maria Silva");

    // 7. Audit trail recorded both block lifecycle actions
    const logs = await listRecentAuditLogs(organizationId, 30, store);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("SCHEDULE_BLOCK_CREATED");
    expect(actions).toContain("SCHEDULE_BLOCK_DELETED");
  });
});
