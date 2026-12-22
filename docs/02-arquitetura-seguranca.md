# 02. Arquitetura Técnica, Segurança e Conformidade (CFP / LGPD)

## 1. Stack Tecnológica Definida

| Camada | Tecnologia | Justificativa |
| :--- | :--- | :--- |
| **Framework Full-Stack** | **Next.js (App Router) + TypeScript** | Monólito modular em um único repositório, Server Components/Server Actions para manter lógica sensível e criptografia 100% no servidor |
| **UI & Estilo** | **Tailwind CSS + shadcn/ui + Lucide Icons** | Interface limpa, acessível, rápida e calma; controle total sobre o design system sem lock-in |
| **Banco de Dados** | **PostgreSQL gerenciado** (Neon ou Supabase em `sa-east-1` — São Paulo) | Baixa latência no Brasil, conformidade de residência de dados (LGPD), robustez transacional |
| **ORM & Migrações** | **Drizzle ORM + Drizzle Kit** | Tipagem estrita em TypeScript, queries previsíveis e leves, excelente performance em ambientes serverless/edge-friendly |
| **Autenticação & Multi-tenancy** | **Better Auth** (plugins: `organization`, `twoFactor`) | Auth moderna em TypeScript, 2FA (TOTP) nativo e suporte pronto a Organizations para evoluir de consultório individual para clínica multi-profissional |
| **Validação** | **Zod** | Validação única compartilhada entre formulários e Server Actions / Route Handlers |
| **Geração de PDF** | **`@react-pdf/renderer`** (server-side) | Geração declarativa e confiável de Declaração de Comparecimento, Recibo Simples e Exportação de Prontuário sem depender de headless Chrome pesado |
| **Hospedagem** | **Vercel** (região `gru1` — São Paulo) ou container Node (Railway/Render/Fly) | Deploy contínuo simples, TLS automático e baixa latência junto ao banco `sa-east-1` |
| **Mobile / PWA** | **Web Responsivo + Web App Manifest (PWA)** | Instalável na tela inicial do celular para acesso rápido à agenda do dia, WhatsApp e baixas financeiras |

---

## 2. Arquitetura de Software (Monólito Modular)

Para manter simplicidade operacional sem criar acoplamento espaguete, o código é organizado por **domínios de negócio** com uma camada clara de segurança e acesso a dados:

```text
src/
├── app/
│   ├── (auth)/                  # Login, cadastro, verificação de e-mail, 2FA
│   ├── (public)/
│   │   └── anamnese/[token]/    # Formulário público de cadastro/anamnese + termo LGPD
│   ├── (dashboard)/             # Layout autenticado (desktop sidebar + mobile bottom nav)
│   │   ├── agenda/              # Calendário semanal/mensal/dia
│   │   ├── pacientes/           # Lista, ficha, prontuário, anotações privadas
│   │   ├── financeiro/          # Painel mensal, lançamentos, pacotes, Receita Saúde
│   │   └── configuracoes/       # Perfil CRP, Pix, templates WhatsApp, segurança/2FA
│   └── api/
│       ├── auth/[...all]/       # Better Auth handler
│       └── pdf/                 # Route Handlers protegidos para download de PDFs
├── modules/                     # Regras de negócio isoladas por domínio
│   ├── organizations/           # Workspace/clínica, limites de plano, configurações
│   ├── patients/                # CRUD pacientes, arquivamento, tokens de anamnese
│   ├── scheduling/              # Sessões, expansão de recorrência, mudanças de status
│   ├── clinical/                # Prontuário, finalização/travamento, adendos, anotações privadas
│   ├── finance/                 # Cobrança por sessão/pacote, baixas, exportação Receita Saúde
│   └── documents/               # Templates e geradores PDF (Recibo, Declaração, Prontuário)
├── lib/
│   ├── auth.ts                  # Configuração Better Auth (2FA + Organization)
│   ├── db/                      # Conexão Drizzle, schema e helpers tenant-scoped
│   ├── crypto/                  # Criptografia AES-256-GCM + versionamento de chaves
│   ├── audit/                   # Helper obrigatório de trilha de auditoria
│   └── whatsapp.ts              # Montagem segura de links wa.me com templates
└── components/                  # Design system (shadcn/ui) e componentes compartilhados
```

---

## 3. Estratégia Multi-Tenant (Pronto para Clínicas)

Mesmo no MVP (onde cada psicólogo tem 1 consultório individual):
1. Ao criar conta, o sistema cria automaticamente uma **Organization** (o consultório do psicólogo) com o usuário como `owner` e perfil de `psychologist`.
2. **Todas as tabelas de domínio** (`patients`, `sessions`, `clinical_evolutions`, `private_notes`, `financial_entries`, `audit_logs`, etc.) possuem coluna obrigatória `organization_id` (NOT NULL + índice composto com `id` ou `created_at`).
3. **Regra de Isolamento Obrigatória (Defense in Depth):**
   - Toda Server Action / Route Handler autenticado passa por um helper `requireSessionContext()` que retorna `{ userId, organizationId, role }`.
   - Toda query e mutação no banco **sempre** inclui `.where(and(eq(table.organizationId, ctx.organizationId), ...))`.
   - **Separação de acesso clínico futuro:** `clinical_evolutions` e `private_notes` também armazenam `author_user_id` (`psychologist_id`). Quando clínicas com recepcionistas entrarem na Fase 2, o perfil `receptionist` terá acesso a `scheduling`, `patients` (dados básicos) e `finance`, mas bloqueio total no nível de serviço/autorização a `clinical_evolutions` e `private_notes`.

---

## 4. Segurança e Criptografia de Dados Clínicos (LGPD Art. 11)

Dados psicológicos são **dados pessoais sensíveis de saúde**. Além de TLS 1.3 em trânsito e criptografia em repouso do provedor PostgreSQL, o Mentalisty aplica **criptografia em nível de aplicação (`AES-256-GCM`)**.

### 4.1. O que é criptografado em nível de aplicação
| Tabela / Campo | Criptografado (`AES-256-GCM`)? | Motivo |
| :--- | :--- | :--- |
| `clinical_evolutions.content_enc` | **Sim** | Conteúdo clínico do prontuário |
| `clinical_evolution_addendums.content_enc` | **Sim** | Adendos clínicos |
| `private_notes.content_enc` | **Sim** | Registro documental / sigilo absoluto |
| `patient_anamneses.answers_enc` | **Sim** | Histórico de saúde/queixa inicial |
| `patients.cpf_enc` / `patients.payer_cpf_enc` | **Sim** (+ hash opcional se precisar busca) | Dado sensível identificável para Receita Saúde |
| `patients.full_name`, `sessions.starts_at`, `financial_entries.amount_cents` | Não (criptografia de disco do Postgres) | Necessários para busca, ordenação de agenda e somatórios financeiros |

### 4.2. Design Técnico da Criptografia (`src/lib/crypto`)
- **Algoritmo:** `AES-256-GCM` (criptografia autenticada — garante confidencialidade e integridade contra adulteração).
- **IV / Nonce:** 12 bytes aleatórios (`crypto.randomBytes(12)`) únicos **por registro/gravação** — nunca reutilizado.
- **AAD (Additional Authenticated Data):** Vincular `${organizationId}:${entityType}:${entityId}` no AAD do AES-GCM. Isso impede ataques de *ciphertext swapping* (mesmo com acesso ao banco, não é possível copiar o texto cifrado de um paciente/tenant para outro e descriptografar).
- **Versionamento de Chave (`key_version`):**
  - Cada campo cifrado armazena formato estruturado (ex: `v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>` ou colunas dedicadas `content_enc` + `key_version`).
  - A chave mestra (`ENCRYPTION_MASTER_KEY_V1`, 32 bytes em hex/base64) reside exclusivamente em variável de ambiente segura do servidor (nunca no repositório, nunca exposta ao cliente `NEXT_PUBLIC_*`).
  - Suporta rotação de chave futura sem downtime (lê pela versão armazenada e re-cifra sob demanda ou via job).

---

## 5. Conformidade CFP (Resoluções nº 01/2009 e nº 06/2019)

1. **Separação Física no Banco entre Prontuário e Registro Documental:**
   - Tabelas distintas: `clinical_evolutions` (Prontuário Psicológico) e `private_notes` (Registro Documental).
   - O gerador de PDF de exportação de prontuário consulta **exclusivamente** `clinical_evolutions` + `clinical_evolution_addendums` (com `status = 'FINALIZED'`), eliminando risco de vazamento acidental de anotações privadas.
2. **Imutabilidade de Evoluções Finalizadas:**
   - Quando o psicólogo clica em **Finalizar Evolução**:
     - `status` muda de `DRAFT` para `FINALIZED`.
     - `finalized_at` recebe timestamp do servidor.
     - Um `content_hash` (SHA-256 do conteúdo em texto plano) é gravado para evidência de integridade.
   - A camada de serviço **recusa** qualquer `UPDATE` ou `DELETE` em evoluções com `status = 'FINALIZED'`. Correções só podem ser feitas criando um registro em `clinical_evolution_addendums`.
3. **Guarda Mínima de 5 Anos:**
   - Pacientes e prontuários não sofrem `DELETE` físico pela interface. O arquivamento altera `patients.status = 'ARCHIVED'` e registra `archived_at`.
   - Políticas futuras de expurgo só podem atuar após `5 anos` da última evolução/atendimento (salvo determinação legal).
4. **Declaração de Comparecimento (Res. CFP 06/2019):**
   - Contém apenas identificação do profissional (Nome + CRP), identificação do paciente, data e horário de atendimento — **sem** informar diagnóstico, CID ou conteúdo clínico.

---

## 6. Trilha de Auditoria (`audit_logs`) e Segurança de Endpoints

### 6.1. Eventos Registrados Automaticamente
Todo evento sensível grava um registro append-only em `audit_logs` contendo `organization_id`, `actor_user_id`, `action`, `resource_type`, `resource_id`, `ip_hash` (ou IP truncado/armazenado conforme política), `user_agent` e `created_at`:
- Visualização/leitura de prontuário ou anotações privadas (`CLINICAL_RECORD_VIEWED`, `PRIVATE_NOTE_VIEWED`)
- Criação, edição de rascunho e finalização de evolução (`EVOLUTION_CREATED`, `EVOLUTION_FINALIZED`, `EVOLUTION_ADDENDUM_ADDED`)
- Exportação de PDF de prontuário ou dados financeiros (`PRONTUARIO_EXPORTED`, `RECEITA_SAUDE_EXPORTED`)
- Geração e submissão de link público de anamnese (`INTAKE_TOKEN_CREATED`, `INTAKE_SUBMITTED`)
- Alterações de segurança (ativação/desativação de 2FA, troca de senha)

### 6.2. Segurança do Link Público de Anamnese (`/anamnese/[token]`)
- O token na URL é um segredo criptográfico aleatório de 32 bytes (`base64url`).
- No banco, armazena-se **apenas o hash SHA-256 do token** (`token_hash`) — assim, mesmo um dump do banco não revela links ativos.
- O token possui **expiração** (ex: 7 dias), **uso único** (`used_at` preenchido na submissão) e **rate limiting** por IP para evitar brute-force ou spam.
- O formulário exige aceite explícito do **Termo de Privacidade/LGPD** antes de habilitar o botão de envio, registrando `lgpd_consent_at` e `lgpd_consent_version`.

---

## 7. Experiência Responsiva e PWA

- **Desktop-first:** Navegação lateral limpa, agenda semanal em grade fluida, tela de prontuário em duas colunas/abas confortáveis para digitação longa com atalhos de teclado e autosave silencioso.
- **Mobile-friendly / PWA:** Barra de navegação inferior focada nas 3 ações de bolso do psicólogo: **Hoje (Agenda)**, **Pacientes** e **Financeiro**. Ações de WhatsApp abrem diretamente o aplicativo nativo via `https://wa.me/55...`.
- **Segurança no PWA:** Dados clínicos **não** são cacheados offline no Service Worker/IndexedDB no MVP, garantindo que nenhum prontuário fique exposto no armazenamento local do dispositivo em caso de perda ou acesso indevido.
