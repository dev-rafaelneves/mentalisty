# Mentalisty

Sistema SaaS de gestão clínica e financeira pensado para **psicólogos autônomos** (consultório individual), com arquitetura preparada desde o início para evoluir para **clínicas multi-profissionais**.

O foco do MVP é entregar **gestão essencial completa, simples e segura** — unindo Agenda, Cadastro de Pacientes, Prontuário Psicológico aderente às normas do CFP e LGPD, e Controle Financeiro prático com suporte à rotina do Receita Saúde.

---

## Decisões Principais do Levantamento

| Dimensão | Decisão Definida |
| :--- | :--- |
| **Público & Modelo** | SaaS multi-tenant focado primeiro em psicólogos autônomos, preparado para clínicas futuras via `Organizations` |
| **Coração do MVP** | Agenda + Pacientes + Prontuário/Evoluções (CFP/LGPD) + Financeiro básico |
| **Módulo Clínico** | Separação formal entre **Prontuário Psicológico** (CFP Res. 01/2009) e **Anotações Privadas** (Registro Documental), anamnese inicial e finalização/travamento de evoluções (imutável com adendos) |
| **Relação com Paciente** | Painel 100% do psicólogo no MVP (sem login de paciente), link externo de teleconsulta (Meet/Zoom/Teams), envio rápido via WhatsApp (`wa.me`) e link público temporário para cadastro/anamnese inicial |
| **Agenda** | Visão semanal/mensal, sessões avulsas e recorrentes (semanal/quinzenal), status clínicos (incluindo falta cobrada vs. não cobrada), presencial/online, atendimento individual |
| **Financeiro** | Controle manual inteligente: por sessão ou pacote/mensalidade, vínculo automático com a agenda, painel de recebidos/pendentes, cobrança com chave Pix via WhatsApp, recibo PDF simples e exportação pronta para Receita Saúde |
| **Documentos & Storage** | Sem upload de arquivos no MVP (zero dependência de S3/R2). Geração em PDF de Declaração de Comparecimento, Recibo Simples e Exportação de Prontuário |
| **Go-to-Market / Billing** | Beta fechado/gratuito (ou trial sem cartão) na validação inicial, já com tabelas de planos/assinaturas prontas no banco para plugar Stripe/Asaas após validação |
| **Segurança & LGPD** | Isolamento multi-tenant rigoroso (`organizationId`), criptografia `AES-256-GCM` em nível de aplicação para dados clínicos e anotações privadas, trilha de auditoria (`audit_logs`), 2FA opcional e aceite de termo LGPD |
| **Plataforma** | Web responsivo (Desktop-first para prontuário + Mobile-friendly/PWA para agenda, WhatsApp e financeiro) |
| **Stack Técnica** | Next.js (App Router, TypeScript) + Tailwind CSS / shadcn/ui + Drizzle ORM + Better Auth + PostgreSQL gerenciado (`sa-east-1` / São Paulo) |

---

## Índice da Documentação

1. **[PRD — Especificação do Produto](./docs/01-prd.md)** — Visão, personas, escopo detalhado por módulo do MVP, fluxos principais, regras de negócio e o que fica para a Fase 2+.
2. **[Arquitetura, Segurança e Conformidade CFP/LGPD](./docs/02-arquitetura-seguranca.md)** — Stack, estrutura modular do monólito, isolamento multi-tenant, criptografia `AES-256-GCM`, trilha de auditoria e regras de sigilo.
3. **[Modelagem de Dados](./docs/03-modelagem-dados.md)** — Diagrama ER, esquema de tabelas PostgreSQL/Drizzle, enums, índices e invariantes de negócio.
4. **[Roadmap de Implementação](./docs/04-roadmap-mvp.md)** — Plano faseado de desenvolvimento do MVP até o beta fechado e evolução pós-validação.
5. **[Guia de Deploy e Operação](./docs/05-deploy-operacao.md)** — Desenvolvimento local zero-config (PGlite), Docker Postgres, variáveis de ambiente de produção e rotação de chaves.

---

## Como Rodar Localmente (Fase 0)

```bash
npm install
cp .env.example .env.local
npm run db:migrate
npm run db:seed
npm run dev
```

### Scripts Principais
- `npm run dev` — Servidor de desenvolvimento Next.js (com PGlite local por padrão)
- `npm test` — Suite Vitest (criptografia AES-256-GCM, validadores, auditoria e integração PostgreSQL/Better Auth/multi-tenant)
- `npm run typecheck` — Verificação estrita TypeScript (`tsc --noEmit`)
- `npm run lint` — ESLint (`next/core-web-vitals` + TypeScript)
- `npm run build` — Build de produção Next.js
- `npm run db:generate` / `npm run db:migrate` / `npm run db:seed` — Migrations e seed Drizzle ORM
