# Mapa Burger — Fechamento de Caixa

Sistema em React + TypeScript + Vite + Supabase: fechamento de caixa da noite,
quem fechou o caixa, histórico, relatório mensal, relatório diário escrito, vales
(adiantamento de salário), PDFs (impressão térmica e envio por WhatsApp), modo escuro
e rascunho automático.

## 1. Files
- Extraia o zip substituindo a pasta antiga (mantenha o seu `.env`).
- `npm install`

## 2. Banco de dados (Supabase) e login — siga NESTA ORDEM

Os arquivos ficam em `supabase/`. Qualquer um pode ser rodado de novo, mesmo sozinho, sem mudar nada do que já está
certo e sem apagar dados (o teste do banco confere isso arquivo por arquivo). Use sempre a versão deste repositório:
as consultas antigas salvas no SQL Editor do Supabase podem reabrir o acesso ou desligar as cópias automáticas.

**Se um arquivo antigo foi rodado por engano:** rode os arquivos de A a N de novo, nesta ordem, na versão daqui. O banco
volta ao estado certo. Na v4, use os mesmos e-mails de dono de antes.

**Banco novo (vazio):** rode `schema.sql`, depois os passos A a D abaixo.

**A. Antes de publicar a versão nova** (não quebram a versão que está no ar):
1. `migration_vales.sql` (só se ainda não tem a tabela de vales)
2. `migration_rascunhos.sql` (só se ainda não tem a tabela de rascunhos)
3. `migration_vales_v2.sql` — vales à prova de erro
4. `migration_v3_cadastros_integridade.sql` — banco confere as contas, auditoria, cadastros
5. `migration_v5_manter_ativo.sql` — verificação automática (impede o Supabase grátis de pausar)

**B. Crie os logins:** Supabase → Authentication → Users → *Add user* (e-mail + senha, marque
*Auto Confirm User*) para cada pessoa que usa o sistema. Depois, em Authentication → Sign In /
Providers, **desligue "Allow new users to sign up"** (ninguém se cadastra sozinho).

**C. Publique a versão nova** (merge no `main`; a Vercel publica sozinha) e confira que consegue entrar.

**D. Feche o acesso:** abra `migration_v4_seguranca.sql`, troque `COLOQUE_SEU_EMAIL_AQUI` pelo(s)
e-mail(s) de login e rode. A partir daí, só quem está logado E está na lista acessa os dados —
a chave pública que fica dentro do app não abre mais nada.

**E. Cópias de segurança automáticas:** rode `migration_v6_copias_seguranca.sql` (depois da v4 e da v5).

**F. Acerto do mês:** rode `migration_v7_acerto_mes.sql` (depois da v4).

**G. Produtos do estoque:** rode `migration_v8_produtos_estoque.sql` (depois da v7). A lista de bebidas
do "Estoque quente" passa a ficar em **Cadastros → Produtos do estoque**, onde dá para adicionar,
renomear, desativar e reativar. **Mudar a ordem** põe os produtos na sequência em que são contados (é só
tocar neles na ordem). Sem essa migração o relatório continua com a lista antiga.

**H. Loja fechada:** rode `migration_v9_loja_fechada.sql` (depois da v8). Permite marcar os dias em que a
loja não abriu (folga, feriado): eles deixam de aparecer como "dia sem fechamento" no Início, no
Histórico e nos resumos. Sem essa migração o resto do sistema funciona normalmente.

**I. Marmitas no relatório e suprimento:** rode `migration_v10_marmitas_suprimento.sql` (depois da v9).
As marmitas passam a ser contadas no **relatório do dia** (os resumos usam essa contagem; dias antigos
continuam com a contagem feita no fechamento) e o fechamento ganha o **suprimento** (dinheiro colocado
no caixa durante o dia: só informativo, como a abertura, com observação obrigatória). **Precisa dessa
migração** para salvar relatórios e fechamentos nesta versão.

**J. (só se você rodou a v11 do login da cozinha):** rode `migration_v12_remover_cozinha.sql`. A ideia do
login da cozinha foi descontinuada; essa migração tira a tabela de estragos da cozinha e o papel
"cozinha" da lista de acesso. Pode rodar mesmo sem ter rodado a v11.

**K. Total de vendas:** rode `migration_v13_total_vendas.sql` (depois da v10). O fechamento ganha o campo
**Total de vendas (LC)**: o valor "Total de vendas" que o LC mostra (ele já desconta a abertura do caixa).
O sistema calcula **Total de vendas do dia = Total de vendas do LC + todos os valores do Brendi (com o dinheiro)** e mostra isso no
fechamento, nos PDFs e nos resumos da semana e do mês. **Precisa dessa migração** para salvar fechamentos
nesta versão. Fechamentos antigos ficam sem o total de vendas (aparece "—").

**L. Turno da noite:** rode `migration_v14_turno_noite.sql` (depois da v13). O fechamento e o relatório passam a
ter **manhã e noite** no mesmo dia (os antigos ficam como manhã), os vales ganham o turno, e a lista de acesso
ganha o **papel** de cada login: `dono` (tudo, como sempre) ou `noite` (só o turno da noite: fechamento e
relatório da noite, vales lançados no relatório da noite; não vê a manhã, os vales dos outros, o acerto, os
resumos nem as cópias, e não exclui nada). O relatório não tem mais a parte "Estragou"; o da noite também não
tem a contagem de marmitas nem "Funcionários que comeram". **Precisa dessa migração** para usar esta versão.

Para criar o login da noite: crie o usuário em Authentication → Users → Add user (com "Auto Confirm User") e rode
`insert into public.usuarios_autorizados (email, nome, papel) values ('email@exemplo.com', 'Nome', 'noite') on conflict (email) do update set papel = 'noite', ativo = true;`
O app tem uma página **Ajuda** com o passo a passo: no computador, no menu do lado; no celular, no menu de baixo do
login da noite e no ☰ do dono.

**M. Observação do Brendi:** rode `migration_v15_obs_brendi.sql` (depois da v14). A parte do Brendi no fechamento
ganha um campo de **observação** (ex.: "comanda 1234 fechada no Brendi, mas paga no balcão"). É só informação:
não mexe em conta nenhuma e não precisa de ajuste. Aparece no detalhe do fechamento, no recibo, no PDF do dia e
na busca do Histórico. **Precisa dessa migração** para salvar fechamentos nesta versão.

**N. Quem fechou o caixa:** rode `migration_v16_quem_fechou.sql` (depois da v15) **antes** de publicar esta versão: sem
ela o app novo não abre os relatórios nem salva. (A versão que está no ar continua funcionando com ela rodada.) O
fechamento e o relatório passam a pedir **quem está fazendo**: um toque no nome. O nome aparece no histórico, na busca, no recibo e no PDF. A migração
já deixa marcados Brenner, Neto, Diogo e Luciano; para mudar, em **Cadastros → Funcionários** toque no nome e ligue ou
desligue **Fecha o caixa**. Os fechamentos antigos ficam sem nome. O resumo do mês (tela e PDF, só do dono) mostra quanto sobrou e faltou com cada pessoa.

**O. Prints no fechamento:** rode `migration_v17_prints_fechamento.sql` (depois da v16) **antes** de publicar esta versão: sem
ela o app novo não salva o fechamento. (A versão que está no ar continua funcionando com ela rodada.) Os dois prints do dia,
**Print monitor LC** e **Print resumo Brendi**, passam a ser colocados no fechamento e vão sozinhos para o relatório e o PDF do
WhatsApp. Os relatórios antigos continuam com os prints deles.

Todos podem usar o mesmo login (o nome é escolhido a cada fechamento) ou cada um pode ter o seu: crie um login da noite
para cada pessoa, como no passo L. Aí o "Histórico de alterações" do fechamento também mostra o e-mail de quem mexeu.

Para incluir alguém depois: crie o login (passo B) e rode
`insert into public.usuarios_autorizados (email, nome) values ('email@exemplo.com', 'Nome');`
Para tirar o acesso: `update public.usuarios_autorizados set ativo = false where email = '...';`

## 3. Variáveis de ambiente
- Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e
  `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API). **Nunca** use a chave
  `service_role` no app.
- Na Vercel, configure as mesmas variáveis (Production e Preview). Framework Preset: **Vite**.

## Verificação automática (Supabase grátis não pausa)
O Supabase grátis pausa o banco após 7 dias sem uso. A Vercel chama `/api/manter-ativo`
de 3 em 3 dias, ao meio-dia UTC (`crons` no `vercel.json`). A função
(`api/manter-ativo.js`) roda `manter_ativo()` no banco: confere se as tabelas respondem e
registra a verificação na tabela `sistema_verificacoes`. Ela não devolve nenhum dado do sistema.
- Ver se está rodando: Vercel → projeto → **Settings → Cron Jobs** (botão *Run* para testar na hora)
  e **Logs** (procure `[manter-ativo]`).
- Opcional (recomendado): crie a variável `CRON_SECRET` na Vercel com um texto aleatório
  longo; aí só a própria Vercel consegue chamar a função.
- De 3 em 3 dias, e não de 5 em 5: se uma chamada falhar, a seguinte ainda acontece antes dos 7 dias.

## Entrega da noite (Fechamento, Relatório e Enviar)
A mesma pessoa faz os dois ao mesmo tempo, indo e voltando, e entrega antes de ir embora (a loja vai das 17h às 00h, às vezes até
1h). Por isso é uma tela só (`src/pages/Noite.tsx`), com três abas que têm endereço próprio: `/novo`, `/relatorios/novo` e
`/enviar`. Os dois formulários ficam montados juntos: trocar de aba não salva nem perde nada.
- **No computador** (tela de 1024 px ou mais, `src/lib/useLargo.ts`), o fechamento e o relatório ficam lado a lado, cada um rolando
  sozinho, e o rodapé com o resultado fica sempre à vista. Enviar continua numa tela só dela.
- **Enviar** mostra o resumo da noite, o que falta (com um botão que leva até o lugar) e um botão só, **Salvar e enviar**: salva o
  fechamento, depois o relatório (que copia dele a abertura, o fechamento do dinheiro e o nome) e manda o PDF.
- **Copiar mensagem** faz as mesmas conferências (menos a dos prints), copia o relatório escrito, para colar no WhatsApp, e salva.
  Copia antes de salvar porque o iPhone só deixa copiar logo depois do toque. O que marca a noite como enviada é o PDF.
- **Só salvar** (em Outras opções) grava o que foi preenchido, sem enviar. O relatório ainda vazio fica de fora: gravado em branco,
  pareceria que já foi feito.
- O que falta e o que pede confirmação está em `src/lib/noite.ts` (com testes). A marca de "noite enviada" fica no aparelho e na
  tabela `rascunhos` (`src/lib/envioNoite.ts`), com as versões enviadas: se algo mudar depois, a tela pede para enviar de novo.
- **Contar o estoque** (`/estoque`, `ContagemEstoque.tsx`) abre por cima da noite, em tela cheia: feita para contar as bebidas com
  o celular na mão, com teclado próprio e contas de fardo (3 × 12 + 5). Cada número já vai para o PC. "Não tem" conta zero, que é
  diferente de não contado (`contado: true` no item; relatórios antigos com 0 valem como não contados). No computador, a contagem
  também tem os campos dentro do relatório (`EstoqueForm.tsx`).
- **Prints:** no celular, tirar foto ou escolher da galeria; no computador, escolher o arquivo ou copiar a tela e apertar Ctrl + V
  (vai para o primeiro que estiver sem foto).
- Correção de outros dias e dias antigos da manhã continuam nas telas separadas (`NovoFechamento.tsx` e `RelatorioForm.tsx`), com
  os mesmos campos (`CamposFechamento` e `CamposRelatorio`).

## Acerto do mês (vales + consumo)
Menu **Acerto do mês** (no celular, a segunda aba de **Vales**): para cada funcionário, **vales + consumo na
loja = total a descontar do salário**. O consumo vem da seção "Consumo de funcionários" do relatório do dia, onde o
funcionário é escolhido numa lista (não digitado).
- Consumo antigo com nome que não bate com o cadastro aparece em destaque, com um seletor
  para corrigir; o acerto só fecha quando tudo estiver ligado a alguém.
- **Fechar acerto** (depois de descontar na folha) grava o total de cada um e trava o mês:
  vales (o mês dos vales fecha junto) e consumo de funcionários não mudam mais — o próprio banco
  recusa. Reabrir exige motivo e fica no histórico.
- PDF com resumo + uma folha por funcionário com declaração e assinatura; planilha (CSV).

## Início
É a tela que abre primeiro. No alto fica a noite de hoje, com os três passos (fechamento, relatório e
enviar), o que já foi feito e o botão do próximo passo, mais o atalho para contar o estoque. Depois vem o que
ficou pendente (noite por terminar, dias sem fechamento, acerto do mês anterior aberto) e as últimas noites.
O dono também vê o mês até agora comparado com os mesmos dias do mês anterior, os últimos 7 dias num
gráfico, os vales do mês e o lembrete da cópia de segurança.

## Telas e menus
- **No computador** o menu fica do lado, com tudo; **no celular**, o do dia a dia fica embaixo e o resto no ☰ do
  alto. Os lugares e os nomes estão em `src/lib/navegacao.ts` (um nome só para cada tela).
- As peças que se repetem (cabeçalho, bloco, número em destaque, aviso, abas, tela vazia, carregando) ficam em
  `src/components/ui.tsx`, e as cores e os botões em `src/index.css`. Tela nova: comece por elas.
- **Buscar dados de uma tela:** `useDados` (`src/lib/useDados.ts`) cuida do carregando, do erro com "Tentar de novo", de
  atualizar sozinha e de mostrar na hora uma tela já vista. O que fica guardado para isso vive só enquanto o app está
  aberto e é esquecido a cada mudança no banco e ao sair (`src/lib/memoria.ts`).
- **Gráficos** em `src/components/graficos/`: sempre com o valor escrito, um toque (ou as setas do teclado) mostra o dia.

## App no celular
O sistema é instalável (PWA): no Android aparece "Instalar" (no Início e no menu ☰); no iPhone,
Compartilhar → Adicionar à Tela de Início. Abre em tela cheia, com atalhos (fechar caixa, contar
o estoque, relatório, enviar, vale). O service worker guarda só os arquivos do app — nunca dados do Supabase.

## Cópias de segurança
- **Automáticas:** a cada verificação da Vercel (3 em 3 dias) o banco guarda uma cópia completa
  (sem os prints) na tabela `copias_seguranca`; ficam as 10 mais recentes (~30 dias). Ninguém
  consegue apagá-las pelo app.
- **No aparelho:** menu **Cadastros** (no celular, dentro do ☰) → *Cópia de segurança* → **Baixar cópia
  completa agora** (arquivo `.json`). Guarde no Google Drive ou no e-mail uma vez por mês: é o que protege
  contra perder a conta do Supabase. A mesma tela baixa qualquer cópia automática.
- Para restaurar dados de uma cópia, peça ajuda (os dados vão de volta pelo SQL Editor).

## Relatórios para enviar
- **Relatório do dia (PDF WhatsApp):** página 1 em linguagem simples (resultado do caixa numa frase,
  como o dinheiro entrou, destaques do dia, marmitas); depois os detalhes para conferência e os prints.
  No celular, o botão abre direto o "Compartilhar" (WhatsApp).
- **Relatório escrito (Copiar mensagem):** o mesmo dia em texto, para colar no WhatsApp além do PDF: caixa, vendas,
  dinheiro, formas de pagamento, consumo, cortesias, sangrias, vales e estoque (`src/lib/mensagemWhatsApp.ts`). Os
  números vêm do mesmo lugar que os do PDF (`resumoDoDia`, em `src/lib/relatorioResumo.ts`).
- **Relatório do mês:** resultado, resumo em frases, comparação com o mês anterior (no mês em
  andamento, com os mesmos dias), gráfico de vendas por dia com médias, formas de pagamento,
  dia a dia e pratos. Botão **Enviar** no celular.

## Esqueci minha senha
Na tela de login, **Esqueci minha senha** manda um link por e-mail; o link abre
`/redefinir-senha`, onde a pessoa cria a senha nova. Precisa, no Supabase:
- **Authentication → URL Configuration:** *Site URL* = endereço do sistema na Vercel e, em
  *Redirect URLs*, `https://SEU-ENDERECO/redefinir-senha`.
- O e-mail padrão do Supabase grátis só entrega para e-mails da equipe do projeto e tem limite
  por hora. Para outras pessoas receberem, configure um SMTP em Authentication → Emails.

## Relatório semanal
Menu **Resumos → Semana**: semana de segunda a domingo, comparada com a semana passada (na
semana em andamento, com os mesmos dias), gráficos de vendas e de sobra/falta, formas de
pagamento, pratos, dia a dia e PDF (botão Enviar no celular).

## Segurança
- **Login obrigatório** (e-mail e senha do Supabase) + lista de e-mails autorizados no banco.
- **Regras no banco (RLS):** sem login autorizado o banco não mostra nem aceita nada; histórico,
  auditoria e fechamento de mês de vales só podem ser lidos (o próprio banco escreve neles).
- **Banco confere as contas** de cada fechamento (totais, diferença e situação), recusa valores
  negativos, ajuste sem observação, relatório duplicado na mesma data e cadastros duplicados.
- **Auditoria:** criação, alteração e exclusão de fechamentos, sangrias, relatórios, funcionários e
  pratos ficam registradas com o antes/depois e o e-mail de quem fez (tabela `auditoria`; o
  histórico de cada fechamento aparece na tela dele).
- **Cabeçalhos de segurança** na Vercel (`vercel.json`): CSP, bloqueio de iframe, HSTS, sem indexação
  em buscadores.
- Ao **Sair**, os rascunhos guardados no aparelho são apagados.

## 4. Usar
- `npm run dev` e abra http://localhost:5173
- **Início**: a noite de hoje e o próximo passo, o que ficou pendente e como vai o mês.
- **Fechar o caixa**: a noite inteira (fechamento, relatório e enviar). No fechamento: Caixa LC com abertura e suprimento,
  Brendi, conferência, total de vendas e os dois prints; o resultado aparece ao vivo e o sistema avisa antes de salvar se
  algo parecer errado (Total LC Sistema zerado, data de outro dia, diferença grande sem observação). Valores aceitam
  vírgula ("12,50"). No relatório: consumo, cortesias, sangrias e vales e estoque; abertura, suprimento, fechamento do
  dinheiro e os prints vêm sozinhos do fechamento.
- **Histórico**: as noites, com atalhos de período, busca (nome, motivo, valor) e dias sem fechamento. No celular, a aba
  **Relatórios** fica aqui dentro.
- **Resumos** (dono): a semana e o mês em números e gráficos, comparados com o período anterior, e o PDF.
- **Vales** e **Acerto do mês** (dono): adiantamentos por funcionário e quanto descontar de cada um (veja abaixo).
- **Cadastros** (dono): funcionários, produtos do estoque, cópia de segurança e trocar a senha.
- **Ajuda**, tema claro ou escuro e **Sair**: no fim do menu.

## Testes
Rodam sozinhos no GitHub a cada pull request e a cada mudança no `main`
(`.github/workflows/testes.yml`, aba **Actions**). São três partes:
- **App:** `npm run lint`, `npm test` (contas do caixa, conferências, valores em reais, datas,
  vales, acerto, semanas, comparações, link de senha) e `npm run build`. A sincronia também é testada em
  noites ao acaso, com a internet falhando; ao mexer nela, vale rodar milhares:
  `VITE_NOITES=5000 npx vitest run src/lib/sincronia.noites.test.ts`.
- **Banco:** `bash supabase/testes/rodar.sh` roda todas as migrações duas vezes num Postgres limpo
  e confere as regras (quem sem login não vê nada, contas do fechamento, vales, acerto, cópias).
  Localmente, use as variáveis `PGHOST`, `PGUSER` etc. do `psql`.
- **Navegador:** `bash e2e/rodar.sh` abre o app num navegador com um Supabase simulado e percorre
  login, fechamento, vales, acerto, relatórios, semana, esqueci a senha e gráficos (relógio fixo
  em 03/11/2026, pra dar o mesmo resultado todo dia). Precisa do pacote `playwright`.

## Vales (adiantamento de salário)
O total de cada funcionário no mês é o que será descontado do salário, então essa parte
é protegida no próprio banco (`supabase/migration_vales_v2.sql`), não só na tela:
- **Cada vale é ligado ao cadastro do funcionário.** "pamela", "Pâmela " e "PAMELA" são
  a mesma pessoa; o total nunca se divide por causa de grafia.
- **Vale nunca é apagado.** Excluir pede um motivo e só tira o vale do total; ele fica na
  lista "Vales excluídos" e pode ser restaurado. Até um DELETE direto vira exclusão marcada.
- **Histórico de tudo:** quem lançou, alterou, excluiu ou restaurou, e quando
  (tabela `vales_historico`, visível em "Histórico de alterações").
- **Fechar o mês:** depois de descontar na folha, feche o mês na tela de Vales. O banco
  guarda o total de cada funcionário e passa a recusar qualquer lançamento, edição ou
  exclusão naquele mês. Reabrir é possível, com motivo (fica no histórico).
- **Conferência ao lançar:** avisa vale repetido (mesma pessoa, dia e valor), valor alto
  (R$ 1.000 ou mais), data no futuro ou fora do mês atual, e mostra quanto a pessoa já
  pegou no mês. Toque duplo no botão não duplica o vale.
- **Somas em centavos inteiros** (sem erro de arredondamento).
- **Exportação:** PDF com o resumo do mês + um extrato por funcionário com linha de
  assinatura ("recebi a título de adiantamento salarial e autorizo o desconto"), e
  planilha (CSV) que abre no Excel/Google Planilhas.
- Regras na tela: `src/lib/vales.ts` (com testes em `src/lib/vales.test.ts`).

Para apagar um vale de verdade (só em caso extremo, pelo SQL Editor):
`alter table vales disable trigger trg_vales_antes_excluir;` → `delete ...;` →
`alter table vales enable trigger trg_vales_antes_excluir;`

## Observações
- **PC e celular ao mesmo tempo** (relatório do dia e fechamento do caixa): cada dia tem um rascunho
  só, compartilhado na tabela `rascunhos`. O que é digitado num aparelho aparece no outro em poucos
  segundos, mesmo antes de salvar (as fotos vão à parte, uma vez cada). Salvar nunca apaga o que o
  outro aparelho fez: o app junta as duas versões (mesclagem de três vias em `src/lib/mesclagem.ts`)
  e grava só se ninguém gravou no meio (versão = `updated_at`); se alguém gravou, junta de novo e
  tenta outra vez (`src/lib/sincronia.ts`). Sem internet, tudo fica guardado no aparelho e vai depois.
  Erro passageiro do servidor nunca vira "não tem nada na nuvem": o que está na tela fica, e o que faltou
  enviar vai assim que ela responder. A mesma coisa mudada nos dois ao mesmo tempo: fica a do aparelho
  que mandou por último e ele avisa para conferir. Se a internet cai bem na volta da resposta, ou os dois
  salvam quase juntos, o app reconhece o que já tinha mandado: número apagado não volta e linha corrigida
  não fica repetida.
- **Abrir sem internet:** quem já entrou neste aparelho abre direto, mesmo com a sessão vencida (ela é
  renovada quando a internet volta), e a noite aparece preenchida, mesmo já salva (cópia de 3 dias no aparelho).
- As telas de consulta (Início, Histórico, Relatórios, Vales, resumos) se atualizam sozinhas ao voltar
  para elas.
- Fechamentos e vales salvos podem ser corrigidos: botão **Editar** no fechamento, lápis no vale.
- Datas usam o fuso local (não UTC), então à noite o "hoje" continua certo.
- **Noite depois da meia-noite:** até as 5h, o fechamento e o relatório da noite abrem com a data do dia em que a
  noite começou. Para mudar esse horário: `HORA_FIM_DA_NOITE` em `src/lib/turno.ts`. A manhã segue o calendário.
- Cálculos do caixa: `src/lib/calculations.ts` (fonte de verdade).
- Produtos do estoque quente: em Cadastros; `src/lib/produtos.ts` é só a lista de reserva (banco sem a migração v8 ou sem internet).

## Impressora térmica (recibo de 80 mm)
Os botões **Impressão** e **Recibo do caixa** (aba Enviar) e **PDF (impressão)** (fechamento salvo) baixam um recibo de 80 mm,
com a altura exata do conteúdo. Na tela de impressão do Chrome, abra **Ver mais** e escolha:
- **Tamanho do papel:** o papel de rolo de 80 mm da impressora (ex.: *Roll Paper 80 x 297 mm*), nunca *Carta* ou *A4*
  — com Carta/A4 a impressora solta uma folha inteira de papel em branco;
- **Margens:** Nenhuma; **Escala:** Padrão.
O Chrome lembra essa escolha nas próximas vezes. Se ainda sobrar papel, no Windows abra
*Impressoras → EPSON → Preferências de impressão* e ligue a redução de papel (*Paper Reduction*: margem inferior).
