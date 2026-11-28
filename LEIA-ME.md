# Studio Larissa Sthefany

Agenda com os cadastros de clientes, serviços, agendamentos, bloqueios e configurações. O projeto pode ser validado pelo GitHub Pages; nesta versão, os dados são salvos somente no navegador usando `localStorage`.

## Armazenamento durante a validação

Os dados permanecem no mesmo navegador e perfil entre visitas, inclusive depois de fechar o Safari no iPhone. Eles não são compartilhados entre dispositivos e podem ser apagados ao limpar os dados do navegador ou usar navegação privada. Em **Configurações → Exportação e backup**, baixe backups periódicos para o app Arquivos ou outro local seguro.

## Levar o projeto ao Lovable e conectar um banco

O adaptador em `src/integrations/supabase/client.ts` mantém a API de consultas que as telas usam, mas atualmente implementa essa API com armazenamento local. Os tipos das tabelas estão em `src/integrations/supabase/types.ts`. Isso permite validar a interface agora sem configurar uma conta ou serviço de banco.

O formulário de agendamento também sugere horários livres em intervalos de 15 minutos, considerando expediente, duração, compromissos, bloqueios e intervalo configurado. Se não houver horário livre, ou se a escolha coincidir com um bloqueio, compromisso ou período fora do expediente, o formulário mostra um alerta, mas permite salvar. Ao migrar o projeto, preserve esse comportamento.

Quando importar o projeto no Lovable, solicite que ele:

> Preserve o layout e as funcionalidades atuais. Substitua o armazenamento local implementado em `src/integrations/supabase/client.ts` por Supabase, crie as tabelas `appointments`, `clients`, `services`, `blocks` e `settings` conforme os tipos em `src/integrations/supabase/types.ts`, e configure autenticação e políticas RLS para que somente usuários autorizados acessem os dados. Não exponha chaves secretas no frontend. Migre os dados locais exportados por **Configurações → Exportação e backup** e valide leitura, criação, edição, exclusão e restauração de backup antes de remover o armazenamento local.

O banco não está conectado nesta versão. A conexão será ativada quando o projeto for configurado no Lovable/Supabase; não é necessário criar uma conta Cloudflare.

## Publicar no GitHub Pages

O workflow `.github/workflows/pages.yml` gera e publica o site ao atualizar a branch `main`. O endereço publicado aparece em **Settings → Pages** no GitHub.

## Desenvolvimento e validação

Instale o Bun, execute `bun install --frozen-lockfile` e inicie com `bun run dev`. Para validar, execute `bun run build`, `bun run test` e `bun x tsc --noEmit`.
