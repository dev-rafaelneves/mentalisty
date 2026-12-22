# Mentalisty

Sistema SaaS de gestão clínica e financeira pensado para **psicólogos autônomos** (consultório individual), com arquitetura preparada desde o início para evoluir para **clínicas multi-profissionais**.

O foco do MVP é entregar **gestão essencial completa, simples e segura**, rodando **100% no Plano Spark gratuito do Firebase** (sem necessidade de cartão de crédito, Cloud Functions ou App Hosting) — unindo Agenda, Cadastro de Pacientes, Anamnese Pública LGPD, Prontuário Psicológico aderente às normas do CFP e Controle Financeiro prático com suporte à rotina do Receita Saúde.

- **Repositório GitHub:** `https://github.com/dev-rafaelneves/mentalisty.git`
- **Projeto Firebase:** `mentalisty`
- **Produção (Firebase Hosting Spark):** `https://mentalisty.web.app`

---

## Decisões Principais de Produto e Arquitetura (100% Firebase Spark)

| Dimensão | Decisão Definida |
| :--- | :--- |
| **Público & Modelo** | SaaS multi-tenant focado primeiro em psicólogos autônomos, preparado para clínicas futuras via `organizations/{orgId}` |
| **Coração do MVP** | Agenda + Pacientes + Anamnese Pública (LGPD) + Prontuário/Evoluções (CFP) + Financeiro básico |
| **Módulo Clínico** | Separação formal entre **Prontuário Psicológico** (CFP Res. 01/2009) e **Anotações Privadas** (Registro Documental), anamnese inicial e finalização/travamento de evoluções (imutável com adendos) |
| **Relação com Paciente** | Painel 100% do psicólogo no MVP (sem login de paciente), link externo de teleconsulta (Meet/Zoom/Teams), envio rápido via WhatsApp (`wa.me`) e link público temporário `/anamnese?token=...` para cadastro/anamnese inicial |
| **Agenda** | Visão semanal/mensal/dia, sessões avulsas e recorrentes (semanal/quinzenal), detecção de conflitos, status clínicos (incluindo falta cobrada vs. não cobrada) e remarcação com histórico |
| **Financeiro** | Controle manual inteligente: por sessão ou pacote/mensalidade, vínculo automático com a agenda, cobrança Pix via WhatsApp, recibo PDF no navegador e exportação pronta para Receita Saúde |
| **Segurança & LGPD (Spark)** | **Firestore Security Rules multi-tenant estritas** (`firestore.rules`), isolamento por `organizations/{orgId}/...`, proibição de exclusão física (guarda CFP de 5 anos), trilha de auditoria append-only imutável nas regras, verificação de e-mail via Firebase Auth, transporte HTTPS + criptografia em repouso Google Cloud e fluxo público temporário em `public_intakes/{token}` com limpeza automática pós-importação |
| **Plataforma** | Web responsivo (Desktop-first para prontuário + Mobile-friendly/PWA para agenda, WhatsApp e financeiro) |
| **Stack Técnica** | **Next.js 15 (Static Export `output: "export"`, TypeScript)** + Tailwind CSS v4 + **Firebase Hosting (Spark)** + **Cloud Firestore** (`southamerica-east1`) + **Firebase Authentication** (Web SDK) |

---

## Índice da Documentação

1. **[PRD — Especificação do Produto](./docs/01-prd.md)** — Visão, personas, escopo detalhado por módulo do MVP, fluxos principais, regras de negócio e o que fica para a Fase 2+.
2. **[Arquitetura, Segurança e Conformidade CFP/LGPD](./docs/02-arquitetura-seguranca.md)** — Stack 100% Spark (Next.js Static Export + Firebase Hosting + Cloud Firestore + Security Rules multi-tenant), fluxo `public_intakes/{token}`, verificação de e-mail e trilha de auditoria imutável.
3. **[Modelagem de Dados (Cloud Firestore)](./docs/03-modelagem-dados.md)** — Hierarquia de coleções/subcoleções multi-tenant, documentos, índices compostos (`firestore.indexes.json`), regras (`firestore.rules`) e invariantes.
4. **[Roadmap de Implementação](./docs/04-roadmap-mvp.md)** — Plano faseado do MVP (Fases 0 a 5 concluídas 100% no Spark — pronto para Beta Fechado) e evolução pós-validação.
5. **[Guia de Deploy e Operação (Firebase Spark)](./docs/05-deploy-operacao.md)** — Dev local, `.env.local`, build estático (`out/`) e publicação direta no Firebase Hosting + Firestore Rules sem plano Blaze.
6. **[Playbook de Lançamento — Beta Fechado](./docs/06-guia-beta-fechado.md)** — Roteiro de onboarding assistido em 10 minutos, métricas de validação e critérios de evolução.

---

## Como Rodar Localmente

```bash
npm install
cp .env.example .env.local
# Preencha .env.local com as variáveis NEXT_PUBLIC_FIREBASE_* do seu Web App no Console do Firebase
npm run dev
```

### Scripts Principais
- `npm run dev` — Servidor de desenvolvimento Next.js conectando diretamente ao Firebase (`Auth` + `Firestore` ou Emulators)
- `npm test` — Suite Vitest (auditoria de Security Rules/Hosting, validadores, auditoria sanitizada, backup JSON e testes de integração/E2E das Fases 0 a 5)
- `npm run typecheck` — Verificação estrita TypeScript (`tsc --noEmit`)
- `npm run lint` — ESLint (`next/core-web-vitals` + TypeScript)
- `npm run build` — Gera o bundle estático pronto para o Firebase Hosting na pasta `out/`
- `npm run deploy` — Compila (`out/`) e publica Hosting + Firestore Rules + Índices no projeto `mentalisty` (100% Spark)
- `npm run deploy:rules` — Publica apenas `firestore.rules` e `firestore.indexes.json`
