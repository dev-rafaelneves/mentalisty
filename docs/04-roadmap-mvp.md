# 04. Roadmap de Implementação — Mentalisty

Plano incremental focado em colocar um **MVP sólido, seguro e utilizável no ar** para validação em Beta Fechado com os primeiros psicólogos autônomos.

---

## Fase 0: Fundação, Segurança e Design System ✅
**Objetivo:** Infraestrutura pronta, autenticação segura, multi-tenancy e criptografia testados antes de construir telas de negócio.
- [x] Inicializar projeto **Next.js (App Router, TypeScript)** + Tailwind CSS + **shadcn/ui** + PWA Manifest básico.
- [x] Configurar **PostgreSQL** (`sa-east-1` ou PGlite/Docker local em dev) + **Drizzle ORM** + schema inicial e migrations.
- [x] Configurar **Better Auth** com:
  - E-mail/senha + verificação de e-mail + reset de senha.
  - Plugin `organization` (criação automática do consultório individual no cadastro).
  - Plugin `twoFactor` (2FA TOTP opcional nas configurações).
- [x] Implementar `src/lib/crypto` (`AES-256-GCM` com AAD tenant-scoped + versionamento de chave) com **testes unitários** (cifrar, decifrar, validar rejeição de AAD incorreto/tampering).
- [x] Implementar helper `requireSessionContext()` + `auditLog()`.
- [x] Criar layout base do Dashboard (sidebar desktop + bottom nav mobile) e tela de **Onboarding Profissional** (CRP, Pix, duração/valor padrão, templates WhatsApp).

---

## Fase 1: Pacientes e Anamnese Pública (LGPD) ✅
**Objetivo:** Psicólogo cadastra pacientes e envia link para preenchimento de ficha/anamnese com aceite LGPD.
- [x] CRUD de pacientes (lista com busca/filtros, ficha completa, pagador vs. beneficiário para Receita Saúde, arquivamento seguro sem exclusão física).
- [x] Geração de `patient_intake_tokens` (hash SHA-256 no banco, validade 7 dias, uso único) + botão de envio rápido via WhatsApp (`wa.me`).
- [x] Página pública `/anamnese/[token]` responsiva: preenchimento de dados, anamnese inicial e checkbox obrigatório de **Termo de Privacidade/LGPD** (com rate limiting por IP).
- [x] Visualização e edição complementar da Anamnese dentro da ficha do paciente (cifrada no banco).

---

## Fase 2: Agenda Clínica e Recorrência ✅
**Objetivo:** Fluxo diário de agenda fluido no desktop e no celular.
- [x] Visualizações de Agenda: **Semana** (padrão desktop), **Mês** e **Dia** (padrão mobile).
- [x] Criação de sessões avulsas e recorrentes (**Semanal** e **Quinzenal**), com detecção de conflitos e edição/cancelamento *"esta sessão"* vs. *"esta e as próximas"*.
- [x] Drawer de ação rápida da sessão:
  - Mudança de status clínico (`Agendada`, `Confirmada`, `Realizada`, `Falta cobrada`, `Falta não cobrada`, `Cancelada`, `Remarcada` com vínculo histórico).
  - Botão de abrir link da teleconsulta (Meet/Zoom/Teams).
  - Botão de lembrete/confirmação no WhatsApp (`wa.me`) usando template configurado com registro de envio.
  - Atalho direto para escrever a evolução daquela sessão.

---

## Fase 3: Prontuário Psicológico e Anotações Privadas (CFP)
**Objetivo:** Entregar o diferencial de confiança clínica e conformidade CFP.
- [ ] Interface clínica por paciente com separação visual clara em duas abas:
  - **Prontuário Psicológico** (oficial — CFP Res. 01/2009).
  - **Anotações Privadas** (Registro Documental — sigilo exclusivo).
- [ ] Editor limpo com autosave em `DRAFT` (conteúdo cifrado em `AES-256-GCM`).
- [ ] Fluxo de **Finalizar Evolução** (trava edição, grava `finalized_at`, `author_crp_snapshot` e `content_sha256`).
- [ ] Fluxo de **Adicionar Adendo** em evoluções finalizadas.
- [ ] Registro automático em `audit_logs` nas ações de leitura, criação, finalização e exportação.

---

## Fase 4: Financeiro, Cobrança Pix e Documentos PDF
**Objetivo:** Fechar o ciclo operacional do consultório do agendamento ao controle fiscal.
- [ ] Integração automática Agenda → Financeiro (por sessão realizada / falta cobrada).
- [ ] Gestão de **Pacotes de Sessões** e **Mensalidades** vinculados às sessões.
- [ ] Painel Financeiro Mensal (Recebido, Pendente, Atrasado, Previsto) + baixa manual em 1 clique (Pix, cartão, dinheiro, transferência).
- [ ] Botão de cobrança rápida no WhatsApp (`wa.me`) com valor, referência e Chave Pix.
- [ ] Tela e exportação CSV de **Apoio ao Receita Saúde** (CPF pagador, CPF beneficiário, data, valor + marcação de *"já lançado"*).
- [ ] Geração server-side de PDFs (`@react-pdf/renderer`):
  - **Declaração de Comparecimento** (conforme Res. CFP 06/2019).
  - **Recibo Simples de Pagamento**.
  - **Exportação de Prontuário Psicológico** (excluindo Anotações Privadas).

---

## Fase 5: Hardening, Testes e Lançamento do Beta Fechado
**Objetivo:** Garantir confiabilidade antes de colocar dados reais de psicólogos.
- [ ] Suite de testes de segurança e isolamento multi-tenant (garantir que Tenant A nunca lê/edita recursos ou PDFs do Tenant B).
- [ ] Testes end-to-end dos fluxos críticos: onboarding → anamnese pública → agenda recorrente → evolução finalizada + adendo → baixa financeira + PDFs.
- [ ] Configuração de backups automáticos do PostgreSQL, monitoramento de erros (Sentry) e política de privacidade / termos de uso públicos.
- [ ] Onboarding assistido dos primeiros 5 a 15 psicólogos no **Beta Fechado** para coleta de feedback real.

---

## Fase 6+: Evolução Pós-Validação (Backlog Priorizado)
Após validar retenção e uso semanal no Beta Fechado:
1. **Billing do SaaS (Stripe / Asaas):** Ativação de planos pagos e limites usando as tabelas `plans` e `organization_subscriptions` já prontas.
2. **Sincronização com Google Calendar** (2 vias + geração automática de Google Meet).
3. **Lembretes automáticos por WhatsApp/E-mail** (API oficial) e **Gateway de cobrança Pix** para pacientes (Asaas).
4. **Atendimentos de Casal, Família e Grupos** + **Upload de anexos criptografados (Cloudflare R2)**.
5. **Modo Clínica Multi-Profissional** (recepção/secretária com permissão restrita, agenda multi-profissional, repasses).
6. **Assistente de IA Clínica (opt-in com consentimento):** apoio na estruturação de evoluções e resumo de histórico clínico.
