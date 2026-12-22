# 01. Especificação de Produto (PRD) — Mentalisty

## 1. Visão Geral e Problema

Psicólogos autônomos no Brasil frequentemente gerenciam sua prática com uma colcha de retalhos: Google Agenda para horários, Google Docs ou cadernos para evoluções, planilhas para pagamentos e mensagens manuais no WhatsApp. Ferramentas existentes no mercado muitas vezes são burocráticas, visualmente pesadas ou voltadas a clínicas médicas genéricas — ignorando particularidades críticas da Psicologia, como a **separação entre Prontuário Psicológico e Registro Documental (CFP)**, a lógica de **falta cobrada vs. não cobrada** e a nova rotina fiscal do **Receita Saúde**.

O **Mentalisty** nasce como um SaaS focado na simplicidade, calma operacional e rigor ético/legal para o psicólogo autônomo — estruturado desde a base para crescer para clínicas multi-profissionais sem reescrita.

---

## 2. Público-Alvo (Persona do MVP)

### Persona Principal: Psicólogo(a) Autônomo(a)
- **Perfil:** Atende de 10 a 35 pacientes ativos por semana (online, presencial ou híbrido), com registro ativo no CRP.
- **Dores principais:**
  - Medo de perder ou expor anotações sigilosas de pacientes (LGPD e CFP).
  - Esquecer de cobrar sessões realizadas ou faltas não avisadas com antecedência.
  - Perder tempo montando mensagens de lembrete/cobrança no WhatsApp e organizando CPFs/valores para lançar no **Receita Saúde** todo mês.
  - Interfaces lentas e poluídas que cansam entre uma sessão e outra.
- **Dispositivos de uso:**
  - **Desktop/Notebook (primário):** Escrita de evoluções, anamnese, visão semanal da agenda, geração de documentos e fechamento financeiro.
  - **Celular / PWA (secundário/rápido):** Conferir agenda do dia, clicar para mandar lembrete/cobrança no WhatsApp e dar baixa em pagamentos recebidos.

> **Evolução futura (Fase 2+):** Clínicas de psicologia com múltiplos psicólogos, perfil de recepção/secretária (com acesso restrito à agenda e financeiro, sem acesso ao prontuário) e repasse financeiro.

---

## 3. Escopo Funcional do MVP

### Módulo 1: Autenticação, Conta e Configuração Profissional
- Cadastro e login por e-mail/senha (com verificação de e-mail e recuperação segura de senha).
- **2FA opcional (TOTP)** via aplicativo autenticador (Google Authenticator / Authy / 1Password) incentivado no onboarding para proteção do sigilo clínico.
- **Onboarding rápido do consultório (Workspace/Organization individual):**
  - Nome completo, número do **CRP** (ex: `06/123456`), CPF ou CNPJ (opcional para recibos), telefone/WhatsApp.
  - **Chave Pix** padrão e nome do titular (usados nas mensagens de cobrança).
  - Configurações padrão de atendimento: duração padrão da sessão (ex: 50 min), valor padrão da sessão, política de faltas e link padrão de sala de teleconsulta (opcional).
  - Templates personalizáveis de mensagens para WhatsApp (lembrete de sessão e cobrança Pix).

---

### Módulo 2: Gestão de Pacientes e Link Público de Cadastro/Anamnese
- **Lista de Pacientes:** Busca rápida por nome, filtro por status (`Ativo`, `Pausado`, `Alta/Arquivado`), indicador visual de pendência financeira.
- **Ficha do Paciente:**
  - Dados pessoais: nome completo, nome social (opcional), data de nascimento, CPF, e-mail, WhatsApp, endereço (opcional).
  - Contato de emergência (nome, vínculo, telefone).
  - Dados de faturamento: responsável financeiro (se diferente do paciente — essencial para menores ou pagamentos feitos por terceiros, com **CPF do pagador** separado do **CPF do beneficiário** para o Receita Saúde), modalidade de cobrança padrão (`Por sessão` ou `Pacote/Mensalidade`), valor acordado.
  - Link fixo de teleconsulta (ex: sala recorrente do Google Meet/Zoom para aquele paciente).
  - Status do aceite do **Termo de Consentimento / Privacidade (LGPD)**.
- **Link Público de Cadastro + Anamnese Inicial (sem login do paciente):**
  - O psicólogo gera um link único com validade (ex: 7 dias) e envia ao paciente via WhatsApp.
  - O paciente abre o link no celular ou computador, preenche seus dados cadastrais, responde à **Anamnese Inicial** (modelo padrão configurável pelo psicólogo) e aceita o **Termo de Privacidade/LGPD** (com registro de data/hora, versão do termo e IP/user-agent).
  - Ao enviar, os dados são salvos já criptografados na ficha do paciente e o token é invalidado (uso único).
- **Arquivamento (sem exclusão destrutiva de prontuários):**
  - Seguindo a **Resolução CFP nº 01/2009**, prontuários devem ser guardados por no mínimo **5 anos**. Por isso, pacientes com registros clínicos são arquivados/inativados e nunca apagados permanentemente de forma acidental.

---

### Módulo 3: Agenda e Recorrência
- **Visualizações:** Dia, Semana (padrão no desktop) e Mês; visão de lista do dia otimizada no mobile.
- **Criação de Sessão:**
  - Paciente (individual), data, hora de início, duração (padrão do consultório ou customizada), modalidade (`Presencial` ou `Online`), link de teleconsulta (herda do paciente/consultório ou sobrescreve) e valor da sessão.
- **Recorrência:**
  - Suporte a agendamentos avulsos ou recorrentes: **Semanal** ou **Quinzenal** (com opção de quantidade de ocorrências ou data final).
  - Edição/cancelamento escolhendo entre: *"Apenas esta sessão"* ou *"Esta e as próximas da série"*.
- **Status Clínicos da Sessão:**
  1. `Agendada` (padrão)
  2. `Confirmada`
  3. `Realizada` *(gera/confirma cobrança)*
  4. `Falta (Cobrada)` *(gera/confirma cobrança)*
  5. `Falta (Não cobrada)` *(não gera cobrança)*
  6. `Cancelada` *(não gera cobrança)*
  7. `Remarcada` *(mantém histórico e cria/vincula nova data)*
- **Ações Rápidas na Sessão (Drawer/Popover):**
  - Abrir link da teleconsulta em 1 clique.
  - Enviar lembrete/confirmação no WhatsApp via link `wa.me` com mensagem pré-preenchida (ex: *"Olá [Nome], passando para confirmar nossa sessão amanhã às [Hora]..."*).
  - Atualizar status da sessão.
  - Ir direto para **Escrever Evolução** da sessão.
  - Marcar como paga / abrir cobrança no Financeiro.

---

### Módulo 4: Prontuário Psicológico e Anotações Privadas (CFP / LGPD)
Este é um dos principais diferenciais de confiança do Mentalisty.

- **Separação Estrita em Duas Abas/Domínios (Resolução CFP nº 01/2009):**
  1. **Prontuário Psicológico (Documento Oficial):**
     - Registro objetivo, sucinto e técnico: demanda inicial, encaminhamentos, procedimentos adotados e evolução clínica por sessão.
     - É o documento passível de acesso pelo paciente ou requisição judicial, mantendo apenas o estritamente necessário.
  2. **Anotações Privadas (Registro Documental):**
     - Espaço de uso exclusivo do psicólogo (sigilo absoluto): hipóteses clínicas, falas literais, reflexões, temas para próximas sessões.
     - **Nunca** entra na exportação padrão do Prontuário Psicológico.
- **Anamnese Inicial:**
  - Visível no topo do histórico clínico do paciente (preenchida via link público pelo paciente ou diretamente pelo psicólogo, com possibilidade de complementação).
- **Fluxo de Evolução por Sessão:**
  - Cada sessão realizada (ou falta relevante) pode ter uma evolução vinculada (ou registro avulso com data).
  - Editor de texto limpo e sem distrações (formatação básica: negrito, itálico, listas, títulos).
  - **Estados da Evolução:**
    - `Rascunho`: pode ser editada livremente (com autosave).
    - `Finalizada`: após finalizada pelo psicólogo, o texto original fica **travado/imutável** com carimbo de data/hora e identificação do profissional (CRP).
  - **Adendos (Retificações):** Se precisar corrigir ou acrescentar informação em uma evolução já finalizada, o psicólogo adiciona um **Adendo** datado, preservando a integridade histórica do registro original.
- **Exportação do Prontuário (PDF):**
  - Gera um PDF formatado com cabeçalho profissional (Nome, CRP), identificação do paciente e todas as evoluções finalizadas + adendos do **Prontuário Psicológico** (excluindo explicitamente as Anotações Privadas).

---

### Módulo 5: Controle Financeiro e Rotina Fiscal (Receita Saúde)
- **Modelos de Cobrança por Paciente:**
  - **Por sessão:** cada sessão marcada como `Realizada` ou `Falta (Cobrada)` gera/atualiza automaticamente um lançamento financeiro pendente no valor acordado.
  - **Pacote / Mensalidade:** o psicólogo cria um pacote (ex: 4 sessões por R\$ 600 ou mensalidade fixa de R\$ 800/mês) que gera 1 lançamento financeiro; as sessões realizadas consomem créditos/estão vinculadas ao pacote sem gerar cobrança duplicada.
- **Painel Financeiro Mensal:**
  - Cards de resumo: **Recebido no mês**, **A receber (Pendente)**, **Em atraso** e **Previsto (sessões agendadas)**.
  - Lista filtrável por status (`Pendente`, `Pago`, `Atrasado`, `Isento/Cancelado`), paciente e período.
  - Registro manual de pagamento em 1 clique: data do recebimento e forma de pagamento (`Pix`, `Transferência`, `Dinheiro`, `Cartão`, `Outro`).
- **Cobrança Rápida via WhatsApp:**
  - Botão na pendência que abre o WhatsApp (`wa.me`) com mensagem pré-formatada contendo valor, referência (sessões/mês) e a **Chave Pix** cadastrada pelo psicólogo.
- **Apoio ao Receita Saúde (Carnê-Leão / Pessoa Física):**
  - Tela/exportação mensal em **CSV** e visualização tabular copiável com os campos exatos exigidos pelo Receita Saúde para lançamentos pagos no período:
    - Data do pagamento
    - Valor recebido
    - CPF do pagador (responsável financeiro)
    - CPF do beneficiário (paciente)
    - Nome do paciente
    - Flag de controle interno *"Já lançado no Receita Saúde"* para o psicólogo marcar o que já declarou e evitar duplicidade.

---

### Módulo 6: Documentos em PDF (Sem Upload de Arquivos no MVP)
Todos os documentos são gerados sob demanda no servidor com identidade profissional limpa (Nome, CRP, contato):
1. **Recibo Simples de Pagamento (PDF):** para pagamentos marcados como pagos (uso informativo/controle ou PJ; com aviso sutil para PF sobre emissão oficial via Receita Saúde).
2. **Declaração de Comparecimento (PDF):** gerada a partir de uma sessão realizada, informando nome do paciente, data, horário de início/término e CRP do psicólogo (sem expor diagnóstico/CID, seguindo a Resolução CFP nº 06/2019).
3. **Exportação de Prontuário Psicológico (PDF):** conforme descrito no Módulo 4.

---

## 4. O que está EXPLICITAMENTE FORA do MVP (Fase 2+)

Manter o escopo fechado garante velocidade de entrega e validação real:
- **Login / Portal do Paciente** (autoagendamento pelo paciente).
- **Teleconsulta embutida** (WebRTC/vídeo próprio).
- **Automação oficial de WhatsApp** (API paga Meta/Evolution) e disparos automáticos de e-mail de lembrete.
- **Sincronização com Google Calendar**.
- **Atendimentos de casal, família ou grupos** (múltiplos pacientes numa mesma sessão).
- **Upload de arquivos/anexos** (PDFs, exames, testes — evita custo e complexidade de Storage criptografado agora).
- **Gateway de pagamento de pacientes** (Asaas/Mercado Pago com Pix dinâmico e baixa automática).
- **Checkout de assinatura do próprio SaaS** (lançamento em Beta Fechado/Trial sem cartão; tabelas de planos já modeladas para ativar depois).
- **Clínicas multi-profissionais na UI** (recepção, repasses, agenda multi-profissional — a arquitetura multi-tenant já suportará, mas a UI do MVP será focada no profissional individual).
- **IA Clínica** (transcrição de sessão, resumo ou auxílio na redação de evoluções).
- **Emissão automática de NFS-e / Fluxo de caixa de despesas do consultório**.

---

## 5. Critérios de Sucesso do Beta Fechado (Validação)

- Psicólogo completa o onboarding e agenda seus primeiros pacientes em menos de **10 minutos**.
- Tempo para registrar uma evolução após a sessão menor que **2 minutos** (editor rápido e direto da agenda).
- Redução real de inadimplência/esquecimento por meio do vínculo Agenda → Financeiro + botão de cobrança Pix no WhatsApp.
- Zero vazamento de dados entre contas (validação automatizada de isolamento multi-tenant) e conformidade verificável com separação Prontuário vs. Registro Documental.
