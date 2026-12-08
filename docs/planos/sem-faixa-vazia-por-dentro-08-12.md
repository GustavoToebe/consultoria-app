# Sem faixa vazia POR DENTRO das telas (ultrawide 2560 e 3440)

Situação: Em andamento · Onde: branch `claude/wonderful-meitner-vc1vm6` · Atualizado: 08/12/2026

Este arquivo é também o **roteiro de continuação**: outra sessão consegue seguir só com ele (seção "Como continuar").

## Objetivo
Quem usa monitor ultrawide (29" 2560×1080 e 34" 3440×1440) via telas com faixas vazias no meio ou embaixo de só algumas colunas, mesmo depois da frente de 07/12 ([sem-faixa-vazia.md](sem-faixa-vazia.md)). O espaço extra tem de virar algo útil (mais colunas, coisas lado a lado), e um teste tem de impedir que o problema volte.

## Por que o problema voltava (a causa)
O teste-guarda de 07/12 (`app/e2e/sem-faixa-vazia.spec.ts`, medida `medirSobra`) só media **a distância do conteúdo às duas bordas** da área. Um botão do cabeçalho na borda direita já "ocupava" a largura, e passavam:
- coluna larga com o conteúdo estreito no meio (a prévia do editor de questionário: coluna de ~1250 px, conteúdo de 720);
- feed ou formulário com largura travada e o resto da tela vazio (Mural: 720 + 340 e ~2000 px vazios em 3440);
- cartão curto numa coluna, com o vazio do tamanho da tela embaixo dele (Vitrine);
- estado que só aparece depois de um clique e não tinha rota no teste (Ficha › "Editar dados").

Com a medida nova (abaixo), **38 das 113 rotas** reprovaram em 1920, 2560 ou 3440 (levantamento de 08/12, menu aberto).

## A medida nova (o que o teste passou a exigir)
`app/e2e/sem-faixa-vazia/faixas.ts` (`medirFaixasInternas`), chamada pelo mesmo spec em toda rota, nas 5 resoluções, com o menu aberto e recolhido:
- a área visível vira uma grade de células de 8 px; cada texto, campo, imagem e caixa com borda ou fundo marca as células que cobre;
- caixa **alta** (metade da altura visível ou mais) não marca nada: é superfície (coluna, cartão comprido, tabela) e o que conta é o que há dentro;
- **faixa** = retângulo sem nada com **96 px ou mais de largura** e **60% ou mais da altura visível**;
- vazio que pega 80% da largura da área é "a página acabou" (lista curta) e não reprova;
- rota com faixa que é decisão de produto declara `faixaAceita: '<motivo>'` na entrada dela (`app/e2e/sem-faixa-vazia/rotas-*.ts`); sem isso, reprova.

Limite conhecido: o teste abre cada tela no estado inicial. Estado que só aparece depois de um clique precisa de **entrada própria** (ex.: `Ficha · Dados (editando)`, `?aba=ficha&editar=1`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | O guarda ganha a segunda medida (faixa interna de 96 px × 60% da altura visível) e ela vale para toda rota do painel | pedido de 08/12 ("corrigir permanentemente") | Gustavo (pedido) / Claude (medida) |
| D2 | Referência de organização: a Central (conteúdo fluido na largura toda, cartões em grade com colunas por faixa de largura, cartões da mesma linha com a mesma altura, teto só em texto e campo isolado) | "na central está tudo bem organizado" | Gustavo |
| D3 | Prévia do editor de questionário para em 720 px (a largura do conteúdo dela); o que passa vai para o formulário, que põe as perguntas da seção em 2 ou 3 colunas (mínimo de 560 cada) | sessão | Claude |
| D4 | Ficha › Editar dados com a aba em três colunas (2560 e 3440): os cinco cartões em linhas da mesma altura (3 + 2, ou os 5 numa linha a partir de 2496 px de aba); em 1280 e 1920 nada muda | print do Gustavo de 08/12 | Claude |
| D5 | Início: NÃO esticar os cartões para as colunas terminarem juntas (testado e desfeito: quebrava "Aniversários sem caixa vazia embaixo" e mudava os monitores comuns) | sessão | Claude |
| D7 | Início em tela alta e larga (3440×1440): os blocos passam a mostrar listas com nomes quando sobra altura (quem está para revisar, sem registro, a renovar, quem deve). Muda a regra "blocos só mostram contagens"; a implementar | "aceito a sua recomendação", 08/12 | Gustavo |
| D6 | Não mexer em 1280, 1366 e celular além do necessário: a maioria dos usuários está neles e "até ficam bons" | mensagem de 08/12 | Gustavo |

## Passos
- [x] 1. Segunda medida no guarda (`faixas.ts`, `faixaAceita`, capturas com `SEM_FAIXA_FOTOS`, tabela) — commit: afefcb4
- [x] 2. Editor de questionário (Atualização, Anamnese, Inscrição): prévia em até 720 e perguntas em colunas — commit: ver `git log`
- [x] 3. Ficha › Editar dados em linhas de cartões na tela larga; entrada `Ficha · Dados (editando)` no guarda — commit: ver `git log`
- [x] 4. Planejamento › Inscrição: campos fixos em colunas (`dominio/grade.colunasDe`) — commit: ver `git log`
- [ ] 5. Demais telas reprovadas (lista em "Telas e situação") — parte entregue, ver a tabela
- [ ] 6. Início em 3440×1440: listas dentro dos blocos quando sobra altura (D7, decidido em 08/12) — a implementar
- [ ] 7. Guarda completo verde nas 5 resoluções × 2 menus (ou `faixaAceita` com motivo) e AGENTS.md / `docs/design-e-front.md` 4.19 com a regra da faixa interna

## Como continuar (roteiro para outra sessão)
Tudo roda em `app/`. Node 24, `npm ci` feito. **Nunca** `playwright install`; use `PW_CHROMIUM=/opt/pw-browsers/chromium` na nuvem.

```bash
cd app
# 1) exportar a web (2 a 6 min) e servir; reexporte depois de cada rodada de edições (o servidor lê do disco)
npx expo export --platform web --output-dir dist-e2e-8100 > /dev/null 2>&1
node e2e/servidor.mjs dist-e2e-8100 8100 &
# 2) guarda só das rotas em que está mexendo, com captura das reprovadas (SEM_FAIXA_FOTOS_TODAS=1 captura todas)
E2E_PORTA=8100 PW_CHROMIUM=/opt/pw-browsers/chromium SEM_FAIXA_SAIDA=/tmp/g.jsonl SEM_FAIXA_FOTOS=/tmp/fotos \
  npx playwright test e2e/sem-faixa-vazia.spec.ts -g "(Vitrine|Contratos)" --workers=2
# 3) tabela das sobras e a lista das faixas internas
node e2e/sem-faixa-vazia/tabela.mjs /tmp/g.jsonl
```
A falha diz onde está a faixa: `faixa vazia de 448 × 1128 px a 0 px da esquerda da área`. Abra a captura (PNG) e confira com os olhos antes e depois: a medida passar não basta, a tela tem de ficar organizada.

Para cada tela, na ordem de preferência (o que funcionou nesta frente):
1. **Lista ou grade de itens parecidos ganha colunas** pela largura medida: `ui/Grade` (com `colunas={colunasDe(minimo, vao, maximo)}` de `dominio/grade.ts`), `ui/Alvenaria`, `treinador/ListaEmColunas`. Linha "nome à esquerda, controle longe à direita" vira item compacto em colunas.
2. **O que está em abas ou uma coisa embaixo da outra passa a ficar lado a lado** quando cabe (duas listas, lista + detalhe, formulário + prévia).
3. **Coluna nunca mais larga que o conteúdo dela consegue ocupar**: se o conteúdo tem largura natural máxima (prévia de celular 720, texto de leitura 760), a coluna para nela e o resto vai para a vizinha (`dominio/colunasDoQuestionario.ts` é o exemplo).
4. **Cartão curto ao lado de conteúdo alto**: vira faixa no topo ou entra na grade, em vez de deixar o vazio embaixo.
5. **Formulário em cartão largo**: cartões lado a lado com a mesma altura por linha e campos ocupando o cartão (`treinador/FormAluno.tsx`, prop `arranjo`, é o exemplo; a árvore é a mesma em todo arranjo, só o estilo muda, para não remontar campo com foco).

Proibido: `maxWidth` que deixe sobra, bloco centralizado com faixa dos lados, esticar caixa vazia só para a medida passar, mudar regra, API, texto ou permissão. Regra que decide colunas mora em `app/src/dominio/` com teste jest. Medir pela área (`ui/useFaixaDeLargura`, `useFaixaDaTela()`), nunca pela janela.

Antes de entregar cada tela: guarda da rota nas 5 resoluções, `npm run typecheck`, `npm run lint`, `npx jest <arquivos tocados>` e as specs e2e antigas da tela (`grep -l` em `app/e2e/` pelo nome da tela). Spec antiga que mede o desenho velho é atualizada junto.

Cuidados aprendidos nesta frente:
- A máquina da sessão tem 4 núcleos: com vários agentes exportando e testando ao mesmo tempo a carga passou de 40 e tudo ficou lento e com falha falsa de tempo. No máximo 2 frentes pesadas juntas.
- `ui/Grade` usa a chave do filho na célula (08/12): item que muda de lugar não remonta.
- No Início, bloco que troca de coluna é remontado; mexer em como a altura é medida faz os blocos embaralharem por segundos. Não mexer sem necessidade.

## Telas e situação (fim da sessão de 08/12)
**Prontas e conferidas (commit nesta branch; guarda da rota verde nas 5 resoluções, menu aberto e recolhido, e captura vista):**
| Tela | O que mudou | Arquivos |
| --- | --- | --- |
| Editor de questionário (Atualização, Anamnese, Inscrição) | prévia de 420 a 720 px; o resto vai para o formulário; perguntas da seção em 1, 2 ou 3 colunas | `dominio/colunasDoQuestionario.ts`, `treinador/questionarios/SecoesDoQuestionario.tsx`, `ui/Grade.tsx` |
| Ficha › Editar dados | com a aba em três colunas, os cinco cartões em linhas da mesma altura (3 + 2 em 2560; 5 numa linha em 3440); as colunas de baixo sem teto durante a edição | `dominio/colunasDaFicha.ts` (`arranjoDoFormulario`), `treinador/FormAluno.tsx`, `DadosDoAluno.tsx`, `BlocosDaFicha.tsx` |

**Feita, só com tipos, lint e jest (falta exportar, rodar o guarda e olhar a captura):**
- Planejamento › Inscrição: os interruptores dos campos fixos em colunas (`treinador/questionarios/CamposFixosDaInscricao.tsx`, `dominio/grade.colunasDe`). Reprovava em 1280 e 1366.

**Specs antigas que precisam de atualização (medem o desenho velho):**
- `app/e2e/tela-larga-ficha.spec.ts:283` ("... e a edição no teto", 2560 e 3440): hoje falha; trocar a parte da edição pela regra nova (linhas de cartões que ocupam a aba).
- `app/e2e/inicio-notas-no-treino.spec.ts:108` e `inicio-satisfacao.spec.ts:50` falharam nesta máquina sobrecarregada; conferir se passam com a máquina livre (o código do Início ficou igual ao da `main`).

**Em andamento, NÃO conferidas (trabalho parcial de agentes, interrompido a pedido; nada disto está aplicado no código):**
Cada grupo virou um patch em [`sem-faixa-vazia-por-dentro-08-12/`](sem-faixa-vazia-por-dentro-08-12/), gerado sobre o commit `afefcb4`. Aplicar com `git apply --3way docs/planos/sem-faixa-vazia-por-dentro-08-12/<arquivo>.patch`, um por vez, e conferir tudo (guarda, capturas, typecheck, lint, jest, specs da tela) antes de commitar. Podem estar pela metade.
| Patch | Telas | Faixas medidas antes (menu aberto) |
| --- | --- | --- |
| `grupo-a-mural-vitrine-agenda.patch` | Comunidade › Mural (avisos e alunos), Vitrine, Agenda (Dia, Semana, Mês, Ano) | Mural: 544 px em 1920, 1184 em 2560, 2040 em 3440; Vitrine: 416 a 448 px à esquerda em todas; Agenda Ano: 656 px em 2560 e 824 em 3440 |
| `grupo-b-tags-configuracoes.patch` | Tags dos alunos (rota e Configurações), Config · Marca, Contato, Aviso para quem sumiu, Padrões do acompanhamento, Regras de atenção; Marca e Regras (rota inteira) | Tags reprova em todas as resoluções; Aviso: 632 px em 1920 e 1328 em 3440; Regras: ~400 px à direita em todas |
| `grupo-c-financeiro-contratos-whatsapp.patch` | Financeiro › Recebimento (e os dois itens de Configurações), Financeiro › Visão geral (2560), Contratos (rota e Configurações), WhatsApp (rota e Configurações) | Recebimento: 720 px em 2560 e 1552 em 3440; Contratos: ~500 px à direita em todas; WhatsApp: 712 px à esquerda em 3440. O patch inclui um `app/e2e/zz-fotos-c.spec.ts` de rascunho: apagar |
| `grupo-d-documentos-importacao-auditoria.patch` | Documentos (galeria, Personalizar, Config), Importação (Assistida, Planilha completa), Auditoria (rota e Configurações), Modelo de Mobilidade (3440), Termos | Documentos: 288 px em 2560 e 1136 em 3440; Planilha completa: ~520 px em todas; Auditoria: painel de detalhe vazio em todas; Termos: faixa grande em 2560 e 3440 |

**Sem dono ainda:**
- Início em 3440×1440: opção A decidida (D7), sem implementação ainda.
- Financeiro › Lembretes em 1366 com o menu recolhido (faixa de 96 px, no limite da medida).

**Estado do guarda:** com a medida nova ele REPROVA nas rotas acima até elas serem corrigidas ou receberem `faixaAceita`. O guarda não roda na CI (e2e é local), então nada trava o deploy.

## Início em 3440×1440: decidido pelo Gustavo em 08/12 (opção A, a fazer)
O Início tem 11 blocos pequenos. Em 3440×1440 eles ocupam a largura toda (6 colunas) mas só a metade de cima da tela. Só layout não resolve. **O Gustavo aceitou a opção A em 08/12**; falta implementar (passo 6). As opções que foram postas:
- **A. Listas dentro dos blocos quando sobra altura** (ESCOLHIDA): "Para revisar" mostra os nomes, "Sem registro há 7 dias" e "A renovar" mostram os alunos, "Vencidas" mostra quem deve. Os dados de três desses já vêm no `GET /painel` e nos inadimplentes. É o que dá "mais facilidade no dia a dia", mas muda a regra atual do AGENTS.md ("os blocos mostram só contagens, sem nome de aluno; só as Folhas listam alunos").
- **B. Menos colunas, cartões mais largos** que enchem a altura (como a Central, que usa 2 colunas até em 3440): preenche a tela, mas só aumenta o que já existe.
- **C. Colunas terminando juntas** (cartões esticados): testado e desfeito nesta sessão; deixa caixa vazia dentro dos cartões.
- **D. Deixar como está** e aceitar a faixa (`faixaAceita` no guarda).

Como fazer a opção A (anotado para quem implementar):
- Só quando sobra altura na tela (ultrawide alto, 3440×1440); em 1280, 1366 e 1920 o Início fica como está (D6).
- Sem API nova onde der: `GET /painel` já traz `alunosSemRegistro` e `pastasParaRenovar` (até 20, com nome); `GET /financeiro/inadimplentes/por-aluno` traz quem deve; `GET /recordes/semana` e `GET /inscricoes` já são pedidos pelo Início. "Para revisar" precisa da lista de `GET /atualizacoes/pagina` (pedido novo do bloco).
- Cada lista respeita a permissão que a Folha do mesmo cartão já exige e o Todos/Meus do bloco; linha abre a ficha (ou a revisão); teto de linhas com "Ver todos (N)" que abre a Folha que já existe.
- Muda a regra do AGENTS.md ("os blocos mostram só contagens, sem nome de aluno; só as Folhas listam alunos", item "Início do treinador"): atualizar o AGENTS.md no mesmo commit da implementação.
- Não esticar cartão nem mexer em como a altura dos blocos é medida (ver "Cuidados aprendidos"); conferir com `e2e/sem-faixa-vazia-inicio.spec.ts`, `painel.spec.ts`, `aniversarios.spec.ts` e as `inicio-*.spec.ts`.

## Fora do escopo
- App do aluno e telas públicas sem menu.
- Vazios dentro de cartão pequeno (a medida trata cartão baixo como preenchido).

## O que ficou para trás
- Os quatro patches parciais acima (aplicar, conferir e commitar, ou refazer a tela).
- `tela-larga-ficha.spec.ts:283` desatualizada; Planejamento › Inscrição sem conferência na tela.
- AGENTS.md e `docs/design-e-front.md` 4.19 ainda não citam a segunda medida do guarda (passo 7).
- Ficha em duas colunas na faixa ultralarga (perfil sem o Plano contratado nem as lesões): continua com o teto de 1400 px e sobra à direita; não tem rota no guarda.
- O guarda completo (5 resoluções × 2 menus, ~590 casos) não foi rodado até o fim com a medida nova: a rodada de base parou no caso 352 quando o servidor de teste foi encerrado.
