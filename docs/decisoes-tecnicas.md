# Decisões técnicas do notebook

Cada mudança de comportamento ganha um registro aqui, no mesmo PR.

## ADR-001: página da sessão em React, uma tela por PR

**Status:** aceito em 2026-11-25. O Matheus aprovou seguir o caminho do fim
("siga"), começando pela página da sessão.

**Contexto.** O editor do caderno já é uma ilha em React (#9), mas as outras
páginas são HTML do servidor com formulários, e marcar um material recarrega a
página da sessão inteira. É a página mais usada no dia a dia. O fim
(financa.mhdn.com.br) passou pela mesma migração, uma tela por PR.

**Decisão.**
- A página da sessão vira uma ilha em React, como o editor: o servidor continua
  mandando o HTML com os formulários, dentro de `#sessao-app`, e o React assume
  por cima quando a API responde. Sem JavaScript, nada muda.
- A API nova é `GET` e `POST /api/sessao/:id`, com as operações `marcar`,
  `concluir` e `lote`. Cada uma devolve a sessão inteira, e a tela só troca o
  estado.
- Marcar muda a caixa na hora; se o servidor recusar, a tela volta ao que está
  gravado.
- As chamadas à API ficam em `web/comum/api.js`, usadas pelas duas telas. O Vite
  separa o React num pedaço comum, que o navegador baixa uma vez.

**Consequências.**
- O início e a página do caderno seguem em HTML do servidor, cada uma para um PR
  próprio.
- A garantia de funcionar sem JavaScript continua valendo por enquanto. Se ela
  sair, como no fim, isso pede outro ADR.

## ADR-002: página do caderno em React, pela API do editor

**Status:** aceito em 2026-11-25. O Matheus pediu para seguir com a próxima
tela ("Seguir"), depois de aprovar a da sessão.

**Contexto.** A página do caderno recarrega ao concluir ou reabrir o caderno e
as disciplinas. As ações dela já existem na API do editor (`concluir` e
`excluir`), mas a árvore não trazia tudo o que a página mostra.

**Decisão.**
- A página do caderno vira uma ilha em React dentro de `#caderno-app`, como a
  sessão (ADR-001). Sem JavaScript, nada muda.
- Não há rota nova: a tela usa `GET` e `POST /api/caderno/:id`. A árvore
  (`arvoreJson`) ganha o próximo material, as sessões concluídas e as datas de
  conclusão de cada nível.
- O aviso da importação continua vindo do servidor, no atributo `data-aviso`,
  escapado.
- Contador, barra e conclusão ficam em `web/comum/progresso.jsx`, usados pela
  sessão e pelo caderno.
- Excluir o caderno pela tela volta para o início, sem pedir confirmação de
  novo: abrir o "Excluir este caderno" já é o passo de confirmação, como no
  formulário.

**Consequências.**
- Falta só a página de início, que fica para um PR próprio.
- O editor passa a receber campos que não usa (datas, próximo). São poucos
  bytes, e assim as três telas leem a mesma árvore.

## ADR-003: página de início em React, e o fim da migração

**Status:** aceito em 2026-11-25. O Matheus pediu para seguir ("Seguir"), depois
de aprovar a página do caderno.

**Contexto.** A página de início era a última em HTML do servidor com
formulário. Criar um caderno leva ao editor, então o ganho aqui é outro: um
nome vazio ou repetido recarregava a página só para mostrar o erro.

**Decisão.**
- A página de início vira uma ilha em React dentro de `#inicio-app`, como as
  outras (ADR-001 e ADR-002). Sem JavaScript, nada muda.
- API nova: `GET /api/cadernos`, com o resumo de cada caderno, e
  `POST /api/cadernos`, que cria pelo nome e devolve 201 com o id, ou 422 com o
  erro.
- Criar continua levando ao editor do caderno novo. O erro aparece no próprio
  formulário, sem perder o que foi digitado.
- Um erro que veio do servidor (o 422 do formulário) passa para o React em
  `data-erro` e `data-nome`.

**Consequências.**
- As quatro telas (início, caderno, sessão e editor) estão em React, e nenhuma
  ação recarrega a página com JavaScript.
- A garantia de funcionar sem JavaScript continua de pé: cada página ainda chega
  pronta do servidor, com os formulários. Tirá-la, como no fim, simplificaria o
  código, mas pede outro ADR.
- A troca de página continua sendo uma navegação normal. Rotas no cliente, como
  no fim, ficam para uma decisão própria, se fizerem falta.

## ADR-004: ping diário no banco, pro Supabase gratuito não pausar

> Revisto pelo ADR-007: o `SELECT 1` uma vez por dia não bastou.

**Status:** aceito em 2026-12-05. O projeto do Supabase foi pausado por falta de
uso, o notebook ficou fora do ar até o Matheus despausar, e ele pediu o ping
("Sim, criar o ping"), issue #23.

**Contexto.** O plano gratuito do Supabase pausa o projeto depois de alguns dias
sem uso (por volta de uma semana; a documentação lida não diz o número nem o que
conta como uso). O `/saude` não toca no banco, então nada mantinha o banco
acordado quando ninguém abria o notebook. O plano é continuar gratuito.

**Decisão.**
- Rota `GET /saude/banco`, que faz `SELECT 1` e responde 200, ou 503 se o banco
  não responder.
- Só atende com `Authorization: Bearer <CRON_SECRET>`. Sem o segredo
  configurado, responde 401 sempre.
- Um Cron Job da Vercel (`vercel.json`, `0 9 * * *`, em UTC) chama a rota uma
  vez por dia. É o mínimo do plano Hobby, e a hora exata varia dentro da hora
  marcada (por volta das 6h em Brasília).

**Consequências.**
- O `CRON_SECRET` precisa estar nas variáveis de produção da Vercel antes do
  deploy, senão o ping recebe 401 e não ajuda.
- A Vercel não tenta de novo um ping que falhou. Um dia perdido não pausa o
  projeto; uma semana sem ping, sim. Não há alerta: a saúde do ping se vê nos
  logs da Vercel.
- Se a consulta pelo pooler não contar como uso pro Supabase, o projeto pausa
  mesmo assim, e a próxima tentativa é chamar a API do Supabase em vez do banco.

## ADR-006: seções e subseções recolhíveis

**Status:** aceito em 2026-12-07. O Matheus pediu todas as seções e subseções
recolhíveis, pra navegar melhor (issue #25). O ADR-005 fica com os modelos
editáveis (#22), ainda em andamento.

**Contexto.** Um caderno com muitas disciplinas vira uma página longa, e o
editor, com todos os materiais de todas as sessões abertos, mais ainda.

**Decisão.**
- `<details class="recolhe">` com o título no `<summary>`, no HTML do servidor
  e no React, com a mesma marcação. Funciona sem JavaScript e pelo teclado.
- Onde: cada disciplina e a seção "Caderno" na página do caderno; as sessões de
  cada disciplina e os materiais de cada sessão no editor; "O formato" no
  importar. A página de modelos (#22) ganha o mesmo quando entrar.
- Abre por padrão. Disciplina concluída chega recolhida, com título, contador e
  barra à vista.
- Com o React, a escolha de cada seção fica no `localStorage` do navegador
  (`notebook:recolhe:<chave>`), e "Recolher tudo" e "Abrir tudo" aparecem no
  caderno (com mais de uma disciplina) e no editor. Um link com #fragmento,
  como "Editar esta sessão", abre as seções em volta do alvo.

**Consequências.**
- A escolha é do navegador, não da conta: noutro aparelho, vale o padrão. Pra
  guardar por conta seria preciso uma tabela, e não compensa por enquanto.
- Sem JavaScript, a escolha volta ao padrão a cada página.
- Os botões de recolher tudo só existem no React: a página do caderno muda um
  pouco quando o React assume, nessa linha.
- Leitores de tela anunciam o `<summary>` como botão: o título da disciplina
  continua lido, mas a navegação por cabeçalhos pode não achá-lo dentro dele.

## ADR-007: ping do banco lendo tabelas, quatro vezes por dia

**Status:** aceito em 2026-12-18. O Supabase pausou o projeto de novo, mesmo
com o ping do ADR-004, e o Matheus pediu pra reforçar ("Sim, reforçar o ping"),
issue #27.

**Contexto.** A FAQ do Supabase fala em "atividade suficiente de usuário no
banco" numa semana, e diz que algumas requisições por dia costumam bastar, sem
garantia. O ping fazia só `SELECT 1`, uma vez por dia, sem tocar em tabela. Há
relatos na comunidade de pings assim, todos com 200, e mesmo assim aviso de
pausa. O plano Hobby da Vercel guarda só uma hora de log, então não dá pra
saber se o cron rodou todos os dias.

**Decisão.**
- `/saude/banco` lê as contagens de cadernos, disciplinas, sessões e
  materiais, em vez de `SELECT 1`. Os números não saem da função.
- Quatro Cron Jobs na Vercel, às 3h, 9h, 15h e 21h em UTC (0h, 6h, 12h e 18h em
  Brasília). O Hobby limita cada cron a uma vez por dia, mas aceita vários. O
  `?hora=` no caminho só diferencia um do outro.
- Cada ping bem-sucedido escreve `ping do banco ok` no log, pra conferir com o
  "Run" do cron no painel da Vercel.

**Consequências.**
- Se o aviso de pausa (e-mail do Supabase, cerca de uma semana antes) chegar de
  novo, o próximo passo é gravar uma linha a cada ping, numa tabela própria.
  Isso pede migração com a chave de dono.
- Quatro leituras pequenas por dia não pesam no plano gratuito de nenhum dos dois.
