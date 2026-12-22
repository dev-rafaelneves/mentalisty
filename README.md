# Mentalisty

Sistema SaaS de gestão clínica e financeira pensado para **psicólogos autônomos** (consultório individual), com arquitetura preparada desde o início para evoluir para **clínicas multi-profissionais**.

O foco do MVP é entregar **gestão essencial completa, simples e segura** — unindo Agenda, Cadastro de Pacientes, Prontuário Psicológico aderente às normas do CFP e LGPD, e Controle Financeiro prático com suporte à rotina do Receita Saúde.

- **Repositório GitHub:** `https://github.com/dev-rafaelneves/mentalisty.git`
- **Projeto Firebase:** `mentalisty` (`mentalisty.firebaseapp.com`)

---

## Decisões Principais de Produto e Arquitetura

| Dimensão | Decisão Definida |
| :--- | :--- |
| **Público & Modelo** | SaaS multi-tenant focado primeiro em psicólogos autônomos, preparado para clínicas futuras via `organizations/{orgId}` |
| **Coração do MVP** | Agenda + Pacientes + Prontuário/Evoluções (CFP/LGPD) + Financeiro básico |
| **Módulo Clínico** | Separação formal entre **Prontuário Psicológico** (CFP Res. 01/2009) e **Anotações Privadas** (Registro Documental), anamnese inicial e finalização/travamento de evoluções (imutável com adendos) |
| **Relação com Paciente** | Painel 100% do psicólogo no MVP (sem login de paciente), link externo de teleconsulta (Meet/Zoom/Teams), envio rápido via WhatsApp (`wa.me`) e link público temporário para cadastro/anamnese inicial |
| **Agenda** | Visão semanal/mensal/dia, sessões avulsas e recorrentes (semanal/quinzenal), detecção de conflitos, status clínicos (incluindo falta cobrada vs. não cobrada) e remarcação com histórico |
| **Financeiro** | Controle manual inteligente: por sessão ou pacote/mensalidade, vínculo automático com a agenda, cobrança Pix via WhatsApp, recibo PDF simples e exportação pronta para Receita Saúde |
| **Segurança & LGPD** | **Cloud Firestore 100% Backend-Only (Zero-Trust)** (`allow read, write: if false` nas Rules), isolamento multi-tenant sob `organizations/{orgId}/...`, criptografia `AES-256-GCM` com AAD por tenant, trilha de auditoria append-only, 2FA TOTP server-side cifrado e aceite de termo LGPD |
| **Plataforma** | Web responsivo (Desktop-first para prontuário + Mobile-friendly/PWA para agenda, WhatsApp e financeiro) |
| **Stack Técnica** | **Next.js 15 (App Router, TypeScript)** + Tailwind CSS + **Firebase App Hosting** + **Cloud Firestore** (`southamerica-east1`) + **Firebase Authentication** (Session Cookie `__session` `httpOnly` via Firebase Admin SDK) |

---

## Índice da Documentação

1. **[PRD — Especificação do Produto](./docs/01-prd.md)** — Visão, personas, escopo detalhado por módulo do MVP, fluxos principais, regras de negócio e o que fica para a Fase 2+.
2. **[Arquitetura, Segurança e Conformidade CFP/LGPD](./docs/02-arquitetura-seguranca.md)** — Stack Firebase App Hosting + Firestore Zero-Trust, Firebase Auth + Session Cookie `__session`, 2FA TOTP server-side, criptografia `AES-256-GCM` e trilha de auditoria.
3. **[Modelagem de Dados (Cloud Firestore)](./docs/03-modelagem-dados.md)** — Hierarquia de coleções/subcoleções multi-tenant, documentos, índices compostos (`firestore.indexes.json`), regras (`firestore.rules`) e invariantes.
4. **[Roadmap de Implementação](./docs/04-roadmap-mvp.md)** — Plano faseado do MVP (Fases 0, 1 e 2 concluídas) até o beta fechado e evolução pós-validação.
5. **[Guia de Deploy e Operação (Firebase)](./docs/05-deploy-operacao.md)** — Dev local offline/Emulators, deploy de regras/índices, configuração do Firebase App Hosting + Secret Manager e rotação de chaves.

---

## Como Rodar Localmente

```bash
npm install
cp .env.example .env.local
npm run db:seed
npm run dev
```

### Scripts Principais
- `npm run dev` — Servidor de desenvolvimento Next.js (usa store local offline por padrão ou Firebase Emulators / Cloud Firestore conforme `.env.local`)
- `npm test` — Suite Vitest (criptografia `AES-256-GCM`, TOTP 2FA, validadores, auditoria e integração completa das Fases 0, 1 e 2)
- `npm run test:e2e` — Validação E2E completa contra o build de produção (`next start`)
- `npm run typecheck` — Verificação estrita TypeScript (`tsc --noEmit`)
- `npm run lint` — ESLint (`next/core-web-vitals` + TypeScript)
- `npm run build` — Build de produção Next.js
- `npm run firebase:deploy:rules` — Publica `firestore.rules` e `firestore.indexes.json` no projeto Firebase `mentalisty`
