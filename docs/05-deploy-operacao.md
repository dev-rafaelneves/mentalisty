# 05. Guia de Deploy e Operação — 100% Firebase Spark (`mentalisty`)

O Mentalisty roda **100% no Plano Spark (gratuito)** do Firebase — sem cartão de crédito, sem Cloud Functions, sem App Hosting e sem Google Cloud Secret Manager.

---

## 1. Configuração Única no Console do Firebase (`mentalisty`)

No [Console do Firebase](https://console.firebase.google.com/) (projeto **`mentalisty`**, plano **Spark**):

1. **Authentication → Sign-in method:**
   - Clique em **Adicionar novo provedor → E-mail/senha** e ative **E-mail/senha** (opcionalmente deixe o link por e-mail desativado).
   - Em **Authentication → Settings → Authorized domains**, garanta que `localhost`, `mentalisty.web.app` e `mentalisty.firebaseapp.com` estejam autorizados (já vêm por padrão).
2. **Firestore Database:**
   - Crie o banco em **Native Mode** na região **`southamerica-east1` (São Paulo)** (baixa latência no Brasil e aderência à LGPD).
3. **Configurações do Projeto → Seus apps (Web):**
   - Copie o `firebaseConfig` do Web App para o seu arquivo local `.env.local` (nunca commite `.env.local` nem coloque valores reais no `.env.example`).

---

## 2. Desenvolvimento Local

```bash
npm install
cp .env.example .env.local
# Preencha .env.local com as 6 variáveis NEXT_PUBLIC_FIREBASE_* do projeto mentalisty
npm run dev
```

Acesse `http://localhost:3000`.

### Usando Firebase Emulator Suite (Opcional — requer Java JDK)
```bash
firebase emulators:start --only auth,firestore,hosting
# No .env.local, descomente:
# NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
# NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
npm run dev
```

### Rodando Testes Offline (Zero Dependência Externa)
Os testes unitários e de integração rodam 100% em memória (`MemoryDocumentStore`), sem precisar de rede, Java ou Emulators:

```bash
npm test
npm run typecheck
npm run lint
```

---

## 3. Deploy em Produção no Firebase Hosting (Plano Spark)

1. Certifique-se de estar autenticado na Firebase CLI (`firebase login`) e com o arquivo `.env.local` preenchido com a configuração do Web App `mentalisty`.
2. Execute o build estático e publique tudo de uma vez:

```bash
npm run deploy
```

Esse script executa:
1. `npm run build` — compila o Next.js em modo `output: "export"` para a pasta `out/` (embutindo as variáveis públicas `NEXT_PUBLIC_FIREBASE_*` do `.env.local`).
2. `firebase deploy --only hosting,firestore:rules,firestore:indexes --project mentalisty` — publica:
   - Os arquivos estáticos em **`https://mentalisty.web.app`** e **`https://mentalisty.firebaseapp.com`**
   - As regras multi-tenant em **`firestore.rules`**
   - Os índices compostos em **`firestore.indexes.json`**

Para publicar somente regras e índices sem refazer o build do frontend:
```bash
npm run deploy:rules
```

---

## 4. Limites do Plano Spark e Boas Práticas Operacionais

- **Firebase Hosting (Spark):** 10 GB de armazenamento e 360 MB/dia de transferência (mais que suficiente para MVP e beta fechado).
- **Cloud Firestore (Spark):** 1 GiB armazenado, 50.000 leituras/dia, 20.000 escritas/dia e 20.000 exclusões/dia.
- **Firebase Auth (Spark):** 50.000 MAU gratuitos para E-mail/Senha.
- **Higiene de credenciais:**
  - `.env.local` e `out/` estão no `.gitignore` e nunca devem ser versionados.
  - `.env.example` deve conter apenas placeholders genéricos.
  - As chaves `NEXT_PUBLIC_FIREBASE_*` identificam o projeto Firebase no navegador por design; a segurança real dos dados é imposta no servidor pelas **Firestore Security Rules** (`firestore.rules`).
