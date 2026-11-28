# Studio Larissa Sthefany

O site mantém o layout e as funções da agenda original. O GitHub Pages hospeda o aplicativo, e um Cloudflare Worker opcional sincroniza cada alteração com `base-dados.json` em um repositório privado do GitHub. Nenhuma senha ou chave é incluída no código do site.

## Custos

A configuração usa os planos gratuitos do GitHub e Cloudflare Workers. O plano gratuito de Workers inclui até 100.000 chamadas por dia; não é necessário habilitar um plano pago. Se esse limite for atingido, a sincronização para até o limite ser renovado. Cada mudança salva um novo commit do arquivo privado de backup.

## Configuração da sincronização automática

O serviço precisa ser configurado uma vez. Sem a URL do Worker, o aplicativo continua funcionando e mantém os dados somente no navegador; depois de configurar a URL abaixo, os dados passam a ser sincronizados com o arquivo privado.

### 1. Verificar o arquivo privado no GitHub

O repositório privado `studio-larissa-sthefany-dados` e o arquivo `base-dados.json` já foram criados, separados do repositório público do site. Confirme que o repositório está privado e que o arquivo está na branch `main`. Se precisar recriar o arquivo, use este conteúdo inicial:

```json
{
  "appointments": [],
  "clients": [],
  "services": [],
  "blocks": [],
  "settings": [
    {
      "id": 1,
      "buffer_min": 0,
      "owner_whatsapp": "",
      "hours": {
        "0": { "open": false, "start": "09:00", "end": "18:00" },
        "1": { "open": true, "start": "09:00", "end": "18:00" },
        "2": { "open": true, "start": "09:00", "end": "18:00" },
        "3": { "open": true, "start": "09:00", "end": "18:00" },
        "4": { "open": true, "start": "09:00", "end": "18:00" },
        "5": { "open": true, "start": "09:00", "end": "18:00" },
        "6": { "open": true, "start": "09:00", "end": "18:00" }
      }
    }
  ]
}
```

### 2. Criar uma chave restrita para o repositório de dados

Em GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens**, crie um token com acesso **somente** ao repositório privado `studio-larissa-sthefany-dados` e permissão **Contents: Read and write**. Guarde-o como segredo do Worker no passo seguinte; não o adicione ao código, ao site público ou a esta conversa.

### 3. Publicar o Worker gratuito

Instale Node.js, abra o terminal na pasta `worker` e execute:

```sh
npx wrangler login
npx wrangler deploy
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put BACKUP_PASSWORD
npx wrangler secret put SESSION_SECRET
```

Cole o token restrito ao solicitar `GITHUB_TOKEN`. Para `BACKUP_PASSWORD`, use uma senha exclusiva e longa de pelo menos 20 caracteres. Para `SESSION_SECRET`, gere uma chave aleatória com:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

O Worker está configurado em `worker/wrangler.toml` para o repositório de dados privado. Após publicar, copie a URL `workers.dev` exibida pelo comando.

### 4. Ativar a conexão no site

No repositório público `studio-larissa-sthefany`, abra **Settings → Secrets and variables → Actions → Variables** e crie a variável `BACKUP_API_URL` com a URL `workers.dev` do passo anterior. Em **Actions**, execute novamente **Publicar no GitHub Pages**. Na próxima visita ao site, entre com a senha do backup.

Depois disso, cada cadastro, edição ou exclusão é gravado automaticamente em `base-dados.json` no repositório privado. A agenda pode ser usada em outros dispositivos com a senha. Se outro dispositivo gravar mudanças ao mesmo tempo, o site detecta a divergência e pede para recarregar antes de continuar.

O Worker aceita apenas o domínio configurado e limita o arquivo a 900 KB. Dados de clientes não devem ser colocados no repositório público do site.

## Desenvolvimento e testes

Execute `bun install --frozen-lockfile` e `bun run dev` para desenvolvimento. Rode `bun run build`, `bun run test` e `bun run test:worker` para validar.
