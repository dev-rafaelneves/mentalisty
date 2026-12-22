# 05. Guia de Deploy e Operação — Firebase (`mentalisty`)

## 1. Desenvolvimento Local

### Modo Offline Zero-Config (Padrão em Dev e Testes)
Não exige Java, Docker nem Service Account JSON para desenvolver ou rodar testes:

```bash
npm install
cp .env.example .env.local
npm run db:seed
npm run dev
```

### Usando Firebase Emulator Suite (Opcional — requer Java JDK)
```bash
firebase emulators:start --only auth,firestore
# Em outro terminal, defina no .env.local:
# MENTALISTY_BACKEND_MODE=firebase
# FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
# FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
# NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
npm run dev
```

---

## 2. Configuração do Projeto Firebase (`mentalisty`)

1. **Plano Blaze:** Ative o plano Blaze no console do Firebase (`mentalisty`) para usar **Firebase App Hosting** e **Cloud Secret Manager**.
2. **Cloud Firestore:** Crie o banco em **Native Mode** na região **`southamerica-east1` (São Paulo)** (conformidade LGPD e menor latência no Brasil).
3. **Firebase Authentication:** Ative o provedor **E-mail/Senha** em *Authentication → Sign-in method*.
4. **Publicar Security Rules e Índices:**
   ```bash
   firebase use mentalisty
   npm run firebase:deploy:rules
   ```

---

## 3. Deploy em Produção com Firebase App Hosting + GitHub

O arquivo `apphosting.yaml` já está configurado na raiz do repositório (`https://github.com/dev-rafaelneves/mentalisty.git`).

### 3.1. Cadastrar Secrets no Google Cloud Secret Manager (obrigatório antes do 1º rollout)
Gere as duas chaves criptográficas do servidor localmente:
```bash
node -e "console.log('ENCRYPTION_MASTER_KEY_V1=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('SESSION_SIGNING_SECRET=' + require('crypto').randomBytes(32).toString('base64url'))"
```

Cadastre os secrets no Firebase App Hosting (chaves do servidor + identificadores do Web App para não deixá-los no repositório):
```bash
firebase apphosting:secrets:set ENCRYPTION_MASTER_KEY_V1 --project mentalisty
firebase apphosting:secrets:set SESSION_SIGNING_SECRET --project mentalisty
firebase apphosting:secrets:set NEXT_PUBLIC_FIREBASE_API_KEY --project mentalisty
firebase apphosting:secrets:set NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID --project mentalisty
firebase apphosting:secrets:set NEXT_PUBLIC_FIREBASE_APP_ID --project mentalisty
```

### 3.2. Conectar o Repositório GitHub ao App Hosting
No Console do Firebase → **App Hosting → Get started**:
- Conecte a conta GitHub e selecione `dev-rafaelneves/mentalisty` (branch `main`).
- A partir daí, cada `git push origin main` dispara build e rollout automático do Next.js no Cloud Run gerenciado, com Application Default Credentials (ADC) acessando o Cloud Firestore e o Firebase Auth Admin SDK automaticamente.

### 3.3. Validar Produção
Após o rollout:
1. Acesse `https://<seu-backend>.hosted.app/api/health` e confirme:
   ```json
   {
     "status": "ok",
     "backend": "firebase",
     "projectId": "mentalisty",
     "storeDriver": "firestore"
   }
   ```
2. Confirme em **Firestore → Regras** que `allow read, write: if false;` está ativo (Zero-Trust Backend-Only).

---

## 4. Rotação de Chave de Criptografia (Zero-Downtime)
1. Cadastre `ENCRYPTION_MASTER_KEY_V2` no Secret Manager e adicione a entrada em `apphosting.yaml` mantendo `ENCRYPTION_MASTER_KEY_V1`.
2. Altere `ENCRYPTION_ACTIVE_KEY_VERSION` para `"2"` em `apphosting.yaml` e faça deploy.
3. Novos registros serão cifrados com `v2:` enquanto registros antigos `v1:` continuam legíveis automaticamente e podem ser re-cifrados via `reEncryptString()`.
