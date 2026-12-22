# 05. Guia de Deploy e Operação — Mentalisty

## 1. Desenvolvimento Local (Zero-Config)

O Mentalisty roda localmente com **PostgreSQL real embarcado (PGlite)** sem precisar instalar Docker ou servidor Postgres:

```bash
npm install
cp .env.example .env.local
# Gere chaves fortes para BETTER_AUTH_SECRET e ENCRYPTION_MASTER_KEY_V1
npm run db:migrate
npm run db:seed
npm run dev
```

### Usando PostgreSQL via Docker (opcional)
```bash
docker compose up -d
# Atualize DATABASE_URL em .env.local para:
# DATABASE_URL=postgresql://mentalisty:mentalisty_dev_password@localhost:5432/mentalisty
npm run db:migrate
npm run db:seed
```

---

## 2. Deploy em Produção (Vercel `gru1` + Neon/Supabase `sa-east-1`)

### Pré-requisitos de Conformidade (LGPD)
- Provisionar o banco PostgreSQL na região **São Paulo (`sa-east-1`)** (Neon ou Supabase).
- Hospedar a aplicação Next.js na **Vercel** com função na região **`gru1` (São Paulo)** (já configurado em `vercel.json`).

### Variáveis de Ambiente Obrigatórias em Produção
| Variável | Descrição |
| :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | URL pública HTTPS (ex: `https://app.mentalisty.com.br`) |
| `BETTER_AUTH_URL` | Mesma URL pública HTTPS da aplicação |
| `BETTER_AUTH_SECRET` | Segredo aleatório forte (mín. 32 bytes base64) |
| `DATABASE_URL` | Connection string `postgresql://...` do banco `sa-east-1` (com SSL) |
| `ENCRYPTION_ACTIVE_KEY_VERSION` | `1` (incrementar ao rotacionar chaves) |
| `ENCRYPTION_MASTER_KEY_V1` | Chave AES-256 de 32 bytes em hex (64 caracteres) ou base64 |
| `RESEND_API_KEY` | Chave API do Resend para envio de verificação de e-mail e recuperação de senha |
| `EMAIL_FROM` | Remetente verificado (ex: `Mentalisty <no-reply@mentalisty.com.br>`) |

### Passo a Passo de Publicação
1. Aplicar migrações e seed inicial no banco de produção:
   ```bash
   DATABASE_URL="postgresql://..." npm run db:migrate
   DATABASE_URL="postgresql://..." npm run db:seed
   ```
2. Configurar as variáveis acima na Vercel e executar o deploy (`vercel --prod` ou integração contínua via GitHub).
3. Validar o endpoint de saúde:
   ```text
   GET https://sua-url/api/health
   ```
   Esperado: HTTP `200` com `{ "status": "ok", "databaseDriver": "node-postgres" }`.

---

## 3. Rotação de Chave de Criptografia (Zero-Downtime)
1. Gere uma nova chave de 32 bytes e adicione como `ENCRYPTION_MASTER_KEY_V2` mantendo `ENCRYPTION_MASTER_KEY_V1`.
2. Altere `ENCRYPTION_ACTIVE_KEY_VERSION=2` e faça redeploy.
3. Novos registros serão cifrados com `v2:` enquanto registros antigos `v1:` continuam legíveis automaticamente e podem ser re-cifrados com `reEncryptString()`.
