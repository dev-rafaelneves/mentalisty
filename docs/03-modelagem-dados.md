# 03. Modelagem de Dados — Mentalisty (PostgreSQL + Drizzle)

## 1. Visão Geral do Modelo Relacional

A modelagem foi desenhada com três premissas estruturais:
1. **Multi-tenancy nativo via `organizations`:** todo dado de negócio pertence a uma `organization_id` (consultório individual no MVP; clínica multi-profissional na Fase 2).
2. **Separação física de sigilo clínico:** `clinical_evolutions` (Prontuário CFP) e `private_notes` (Registro Documental) são tabelas distintas, ambas com conteúdo cifrado (`AES-256-GCM`).
3. **Pronto para monetização SaaS:** `plans` e `organization_subscriptions` já nascem no schema (no beta fechado, cada organização recebe um plano `beta_free` ou `trial` sem exigir gateway de pagamento).

---

## 2. Diagrama Entidade-Relacionamento (ER)

```mermaid
erDiagram
    users ||--o{ organization_members : "participa"
    organizations ||--o{ organization_members : "possui"
    organizations ||--|| organization_settings : "configura"
    plans ||--o{ organization_subscriptions : "define"
    organizations ||--o| organization_subscriptions : "assina"

    organizations ||--o{ patients : "atende"
    patients ||--o{ patient_intake_tokens : "recebe"
    patients ||--o| patient_anamneses : "possui"
    patients ||--o{ billing_packages : "contrata"
    patients ||--o{ recurrence_rules : "tem"
    patients ||--o{ sessions : "participa"
    patients ||--o{ clinical_evolutions : "registra"
    patients ||--o{ private_notes : "tem_notas"
    patients ||--o{ financial_entries : "paga"

    recurrence_rules ||--o{ sessions : "gera"
    billing_packages ||--o{ sessions : "consome"
    billing_packages ||--o| financial_entries : "cobra"
    sessions ||--o| clinical_evolutions : "origina"
    sessions ||--o| private_notes : "origina"
    sessions ||--o| financial_entries : "gera"
    clinical_evolutions ||--o{ clinical_evolution_addendums : "complementa"

    organizations ||--o{ audit_logs : "audita"
```

---

## 3. Detalhamento das Tabelas

### 3.1. Identidade, Consultório e Planos (Better Auth + Domínio)

> As tabelas base de autenticação (`users`, `sessions_auth`, `accounts`, `verifications`, `two_factors`, `organizations`, `organization_members`, `invitations`) seguem o padrão do **Better Auth** (com plugin `organization` e `twoFactor`). Abaixo estão as extensões de domínio do Mentalisty.

#### `psychologist_profiles`
Dados profissionais do psicólogo (1:1 com `users`).
- `id` (uuid, PK)
- `user_id` (text/uuid, FK -> `users.id`, unique)
- `crp_number` (varchar(20), not null) — ex: `06/123456`
- `cpf_enc` (text, nullable) — CPF do profissional (cifrado, opcional para recibos)
- `cnpj` (varchar(18), nullable) — opcional se atuar como PJ
- `phone_whatsapp` (varchar(20))
- `specialty_approach` (varchar(100), nullable) — ex: TCC, Psicanálise
- `created_at`, `updated_at` (timestamptz)

#### `organization_settings`
Configurações operacionais do consultório (1:1 com `organizations`).
- `id` (uuid, PK)
- `organization_id` (text/uuid, FK -> `organizations.id`, unique)
- `default_session_duration_min` (integer, default `50`)
- `default_session_price_cents` (integer, default `0`)
- `default_telehealth_url` (text, nullable)
- `pix_key` (text, nullable)
- `pix_recipient_name` (varchar(150), nullable)
- `whatsapp_reminder_template` (text) — com placeholders `{paciente}`, `{data}`, `{hora}`, `{link}`
- `whatsapp_billing_template` (text) — com placeholders `{paciente}`, `{valor}`, `{referencia}`, `{pix}`
- `default_anamnesis_schema` (jsonb) — perguntas padrão da anamnese
- `created_at`, `updated_at` (timestamptz)

#### `plans` e `organization_subscriptions` *(preparação SaaS)*
- `plans`: `id`, `slug` (`beta_free`, `solo_pro`, `clinic`), `name`, `max_active_patients` (integer, nullable = ilimitado), `max_members` (integer), `price_monthly_cents`, `is_active`.
- `organization_subscriptions`: `id`, `organization_id` (unique), `plan_id`, `status` (`TRIALING`, `ACTIVE`, `BETA_FREE`, `PAST_DUE`, `CANCELED`), `trial_ends_at`, `current_period_end`, `external_customer_id` (nullable — futuro Stripe/Asaas), `external_subscription_id` (nullable).

---

### 3.2. Pacientes e Anamnese Pública

#### `patients`
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `primary_psychologist_id` (FK -> `users.id`, not null)
- `status` (enum: `ACTIVE`, `PAUSED`, `ARCHIVED`, default `ACTIVE`)
- `full_name` (varchar(180), not null)
- `social_name` (varchar(180), nullable)
- `birth_date` (date, nullable)
- `cpf_enc` (text, nullable) — **AES-256-GCM** (beneficiário no Receita Saúde)
- `email` (varchar(180), nullable)
- `phone_whatsapp` (varchar(20), nullable)
- `emergency_contact_name` (varchar(150), nullable)
- `emergency_contact_phone` (varchar(20), nullable)
- `emergency_contact_relation` (varchar(80), nullable)
- `payer_is_patient` (boolean, default `true`)
- `payer_name` (varchar(180), nullable)
- `payer_cpf_enc` (text, nullable) — **AES-256-GCM** (pagador no Receita Saúde, quando diferente do paciente)
- `billing_mode` (enum: `PER_SESSION`, `PACKAGE_MONTHLY`, default `PER_SESSION`)
- `default_session_price_cents` (integer, nullable) — sobrescreve o padrão do consultório
- `default_modality` (enum: `ONLINE`, `IN_PERSON`, default `ONLINE`)
- `telehealth_url` (text, nullable)
- `lgpd_consent_at` (timestamptz, nullable)
- `lgpd_consent_version` (varchar(20), nullable)
- `archived_at` (timestamptz, nullable)
- `created_at`, `updated_at` (timestamptz)
- **Índices:** `(organization_id, status)`, `(organization_id, full_name)`

#### `patient_intake_tokens`
Tokens temporários de uso único para preenchimento público de cadastro + anamnese + termo LGPD.
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `token_hash` (varchar(64), unique, not null) — SHA-256 do token enviado na URL
- `expires_at` (timestamptz, not null)
- `used_at` (timestamptz, nullable)
- `created_by_user_id` (FK -> `users.id`, not null)
- `created_at` (timestamptz)

#### `patient_anamneses`
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, unique, not null)
- `answers_enc` (text, not null) — JSON estruturado cifrado com **AES-256-GCM**
- `key_version` (smallint, default `1`)
- `filled_by` (enum: `PATIENT_LINK`, `PSYCHOLOGIST`)
- `submitted_at` (timestamptz, nullable)
- `updated_at` (timestamptz)

---

### 3.3. Agenda e Recorrência

#### `recurrence_rules`
Define a série de sessões recorrentes (semanal ou quinzenal).
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `psychologist_id` (FK -> `users.id`, not null)
- `frequency` (enum: `WEEKLY`, `BIWEEKLY`, not null)
- `day_of_week` (smallint, 0-6, not null)
- `start_time_local` (time, not null) — horário no fuso da organização (ex: `America/Sao_Paulo`)
- `duration_min` (integer, default `50`)
- `starts_on` (date, not null)
- `ends_on` (date, nullable)
- `occurrences_count` (integer, nullable)
- `is_active` (boolean, default `true`)
- `created_at`, `updated_at` (timestamptz)

#### `sessions`
Cada sessão concreta na agenda (avulsa ou materializada de uma `recurrence_rule`).
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `psychologist_id` (FK -> `users.id`, not null)
- `recurrence_rule_id` (FK -> `recurrence_rules.id`, nullable)
- `billing_package_id` (FK -> `billing_packages.id`, nullable)
- `starts_at` (timestamptz, not null)
- `ends_at` (timestamptz, not null)
- `modality` (enum: `ONLINE`, `IN_PERSON`, not null)
- `telehealth_url` (text, nullable)
- `status` (enum: `SCHEDULED`, `CONFIRMED`, `COMPLETED`, `NO_SHOW_CHARGED`, `NO_SHOW_WAIVED`, `CANCELED`, `RESCHEDULED`, default `SCHEDULED`)
- `price_cents` (integer, not null) — valor congelado no momento do agendamento/conclusão
- `rescheduled_to_session_id` (uuid, nullable, self-FK)
- `whatsapp_reminder_sent_at` (timestamptz, nullable) — registrado quando o psicólogo clica no botão de envio
- `created_at`, `updated_at` (timestamptz)
- **Índices:** `(organization_id, starts_at)`, `(organization_id, patient_id, starts_at)`, `(organization_id, psychologist_id, starts_at)`

---

### 3.4. Módulo Clínico (CFP / Sigilo)

#### `clinical_evolutions` *(Prontuário Psicológico — CFP Res. 01/2009)*
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `session_id` (FK -> `sessions.id`, unique, nullable) — permite evolução vinculada à sessão ou registro clínico avulso
- `author_user_id` (FK -> `users.id`, not null)
- `author_crp_snapshot` (varchar(20), not null) — CRP congelado no momento da finalização
- `evolution_date` (date, not null)
- `status` (enum: `DRAFT`, `FINALIZED`, default `DRAFT`)
- `content_enc` (text, not null) — **AES-256-GCM**
- `content_sha256` (varchar(64), nullable) — hash de integridade gerado ao finalizar
- `key_version` (smallint, default `1`)
- `finalized_at` (timestamptz, nullable)
- `created_at`, `updated_at` (timestamptz)
- **Índices:** `(organization_id, patient_id, evolution_date DESC)`

#### `clinical_evolution_addendums` *(Retificações de Evoluções Finalizadas)*
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `clinical_evolution_id` (FK -> `clinical_evolutions.id`, not null)
- `author_user_id` (FK -> `users.id`, not null)
- `author_crp_snapshot` (varchar(20), not null)
- `content_enc` (text, not null) — **AES-256-GCM**
- `content_sha256` (varchar(64), not null)
- `key_version` (smallint, default `1`)
- `created_at` (timestamptz, not null) — imutável após criação

#### `private_notes` *(Registro Documental — Sigilo Exclusivo do Psicólogo)*
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `session_id` (FK -> `sessions.id`, unique, nullable)
- `author_user_id` (FK -> `users.id`, not null)
- `note_date` (date, not null)
- `content_enc` (text, not null) — **AES-256-GCM**
- `key_version` (smallint, default `1`)
- `created_at`, `updated_at` (timestamptz)
- **Índices:** `(organization_id, patient_id, author_user_id, note_date DESC)`

---

### 3.5. Financeiro e Receita Saúde

#### `billing_packages` *(Pacotes de Sessões ou Mensalidades)*
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `type` (enum: `SESSION_PACK`, `MONTHLY_FIXED`, not null)
- `title` (varchar(120), not null) — ex: `"Pacote 4 sessões - Out/2026"` ou `"Mensalidade Out/2026"`
- `total_sessions` (integer, nullable) — preenchido para `SESSION_PACK`
- `used_sessions` (integer, default `0`)
- `amount_cents` (integer, not null)
- `reference_month` (varchar(7), nullable) — formato `YYYY-MM`
- `status` (enum: `ACTIVE`, `COMPLETED`, `CANCELED`, default `ACTIVE`)
- `created_at`, `updated_at` (timestamptz)

#### `financial_entries` *(Lançamentos a Receber / Recebidos)*
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `patient_id` (FK -> `patients.id`, not null)
- `session_id` (FK -> `sessions.id`, unique, nullable) — preenchido quando cobrança é por sessão
- `billing_package_id` (FK -> `billing_packages.id`, unique, nullable) — preenchido quando cobrança é de pacote/mensalidade
- `description` (varchar(200), not null)
- `amount_cents` (integer, not null)
- `due_date` (date, not null)
- `status` (enum: `PENDING`, `PAID`, `CANCELED`, default `PENDING`)
- `paid_at` (timestamptz, nullable)
- `payment_method` (enum: `PIX`, `BANK_TRANSFER`, `CASH`, `CARD`, `OTHER`, nullable)
- `receita_saude_declared_at` (timestamptz, nullable) — marcação de controle fiscal do psicólogo
- `whatsapp_charge_sent_at` (timestamptz, nullable)
- `created_at`, `updated_at` (timestamptz)
- **Índices:** `(organization_id, status, due_date)`, `(organization_id, paid_at)`, `(organization_id, patient_id)`

---

### 3.6. Auditoria

#### `audit_logs` *(Append-only)*
- `id` (uuid, PK)
- `organization_id` (FK -> `organizations.id`, not null)
- `actor_user_id` (FK -> `users.id`, nullable) — nulo quando ação é de link público anônimo (anamnese)
- `action` (varchar(80), not null)
- `resource_type` (varchar(60), not null)
- `resource_id` (uuid, not null)
- `metadata` (jsonb, nullable) — nunca armazena texto clínico em claro!
- `ip_address` (varchar(45), nullable)
- `user_agent` (text, nullable)
- `created_at` (timestamptz, not null, default now)
- **Índices:** `(organization_id, created_at DESC)`, `(organization_id, resource_type, resource_id)`

---

## 4. Invariantes e Regras de Negócio Críticas no Banco/Serviço

1. **Vínculo Agenda → Financeiro:**
   - Se o paciente usa `billing_mode = 'PER_SESSION'` e a sessão muda para `COMPLETED` ou `NO_SHOW_CHARGED`, cria (ou reativa) o `financial_entry` vinculado à `session_id` (idempotente via constraint `UNIQUE(session_id)`).
   - Se a sessão volta para `CANCELED` ou `NO_SHOW_WAIVED` e o lançamento ainda estiver `PENDING`, o lançamento é automaticamente marcado como `CANCELED`. (Se já estiver `PAID`, exige confirmação explícita do psicólogo para estornar/creditar).
   - Se a sessão está vinculada a um `billing_package_id`, ela não cria `financial_entry` avulso; apenas incrementa `used_sessions` quando `COMPLETED` ou `NO_SHOW_CHARGED`.
2. **Proibição de Mutação Pós-Finalização:**
   - Qualquer tentativa de editar ou excluir `clinical_evolutions` onde `status = 'FINALIZED'` lança erro de domínio (`409 Conflict`).
3. **Resolução de Pagador vs. Beneficiário (Receita Saúde):**
   - Na exportação do Receita Saúde, se `patients.payer_is_patient = true`, usa `patients.cpf_enc` para ambos (pagador e beneficiário). Caso contrário, usa `patients.payer_cpf_enc` como pagador e `patients.cpf_enc` como beneficiário.
