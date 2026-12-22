# 04. Roadmap de Implementação — Mentalisty (Stack Firebase)

Plano incremental focado em colocar um **MVP sólido, seguro e utilizável no ar** no **Firebase App Hosting + Cloud Firestore + Firebase Auth** para validação em Beta Fechado com os primeiros psicólogos autônomos.

---

## Fase 0: Fundação, Segurança, Firebase Auth & Design System ✅
**Objetivo:** Infraestrutura Firebase pronta, autenticação segura, multi-tenancy e criptografia testados antes de construir telas de negócio.
- [x] Projeto **Next.js 15 (App Router, TypeScript)** + Tailwind CSS v4 + PWA Manifest básico.
- [x] Configurar **Firebase (`mentalisty`)**: `firebase.json`, `.firebaserc`, `apphosting.yaml`, `firestore.rules` (Zero-Trust Backend-Only) e `firestore.indexes.json` + seed de planos (`beta_free`, `solo_pro`, `clinic`).
- [x] Configurar **Firebase Authentication** com:
  - E-mail/senha + verificação de e-mail + reset de senha nativos.
  - Session Cookie `httpOnly` `__session` via Firebase Admin SDK + provisionamento automático da `organization` individual.
  - **2FA TOTP server-side** (RFC 6238) com segredo e códigos de recuperação cifrados em `AES-256-GCM` no Firestore (sem exigir Identity Platform).
- [x] Implementar `src/lib/crypto` (`AES-256-GCM` com AAD tenant-scoped + versionamento de chave + TOTP) com **testes unitários**.
- [x] Implementar helper `requireSessionContext()` + `auditLog()` append-only.
- [x] Criar layout base do Dashboard (sidebar desktop + bottom nav mobile) e tela de **Onboarding Profissional** (CRP, CPF cifrado, Pix, duração/valor padrão, templates WhatsApp).

---

## Fase 1: Pacientes e Anamnese Pública (LGPD) ✅
**Objetivo:** Psicólogo cadastra pacientes e envia link para preenchimento de ficha/anamnese com aceite LGPD.
- [x] CRUD de pacientes no Firestore (`organizations/{orgId}/patients`) com busca/filtros, pagador vs. beneficiário para Receita Saúde, CPFs cifrados e arquivamento seguro (CFP Res. 01/2009).
- [x] Geração de tokens públicos (`intake_token_index/{tokenHash}` com hash SHA-256, validade 7 dias, consumo atômico via Firestore Transaction) + envio rápido via WhatsApp (`wa.me`).
- [x] Página pública `/anamnese/[token]` responsiva: preenchimento de dados, anamnese inicial e checkbox obrigatório de **Termo de Privacidade/LGPD** (com rate limiting por IP e `Cache-Control: no-store`).
- [x] Visualização e edição complementar da Anamnese dentro da ficha do paciente (cifrada em `AES-256-GCM`).

---

## Fase 2: Agenda Clínica e Recorrência ✅
**Objetivo:** Fluxo diário de agenda fluido no desktop e no celular.
- [x] Visualizações de Agenda: **Semana** (padrão desktop), **Mês** e **Dia** (padrão mobile).
- [x] Criação de sessões avulsas e recorrentes (**Semanal** e **Quinzenal**), detecção de conflitos e edição/cancelamento *"esta sessão"* vs. *"esta e as próximas"*.
- [x] Drawer de ação rápida da sessão:
  - Mudança de status clínico (`Agendada`, `Confirmada`, `Realizada`, `Falta cobrada`, `Falta não cobrada`, `Cancelada`, `Remarcada` com vínculo histórico).
  - Botão de abrir link da teleconsulta (Meet/Zoom/Teams).
  - Botão de lembrete/confirmação no WhatsApp (`wa.me`) usando template configurado com registro de envio.
  - Atalho direto para escrever a evolução daquela sessão.

---

## Fase 3: Prontuário Psicológico e Anotações Privadas (CFP)
**Objetivo:** Entregar o diferencial de confiança clínica e conformidade CFP.
- [ ] Interface clínica por paciente com separação visual clara em duas abas:
  - **Prontuário Psicológico** (`organizations/{orgId}/clinical_evolutions` — CFP Res. 01/2009).
  - **Anotações Privadas** (`organizations/{orgId}/private_notes` — sigilo exclusivo).
- [ ] Editor limpo com autosave em `DRAFT` (conteúdo cifrado em `AES-256-GCM`).
- [ ] Fluxo de **Finalizar Evolução** (trava edição, grava `finalizedAt`, `authorCrpSnapshot` e `contentSha256`).
- [ ] Fluxo de **Adicionar Adendo** em evoluções finalizadas.
- [ ] Registro automático em `audit_logs` nas ações de leitura, criação, finalização e exportação.

---

## Fase 4: Financeiro, Cobrança Pix e Documentos PDF
**Objetivo:** Fechar o ciclo operacional do consultório do agendamento ao controle fiscal.
- [ ] Integração automática Agenda → Financeiro (por sessão realizada / falta cobrada).
- [ ] Gestão de **Pacotes de Sessões** e **Mensalidades** vinculados às sessões.
- [ ] Painel Financeiro Mensal (Recebido, Pendente, Atrasado, Previsto) + baixa manual em 1 clique.
- [ ] Botão de cobrança rápida no WhatsApp (`wa.me`) com valor, referência e Chave Pix.
- [ ] Tela e exportação CSV de **Apoio ao Receita Saúde** (CPF pagador, CPF beneficiário, data, valor + marcação de *"já lançado"*).
- [ ] Geração server-side de PDFs (`@react-pdf/renderer`): Declaração de Comparecimento (Res. CFP 06/2019), Recibo Simples e Exportação de Prontuário Psicológico (excluindo Anotações Privadas).

---

## Fase 5: Hardening, Testes e Lançamento do Beta Fechado
- [ ] Suite completa de testes de segurança, regras Firestore e isolamento multi-tenant.
- [ ] Testes E2E de todos os fluxos clínicos, financeiros e PDFs.
- [ ] Backup automático do Cloud Firestore (Point-in-Time Recovery / scheduled exports no GCP), monitoramento de erros e política de privacidade pública.
- [ ] Onboarding assistido dos primeiros 5 a 15 psicólogos no **Beta Fechado**.

---

## Fase 6+: Evolução Pós-Validação
1. **Billing do SaaS (Stripe / Asaas):** Ativação de planos pagos usando `plans` e `organizations/{orgId}/subscription/current`.
2. **Sincronização com Google Calendar** (2 vias + Google Meet automático).
3. **Lembretes automáticos por WhatsApp/E-mail** e **Gateway Pix** para pacientes.
4. **Atendimentos de Casal, Família e Grupos** + **Anexos criptografados no Firebase Storage**.
5. **Modo Clínica Multi-Profissional** (recepção com permissão restrita, agenda multi-profissional, repasses).
6. **Assistente de IA Clínica (opt-in com consentimento)**.
