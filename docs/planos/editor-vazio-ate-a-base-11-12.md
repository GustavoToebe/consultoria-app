# Editor vazio até a base (mobilidade, treino e dieta; aluno e modelo)

Situação: Em andamento · Onde: branch `front/editor-vazio-ate-a-base` (sem commit) · Atualizado: 11/12/2026

## Objetivo
Com o plano novo ou com pouco conteúdo, o editor não corta a coluna da esquerda nem deixa metade da tela vazia: a área de
trabalho vai da linha "Seções" até a base da janela, o bloco "Adicionar próxima seção" cresce no vazio e as colunas laterais
(na altura do conteúdo) só rolam por dentro quando passam da janela, com a barra fina do app. Só visual: nenhuma regra,
validação ou dado muda. Pendente: as colunas laterais até a base (item 2 do pedido) conflitam com a decisão de 01/12.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | O que cortava | `SecoesDeMobilidade`: o `teto` das colunas que grudam era `min(janela, altura do editor)`; com o plano novo o editor tinha ~360 px e a coluna do índice + Resumo (e o Resumo da direita) cortava, com a barra nativa (`overflowY: auto` sem estilo) | diagnóstico (capturas antes, 3440 e 1920) |
| 2 | Colunas laterais | Na altura do conteúdo (decisão de 01/12, testada em `editor-mobilidade.spec.ts:779` e `mobilidade-largura-editor-01-12.spec.ts:114`: Resumo sem caixa vazia embaixo), grudadas abaixo da barra, com teto até a base da janela (`useTetoNaJanela`, o mesmo da Ajuda, exportado do `IndiceDeSecoes`), rolando por dentro só quando passam dela. O teto antigo era a altura do editor. **Conflito para o Gustavo**: o item 2 do pedido de 11/12 pede as três colunas até a base; esticar o Resumo e a prévia quebra as duas asserções de 01/12, que não foram mudadas | sessão (devolvido) |
| 2b | Índice sozinho (1280 a 1919) | Ele mesmo gruda (`IndiceDeSecoes fixo`), como antes (o `nav` grudado é asserção de `editor-mobilidade.spec.ts:1017`); a lista rola dentro do cartão com a barra fina pela prop nova opcional `rolagemFina` do `IndiceDeSecoes` (desligada nas outras telas) | sessão |
| 2c | Altura das colunas que grudam | A de sempre do `useFixoAbaixoDaBarra` (janela menos o topo): com a página no topo a coluna alta pode passar da base e encosta nela ao grudar, como o Resumo do treino e o total da dieta. O teto pela posição (`useTetoNaJanela`) ficava vencido quando a folha da pasta aparecia depois e encurtava a lista da dieta (quebrava `dieta-ajustes.spec.ts:427`) | sessão |
| 3 | Barra de rolagem | O trecho `[data-rolagem-fina]` do `global.css` copiado da frente da Ajuda, idêntico (mesmo lugar, mesmas linhas); `FixoAbaixoDaBarra rola` (coluna índice + Resumo da ultralarga, Resumo e prévia da direita) põe `data-rolagem-fina` = `clara` no escuro com "Barras de rolagem escuras" desligada, senão `tema` | pedido + reuso exigido |
| 4 | Área de trabalho até a base | Flex, sem medida: `conteudo` da `TelaDoEditor` com `flexGrow: 1`; quem deve ficar com a sobra também cresce (linha das colunas da mobilidade, bloco de adicionar, sessão vazia do treino, linha da dieta). Medir com `useTetoNaJanela` faria a altura mínima crescer ao rolar | sessão (advisor) |
| 5 | Bloco crescido | `BlocoAdicionar` ganha a variante opcional `crescer`; regra pura em `dominio/blocoQueCresce` (entra com 160 px de sobra, sai abaixo de 24). Crescido: tudo ao centro e os atalhos "Modelos" e "Colar mobilidade (Docs / PDF)" saem da linha "Seções" e vão para baixo do botão (nunca dois botões com o mesmo nome) | pedido |
| 6 | Treino sem sessões | O vazio "O plano ainda não tem sessões…" vira o mesmo bloco tracejado que cresce (mesmo texto, mesma ação "Modelos prontos"; a sessão se adiciona no "+ Sessão" acima) | pedido item 3 ("mesmo componente/estilo") |
| 7 | Guarda | Quarta medida opcional `ateABase` (`sem-faixa-vazia/base-da-janela.ts`) e oito cenários novos (`rotas-editores-vazios.ts`); nenhuma medida antiga mudou | pedido item 4 |
| 8 | Faixas decididas nos cenários novos | `faixaAceitaEm` com motivo só onde a segunda medida vê o próprio pedido: miolo do bloco crescido (3440) e, enquanto o item 2 espera decisão, índice e prévia com uma seção na altura do conteúdo. Sobra, colunas e base continuam valendo ali. **A confirmar com o Gustavo** | sessão |

## Passos
- [x] 1. Mobilidade (aluno e modelo): coluna da esquerda sem corte, área de trabalho até a base, barra do app, bloco que cresce — `SecoesDeMobilidade.tsx`
- [ ] 1b. Colunas laterais até a base (item 2) — espera decisão do Gustavo (conflito com 01/12)
- [x] 2. Peças: `TelaDoEditor` (`conteudo`, `FixoAbaixoDaBarra rola` com a barra fina), `BlocoAdicionar` (`crescer`), `IndiceDeSecoes` (`rolagemFina`), `dominio/blocoQueCresce` + teste
- [x] 3. Treino: sessão vazia e plano sem sessões até a base — `CartaoSessao`, `SessaoVazia`, `EditorDeTreino`
- [x] 4. Dieta: a linha lista | refeição | total até a base — `EditorDeDieta` (`estilos.colunas`)
- [x] 5. e2e `editor-vazio-ate-a-base.spec.ts` (13 testes) e 8 cenários novos do guarda (5 resoluções, 4ª medida `ateABase`) — verdes em 11/12 sobre a base 10cdf2b1 + mudanças locais sem commit
- [ ] 6. Commit por caminho, push e PR — quando o Gustavo mandar

## Fora do escopo
- Visualização da mobilidade (`SecoesEmLeitura`): continua com o teto antigo (não é editor; o pedido fala dos editores).
- A prévia "Como o aluno vê" ao vivo: a coluna vai até a base, mas os cartões dela têm a altura do conteúdo (não há
  cartão de fundo para esticar sem desenho novo).

## O que ficou para trás
- Item 2 (colunas laterais até a base): decisão do Gustavo entre esticar o Resumo e a prévia (muda as asserções de 01/12 em `editor-mobilidade.spec.ts:779` e `mobilidade-largura-editor-01-12.spec.ts:114-116`) ou manter a altura do conteúdo.
- Falhas que já estão na base (HEAD = origin/main + mobilidade-item-e-validacao), conferidas numa cópia compilada da base: `colar-dieta-de-texto.spec.ts:162` e `:168` ("Ver como o aluno vê" some sem permissão de alterar) e `tela-larga.spec.ts:532` em 3440 (formulário do item aberto passa de 760 px).
