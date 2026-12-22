# 06. Playbook de Lançamento — Beta Fechado (5 a 15 Psicólogos)

Guia prático para onboardar os primeiros psicólogos autônomos no **Mentalisty** (`https://mentalisty.web.app`) rodando 100% no **Plano Spark gratuito do Firebase**.

---

## 1. Pré-requisitos de Produção (Conferência Única)

- [x] **Firebase Hosting (Spark):** publicado em `https://mentalisty.web.app` com HTTPS, `cleanUrls: true` e cabeçalhos de segurança (`X-Frame-Options: DENY`, `nosniff`, `no-store` em `/anamnese`).
- [x] **Firestore Security Rules:** isolamento multi-tenant (`isOrgMember`), guarda CFP 5 anos (`allow delete: if false`), travamento imutável de evoluções finalizadas, adendos append-only e `private_notes` restritas ao UID autor.
- [x] **Páginas Legais Públicas:** `/privacidade` (LGPD + CFP) e `/termos` publicados e linkados no cadastro, rodapé e anamnese pública.
- [ ] **Console do Firebase (`mentalisty`):** confirmar **Authentication → Sign-in method → E-mail/senha** ativado.

---

## 2. Roteiro de Onboarding Assistido (10 minutos por psicólogo)

1. **Cadastro & Confirmação (2 min):**
   - Psicólogo cria conta em `https://mentalisty.web.app/cadastro` e confirma o e-mail recebido.
   - Preenche **Onboarding**: Nome do Consultório, **CRP**, telefone/WhatsApp, **Chave Pix**, valor/duração padrão e link fixo de teleconsulta (Meet/Zoom).
2. **Primeiro Paciente + Link Público LGPD (3 min):**
   - Cadastra 1 paciente em **Pacientes → Novo paciente**.
   - Gera o **Link público de Cadastro + Anamnese Inicial** e envia pelo botão **WhatsApp** (ou testa abrindo no celular).
3. **Agenda & Recorrência (2 min):**
   - Agenda uma série semanal em **Agenda → Nova sessão**.
   - Testa o drawer da sessão: marcar como **Realizada**, abrir teleconsulta e emitir **Declaração de Comparecimento (PDF)**.
4. **Prontuário CFP vs. Anotações Privadas (2 min):**
   - Clica em **Escrever evolução**, verifica o autosave em rascunho, testa **Finalizar evolução** (carimbo CRP + SHA-256), adiciona um **Adendo** e registra uma **Anotação Privada** separada.
5. **Financeiro, Receita Saúde & Backup JSON (1 min):**
   - Em **Financeiro**, dá baixa via Pix, emite **Recibo (PDF)**, testa a aba **Receita Saúde (CSV)**.
   - Em **Configurações → Backup & LGPD**, mostra como baixar a cópia local mensal em JSON.

---

## 3. Métricas de Validação do Beta Fechado (Semanas 1 a 4)

| Métrica | Meta do Beta | Como medir |
| :--- | :--- | :--- |
| **Tempo até o 1º agendamento** | < 10 minutos | Sessão de onboarding assistido |
| **Tempo para registrar uma evolução** | < 2 minutos | Feedback qualitativo após 1ª semana |
| **Adoção do link de anamnese LGPD** | ≥ 60% dos novos pacientes | Indicador LGPD no Painel |
| **Redução de esquecimento de cobranças** | Uso semanal de baixa Pix + Receita Saúde | Check-in quinzenal com os beta testers |
| **Consumo no Plano Spark** | Dentro das cotas gratuitas (50k leituras / 20k escritas por dia) | Aba *Usage* no Console do Firebase |

---

## 4. Gatilhos para Avançar para a Fase 6+ (e eventual upgrade Blaze)

Só investir em integrações pagas / plano Blaze quando o Beta Fechado confirmar demanda real:
1. **Billing SaaS (Stripe / Asaas):** ao validar disposição de pagamento (`solo_pro` / `clinic`).
2. **MFA / 2FA Nativo (Identity Platform):** se exigido por clínicas maiores.
3. **Google Calendar 2 vias & Gateway Pix automático:** quando o volume de sessões justificar Cloud Functions.
