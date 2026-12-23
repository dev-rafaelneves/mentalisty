# 07. Roadmap de Elevação Visual por Tela — Mentalisty v1.0 (Editorial Sereno)

Direção criativa aprovada: **Editorial Sereno & Sofisticado** (papel *linen* quente, verde eucalipto profundo, terracota/dourado fosco, **Modo Claro + Modo Escuro Noturno "Floresta Profunda"**, novo emblema **M + Ψ**, fontes self-hosted **Fraunces + Plus Jakarta Sans + JetBrains Mono**, e promoção para **Versão de Lançamento v1.0** sem menções a "Beta").

---

## Etapa V0 — Fundação da Marca, Tipografia & Design System (Base Global) ✅
**Escopo:** Prepara todo o alicerce visual antes de elevar cada tela individualmente.
- [x] Instalar fontes self-hosted (`@fontsource-variable/fraunces`, `@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/jetbrains-mono`) em `src/app/layout.tsx` e `src/app/globals.css`.
- [x] Criar sistema de tokens duplos (**Modo Claro Linen** + **Modo Escuro Floresta Profunda**) em `src/app/globals.css` + `ThemeProvider` e `ThemeToggle` sem flash de tela (persistência em `localStorage`).
- [x] Novo logotipo autoral **M + Ψ** em `src/components/brand-logo.tsx`, `public/icon.svg` e `src/app/manifest.ts`.
- [x] Refinar primitivos globais em `src/components/ui/primitives.tsx` (Button, Card, Input, Textarea, Badge, AlertBanner com suporte impecável a claro/escuro e micro-interações).
- [x] Atualizar `PLAN_CATALOG` (`Gratuito` / `Profissional` / `Clínica`) e `package.json` (`1.0.0`) removendo rótulos de "Beta".

---

## Etapa V1 — Landing Page de Lançamento (`/`) & Páginas Legais (`/privacidade`, `/termos`) ✅
**Escopo:** Primeira impressão memorável para psicólogos conhecerem o Mentalisty v1.0.
- [x] Novo **Hero Editorial** com textura sutil de papel, tipografia Fraunces marcante, seletor de tema no header e CTAs de lançamento (zero texto de Beta).
- [x] **Showcase Interativo em Abas** na própria Landing mostrando prévias realistas do produto: **Agenda Clínica**, **Prontuário CFP (selo SHA-256 + Adendo + Anotações Privadas separadas)** e **Financeiro + Receita Saúde**.
- [x] Seção **"Do cadastro ao Receita Saúde em 3 passos"**, arquitetura de sigilo CFP/LGPD e CTA final + rodapé editorial.
- [x] Elevar tipografia, cabeçalho e leitura das páginas `/privacidade` e `/termos` (removendo texto de Beta nos Termos de Uso).

---

## Etapa V2 — Telas de Autenticação & Onboarding (`/entrar`, `/cadastro`, `/esqueci-senha`, `/redefinir-senha`, `/onboarding`) ✅
**Escopo:** Experiência de entrada calma e de alto padrão desde o primeiro clique.
- [x] Layout dividido editorial (`split-screen` no desktop): painel lateral eucalipto profundo com manifesto de sigilo CFP/LGPD + cartão limpo de formulário com toggle de tema.
- [x] Remover textos de "Beta Fechado" no `/entrar` e `/cadastro`, adicionar alternador de visualização de senha e feedback visual em tempo real.
- [x] Elevar a tela `/onboarding` com cabeçalho editorial, `ThemeToggle` e barra de progresso visual interativa por etapas (Identidade & CRP → Agenda & Pix → Templates WhatsApp).

---

## Etapa V3 — Shell do App & Painel Principal (`DashboardShell` + `/painel`) ✅
**Escopo:** Elevar a navegação diária e a tela inicial do consultório (desktop + mobile PWA).
- [x] Refinar `DashboardShell` (sidebar editorial `w-72` com avatar de iniciais, indicador ativo em terracota, `ThemeToggle`, header mobile translúcido e bottom nav polida).
- [x] Redesign do `/painel`: saudação editorial por período do dia (*Bom dia / Boa tarde / Boa noite*), data formatada, cards KPI com números tabulares `JetBrains Mono`, linha do tempo de **Atendimentos de Hoje** com atalho direto para Evolução e Teleconsulta, e substituição do bloco de "fases do MVP" por **Atalhos do Consultório**.

---

## Etapa V4 — Agenda Clínica (`/agenda`, `AgendaBoard`, `NewSessionModal`, `SessionDrawer`) ✅
**Escopo:** Fluidez e calma visual para o uso intenso entre uma sessão e outra.
- [x] Refinar grade semanal, calendário mensal e visão diária mobile com cabeçalho editorial, números tabulares e contraste impecável no Modo Claro *Linen* e Modo Escuro *Floresta Profunda*.
- [x] Polir chips e cartões de status clínico (paleta eucalipto/terracota/esmeralda com suporte completo a `dark:`), modal de nova sessão com seletor visual de modalidade e `SessionDrawer` lateral compatível com tema escuro.

---

## Etapa V5 — Pacientes & Fluxo Público LGPD (`/pacientes`, `/pacientes/novo`, `/anamnese`) ✅
**Escopo:** Lista limpa de pacientes e experiência impecável para o paciente no celular.
- [x] Elevar `/pacientes` (cards de métricas refinados, barra de busca/filtros elegante, linhas com avatar de iniciais, badges LGPD/Anamnese e indicador de pendência financeira).
- [x] Refinar `/pacientes/novo` e `PatientForm` (seções visuais claras: Dados Pessoais, Emergência, Receita Saúde e Atendimento).
- [x] Elevar `/anamnese` (`PublicIntakeForm`): experiência acolhedora e confiável no celular do paciente, com cabeçalho do psicólogo/CRP, progresso visual claro e card de consentimento LGPD editorial.

---

## Etapa V6 — Prontuário Psicológico & Anotações Privadas (`/pacientes/detalhe`) ✅
**Escopo:** O coração clínico do Mentalisty — foco absoluto na escrita confortável (inclusive à noite no modo escuro).
- [x] Elevar cabeçalho do paciente e abas (`Prontuário Psicológico`, `Anotações Privadas`, `Anamnese Inicial`, `Ficha Cadastral`).
- [x] Polir o **Editor de Evolução** (`ProntuarioPanel`): sensação de caderno clínico limpo e sem distrações, barra de formatação discreta, selo de travamento imutável SHA-256/CRP mais refinado e linha do tempo editorial com adendos destacados.
- [x] Refinar contraste visual entre **Prontuário Oficial** (eucalipto) e **Anotações Privadas** (`PrivateNotesPanel`, tom âmbar/terracota cálido inconfundível tanto no claro quanto no escuro).

---

## Etapa V7 — Financeiro, Receita Saúde & Configurações (`/financeiro`, `/configuracoes`) ✅
**Escopo:** Clareza numérica absoluta com `JetBrains Mono` tabular e conforto operacional.
- [x] Elevar `/financeiro`: KPIs mensais com destaque visual equilibrado, linhas de lançamentos escaneáveis, barra inline de baixa Pix, cartões de Pacotes/Mensalidades com barra de progresso refinada e tabela do **Receita Saúde** limpa e legível em claro/escuro.
- [x] Elevar `/configuracoes`: abas **Perfil/Pix/WhatsApp**, **Segurança**, **Backup & LGPD** (removendo menção a "Beta Fechado" no checklist) e **Trilha de Auditoria** com linha do tempo elegante.

---

## Etapa V8 — Documentos PDF Oficiais & Revisão Final de Lançamento (v1.0) ✅
**Escopo:** Alinhar os documentos emitidos para o paciente/contabilidade à nova identidade e publicar.
- [x] Atualizar templates HTML/PDF de **Prontuário Psicológico**, **Recibo Simples** e **Declaração de Comparecimento CFP** com o novo emblema **M + Ψ**, paleta eucalipto/terracota e tipografia editorial refinada.
- [x] Revisão final de varredura (zero menções a "Beta", contraste WCAG em Claro e Escuro, responsividade mobile/desktop), `npm test`, `typecheck`, `lint`, `build` e deploy em `https://mentalisty.web.app`.
