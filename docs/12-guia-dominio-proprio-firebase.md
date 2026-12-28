# 12. Guia Passo a Passo — Domínio Próprio no Firebase Hosting (100% Spark)

O Firebase Hosting oferece **domínio próprio com certificado HTTPS/SSL automático e gratuito** mesmo no plano **Spark**. O Mentalisty já está preparado para alternar todas as URLs canônicas (`sitemap.xml`, `robots.txt`, Open Graph, JSON-LD e links públicos de fallback) por meio de uma única variável de ambiente: `NEXT_PUBLIC_APP_URL`.

---

## Passo 1 — Conectar o domínio no Firebase Hosting
1. Acesse o [Firebase Console → Hosting](https://console.firebase.google.com/project/mentalisty/hosting/sites).
2. Clique em **Adicionar domínio personalizado** (*Add custom domain*).
3. Digite o domínio desejado (ex.: `mentalisty.com.br` ou `app.mentalisty.com.br`) e clique em **Continuar**.
   - Se quiser redirecionar `www.mentalisty.com.br` → `mentalisty.com.br`, marque a opção de redirecionamento ou adicione o `www` em seguida apontando para o domínio raiz.
4. O Firebase exibirá os registros DNS necessários:
   - **Verificação de propriedade:** registro `TXT` (`hosting-site=...`) no domínio raiz (`@`).
   - **Apontamento do site:** dois registros `A` (IPs do Firebase Hosting) — ou `CNAME` caso use um subdomínio como `app.seusite.com.br`.

## Passo 2 — Configurar o DNS no seu registrador (Registro.br, Cloudflare, GoDaddy etc.)
1. No painel DNS do seu provedor:
   - Adicione o registro **`TXT`** exatamente como exibido no Firebase Console.
   - Adicione os registros **`A`** (para domínio raiz) ou **`CNAME`** (para subdomínio).
   - **Se usar Cloudflare:** deixe a nuvem como **DNS Only (cinza)** durante a emissão inicial do SSL pelo Firebase; depois de emitido, você pode manter cinza (recomendado para latência direta da CDN do Firebase).
2. Volte ao Firebase Console e clique em **Verificar**.
3. Aguarde a propagação DNS e o provisionamento automático do certificado SSL (geralmente entre 15 minutos e 2 horas). O status mudará para **Conectado** (*Connected*).

## Passo 3 — Liberar o domínio no Firebase Authentication (obrigatório!)
Sem este passo, login, verificação de e-mail e redefinição de senha no novo domínio serão bloqueados pelo Firebase Auth:
1. Acesse [Firebase Console → Authentication → Settings → Authorized domains](https://console.firebase.google.com/project/mentalisty/authentication/settings).
2. Clique em **Adicionar domínio** (*Add domain*) e inclua:
   - `seudominio.com.br`
   - `www.seudominio.com.br` (se utilizado)

## Passo 4 — Atualizar `NEXT_PUBLIC_APP_URL` e republicar o site estático
1. No arquivo `.env.local` (não versionado no Git), atualize:
   ```env
   NEXT_PUBLIC_APP_URL="https://seudominio.com.br"
   ```
2. Gere o novo build estático (que recalcula automaticamente `canonical`, `og:url`, `sitemap.xml`, `robots.txt` e `JSON-LD`) e publique:
   ```powershell
   npm run build
   firebase deploy --only hosting --project mentalisty --non-interactive
   ```
3. Valide no navegador e nas ferramentas oficiais:
   - `https://seudominio.com.br/robots.txt` (confirme que `Sitemap:` aponta para o novo domínio e que `/anamnese`, `/contrato` e `/escala` estão em `Disallow`).
   - `https://seudominio.com.br/sitemap.xml`
   - `https://seudominio.com.br/og-image.png`
   - **Google Search Console:** cadastre a propriedade do domínio e envie `sitemap.xml`.
