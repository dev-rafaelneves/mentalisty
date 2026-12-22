# 02. Arquitetura Técnica, Segurança e Conformidade (CFP / LGPD) — Firebase

## 1. Stack Tecnológica Definida

| Camada | Tecnologia | Justificativa |
| :--- | :--- | :--- |
| **Framework Full-Stack** | **Next.js 15 (App Router) + TypeScript** | Monólito modular em um único repositório; Server Components, Server Actions e Route Handlers mantêm toda lógica clínica e criptografia 100% no servidor |
| **Hosting & Backend** | **Firebase App Hosting** (`apphosting.yaml`, Cloud Run gerenciado) | Deploy automático conectado ao GitHub (`dev-rafaelneves/mentalisty.git`), SSR nativo do Next.js, Secret Manager integrado e escalonamento automático |
| **Banco de Dados** | **Cloud Firestore** (Native Mode, região `southamerica-east1` — São Paulo) | Banco NoSQL gerenciado do Firebase com transações ACID, baixa latência no Brasil e residência de dados aderente à LGPD |
| **Autenticação** | **Firebase Authentication** + Session Cookie `__session` (`httpOnly` via Firebase Admin SDK) | E-mail/senha, verificação de e-mail e recuperação de senha nativos, com validação rigorosa no servidor |
| **2FA (TOTP)** | **RFC 6238 TOTP Server-Side** (`src/lib/crypto/totp.ts`) | Segredo TOTP e códigos de recuperação cifrados com `AES-256-GCM` no Firestore — funciona no Firebase Auth padrão **sem exigir Google Cloud Identity Platform** |
| **UI & Estilo** | **Tailwind CSS v4 + Radix Tabs + Lucide Icons** | Interface calma, acessível, rápida e responsiva (Desktop-first + PWA mobile-friendly) |
| **Validação** | **Zod** | Validação única compartilhada entre formulários, Server Actions e Route Handlers |
| **Geração de PDF** | **`@react-pdf/renderer`** (server-side, Fase 4) | Geração declarativa de Declaração de Comparecimento, Recibo Simples e Exportação de Prontuário no servidor |

---

## 2. Arquitetura de Software (Monólito Modular + Zero-Trust Firestore)

```text
src/
├── app/
│   ├── (auth)/                  # Login, cadastro, esqueci-senha, redefinir-senha, verificar-2fa
│   ├── (public)/
│   │   └── anamnese/[token]/    # Formulário público de cadastro/anamnese + termo LGPD
│   ├── (dashboard)/             # Layout autenticado (sidebar desktop + bottom nav mobile)
│   │   ├── painel/              # Visão geral, atendimentos de hoje e métricas LGPD
│   │   ├── agenda/              # Calendário Dia/Semana/Mês + recorrência + drawer rápido
│   │   ├── pacientes/           # Lista, ficha cadastral, anamnese cifrada, (Fase 3: prontuário)
│   │   ├── financeiro/          # (Fase 4: cobranças, pacotes, Receita Saúde)
│   │   └── configuracoes/       # Perfil CRP, Pix, templates WhatsApp, 2FA TOTP, Auditoria
│   └── api/
│       ├── auth/                # session (Firebase ID Token -> __session), signup/signin (dev), logout, 2fa, mode
│       ├── public/intake/[token]/ # Submissão pública com rate-limit por IP e transação atômica
│       └── health/              # Health check da aplicação e conectividade com Firestore
├── modules/                     # Regras de negócio isoladas por domínio
│   ├── organizations/           # Provisionamento do consultório, onboarding, configurações, planos
│   ├── patients/                # CRUD pacientes, arquivamento CFP, anamnese cifrada, tokens públicos
│   ├── scheduling/              # Sessões, expansão semanal/quinzenal, conflitos, remarcação
│   ├── clinical/                # (Fase 3) Prontuário CFP, travamento, adendos, anotações privadas
│   └── finance/                 # (Fase 4) Cobrança por sessão/pacote, Receita Saúde, PDFs
└── lib/
    ├── firebase/                # client.ts, admin.ts, store.ts (Firestore + LocalStore), types.ts, seed.ts
    ├── auth/                    # session-cookie.ts (__session), two-factor.ts (TOTP cifrado)
    ├── crypto/                  # index.ts (AES-256-GCM + AAD), totp.ts (RFC 6238)
    ├── audit/                   # Trilha de auditoria append-only com sanitização
    ├── session.ts               # requireSessionContext() + verificação 2FA + membership
    ├── rate-limit.ts            # Sliding-window rate limiter por IP
    ├── validators.ts            # CRP, CPF, BRL, Onboarding
    └── whatsapp.ts              # Templates e links wa.me
```

---

## 3. Zero-Trust Firestore e Isolamento Multi-Tenant

### 3.1. Firestore Security Rules (`firestore.rules`)
O navegador **nunca** lê ou grava diretamente no Cloud Firestore:
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
Toda operação passa obrigatoriamente pelo **Firebase Admin SDK** no servidor (Next.js Server Actions / Server Components / Route Handlers), garantindo:
1. Criptografia `AES-256-GCM` antes de persistir qualquer dado sensível.
2. Trilha de auditoria append-only impossível de ser forjada ou apagada pelo cliente.
3. Isolamento hierárquico estrito sob `organizations/{organizationId}/...` verificado contra `organizations/{orgId}/members/{userId}` em toda requisição autenticada via `requireSessionContext()`.

### 3.2. Sessão `__session` e Fluxo de Autenticação
1. No login/cadastro em produção, o cliente autentica no **Firebase Authentication** (`signInWithEmailAndPassword` / `createUserWithEmailAndPassword`) e obtém um `idToken`.
2. O cliente envia o `idToken` para `POST /api/auth/session`.
3. O servidor valida o `idToken` via `adminAuth.verifyIdToken(idToken, true)`, gera um **Firebase Session Cookie** (`adminAuth.createSessionCookie`) válido por 5 dias, provisiona automaticamente a `organization` individual (se for primeiro acesso) e grava o cookie `httpOnly`, `Secure`, `SameSite=Lax` com o nome **`__session`** (único nome encaminhado nativamente pela CDN do Firebase App Hosting).
4. Se o usuário tiver 2FA ativado, o servidor exige validação em `/verificar-2fa` antes de liberar o dashboard, registrando a confirmação da sessão em `two_factor_sessions/{sha256(sessionCookie)}`.

---

## 4. Criptografia de Dados Clínicos e Sensíveis (`AES-256-GCM`)

Além do TLS em trânsito e da criptografia em repouso do Google Cloud, o Mentalisty aplica **criptografia autenticada em nível de aplicação (`AES-256-GCM`)**:

- **Campos cifrados:**
  - `psychologist_profiles/{uid}.cpfEnc`
  - `users_two_factor/{uid}.secretEnc` / `pendingSecretEnc`
  - `organizations/{orgId}/patients/{patientId}.cpfEnc` e `payerCpfEnc`
  - `organizations/{orgId}/anamneses/{patientId}.answersEnc`
  - (Fase 3) `organizations/{orgId}/clinical_evolutions/{id}.contentEnc`, `addendums`, `private_notes/{id}.contentEnc`
- **IV / Nonce:** 12 bytes criptograficamente aleatórios por gravação.
- **AAD (Additional Authenticated Data):** `${organizationId}:${entityType}:${entityId}` — impede *ciphertext swapping* entre tenants ou entidades.
- **Versionamento de chave (`v1:<iv>:<tag>:<ct>`):** Chave mestra `ENCRYPTION_MASTER_KEY_V1` armazenada no **Google Cloud Secret Manager** (injetada via `apphosting.yaml`), com suporte a rotação zero-downtime (`V2`, `reEncryptString`).

---

## 5. Conformidade CFP (Res. nº 01/2009 e nº 06/2019) e LGPD

- **Separação física de coleções:** `organizations/{orgId}/clinical_evolutions` (Prontuário Psicológico) separada de `organizations/{orgId}/private_notes` (Registro Documental).
- **Guarda mínima de 5 anos:** Pacientes são arquivados (`status = "ARCHIVED"`, `archivedAt`), nunca excluídos fisicamente pela interface.
- **Link público `/anamnese/[token]`:**
  - Token de 32 bytes armazenado apenas como hash `SHA-256` em `intake_token_index/{tokenHash}`.
  - Consumo atômico via **Firestore Transaction** (`runConditionalUpdate`) impedindo duplo envio/reuso.
  - Exige aceite explícito do Termo LGPD (`lgpdConsentAt`, `lgpdConsentVersion: "1.0"`).
  - Protegido por **rate limiting sliding-window por IP** e `Cache-Control: no-store`.
- **Trilha de Auditoria (`organizations/{orgId}/audit_logs`):** Append-only com sanitização automática que redige qualquer chave proibida (`content`, `plaintext`, `answers`, `cpf`, `password`, `secret`, `token`).
