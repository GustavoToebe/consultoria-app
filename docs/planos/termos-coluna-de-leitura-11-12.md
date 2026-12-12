# Termos e privacidade em coluna de leitura (pedido de 11/12)

Situação: Pronta para revisão · Onde: branch `front/termos-coluna-de-leitura` (PR #268) e, por cima, `front/termos-ajustes-finais` (ajustes finais de 11/12, sem commit) · Atualizado: 11/12/2026 (noite)

## Objetivo
Na tela larga o texto jurídico estava espalhado em até quatro colunas tipo jornal e ficava ilegível. A tela passa a ter um
documento por vez, numa coluna de leitura de até 720 px, com o índice ao lado e as notas do advogado (só da equipe) à
direita. **Nenhuma palavra, título, ordem, versão, data ou regra de aceite muda**: só a apresentação.

## Pedido (Gustavo, 11/12, fim da tarde; literal resumido item a item)
1. Cabeçalho sem grudar: título, "Versão de … · aceita por você em …", selo "Rascunho em revisão" quando houver e
   "Baixar PDF" à direita.
2. Abas "Termo de uso | Aviso de privacidade", um documento por vez; a aba fica no link e trocar de aba volta ao início.
3. Três áreas centralizadas, até ~1400 px: índice à esquerda (acompanha a rolagem na lateral, marca a seção visível,
   clicar rola; no estreito vira "Ir para seção" recolhível no topo) | texto em coluna de ~70 caracteres (680–720 px),
   corpo ~16 px, entrelinha ~1,6, títulos com respiro, nunca em várias colunas | notas do advogado só para a equipe e só
   quando existirem (sem notas, índice + texto centralizados).
4. Página pública e aceite do aluno, se usarem o mesmo componente, ganham a mesma coluna (sem notas).
5. Relatar, sem mudar: o "Contato para assuntos de privacidade:" vazio e outros campos dinâmicos vazios.
6. Claro, escuro e areia; continua exceção do "sem faixa vazia", mas centralizado e sem buracos em 1280, 1366, 1920,
   2560 e 3440.
Testes: abas e link; índice rolando e marcando; coluna ≤ ~720 em 2560 e 3440; notas só da equipe; "Baixar PDF" como
hoje; "Ir para seção" no estreito; texto renderizado igual antes e depois, palavra por palavra.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Texto antes e depois | Capturado da build da base (`c638f59e`) em `app/e2e/termos-texto-da-base.json` (equipe, releitura do aluno, aceite e páginas públicas); `e2e/termos-texto.spec.ts` compara palavra por palavra em todas as superfícies e larguras. O marcador "•" é desenho, não palavra. Regravar só quando o texto jurídico mudar de propósito, numa build sem mudança de tela pendente e com o mesmo ambiente dos outros e2e (build exportada e servida, `E2E_PORTA`, `PW_CHROMIUM`): `TERMOS_GRAVAR_BASE=1 npx playwright test e2e/termos-texto.spec.ts` em `app/` (casos em série; o `afterAll` confere que as superfícies logadas mostram o mesmo texto e grava o JSON) | Sessão |
| D2 | O contato de privacidade vazio | Não mexido (pedido). Origem em "Contato de privacidade vazio", abaixo | Gustavo (pedido) |
| D3 | Arranjos (`dominio/colunasDosTermos`, largura útil da `Tela`) | `notas`: índice 260 \| texto 680–720 \| notas 300–356, a partir de 1304, vão 32; `indice`: índice \| texto 640–720, a partir de 932, notas acima das abas; `texto`: até 720, "Ir para seção" no topo e notas acima das abas. Conjunto centralizado, no máximo 1400. Em Configurações: 1280 e 1366 `texto`, 1920 em diante `notas` | Sessão (números do pedido) |
| D4 | Releitura do aluno | O mesmo desenho da equipe, sem selo nem notas (a `Tela` deixou de travar em 720: no PC, índice + texto centralizados; no celular, "Ir para seção") | Sessão (é a mesma tela do pedido) |
| D5 | Página pública e aceite | Usam o mesmo `DocumentoDosTermos`: ganharam a coluna (720) e a tipografia. A `TelaPublica` ganhou `largura` opcional (padrão 440 de sempre; só `/privacidade` e `/termos-de-uso` passam 720). O aceite já tinha 720 | Sessão |
| D6 | Aba no link | `?aba=termo-de-uso` \| `?aba=aviso-de-privacidade` por `router.setParams` (como a Comunidade do aluno); valor desconhecido cai no termo; trocar rola ao topo da página | Sessão |
| D7 | Dentro de Configurações | **Trocada em 11/12 (ajustes finais):** o bloco encosta à esquerda, junto do menu, e a sobra fica só à direita (`TelaDosTermos embutida`, passado pelo `TelaDoItem`); texto ≤ 720 e teto de 1400 iguais. A rota inteira `/treinador/termos`, a releitura do aluno e as páginas públicas continuam centralizadas. Antes: centralizado também em Configurações, com ~740 px de vão de cada lado em 3440 | Gustavo (11/12) |
| D8 | Tipografia | Corpo 16/26 (1,6) em cada trecho, título do documento 22/28, título de seção 18/26 com 32 acima e 12 abaixo, marcador numa coluna de 20 (a linha que quebra alinha com o texto). Estilo local de `TextosDosTermos`, não da escala `tipografia.ts` | Sessão |
| D10 | Contato de privacidade ao lado do rótulo | No aviso §1 o marcador foi para a linha do rótulo (`- **Contato para assuntos de privacidade:** {{CONTATO_DA_CONSULTORIA}}`) e `Termos.comContato` (API) troca o marcador pelo contato numa linha só quando ele vem depois de um rótulo (`**Consultoria:** X **WhatsApp:** Y **E-mail:** Z`; só o nome: `**Consultoria:** X. Fale com o seu treinador pelo app.`; sem nada: a frase). Marcador sozinho na linha (termo §8, abaixo do título "Contato") continua em itens. Nenhuma palavra do texto jurídico muda (a base de `termos-texto.spec.ts`, que cobre o contato completo, não foi regravada); ressalva: no contato só com o nome, o nome ganha um ponto antes da frase (dado da consultoria, não texto jurídico; combinação fora da base); o fixture `e2e/termos-falsos.ts` repete a regra | Gustavo (pedido) · forma: sessão |
| D11 | `Termos.VERSAO` | **Não muda** com D10: é só formatação (mesmas palavras, mesma ordem), e mudar a versão pede novo aceite a todos os alunos | Gustavo (pedido) |
| D9 | Código que saiu | `LadoALado`, `IndicesDosTermos`, `LateralDosTermos` (cartão "Versão e aceite"), `partesDoDocumento` e o teste dele, props `blocos`/`continuacao` | Sessão |

## Contato de privacidade vazio (o que foi achado; corrigido em 11/12 pela D10, o que vem abaixo é o diagnóstico de antes)
- Texto: em `api/src/main/resources/termos/aviso-de-privacidade.md` a linha é o item `- **Contato para assuntos de privacidade:**`
  e o marcador `{{CONTATO_DA_CONSULTORIA}}` vem **na linha de baixo**, sem recuo.
- Dado: a API troca o marcador por `ContatoDosTermos.montar(nome, WhatsApp, "Responder para")` da consultoria da sessão
  (`TermosService.consultar`; Configurações › Contato). O resultado são linhas `- **Consultoria:** …`, `- **WhatsApp:** …`,
  `- **E-mail:** …`; sem WhatsApp nem e-mail, o nome e a frase "Fale com o seu treinador pelo app."; sem nada, só a frase.
- Por que aparece vazio: o app (`dominio/termos.blocosDoTexto`) fecha o item do rótulo na linha seguinte que começa com
  "- ", então o contato vira itens irmãos logo abaixo. **O vazio depois dos dois-pontos acontece sempre**, mesmo com o
  contato preenchido: é a estrutura do texto, não um campo vazio. Com a consultoria sem contato nenhum, abaixo do rótulo
  fica só o parágrafo "Fale com o seu treinador pelo app.".
- Página pública (`/privacidade`, `TermosPublicoController`): o contato é sempre `montar(null, null, null)`, ou seja, só
  a frase "Fale com o seu treinador pelo app." — o aviso público não tem contato de privacidade nenhum.
- Já registrado em `termos-e-privacidade.md` D2 (28/11): o contato de privacidade usa o contato da consultoria e
  **precisa da confirmação do advogado do cliente** (quem é o encarregado) antes de sair do rascunho.
- Outros campos dinâmicos: só esse marcador (aviso §1 e termo §8 "Contato") e, no cabeçalho, a versão e a data do aceite.

## Passos
- [x] 1. Base: texto renderizado capturado da build da base (`c638f59e`, `expo export --clear`, porta 8761) em 8 casos (equipe 390/1280, aluno 390/1280, aceite 390/1280, públicas 390/1280), todos iguais entre si: termo 298 palavras, aviso 516 — commit/run: — (sem commit)
- [x] 2. Tela: cabeçalho, abas no link, índice lateral/"Ir para seção", coluna de leitura, notas à direita — commit/run: —
- [x] 3. Pública e aceite na mesma coluna — commit/run: —
- [x] 4. E2e novos e reescrita de `termos.spec.ts`; jest de `colunasDosTermos` — commit/run: —

## Evidência (11/12, sem commit, build local na porta 8761, workers=2)
- `tsc --noEmit` sem erro; `eslint` dos 13 arquivos tocados sem erro nem aviso.
- Jest: `dominio/colunasDosTermos.test.ts`, `dominio/termos.test.ts`, `pdf/injecao.test.ts` (inclui o PDF dos termos): 3 suítes, 1.829 testes, 0 falhas.
- A releitura do aluno é testada recebendo as notas e o rascunho da equipe (a API nunca manda): nada aparece — guarda do cliente além da do servidor.
- E2e: `termos.spec.ts` + `termos-texto.spec.ts` + `paginas-publicas.spec.ts` + `conta-do-aluno.spec.ts` + `configuracoes.spec.ts` + `ajuda-do-cabecalho.spec.ts`: 261 passaram (com as capturas). `sem-faixa-vazia.spec.ts -g Termos` (rota inteira e Configurações, 1280×720, 1366×768, 1920×1080, 2560×1080, 3440×1440): 10 passaram.
- Texto antes/depois: igual palavra por palavra em equipe 390, 1280, 2560 e 3440, aluno 390 e 1280, aceite 390 e 1280 e páginas públicas 390 e 1280 (`termos-texto.spec.ts`).
- Notas: só a equipe (lateral em 1920+, topo no estreito); ausentes na releitura do aluno (390, 1920, 3440), no aceite (390, 1280), na página pública e no PDF (o "Baixar PDF" chama a impressão uma vez e o bloco impresso tem os dois documentos e o contato, sem "base legal", sem "Notas…" e sem "Rascunho em revisão").
- Rodada 3 (mesma build): `termos` + `termos-texto` + `agenda-calendario`, `convidar-amigo`, `editar-perfil-pagina`, `ficha-folha-de-lesao`, `ficha-rapida-fase3`, `importacao-assistida-imagem`, `redes-sociais`, `tela-larga-configuracoes`, `telas-painel-link-inscricao-07-12` (o resto do grep "Termo de uso|Aviso de privacidade|privacidade"): 223 passaram, 6 falharam, todas em `redes-sociais` por tempo esgotado (60 s) em passos diferentes (Tab, captura, "Editar", popup), com a máquina dividida com outros e2e em paralelo; `redes-sociais` só entrou no grep pelo comentário "dica de privacidade" e a tela não usa nenhum arquivo tocado. Com `--timeout=180000` (nenhuma asserção mudou), `redes-sociais` sozinho: 26 passaram.
- Rodada 4 (build nova, depois de as notas no topo passarem a ocupar a largura do bloco): `termos.spec.ts` 58 passaram. Caminho de regravar a base (`TERMOS_GRAVAR_BASE=1`, casos em série + `afterAll`): 8 passaram e o JSON regravado é igual ao versionado (comparação profunda); o arquivo original foi restaurado.
- Capturas conferidas (fora do git, scratchpad da sessão): equipe 390/1280/1366/1920/2560/3440 em claro, escuro e areia; "Ir para seção" aberto em 390/1280/1366; aceite 390; `/privacidade` 1280; rota inteira `/treinador/termos` 1280 claro e escuro (índice ao lado, notas no topo); releitura do aluno 1920 claro e escuro; erro da API 1920 escuro. Contraste alto não conferido.
- Composição: P5 (aviso/notas com `Alerta`) e a peça `IndiceDeSecoes` de sempre; nenhuma peça nova de `ui/` (o `IrParaSecao` junta `SecaoRecolhivel` + `IndiceDeSecoes`).

## Ajustes finais (11/12, noite; branch `front/termos-ajustes-finais`, sem commit, build local na porta 8851, workers=2)
- D7 trocada (bloco encostado no menu em Configurações) e D10/D11 (contato ao lado do rótulo, sem mudar `Termos.VERSAO`).
- Asserção trocada em `termos.spec.ts` (por pedido, não para passar): no item de Configurações (≥ 1024) "margens iguais (≤ 2 px)" virou "margem esquerda ≤ 2 px" e, em 2560/3440, "bloco de 1400 e sobra à direita > 400"; em 390 (vai para a rota inteira) continua "margens iguais". A rota inteira em 1280 e a releitura do aluno continuam com margens iguais. `tela-larga-configuracoes.spec.ts`: Termos saiu do `FORA` e passou a ser medido "colado à lista" como os outros itens.
- API: `mvn -o test -Dtest='br.com.treinos.api.termos.**'`: `ContatoDosTermosTest` 9, `TermosIntegrationTest` 8, `AvisoDePrivacidadeDaIaTest` 3, 0 falhas.
- App: `tsc --noEmit` e `eslint` dos arquivos tocados sem erro; jest `colunasDosTermos`, `termos`, `pdf/injecao`: 1.829 passaram.
- E2e (`expo export --clear`): `termos` + `termos-texto` + `tela-larga-configuracoes`: 46 passaram, 24 pulados (capturas, sem `E2E_CAPTURAS`); a base `termos-texto-da-base.json` não foi regravada e o texto bate palavra por palavra. `sem-faixa-vazia -g Termos` (rota inteira e Configurações, nas 5 resoluções) + `paginas-publicas` + `tela-larga-configuracoes`: 22 passaram.
- Não conferido: capturas (dispensadas), aparelho nativo, contraste alto.

## Asserções do `termos.spec.ts` antigo que saíram (o desenho mudou por pedido) e o que entrou no lugar
- Cartão "Versão e aceite" na coluna à direita (1920) → versão no cabeçalho em toda largura.
- Os dois documentos lado a lado sem abas (2560/3440), índices por documento, colunas de 540–760 de borda a borda → abas em toda largura, uma coluna ≤ 720 (= 720 em 2560/3440), conjunto de 1400 centralizado.
- Bloco colado à esquerda, sobra à direita → margens iguais dos dois lados (≤ 2 px) em toda largura.
- "Sem índice" em 390 e 1280 → "Ir para seção" recolhível, testado abrindo, escolhendo e rolando.
- Aluno "só o texto, ≤ 720 de bloco" → mesmo desenho da equipe sem notas nem selo; coluna ≤ 720.
- Mantidas: h1, versão com o aceite, um "Baixar PDF", selo e notas só da equipe, contato montado e nenhum colchete, erro com "Tentar de novo", sem índice vazio, aceite com o POST da versão lida, sem rolagem horizontal, índice cabendo na janela (também na janela baixa de 600).

## Fora do escopo
- Texto dos documentos, API, versões, regra de aceite, PDF (só conferido).
- Guarda do "sem faixa vazia" (`e2e/sem-faixa-vazia/rotas-a.ts` e `rotas-c.ts`) e `docs/design-e-front.md`: não editados (outras frentes); o texto deles ficou desatualizado (ver abaixo).

## O que ficou para trás
- (Resolvido no commit de docs e nos ajustes finais de 11/12) `docs/design-e-front.md` 4.10 e 4.19 item 4, o motivo da exceção do guarda (`rotas-a.ts` rota inteira: centralizado; `rotas-c.ts` Configurações: encostado no menu, sobra à direita) e o comentário de `e2e/tela-larga-configuracoes.spec.ts` (Termos saiu do `FORA` e passa a ser medido como os outros itens).
- Contato de privacidade e base legal: dependem do advogado do cliente (`termos-e-privacidade.md` D2/D4).
- Não conferido no aparelho nativo nem em contraste alto.
