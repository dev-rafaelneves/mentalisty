# 03. Modelagem de Dados — Mentalisty (Cloud Firestore — Plano Spark)

## 1. Premissas do Modelo Documental (NoSQL Multi-Tenant)

A modelagem no **Cloud Firestore** (região `southamerica-east1` — São Paulo) segue isolamento hierárquico por consultório (`organizations/{organizationId}`), acesso autenticado direto via Firebase Web SDK protegido por **Firestore Security Rules multi-tenant estritas** (`firestore.rules`) e separação física de documentos clínicos sensíveis.

---

## 2. Mapa de Coleções e Subcoleções

```mermaid
flowchart TD
    Root["Cloud Firestore (Projeto: mentalisty — Plano Spark)"]
    Root --> Users["users/{uid}"]
    Root --> Profiles["psychologist_profiles/{uid}"]
    Root --> PublicIntakes["public_intakes/{token} (efêmero / uso único)"]
    Root --> Orgs["organizations/{orgId}"]

    Orgs --> Members["members/{uid}"]
    Orgs --> Settings["settings/default"]
    Orgs --> Sub["subscription/current"]
    Orgs --> Audit["audit_logs/{logId} (append-only)"]
    Orgs --> Patients["patients/{patientId}"]
    Orgs --> Anamneses["anamneses/{patientId}"]
    Orgs --> RecRules["recurrence_rules/{ruleId}"]
    Orgs --> Sessions["sessions/{sessionId}"]
    Orgs --> Evolutions["clinical_evolutions/{evoId}"]
    Evolutions --> Addendums["addendums/{addendumId} (append-only)"]
    Orgs --> PrivateNotes["private_notes/{noteId} (sigilo autor)"]
    Orgs --> Packages["billing_packages/{pkgId}"]
    Orgs --> Finance["financial_entries/{entryId}"]
```

> **Catálogo de planos:** os planos SaaS (`beta_free`, `solo_pro`, `clinic`) são definidos em constante tipada (`PLAN_CATALOG` em `src/lib/firebase/types.ts`), dispensando scripts de seed no servidor.

---

## 3. Detalhamento das Coleções

### 3.1. Raiz Global (Identidade e Pré-Cadastro Público Efêmero)

#### `users/{uid}`
Espelho de domínio do usuário autenticado no Firebase Auth (acessível apenas por `request.auth.uid == uid`):
- `id`, `name`, `email`, `emailVerified`, `activeOrganizationId`, `createdAt`, `updatedAt`.

#### `psychologist_profiles/{uid}`
Perfil profissional do psicólogo (acessível apenas pelo próprio `uid`):
- `id`, `userId`, `organizationId`, `crpNumber` (ex: `06/123456`), `cpf`, `cnpj`, `phoneWhatsapp`, `specialtyApproach`, `createdAt`, `updatedAt`.

#### `public_intakes/{token}` *(Efêmero — uso único, 7 dias, sem listagem)*
Documento temporário para o paciente preencher o link público `/anamnese?token={token}` sem precisar de login nem Cloud Functions:
- `token` (32 bytes aleatórios hex), `organizationId`, `patientId`, `organizationName`, `psychologistName`, `patientFirstName`.
- `expiresAt` (ISO), `expiresAtMs` (epoch ms validado contra `request.time.toMillis()` nas Security Rules), `usedAt` (`null` até o envio).
- `lgpdConsentAccepted`, `lgpdConsentVersion`, `submittedPayload` (dados pessoais + respostas de anamnese submetidos pelo paciente).
- `createdByUserId`, `createdAt`.
- **Ciclo de vida:** assim que o psicólogo abre `/pacientes/detalhe?id={patientId}`, o app sincroniza `submittedPayload` para as subcoleções privadas da organização e **deleta** o documento `public_intakes/{token}`.

---

### 3.2. Subcoleções Isoladas sob `organizations/{orgId}/`

Todas protegidas por `isOrgMember(orgId)` nas Security Rules:

#### `organizations/{orgId}` (Documento raiz do consultório)
- `id`, `name`, `slug`, `ownerUserId`, `createdAt`, `updatedAt`.

#### `organizations/{orgId}/members/{uid}`
- `userId`, `organizationId`, `role` (`owner` | `psychologist` | `receptionist`), `createdAt`.

#### `organizations/{orgId}/settings/default`
- `timezone` (`America/Sao_Paulo`), `defaultSessionDurationMin` (50), `defaultSessionPriceCents`, `defaultTelehealthUrl`, `cancellationPolicyNote`, `pixKey`, `pixRecipientName`, `whatsappReminderTemplate`, `whatsappBillingTemplate`, `defaultAnamnesisSchema`, `onboardingCompletedAt`, `createdAt`, `updatedAt`.

#### `organizations/{orgId}/subscription/current`
- `organizationId`, `planSlug` (`beta_free`), `status` (`BETA_FREE` | `TRIALING` | `ACTIVE` | `PAST_DUE` | `CANCELED`), `trialEndsAt`, `currentPeriodEnd`, `externalCustomerId`, `externalSubscriptionId`.

#### `organizations/{orgId}/patients/{patientId}` *(Sem delete nas Rules — guarda CFP 5 anos)*
- `id`, `organizationId`, `primaryPsychologistId`, `status` (`ACTIVE` | `PAUSED` | `ARCHIVED`).
- `fullName`, `fullNameLower`, `socialName`, `socialNameLower`, `birthDate`, `cpf`, `email`, `phoneWhatsapp`.
- `emergencyContactName`, `emergencyContactPhone`, `emergencyContactRelation`.
- `payerIsPatient`, `payerName`, `payerCpf` (pagador para Receita Saúde).
- `billingMode` (`PER_SESSION` | `PACKAGE_MONTHLY`), `defaultSessionPriceCents`, `defaultModality` (`ONLINE` | `IN_PERSON`), `telehealthUrl`.
- `lgpdConsentAt`, `lgpdConsentVersion`, `hasAnamnesis`, `activeIntakeToken` (referência ao token efêmero pendente para auto-sincronização e limpeza), `archivedAt`, `createdAt`, `updatedAt`.

#### `organizations/{orgId}/anamneses/{patientId}` *(Sem delete nas Rules)*
- `patientId`, `organizationId`, `answers` (mapa de perguntas/respostas da anamnese), `filledBy` (`PATIENT_LINK` | `PSYCHOLOGIST`), `submittedAt`, `updatedAt`.

#### `organizations/{orgId}/recurrence_rules/{ruleId}`
- `id`, `organizationId`, `patientId`, `psychologistId`, `frequency` (`WEEKLY` | `BIWEEKLY`), `dayOfWeek` (0–6), `startTimeLocal`, `durationMin`, `startsOn`, `endsOn`, `occurrencesCount`, `isActive`, `createdAt`, `updatedAt`.

#### `organizations/{orgId}/sessions/{sessionId}` *(Sem delete nas Rules — histórico clínico preservado)*
- `id`, `organizationId`, `patientId`, `psychologistId`, `recurrenceRuleId`, `recurrenceFrequency`, `billingPackageId`.
- `startsAt` (ISO), `startsAtMs` (epoch ms para filtros de intervalo), `endsAt`, `endsAtMs`.
- `modality` (`ONLINE` | `IN_PERSON`), `telehealthUrl`, `status` (`SCHEDULED` | `CONFIRMED` | `COMPLETED` | `NO_SHOW_CHARGED` | `NO_SHOW_WAIVED` | `CANCELED` | `RESCHEDULED`).
- `priceCents`, `rescheduledToSessionId`, `whatsappReminderSentAt`, `createdAt`, `updatedAt`.

#### `organizations/{orgId}/audit_logs/{logId}` *(Append-only imutável nas Rules)*
- `id`, `organizationId`, `actorUserId`, `action`, `resourceType`, `resourceId`, `metadata` (sanitizado — nunca contém texto clínico, senhas, CPF ou tokens), `createdAt`, `createdAtMs`.

#### `organizations/{orgId}/clinical_evolutions/{evoId}` *(Imutável após FINALIZED · Sem delete)*
- `id`, `organizationId`, `patientId`, `sessionId`, `authorUserId`, `authorNameSnapshot`, `authorCrpSnapshot`.
- `evolutionDate` (`YYYY-MM-DD`), `recordType` (`SESSION_EVOLUTION` | `INITIAL_EVALUATION` | `REFERRAL` | `DISCHARGE_SUMMARY` | `OTHER`), `title`, `procedures`, `content`.
- `status` (`DRAFT` | `FINALIZED`), `finalizedAt`, `contentSha256` (hash SHA-256 canônico para verificação de integridade), `createdAt`, `updatedAt`.
- Subcoleção **`addendums/{addendumId}`** *(Append-only imutável nas Rules — somente em evoluções `FINALIZED`)*: `id`, `organizationId`, `evolutionId`, `patientId`, `authorUserId`, `authorNameSnapshot`, `authorCrpSnapshot`, `content`, `contentSha256`, `createdAt`.

#### `organizations/{orgId}/private_notes/{noteId}` *(Registro Documental — sigilo exclusivo do autor · Sem delete)*
- `id`, `organizationId`, `patientId`, `sessionId`, `authorUserId` (validado nas Rules em `get`, `list`, `create` e `update`).
- `noteDate` (`YYYY-MM-DD`), `title`, `content`, `tags` (array de etiquetas temáticas), `archivedAt` (arquivamento suave sem exclusão física), `createdAt`, `updatedAt`.

#### `organizations/{orgId}/billing_packages/{pkgId}` *(Pacotes e Mensalidades · Sem delete)*
- `id`, `organizationId`, `patientId`, `type` (`SESSION_PACKAGE` | `MONTHLY_PLAN`), `title`, `referenceMonth` (`YYYY-MM`).
- `totalSessions`, `usedSessions`, `totalPriceCents`, `status` (`ACTIVE` | `COMPLETED` | `ARCHIVED`), `startsOn`, `expiresOn`, `createdAt`, `updatedAt`.

#### `organizations/{orgId}/financial_entries/{entryId}` *(Lançamentos Financeiros · Sem delete)*
- `id`, `organizationId`, `patientId`, `sessionId`, `billingPackageId`, `sourceType` (`SESSION` | `PACKAGE` | `MANUAL`).
- `description`, `competenceMonth` (`YYYY-MM`), `dueDate` (`YYYY-MM-DD`), `amountCents`, `status` (`PENDING` | `PAID` | `WAIVED` — atraso calculado dinamicamente quando `PENDING` e `dueDate < hoje`).
- `paidDate`, `paidAt`, `paymentMethod` (`PIX` | `TRANSFER` | `CASH` | `CARD` | `OTHER`), `notes`, `whatsappBillingSentAt`.
- `receitaSaudeLaunched` (boolean), `receitaSaudeLaunchedAt`, `createdAt`, `updatedAt`.

---

## 4. Índices Compostos (`firestore.indexes.json`)

Os índices compostos do Cloud Firestore estão versionados em `firestore.indexes.json` e cobrem:
- `patients`: `(status ASC, fullNameLower ASC)`
- `sessions`: `(psychologistId ASC, startsAtMs ASC)` e `(recurrenceRuleId ASC, startsAtMs ASC)`
- `audit_logs`: `(resourceType ASC, createdAtMs DESC)`
- `clinical_evolutions`: `(patientId ASC, evolutionDate DESC)`
- `private_notes`: `(patientId ASC, authorUserId ASC, noteDate DESC)`
- `financial_entries`: `(status ASC, dueDate ASC)`
