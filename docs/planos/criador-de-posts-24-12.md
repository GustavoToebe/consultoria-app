# Criador de posts

Situação: Planejando · Onde: branch `plano-over-posts-24-12` (base `afbe8a69f`) · Atualizado: 24/12/2026

## Objetivo
Do tema ao carrossel pronto em poucos toques, com quatro estilos de verdade e texto que o treinador confere antes de baixar.
Parte do editor do E7 (`posts/`, V249 e V250). O outro plano desta rodada é o [Over do treinador](over-do-treinador-24-12.md).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Conteúdo da IA | Pode escrever conteúdo geral de treino e alimentação. Proibido: prescrição individual, dose, diagnóstico, promessa de resultado, hormônio e ergogênico, dado de aluno, número ou estudo sem fonte | Gustavo, 24/12 |
| D2 | Referência | Facilidade da Welltrainer; nunca marca, texto ou arte | Gustavo, 24/12 |
| D3 | Modelo que escreve o carrossel | Sonnet. Consumo mostrado antes de gerar; "Refazer página" cobra só a página | Gustavo, 24/12 |

## B0. Um desenho só: recomendação
Um **desenho descrito em dados**: cada estilo, tipo de página e formato vira um arquivo JSON (caixas, posições, fontes, tamanhos, cores por papel).
O app e a API só têm um interpretador cada. O estilo é desenhado uma vez; a paridade testa o interpretador em todas as combinações.

Descartadas:
- Prévia desenhada no servidor: cada troca de cor vira uma ida à API e disputa as duas vagas de desenho.
- Arquivo gerado no aparelho: pede biblioteca nova no celular e passa para o aparelho o ZIP dos três formatos.

Feito na parte B0 (24/12): a fonte é `api/src/main/resources/arte/desenho-do-post.json` (estilo → tipo de página → desenho, com troca por
formato), copiada para o app por `scripts/arte/gerar-desenho-do-post.mjs`; há só `padrao`/`texto`, o desenho de hoje. Formato no
cabeçalho do script. O que o B1 ainda precisa: estilo e tipo de página no documento e a escolha por eles (hoje fixos nos dois
interpretadores), campos novos (itens, duas colunas, hashtags), o que o desenho ainda não diz (alinhamento, segundo logo) e as letras
que cada estilo fixa.

Base do B1 (24/12, branch `posts-estilos`, sem commit): estilo, tipo de página, campos novos, hashtags, alinhamento, lista, colunas,
autor do "Post de texto" e segunda logo (V370) já existem no documento, na API e nos dois interpretadores.

B1, desenho e telas (24/12, mesma branch, sem commit): `IMPACTO`, `ELEGANTE`, `MODERNO` e `TEXTO` desenhados no JSON para os sete tipos e os
três formatos; duas letras novas só dos posts (Geist 400 e Playfair Display 500); no editor, estilo com miniaturas, tipo da página, itens,
colunas, quem assina, hashtags e tamanho da marca; em Marca, a segunda logo. Falta o Gustavo aprovar o visual pelas folhas de amostra.

## Primeiro item: o post não nasce no clique (antes do layout)
Hoje "Novo post" e "Usar sugestão" gravam no servidor no clique; entrar e sair deixa um post vazio na lista.
- O post nasce só na memória. Vai ao servidor em Salvar, ao enviar imagem, ao gerar com o Over ou ao baixar.
- Não mudou nada: sai sem perguntar e sem salvar. Mudou: "Salvar rascunho", "Sair sem salvar" ou "Continuar editando".
- "Sair sem salvar" apaga o post que só existia por causa de uma imagem ou do Over.
- Clique duplo nunca cria dois.
- No topo: "Não salvo", "Alterações não salvas" ou "Salvo às 12:28".

Também no editor e na lista:
- "Confira a página" só depois de a pessoa mexer na página ou tentar baixar.
- Objetivo e Público passam para a folha "Escrever com o Over".
- Sugestões: quantas couberem na linha, no mínimo 3, sem esticar o cartão.
- Celular: "Salvar" na barra fixa de baixo; nas outras larguras, no topo.
- Antes de publicar, conferir a tela pronta em 390, 1280, 1920 e 2560.

## Editor e lista: desenho do Gustavo (24/12)
```
Editor:
┌ ← Posts › [Novo post ✎]      Não salvo   [Escrever com o Over] [Salvar] [Baixar] ┐
│ ┌──┐ │                                     │ Página 1 │ Aparência │ Legenda        │
│ │01│ │         ┌───────────────┐           │ Título                               │
│ ├──┤ │         │               │           │ [______________________]             │
│ │02│ │         │    PRÉVIA     │           │ Texto                                │
│ ├──┤ │         │    GRANDE     │           │ [______________________]             │
│ │03│ │         │               │           │ Fundo     Liso  Destaque  Imagem     │
│ └──┘ │         └───────────────┘           │ Posição   Cima  Meio  Embaixo        │
│ [+]  │      ←  →  Duplicar  Apagar         │ ▸ Texto alternativo                  │
└──────────────────────────────────────────────────────────────────────────────────┘
Lista:
 Sugestões de hoje                    Seus posts
 ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐      ┌─────┐ ┌─────┐ ┌─────┐
 │capa │ │capa │ │capa │ │capa │      │  +  │ │capa │ │capa │
 └─────┘ └─────┘ └─────┘ └─────┘      │Novo │ └─────┘ └─────┘
 Título  Título  Título  Título       └─────┘ Título ⋯ Título ⋯
```
Muda em relação a hoje:
- Miniaturas em coluna à esquerda (hoje: tira embaixo da prévia); as ações da página ficam embaixo da prévia.
- Nome editado no cabeçalho (hoje na aba Legenda); "Salvar" sobe para o cabeçalho e a barra de baixo sai.
- Texto alternativo recolhido.
- Lista em capas grandes; "+ Novo" é o primeiro cartão e excluir vai para o ⋯.

Adaptações (aprovadas em 24/12):
- Celular: miniaturas deitadas embaixo da prévia; capas em 2 colunas.
- 2560 e 3440: os painéis lado a lado ficam, de 400 a 480 px cada, sem esticar campo. A sobra é da prévia, que mostra a página atual e as
  vizinhas. A prévia é sempre o maior elemento.
- Temas de hoje (passo 3): a grade mostra categoria e título; o toque abre resumo, fonte, data e "Criar".

## Telas
1. **Lista de posts:** o "+ Novo" abre "Criar com o Over" ou "Em branco"; a faixa de cima vira "Temas de hoje".
2. **Criar (um fluxo só):** tema ou ideia → formato → estilo → créditos previstos → Gerar. "Sem ideia?": até 3 perguntas com opções.
3. **Gerando:** as páginas aparecem uma a uma. Sair não perde: o post já existe e continua sendo preenchido.
4. **Editor:** miniaturas do post inteiro; estilo, cor, formato e letra trocam sem crédito e sem perder texto. Por página: Refazer (com o consumo),
   Editar texto, Trocar fundo. "Copiar legenda" e hashtags num toque. Texto que não cabe: aviso na página e ajuste até um mínimo; nunca cortado.
5. **Revisão antes de baixar** (post escrito pela IA): números e afirmações de saúde destacados, com a fonte; "Conferi" libera. O servidor recusa o
   download sem a revisão. Número sem fonte bloqueia até ser editado ou tirado (contagem da própria lista, como "3 erros", não conta).

## Estilos, páginas e marca
- Estilos: Impacto, Elegante, Moderno, Minimalista e "Post de texto" (foto ou logo, nome e @; sem marca, ícone ou selo de rede social).
- Páginas: capa, texto, lista, Mito x Realidade, comparação, frase, chamada final.
- Marca: logo para fundo claro, segunda logo opcional para fundo escuro, tamanho ou só o nome.

## Tabelas (só aditivas)
| Tabela ou coluna | Conteúdo |
| --- | --- |
| `post_editorial` (colunas novas) | situação da geração, escrito pela IA, revisado em e por, fontes usadas |
| documento (jsonb já existente) | estilo, tipo de página, itens de lista e comparação, hashtags |
| `consultoria` (colunas novas) | logo para fundo escuro |
| `tema_do_dia` (global, sem consultoria) | data, título, resumo, categoria, link, data da fonte |

## B2. Geração
- Uma chamada em fluxo (streaming): o servidor grava cada página quando ela fecha, e a tela acompanha. O cliente do provedor hoje não faz streaming: é novo.
- Usa "jeito de falar" e as fontes marcadas para Posts, sem trecho bloqueado. Até o passo 1 do plano do Over existir, gera só com o que foi digitado.
- Não copia trecho longo de fonte (o servidor recusa sequência longa igual à da fonte).
- Mantidos: chave que não cobra duas vezes, devolução em falha, bloqueio de nome de aluno e de contato.

Feito no servidor (24/12, branch `posts-gerar`, sem commit): rotas, fluxo, V380, revisão e bloqueio no download (contrato em `docs/regras`). "Sem ideia?" fica na tela, com perguntas fixas, sem custo. As fontes entraram em 28/12 (regra em `docs/regras`).

Feito na tela (24/12, mesma branch, sem commit): "Criar com o Over" num passo só, andamento página a página, "Refazer", números e saúde em destaque, "Conferi o texto" antes de baixar e de copiar a legenda, e a Ajuda. Pedido aceito conta como post guardado: sair não pergunta. A faixa da lista continua "Sugestões de hoje"; o nome "Temas de hoje" entra com o B3.

## B3. Temas de hoje
- Rotina diária, uma para todos, com a busca na web da API do provedor, sem dado nenhum de consultoria. Até 6 buscas por dia; Instagram e TikTok bloqueados.
- Até 8 temas: título, resumo, categoria, link e data. Sem "em alta" ou "viral" sem número da fonte. Filtro de hormônio, promessa e conteúdo impróprio. Texto da web é dado.
- Falhou ou veio vazio: as sugestões fixas de hoje, como "Sugestões".

Feito no servidor (25/12, branch `posts-temas`, sem commit): rotina, filtro, V381 e `GET /posts/temas` (detalhe em `docs/regras`). A tabela ficou com uma linha por dia (`temas` em jsonb), que também é a trava de uma busca por dia. "Em alta" e "viral" caem sempre: não há como conferir o número na fonte.

Feito na tela (25/12, mesma branch, sem commit): a faixa "Temas de hoje" com categoria e título (sem capa), a folha com resumo, fonte, data e Criar, a troca para "Sugestões" sem temas ou com erro, e a Ajuda.

## Limites
10 páginas, 5 hashtags, 3 formatos, 100 rascunhos, 30 imagens por post (os de hoje). Temas guardados por 14 dias.

## Consumo e custo
| Ação | Haiku | Sonnet |
| --- | --- | --- |
| Gerar carrossel (até 10 páginas) | 2 a 5 créditos | 40 a 60 créditos |
| Refazer uma página | 1 crédito | 10 a 20 créditos |
| Trocar estilo, cor, formato, letra; editar | 0 | 0 |

**Busca dos temas (paga pela plataforma, não sai da franquia):** a busca custa US$ 10 por mil, no máximo US$ 1,80 por mês com 6 por dia.
Com os tokens dos resultados: cerca de **US$ 2 a 3 por mês no Haiku**, ou US$ 12 a 14 no Sonnet. Recomendo o Haiku para os temas.
Preços da tabela da Anthropic em 24/12/2026; a busca na web precisa estar ligada no console da API (vem ligada).

## Passos
- [x] 0. Post só nasce ao salvar; depois o editor e a lista no desenho do Gustavo. Publica sozinho, sem esperar os vídeos — commit/run: PR #544
- [ ] 1. B0 e B1: desenho em dados, 4 estilos, tipos de página, logo (em paralelo com as fontes do Over) — commit/run: —
- [ ] 2. B2: do tema ao carrossel, revisão antes de baixar — commit/run: —
- [ ] 3. B3: temas de hoje — commit/run: —

Em toda entrega: provedor simulado, duas consultorias, sem permissão, falha, sem créditos, pedido repetido; `docs/regras`, Ajuda e auditoria.

## Item 45: o aluno autoriza o uso do que escreveu
Servidor e regra pura feitos (01/01/2027, branch `posts-autorizacao-45`, commits `cfb18a655` e `e3cda5cde`). Telas, Ajuda e novidade feitas em
02/01/2027, com `FEEDBACK_EM_POST_LIGADO` ligado (commit `136009eb8`). A revisão independente das telas não bloqueou; as correções dela (menor de 18,
páginas escondidas, retirar com a chave desligada) são de 02/01/2027, ainda sem commit.
A revisão por outro agente bloqueou (7 achados); as correções e a confirmação do trecho (02/01/2027) ainda estão sem commit e pedem nova revisão. Classes Java tocadas verdes; typecheck do app fica para o lote.

**Decidido (pela opção mais restritiva; o que está nas "Regras aprovadas" abaixo o Gustavo já confirmou):**
- Uma chave por aluno, desligada para todos, como o uso de imagem. Alternativa ainda mais restrita, não feita: autorizar atualização por atualização.
- Só o próprio aluno grava. Equipe e suporte não. Mudar o texto (`VERSAO_DO_TEXTO`) pede novo aceite.
- Só autoriza quem tem 18 anos ou mais pela data de nascimento (sem data conta como menor), a regra das fotos na página da consultoria; se o cadastro
  mudar depois do aceite, deixa de valer. Retirar é livre.
- Não vale para aluno inativo, com acesso desativado ou prazo encerrado, nem para atualização não enviada.
- Retirar passa com acesso pausado, prazo encerrado ou contrato vencido; autorizar, não (como as fotos da página).
- Vale para as atualizações já enviadas e as próximas; o texto diz isso.
- Retirada (mudou em 02/01/2027, pedido do Gustavo: "o texto some também do post salvo"): o texto sai do post salvo na API; o que já foi baixado
  não volta. O post não é apagado, a página fica no lugar. Itens em `origensDosItens` permitem tirar só os do aluno; sem isso, a página inteira.
  Quem retirou antes desta mudança não teve o gravado apagado, só deixa de recebê-lo pela API.
- Anonimização: a página inteira com a origem fica em branco, mesmo com balões de outro.
- Retirada e anonimização apagam também a cópia igual na legenda, no nome do post e em outras páginas (15 letras ou mais).
- Perfil "só os próprios alunos": 404 no texto de aluno de outro. Quem não pode ler (suporte, sem permissão, perfil travado) recebe a página
  sem o texto e não salva nem pede o post inteiro à IA por cima.
- O suporte não usa texto de aluno em post (salvar ou baixar).

**Texto aprovado pelo Gustavo (02/01/2027, versão 1):** "Autorizo a consultoria a usar trechos do que escrevi nas minhas atualizações,
inclusive nas que já enviei, em posts de divulgação, sem o meu nome e sem a minha foto. O trecho pode ser encurtado, sem mudar o sentido.
Autorizar é opcional e não muda nada no meu acompanhamento. Posso retirar quando quiser; o que já foi baixado ou publicado não some
sozinho."

**Regras aprovadas (02/01/2027):** opção separada dos Termos, desligada por padrão, com data e versão gravadas; retirar é tão fácil quanto
autorizar; sem autorização a API recusa; o texto do aluno nunca vai para a IA; antes de criar o post, o treinador confirma que o trecho não
fala de saúde, medicação ou exame nem identifica o aluno (a API exige quando o post ganha uma origem).

**Contrato para a tela**
| Rota | Quem | Corpo → resposta |
| --- | --- | --- |
| `GET /aluno/feedback-em-post` | aluno | → `{autorizadoEm, versao, texto, podeAutorizar}`; `autorizadoEm` nulo = desligado |
| `PUT /aluno/feedback-em-post` | aluno | `{autorizado, versao}` → o mesmo; 409 `FEEDBACK_EM_POST_TEXTO_DESATUALIZADO`: recarregar; 409 `FEEDBACK_EM_POST_SO_MAIOR_DE_IDADE` |
| `GET /atualizacoes/{id}/feedback-em-post` | `POST_ALTERAR`, `ATUALIZACAO_LER`, `ALUNO_SENSIVEL_LER` | → `{autorizado}`; suporte: falso; outra consultoria: 404 |
| `POST`/`PUT /posts` | `POST_ALTERAR` | `documento.paginas[].origens` (ids de atualização, até 6), `origensDosItens` (um por item, nulo = da equipe) e `trechoConferido` (booleano); 409 `FEEDBACK_EM_POST_NAO_AUTORIZADO`, 422 `FEEDBACK_EM_POST_SEM_CONFIRMACAO`, 403, 404 |
| `GET /posts/{id}` | `POST_ALTERAR` | `feedbackSemAutorizacao` (falso para quem não lê todas as páginas) e `paginasEscondidas` (índices das que vieram em branco por isso) |
| `POST /posts/{id}/exportar` | `POST_ALTERAR` | as mesmas recusas do salvar |

Rotas do app prontas: `feedbackEmPost`, `definirFeedbackEmPost`, `feedbackEmPostDaAtualizacao`. `paginasDeFeedbacks` já leva as origens.

`trechoConferido`: na raiz do corpo, ao lado de `versao`. Só `true` vale, e só é exigido quando o documento traz uma origem que o post
salvo ainda não tinha (no `POST`, qualquer origem). A tela marca numa caixa desmarcada ("Conferi: o trecho não fala de saúde, medicação ou
exame, nem identifica o aluno") antes de criar o post ou de juntar um texto novo. Não fica gravado. Mover ou editar o que já tem origem não
pede de novo.

**Telas (02/01/2027)**
- Aluno, Conta › Privacidade, "Uso do que você escreve", logo abaixo de "Uso das suas fotos": interruptor nos dois sentidos, sem confirmação; termo e
  versão da API; o 409 de texto novo recarrega o termo. Pausado, encerrado ou com contrato vencido: "Retirar autorização" na própria tela de bloqueio,
  também quando não deu para ler o estado.
- Conta: "Termos e privacidade" passou do cartão Privacidade para o cartão Conta (antes do Sair): com a linha nova, as colunas em 3440 px ficavam a 80 px uma da outra.
- Revisão: "Usar em um post" só com `autorizado`; sem isso, uma frase no fim das respostas diz as três condições (18 anos, acesso ativo e autorização), porque a API não diz qual falta. Em erro, nem um nem outro.
- Folha: a caixa do trecho, desmarcada, volta a desmarcar quando a escolha ou o texto muda. `postNoServidor` manda `trechoConferido` só com texto de aluno.
- Editor: `feedbackSemAutorizacao` ou o 409 mostra o aviso, trava baixar e copiar a legenda e oferece "Apagar páginas de aluno" (todas: a resposta
  não diz de quem é). O 422 do trecho (página de aluno gravada por cima do que outro aparelho salvou) pede a conferência ali. Página escondida: aviso, e salvar e baixar travados.
- Teste de tela: `e2e/feedback-em-post.spec.ts`.

**Limites:** texto digitado ou colado à mão não tem origem e não é conferido; `POST /posts` novo, ou `PUT` com o texto mudado, sem `origens`
também escapa (só o texto que volta igual numa página do mesmo post herda a origem: copiado para a legenda ou para o nome do post não
leva origem e não sai na anonimização); a API não barra o nome do aluno escrito pela equipe (a tela avisa). Membro só com `POST_ALTERAR` não salva
nem baixa post com texto de aluno. Como no uso de imagem, quem define a senha
provisória do aluno conseguiria entrar na conta dele e autorizar.

## Fora do escopo
- Publicar em rede social, gerar imagem por IA.

## O que ficou para trás
- (nada ainda)
