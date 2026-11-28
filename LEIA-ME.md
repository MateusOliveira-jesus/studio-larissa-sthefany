# Studio Larissa Sthefany

O site mantém o layout e as funcionalidades do aplicativo original e pode ser publicado como site estático no GitHub Pages. Os dados ficam no navegador, sem conexão com Supabase ou banco de dados.

## Publicar no GitHub Pages

1. Envie o conteúdo desta pasta para a raiz de um repositório GitHub e use a branch `main`.
2. Em **Settings → Pages**, selecione **GitHub Actions** como origem, se ainda não estiver selecionado.
3. O workflow `.github/workflows/pages.yml` instala as dependências, gera as páginas estáticas e publica o site a cada atualização da branch `main`. O endereço aparece em **Settings → Pages**.

## Armazenamento dos dados

Agendamentos, clientes, serviços, bloqueios e configurações são guardados no `localStorage` do navegador. Isso significa que os dados:

- não são enviados ao GitHub nem compartilhados entre dispositivos ou navegadores;
- permanecem apenas no navegador em que foram cadastrados;
- podem ser apagados se os dados do navegador forem limpos.

Em **Configurações → Exportação e backup**, baixe backups JSON com frequência e importe-os para transferir os dados a outro navegador. A importação substitui os dados locais atuais.

O GitHub Pages hospeda arquivos estáticos: não executa PHP nem oferece escrita de arquivos no servidor. Para usar a mesma agenda com várias pessoas ou compartilhar dados entre dispositivos, será necessário adicionar um serviço de backend.

## Desenvolvimento local

Instale o Bun, execute `bun install --frozen-lockfile` e inicie com `bun run dev`. Para gerar e testar a versão estática, execute `bun run build`.
