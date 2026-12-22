# 04. Roadmap de Implementação — Mentalisty (100% Firebase Spark)

Plano incremental focado em colocar um **MVP sólido, seguro e utilizável no ar** rodando **100% no Plano Spark gratuito do Firebase** (**Firebase Hosting + Cloud Firestore + Firebase Auth + Firestore Security Rules**) para validação em Beta Fechado com os primeiros psicólogos autônomos.

---

## Fase 0: Fundação, Segurança, Firebase Auth & Design System ✅
**Objetivo:** Infraestrutura Firebase Spark pronta, autenticação, multi-tenancy nas Security Rules e trilha de auditoria testados antes das telas de negócio.
- [x] Projeto **Next.js 15 (Static Export `output: "export"`, TypeScript)** + Tailwind CSS v4 + PWA Manifest estático.
- [x] Configurar **Firebase Spark (`mentalisty`)**: `firebase.json` (Hosting `out/` + headers de segurança + cleanUrls), `.firebaserc`, `firestore.rules` (multi-tenant, sem delete físico em dados clínicos, `audit_logs` imutável) e `firestore.indexes.json`.
- [x] Configurar **Firebase Authentication (Web SDK)** com:
  - E-mail/senha, verificação de e-mail com reenvio, recuperação de senha e troca de senha com reautenticação.
  - Provisionamento automático da `organization` individual no primeiro acesso (`ensureUserOrganization`).
- [x] Implementar `auditLog()` append-only com sanitização automática de campos sensíveis + testes unitários e de integração (`MemoryDocumentStore`).
- [x] Criar layout base do Dashboard (sidebar desktop + bottom nav mobile) e tela de **Onboarding Profissional** (CRP, CPF, Pix, duração/valor padrão, templates WhatsApp).

---

## Fase 1: Pacientes e Anamnese Pública (LGPD) ✅
**Objetivo:** Psicólogo cadastra pacientes e envia link para preenchimento de ficha/anamnese com aceite LGPD sem exigir login do paciente nem Cloud Functions.
- [x] CRUD de pacientes no Firestore (`organizations/{orgId}/patients`) com busca/filtros, pagador vs. beneficiário para Receita Saúde e arquivamento seguro (CFP Res. 01/2009).
- [x] Geração de links públicos temporários (`public_intakes/{token}`, validade 7 dias, uso único validado nas Firestore Rules) + envio rápido via WhatsApp (`wa.me`).
- [x] Página pública `/anamnese?token=...` responsiva: preenchimento de dados, anamnese inicial e checkbox obrigatório de **Termo de Privacidade/LGPD** (`Cache-Control: no-store`).
- [x] Auto-importação (`syncSubmittedIntakeForPatient`) ao abrir `/pacientes/detalhe?id=...` com exclusão automática do documento efêmero `public_intakes/{token}` e registro em `audit_logs`.
- [x] Visualização e edição complementar da Anamnese dentro da ficha do paciente.

---

## Fase 2: Agenda Clínica e Recorrência ✅
**Objetivo:** Fluxo diário de agenda fluido no desktop e no celular.
- [x] Visualizações de Agenda: **Semana** (padrão desktop), **Mês** e **Dia** (padrão mobile).
- [x] Criação de sessões avulsas e recorrentes (**Semanal** e **Quinzenal**), detecção de conflitos e edição/cancelamento *"esta sessão"* vs. *"esta e as próximas"*.
- [x] Drawer de ação rápida da sessão:
  - Mudança de status clínico (`Agendada`, `Confirmada`, `Realizada`, `Falta cobrada`, `Falta não cobrada`, `Cancelada`, `Remarcada` com vínculo histórico).
  - Botão de abrir link da teleconsulta (Meet/Zoom/Teams).
  - Botão de lembrete/confirmação no WhatsApp (`wa.me`) usando template configurado com registro de envio.
  - Atalho direto para a ficha do paciente (`/pacientes/detalhe?id=...`).

---

## Fase 3: Prontuário Psicológico e Anotações Privadas (CFP) ✅
**Objetivo:** Entregar o diferencial de confiança clínica e conformidade CFP.
- [x] Interface clínica por paciente com separação visual e física clara em duas abas:
  - **Prontuário Psicológico** (`organizations/{orgId}/clinical_evolutions` — CFP Res. 01/2009).
  - **Anotações Privadas** (`organizations/{orgId}/private_notes` — sigilo exclusivo do autor nas Security Rules).
- [x] Editor limpo com barra de formatação básica (sem `dangerouslySetInnerHTML`), pré-visualização, vínculo com sessões da Agenda e autosave debounced em `DRAFT`.
- [x] Fluxo de **Finalizar Evolução** (trava edição definitivamente na UI e nas Firestore Rules, grava `finalizedAt`, `authorCrpSnapshot` e hash `contentSha256` verificável via Web Crypto).
- [x] Fluxo de **Adicionar Adendo** cronológico e imutável (`addendums/{addendumId}`) em evoluções finalizadas.
- [x] Exportação / impressão limpa do Prontuário Psicológico (PDF via navegador) contendo somente evoluções finalizadas + adendos e **excluindo fisicamente Anotações Privadas e rascunhos**.
- [x] Registro automático em `audit_logs` nas ações de leitura, criação, edição, finalização, adendo e exportação (sem jamais vazar conteúdo clínico nos logs).

---

## Fase 4: Financeiro, Cobrança Pix e Documentos PDF (Client-Side Spark) ✅
**Objetivo:** Fechar o ciclo operacional do consultório do agendamento ao controle fiscal mantendo custo zero no Spark.
- [x] Integração automática Agenda → Financeiro (por sessão `Realizada` / `Falta cobrada`, com estorno/isenção automática em `Falta não cobrada` / `Cancelada` / `Remarcada`, sem duplicidades).
- [x] Gestão de **Pacotes de Sessões** e **Mensalidades** vinculados automaticamente às sessões com contagem de créditos e sem cobrança duplicada.
- [x] Painel Financeiro Mensal (Recebido, Pendente, Em atraso, Previsto da Agenda) + baixa manual em 1 clique com data e forma de pagamento + indicador de pendências na Lista de Pacientes e no Painel.
- [x] Botão de cobrança rápida no WhatsApp (`wa.me`) com valor, referência e Chave Pix configurada.
- [x] Aba e exportação CSV/TSV de **Apoio ao Receita Saúde** (regime de caixa, CPF pagador vs. CPF beneficiário separados + marcação de *"Já lançado no Receita Saúde"*).
- [x] Geração client-side de PDFs no navegador (escape HTML estrito): **Declaração de Comparecimento** (Res. CFP 06/2019, direto no Drawer da Agenda), **Recibo Simples de Pagamento** (com aviso PF sobre Receita Saúde) e **Exportação de Prontuário Psicológico** (excluindo Anotações Privadas).

---

## Fase 5: Hardening, Testes e Lançamento do Beta Fechado ✅
- [x] Suite automatizada de auditoria das `firestore.rules` e `firebase.json` (isolamento multi-tenant, bloqueio de delete CFP, imutabilidade pós-finalização, `private_notes` restrita ao autor e `public_intakes` uso único).
- [x] Testes E2E de ponta a ponta (Fases 0 a 5) cobrindo cadastro, link LGPD, agenda recorrente, prontuário/adendos, anotações privadas, financeiro, Receita Saúde CSV, PDFs e backup JSON sem vazamento em logs.
- [x] **Backup & Portabilidade em JSON** (com verificação de integridade SHA-256 e opção de incluir/excluir Anotações Privadas) + Checklist de Prontidão em *Configurações*.
- [x] **Política de Privacidade pública (`/privacidade`)** e **Termos de Uso (`/termos`)** linkados na landing, cadastro, anamnese pública e painel + aviso discreto de instalação PWA.
- [x] Playbook de onboarding assistido dos primeiros 5 a 15 psicólogos no **Beta Fechado** ([docs/06-guia-beta-fechado.md](./06-guia-beta-fechado.md)).

---

## Fase 6+: Evolução Pós-Validação (Quando escalar / Blaze opcional)
1. **MFA / 2FA Nativo (Identity Platform)** e **Billing do SaaS (Stripe / Asaas)** usando `organizations/{orgId}/subscription/current`.
2. **Sincronização com Google Calendar** (2 vias + Google Meet automático).
3. **Lembretes automáticos por WhatsApp/E-mail** e **Gateway Pix** para pacientes.
4. **Atendimentos de Casal, Família e Grupos** + **Anexos no Firebase Storage**.
5. **Modo Clínica Multi-Profissional** (recepção com permissão restrita, agenda multi-profissional, repasses).
6. **Assistente de IA Clínica (opt-in com consentimento)**.
