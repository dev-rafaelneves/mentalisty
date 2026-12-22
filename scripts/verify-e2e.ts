import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createAuthInstance } from "@/lib/auth";
import { closeDb, createDbBundle } from "@/lib/db";
import { runMigrations } from "@/lib/db/migrate";
import { seedPlans } from "@/lib/db/seed";
import {
  ensurePersonalOrganizationForUser,
  saveOnboardingAndSettings,
} from "@/modules/organizations/service";
import {
  createPatient,
  createPatientIntakeToken,
} from "@/modules/patients/service";
import {
  DEFAULT_TIMEZONE,
  formatDateKeyInTz,
} from "@/modules/scheduling/date-utils";
import { createSessionOrSeries } from "@/modules/scheduling/service";

const PORT = 3107;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TMP_DB_DIR = path.resolve(process.cwd(), ".data", "e2e-verify-tmp");

async function waitForHealth(): Promise<void> {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Production server did not become healthy in time.");
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`E2E ASSERTION FAILED: ${message}`);
  }
}

async function main() {
  fs.rmSync(TMP_DB_DIR, { recursive: true, force: true });
  process.env.DATABASE_URL = `pglite://${TMP_DB_DIR}`;

  // 1. Seed isolated PostgreSQL (PGlite) database with onboarded psychologist + patient + intake token
  const bundle = createDbBundle(process.env.DATABASE_URL);
  globalThis.__mentalistyDbBundle = bundle;
  await runMigrations(bundle);
  await seedPlans(bundle.db);

  const auth = createAuthInstance();
  const signUp = await auth.api.signUpEmail({
    body: {
      name: "Dra. Clara E2E",
      email: "clara.e2e@mentalisty.test",
      password: "SenhaForte#2026",
    },
  });
  const org = await ensurePersonalOrganizationForUser(
    { userId: signUp.user.id, userName: signUp.user.name },
    bundle.db,
  );
  await saveOnboardingAndSettings(
    { userId: signUp.user.id, organizationId: org.organizationId },
    {
      organizationName: "Consultório Clara E2E",
      crpNumber: "06/554433",
      cpf: "529.982.247-25",
      cnpj: "",
      phoneWhatsapp: "(11) 98888-7777",
      specialtyApproach: "TCC",
      defaultSessionDurationMin: 50,
      defaultSessionPriceBrl: "200,00",
      defaultTelehealthUrl: "https://meet.google.com/clara-e2e",
      cancellationPolicyNote: "24h de antecedência",
      pixKey: "clara@e2e.com.br",
      pixRecipientName: "Clara E2E",
      whatsappReminderTemplate: "Olá {paciente}, sessão {data} {hora}.",
      whatsappBillingTemplate: "Olá {paciente}, valor {valor}, Pix {pix}.",
    },
    { markOnboardingCompleted: true },
    bundle.db,
  );

  const { id: patientId } = await createPatient(
    { userId: signUp.user.id, organizationId: org.organizationId },
    {
      fullName: "Joana Pereira E2E",
      socialName: "Jo",
      birthDate: "1994-03-10",
      cpf: "",
      email: "joana@e2e.test",
      phoneWhatsapp: "(11) 97777-6666",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      payerIsPatient: true,
      payerName: "",
      payerCpf: "",
      billingMode: "PER_SESSION",
      defaultSessionPriceBrl: "200,00",
      defaultModality: "ONLINE",
      telehealthUrl: "",
    },
    bundle.db,
  );

  const intakeToken = await createPatientIntakeToken(
    { userId: signUp.user.id, organizationId: org.organizationId },
    patientId,
    { expiresInDays: 7 },
    bundle.db,
  );

  // Seed a weekly recurring session starting today so Phase 2 Agenda views are verified live
  const todayDateKey = formatDateKeyInTz(new Date(), DEFAULT_TIMEZONE);
  await createSessionOrSeries(
    { userId: signUp.user.id, organizationId: org.organizationId },
    {
      patientId,
      date: todayDateKey,
      startTime: "14:00",
      durationMin: 50,
      modality: "ONLINE",
      telehealthUrl: "https://meet.google.com/clara-joana-e2e",
      priceBrl: "200,00",
      recurrence: "WEEKLY",
      occurrencesCount: 4,
    },
    bundle.db,
  );

  // Close seeded PGlite handle before spawning Next.js server on the same data directory
  await closeDb();

  const srv = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        DATABASE_URL: `pglite://${TMP_DB_DIR}`,
        BETTER_AUTH_URL: BASE_URL,
        NEXT_PUBLIC_APP_URL: BASE_URL,
      },
    },
  );
  srv.stderr.on("data", (d) => process.stderr.write(d));

  try {
    await waitForHealth();

    // 2. Verify /api/health
    const health = (await (await fetch(`${BASE_URL}/api/health`)).json()) as {
      status: string;
      phase: number;
    };
    assert(health.status === "ok" && health.phase === 2, "Health check failed");

    // 3. Public GET /anamnese/[valid-token] renders form with CRP & organization name (no cookies!)
    const intakePageRes = await fetch(
      `${BASE_URL}/anamnese/${intakeToken.rawToken}`,
    );
    const intakeHtml = await intakePageRes.text();
    assert(intakePageRes.status === 200, "Valid intake page did not return 200");
    assert(
      intakeHtml.includes("Consultório Clara E2E") &&
        intakeHtml.includes("06/554433"),
      "Intake page missing organization name or psychologist CRP",
    );

    // 4. Public POST /api/public/intake/[valid-token] succeeds with LGPD consent & returns Cache-Control: no-store
    const submitRes = await fetch(
      `${BASE_URL}/api/public/intake/${intakeToken.rawToken}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.50",
        },
        body: JSON.stringify({
          fullName: "Joana Pereira E2E",
          socialName: "Jo",
          birthDate: "1994-03-10",
          cpf: "529.982.247-25",
          email: "joana@e2e.test",
          phoneWhatsapp: "(11) 97777-6666",
          emergencyContactName: "Marcos Pereira",
          emergencyContactRelation: "Irmão",
          emergencyContactPhone: "(11) 96666-5555",
          payerIsPatient: true,
          answers: {
            main_complaint: "Dificuldade para dormir e estresse elevado",
            previous_therapy: "Primeira vez em terapia",
          },
          lgpdConsentAccepted: true,
        }),
      },
    );
    assert(submitRes.status === 200, `Intake submit returned ${submitRes.status}`);
    assert(
      submitRes.headers.get("cache-control")?.includes("no-store"),
      "Expected Cache-Control: no-store on intake submission response",
    );

    // 5. Replaying the same single-use token must fail with HTTP 409 (USED)
    const replayRes = await fetch(
      `${BASE_URL}/api/public/intake/${intakeToken.rawToken}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.51",
        },
        body: JSON.stringify({
          fullName: "Joana Pereira E2E",
          phoneWhatsapp: "(11) 97777-6666",
          payerIsPatient: true,
          answers: { main_complaint: "Tentativa de reenvio" },
          lgpdConsentAccepted: true,
        }),
      },
    );
    assert(replayRes.status === 409, `Expected 409 on token replay, got ${replayRes.status}`);

    // 6. Reloading GET /anamnese/[used-token] renders "Formulário já preenchido"
    const usedHtml = await (
      await fetch(`${BASE_URL}/anamnese/${intakeToken.rawToken}`)
    ).text();
    assert(
      usedHtml.includes("Formulário já preenchido"),
      "Used token page did not display 'Formulário já preenchido'",
    );

    // 7. Sign in via live Better Auth endpoint and verify authenticated pages
    const signInRes = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE_URL },
      body: JSON.stringify({
        email: "clara.e2e@mentalisty.test",
        password: "SenhaForte#2026",
      }),
    });
    assert(signInRes.status === 200, `Live sign-in failed (${signInRes.status})`);
    const rawCookies = signInRes.headers.getSetCookie
      ? signInRes.headers.getSetCookie()
      : [signInRes.headers.get("set-cookie")];
    const cookieHeader = rawCookies
      .filter((c): c is string => Boolean(c))
      .map((c) => c.split(";")[0])
      .join("; ");
    assert(cookieHeader.length > 0, "Missing session cookie after sign-in");

    // 8. Authenticated /pacientes lists Joana with LGPD & Anamnese badges
    const pacientesHtml = await (
      await fetch(`${BASE_URL}/pacientes`, { headers: { cookie: cookieHeader } })
    ).text();
    assert(
      pacientesHtml.includes("Joana Pereira E2E") &&
        pacientesHtml.includes("LGPD") &&
        pacientesHtml.includes("Anamnese"),
      "Authenticated /pacientes missing patient or LGPD/Anamnese badges",
    );

    // 9. Authenticated /pacientes/[id] displays decrypted anamnesis & masked CPF
    const detailRes = await fetch(`${BASE_URL}/pacientes/${patientId}`, {
      headers: { cookie: cookieHeader },
    });
    const detailHtml = await detailRes.text();
    assert(detailRes.status === 200, `Patient detail returned ${detailRes.status}`);
    assert(
      detailHtml.includes("Dificuldade para dormir e estresse elevado"),
      "Patient detail missing decrypted anamnesis text",
    );
    assert(
      detailHtml.includes("529.***.***-25"),
      "Patient detail missing masked CPF in serialized page props",
    );
    assert(
      detailHtml.includes("LGPD v") && detailHtml.includes("aceito"),
      "Patient detail missing LGPD consent badge",
    );

    // 10. Malformed patient UUID returns clean 404 (not 500!)
    const badUuidRes = await fetch(`${BASE_URL}/pacientes/not-a-valid-uuid`, {
      headers: { cookie: cookieHeader },
    });
    assert(
      badUuidRes.status === 404,
      `Expected 404 for malformed UUID, got ${badUuidRes.status}`,
    );

    // 11. Authenticated /painel displays live patient, LGPD & today's agenda counts
    const painelRes = await fetch(`${BASE_URL}/painel`, {
      headers: { cookie: cookieHeader },
    });
    const painelHtml = (await painelRes.text()).replace(/<!--\s*-->/g, "");
    assert(
      painelRes.status === 200 &&
        painelHtml.includes("Consultório Clara E2E") &&
        painelHtml.includes("1/1") &&
        painelHtml.includes("1 anamneses") &&
        painelHtml.includes("Atendimentos de Hoje") &&
        painelHtml.includes("14:00"),
      "Dashboard /painel missing live patient, LGPD, or today's agenda metrics",
    );

    // 12. Phase 2 Agenda views (week, day, month) render the recurring session cleanly
    const agendaWeekHtml = (
      await (
        await fetch(`${BASE_URL}/agenda?view=week&date=${todayDateKey}`, {
          headers: { cookie: cookieHeader },
        })
      ).text()
    ).replace(/<!--\s*-->/g, "");
    assert(
      agendaWeekHtml.includes("14:00") && agendaWeekHtml.includes("Jo"),
      "Agenda week view missing seeded recurring session",
    );

    const agendaDayHtml = (
      await (
        await fetch(`${BASE_URL}/agenda?view=day&date=${todayDateKey}`, {
          headers: { cookie: cookieHeader },
        })
      ).text()
    ).replace(/<!--\s*-->/g, "");
    assert(
      agendaDayHtml.includes("14:00–14:50") && agendaDayHtml.includes("Jo"),
      "Agenda day view missing seeded session time range",
    );

    const agendaMonthRes = await fetch(
      `${BASE_URL}/agenda?view=month&date=${todayDateKey}`,
      { headers: { cookie: cookieHeader } },
    );
    const agendaMonthHtml = (await agendaMonthRes.text()).replace(/<!--\s*-->/g, "");
    assert(
      agendaMonthRes.status === 200 && agendaMonthHtml.includes("14:00"),
      "Agenda month view failed to render recurring sessions",
    );

    console.log("ALL 14 FULL-LIFECYCLE PHASE 0 + 1 + 2 E2E CHECKS PASSED!");
  } finally {
    srv.kill();
    await new Promise((r) => setTimeout(r, 400));
    fs.rmSync(TMP_DB_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
