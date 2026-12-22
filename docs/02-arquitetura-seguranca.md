# 02. Arquitetura Técnica, Segurança e Conformidade (CFP / LGPD) — 100% Firebase Spark

## 1. Stack Tecnológica Definida (Zero Custo Fixo / Plano Spark)

| Camada | Tecnologia | Justificativa |
| :--- | :--- | :--- |
| **Framework Frontend** | **Next.js 15 (App Router, Static Export `output: "export"`) + TypeScript** | Gera HTML/JS/CSS estáticos em `out/` compatíveis 100% com o **Firebase Hosting (Plano Spark)**, mantendo navegação rápida, rotas limpas (`cleanUrls: true`) e arquitetura modular |
| **Hospedagem** | **Firebase Hosting (Spark)** (`mentalisty.web.app`) | CDN global com HTTPS automático, headers de segurança configurados em `firebase.json` e zero necessidade de Cloud Run, Cloud Functions ou cartão de crédito |
| **Banco de Dados** | **Cloud Firestore** (Native Mode, região `southamerica-east1` — São Paulo) | Acesso direto autenticado via Firebase Web SDK (`firebase/firestore`) protegido por **Firestore Security Rules** multi-tenant estritas, com residência de dados no Brasil e criptografia em repouso gerenciada pelo Google Cloud |
| **Autenticação** | **Firebase Authentication (Web SDK)** | E-mail/senha, verificação de e-mail (`sendEmailVerification`), redefinição de senha (`sendPasswordResetEmail`) e reautenticação para troca de senha — 100% gratuito no Spark |
| **UI & Estilo** | **Tailwind CSS v4 + Radix Tabs + Lucide Icons** | Interface calma, acessível, rápida e responsiva (Desktop-first + PWA mobile-friendly) |
| **Validação** | **Zod** | Validação tipada aplicada antes de qualquer gravação no Firestore (e reforçada nas Security Rules) |
| **Geração de PDF** | **PDF Client-Side no Navegador** (impressão estruturada com escape HTML estrito) | Gera Prontuário Psicológico (CFP Res. 01/2009), Declaração de Comparecimento (CFP Res. 06/2019) e Recibo Simples de Pagamento diretamente no navegador, 100% compatível com Spark |

---

## 2. Arquitetura de Software (Monólito Modular Client-First)

```text
src/
├── app/
│   ├── (auth)/                   # Login, cadastro, esqueci-senha, redefinir-senha
│   ├── (public)/
│   │   └── anamnese/             # Formulário público ?token=... + aceite LGPD
│   ├── (dashboard)/              # Layout autenticado (sidebar desktop + bottom nav mobile)
│   │   ├── painel/               # Visão geral, atendimentos de hoje e indicadores LGPD
│   │   ├── agenda/               # Calendário Dia/Semana/Mês + recorrência + drawer rápido
│   │   ├── pacientes/            # Lista, /novo e /detalhe?id=... (Prontuário CFP, Anotações Privadas, Anamnese, Ficha)
│   │   ├── financeiro/           # Painel mensal, cobranças, pacotes, Pix WhatsApp, Receita Saúde (CSV) e Recibos PDF
│   │   └── configuracoes/        # Perfil CRP, Pix, templates WhatsApp, Segurança, Auditoria
│   └── onboarding/               # Configuração inicial obrigatória do consultório
├── components/
│   ├── auth-provider.tsx         # Contexto global Firebase Auth + membership da organização
│   ├── security-panel.tsx        # Verificação de e-mail, alteração de senha e status de segurança
│   ├── agenda/                   # AgendaBoard, NewSessionModal, SessionDrawer
│   └── ...                       # Formulários de paciente, anamnese pública, workspace, shell
├── modules/                      # Regras de negócio puras (100% compatíveis com browser e Vitest)
│   ├── organizations/            # Provisionamento do consultório, onboarding, configurações, planos
│   ├── patients/                 # CRUD pacientes, arquivamento CFP, anamnese, links públicos e auto-sync
│   ├── scheduling/               # Sessões, expansão semanal/quinzenal, conflitos, remarcação
│   ├── clinical/                 # Prontuário CFP, travamento SHA-256, adendos imutáveis, anotações privadas e exportação PDF
│   └── finance/                  # Sincronização Agenda->Financeiro, pacotes/mensalidades, Receita Saúde CSV e PDFs client-side
└── lib/
    ├── firebase/                 # client.ts, store.ts (ClientFirestoreStore + MemoryDocumentStore), types.ts
    ├── audit/                    # Trilha de auditoria append-only com sanitização de campos sensíveis
    ├── id.ts                     # createUuid() e generateRandomToken() usando Web Crypto API
    ├── validators.ts             # CRP, CPF, BRL, Onboarding
    └── whatsapp.ts               # Templates e links wa.me
```

> **Rotas estáticas com query string:** Como o Next.js Static Export (`output: "export"`) não usa servidor dinâmico em runtime, rotas com identificador dinâmico utilizam query parameters limpos: `/pacientes/detalhe?id=<patientId>` e `/anamnese?token=<token>`.

---

## 3. Segurança Multi-Tenant no Firestore (`firestore.rules`)

Sem servidor intermediário no plano Spark, a barreira de autorização real reside nas **Firestore Security Rules** executadas nos servidores do Google antes de qualquer leitura ou escrita:

1. **Identidade verificada:** `request.auth != null` obrigatório em todos os recursos privados (`users/{uid}`, `psychologist_profiles/{uid}` e `organizations/{orgId}/...`).
2. **Isolamento por Consultório (`isOrgMember(orgId)`):**
   - Um usuário só acessa documentos dentro de `organizations/{orgId}/...` se existir `organizations/{orgId}/members/{request.auth.uid}` ou se for `ownerUserId` da organização.
   - Um psicólogo **nunca** consegue ler ou gravar dados de outro tenant, mesmo manipulando o JavaScript do navegador.
3. **Guarda Mínima CFP (Sem exclusão física) e Imutabilidade Pós-Finalização:**
   - As coleções `patients`, `anamneses`, `sessions`, `clinical_evolutions`, `addendums` e `private_notes` têm `allow delete: if false;` nas Security Rules.
   - Em `clinical_evolutions/{evoId}`, `allow update` só é permitido enquanto `resource.data.status == 'DRAFT'`. Uma vez finalizada (`status == 'FINALIZED'`, com `finalizedAt`, `authorCrpSnapshot` e `contentSha256`), a evolução torna-se **permanentemente imutável no servidor do Firestore**.
   - Retificações entram apenas na subcoleção `clinical_evolutions/{evoId}/addendums/{addendumId}` (append-only: `allow update, delete: if false`), aceita apenas quando a evolução pai já está `FINALIZED`.
   - Em `private_notes/{noteId}` (Registro Documental), `allow get`, `allow list`, `allow create` e `allow update` exigem `resource.data.authorUserId == request.auth.uid`, isolando o sigilo exclusivo do psicólogo autor mesmo em futuras clínicas multi-profissionais.
4. **Trilha de Auditoria Imutável (`audit_logs`):**
   - `allow create: if isOrgMember(orgId) && request.resource.data.actorUserId == request.auth.uid;`
   - `allow update, delete: if false;` — impossível alterar ou apagar registros de auditoria pelo cliente.
   - Além disso, `src/lib/audit/index.ts` sanitiza metadados antes da gravação, redigindo qualquer chave sensível (`content`, `plaintext`, `answers`, `cpf`, `password`, `secret`, `token`).
5. **Cabeçalhos HTTP de Segurança (`firebase.json`):**
   - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritivo e `Cache-Control: no-store` na rota `/anamnese`.

---

## 4. Fluxo Seguro da Anamnese Pública LGPD no Plano Spark (`public_intakes/{token}`)

Para permitir que o paciente preencha sua ficha e aceite o Termo LGPD **sem criar conta** e **sem precisar de Cloud Functions (Blaze)**:

1. O psicólogo autenticado gera um link em `/pacientes/detalhe?id=...` usando um token criptográfico aleatório de 32 bytes (`generateRandomToken()` via Web Crypto API).
2. O app cria o documento efêmero `public_intakes/{token}` contendo apenas o mínimo necessário (`organizationId`, `patientId`, `organizationName`, `psychologistName`, `patientFirstName`, `expiresAtMs`, `usedAt: null`).
3. **Proteção nas Firestore Rules para `public_intakes/{token}`:**
   - `allow list: if false;` — impede qualquer listagem ou varredura de tokens.
   - `allow get:` liberado somente para o membro da organização ou enquanto `usedAt == null && expiresAtMs > request.time.toMillis()`.
   - `allow update:` uso único estrito — só aceita transição de `usedAt == null` para `usedAt != null` antes do vencimento, exigindo `lgpdConsentAccepted == true` e imutabilidade de `token`, `organizationId`, `patientId`, `expiresAtMs` e `createdByUserId`.
4. **Importação e Limpeza Automática:** assim que o psicólogo abre `/pacientes/detalhe?id=...`, `syncSubmittedIntakeForPatient()` lê a submissão pendente em `public_intakes/{token}`, grava os dados pessoais + anamnese + consentimento LGPD nas subcoleções privadas da organização, registra `INTAKE_SUBMITTED` em `audit_logs` e **deleta o documento temporário `public_intakes/{token}`**.

---

## 5. Segurança de Conta no Plano Spark vs. Evolução Futura (Blaze)

- **Ativo 100% no Plano Spark:**
  - Autenticação via **Firebase Authentication** (E-mail e Senha) com verificação de e-mail (`sendEmailVerification`) e redefinição de senha nativa.
  - Alteração de senha com **reautenticação obrigatória** (`EmailAuthProvider.credential` + `reauthenticateWithCredential`) na aba *Segurança*.
  - Criptografia em trânsito (HTTPS/TLS) e em repouso gerenciada pelo Google Cloud Firestore.
  - Multi-tenancy, imutabilidade da auditoria e bloqueio de exclusão física garantidos no servidor pelas Firestore Security Rules.
- **Evolução opcional futura (Plano Blaze / Identity Platform):**
  - **MFA / 2FA nativo (TOTP/SMS)** exige ativar o *Google Cloud Identity Platform* (disponível mediante upgrade para o plano Blaze). O Mentalisty não simula 2FA apenas no front-end e informa essa fronteira de forma transparente na tela de *Configurações → Segurança*.
  - Criptografia adicional em nível de aplicação gerenciada no servidor (`AES-256-GCM` com Secret Manager) também pode ser reintroduzida se o projeto optar por backend server-side no futuro.
