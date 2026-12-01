# Telas do aluno (acréscimo ao lote-01-12)

Situação: Em andamento · Onde: branch aluno-telas-01-12 (saída de be46ab01) · Atualizado: 01/12/2026

## Objetivo
Pedidos do Gustavo de 01/12 (prints do celular) nas telas do aluno. Cada frente tem a sua seção abaixo; quem acrescenta
uma seção não reescreve as dos outros.

## Itens 8, 9 (app) e 10: foto que abre, redes no perfil da Comunidade e Meus dados com o teclado

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 8.1 | Foto do post | Grade 4:5 (1 foto na largura do cartão; 2 e 3 numa linha; 4 em 2×2), recorte `cover`, teto de 70% da altura da janela, regra em `dominio/formatoDaFotoDoFeed` (o `fotosDaPublicacao` é do item 7); o app não tem carrossel em lugar nenhum, então segue o padrão de grade das galerias (`MidiasDoTreino`, `CartaoFotos`) | executor-front (pedido deixou escolher) |
| 8.2 | Visualizador | `fotos/VisualizadorDeImagens`: o palco do `VisualizadorDeFotos` (foto inteira, setas, deslize, ← →, Esc), sem Comparar nem "Dados da foto" (seriam falsos aqui) | executor-front |
| 8.3 | Foto do perfil do colega | Vira botão só depois de a foto carregar (`aoSaber`); o visualizador reaproveita a foto em memória de 1 min (não gasta o limite da Comunidade) | executor-front |
| 9.1 | Interruptor | Em Meus dados › Editar, seção Redes sociais, "Mostrar minhas redes no meu perfil na Comunidade", desligado por padrão; vai no mesmo Salvar e só no corpo quando muda (o `PUT` mantém o ausente) | pedido + executor-front |
| 9.2 | Subtítulo | Desligado "Só a sua consultoria vê."; ligado "A sua consultoria e os colegas da Comunidade veem." (segue o formulário na edição e o gravado na leitura) | executor-front |
| 9.3 | Perfil do colega | Fileira de redes (`ui/RedesSociais` leitura, `abrirLinkExterno`, sem token) só quando a API manda `redes` e o perfil não é reservado; no próprio perfil não aparece (a API sempre manda as do dono e a fileira diria que os colegas veem) | executor-front |
| 10.1 | Causa no nativo | `RolagemComTopo` media o campo com `getInnerViewNode()` (número); no Fabric o `measureLayout` exige o elemento e saía calado, então o "rolar até o campo" nunca rodou. Troca por `getInnerViewRef()` (existe no RN 0.86, fora dos tipos: checado em tempo de execução) e descarta medida fora do conteúdo | executor-front |
| 10.2 | Web | `RolagemComTopo` rola o campo focado ao mudar de altura (web); a `Folha` encolhe pela `visualViewport` quando há campo focado e sem zoom | executor-front |

### Passos
- [x] 1. Capturas ANTES (360 e 390, claro e escuro) — run: local 01/12, 4/4 ok, `Documents\capturas\aluno-telas-01-12\antes\` (o teclado de antes mostra o Instagram atrás do rodapé)
- [x] 2. Itens 8, 9 e 10 no app + jest/tsc/lint dos arquivos tocados — commit: — (sem commit; tsc do projeto limpo, eslint dos 20 arquivos limpo, jest 101/101 em 12 suítes)
- [x] 3. e2e `meus-dados-teclado-01-12`, `comunidade-fotos-e-redes-01-12` e capturas DEPOIS — run: local 01/12, 1ª rodada 8/10 (`meus-dados-teclado` 0/2: a rolagem da web chamava o `scrollTo` do nó, que o react-native-web troca pelo dele, e ia ao topo; corrigido para `rolagem.current.scrollTo({ y })`); rodada extra autorizada pelo coordenador (porta 8326, build limpo): `meus-dados-teclado` 2/2 e capturas 4/4, jest de `Folha`/`TecladoRolagem` 21/21

### Fora do escopo
- Zoom com pinça no visualizador (nem o de evolução tem; na web vale o zoom do navegador).
- O lado do treinador das redes (não muda).

### O que ficou para trás
- Integração (coordenador): `mostrarRedesNaComunidade?: boolean` em `MeusDadosResponse` e `MeusDadosRequest` de `app/src/api/tipos.ts`; depois, `app/src/api/redesNaComunidade.ts` pode virar só o `RedesDoColega`.
- Conferir no APK (nativo, teclado de verdade) que o campo sobe acima do rodapé: o e2e só emula a web com a janela menor e não passa pela `visualViewport` real.
- `ui/Folha` e `ui/RolagemComTopo` são peças compartilhadas: a regra do e2e pede a bateria completa antes do push.
- Em `depois\meus-dados-interruptor-*` o interruptor fica abaixo da dobra (a prova dele é o e2e funcional).
- `Folha.foco.test.tsx` falhou uma vez rodando em paralelo com a máquina carregada e passou em série: intermitência, não regressão.

## Item 9 (API): redes do aluno no perfil da Comunidade, por escolha dele

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 9A.1 | Coluna | V129 `aluno.redes_na_comunidade boolean NOT NULL DEFAULT false`, sem backfill; na entidade fica fora do lock otimista (preferência, como `perfil_reservado` e `exibicao_do_nome`): ligar ou desligar não sobe a `versao` do cadastro | pedido + executor |
| 9A.2 | Meus dados | `GET /aluno/meus-dados` traz `mostrarRedesNaComunidade`; no `PUT` o campo é `JsonNode`: ausente mantém, `null` explícito = `false`, só booleano vale (texto ou número = 422 `ALUNO_INVALIDO` no campo, mensagem fixa). Mesma auditoria de Meus dados (`ALUNO_DADOS_ALTERADOS_PELO_ALUNO`, resumo fixo), sem ação nova | pedido + executor |
| 9A.3 | Perfil do colega | `GET /aluno/comunidade/perfis/{autorId}` traz `redes {instagram, tiktok, youtube, facebook, linkedin, telegram}` (formato de Meus dados, só as preenchidas) quando o dono ligou a opção E o perfil não está reservado; o próprio aluno sempre as recebe; sem rede preenchida o campo fica ausente (nunca `{}`). Inativo, anonimizado e outra consultoria já são o 404 igual de `exigirColega` (`@TenantId`, sem SQL nativo) | pedido + executor (reservado = sem redes: decisão a confirmar com o coordenador) |
| 9A.4 | LGPD | Exportação: `comunidade.perfil.mostrarRedesNaComunidade` (as redes seguem no `cadastro`); anonimizar e "Excluir minha conta" voltam a opção a `false`; `RedesDoColega.toString` não mostra nada | executor |
| 9A.5 | Ficha do treinador | Não muda (nem ganha a opção) | pedido |
| 9A.6 | Idade | O colega só recebe `redes` se o dono é maior de idade (`RegrasDoPerfil.maiorDeIdade`): menor ou sem data de nascimento que marcou "perfil visível" e ligou a opção não expõe Instagram/Telegram (LGPD); o próprio aluno continua vendo as dele. Conservadora, achada na revisão independente de 01/12 | revisão + coordenador; decidir com o Gustavo |

### Passos
- [x] 1. V129, entidade, Meus dados, perfil do colega, exportação e anonimização + `RedesNaComunidadeIntegrationTest` e `RedesNaComunidadeMigrationTest`; totais de migration 124 nesta árvore — commit: —
- [ ] 2. Revisão independente (dado pessoal entre alunos) — commit: —

### Fora do escopo
- Espelho em `acoesAuditoria.ts`: não há ação nova.

### O que ficou para trás
- Na integração, os totais de `FlywayMigrationIntegrationTest`/`PapeisBancoIntegrationTest` somam a V129 (as V125 a V128 dependem das outras frentes do lote; na integração a ordem é V125, V129, V130), e a lista `containsExactly` das descrições do `FlywayMigrationIntegrationTest` precisa de "redes na comunidade" na posição da V129 nessa ordem. O `RedesNaComunidadeMigrationTest` acha sozinho a versão anterior à V129.

## Item 12: Ficha do aluno (treinador) › "Redes sociais" com o identificador visível

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 12.1 | Desenho | O cartão vira uma `ListaDeDados` como o "Contato e endereço": uma `LinhaDeDado` por rede, rótulo = a rede, valor = glifo monocromático (`cores.texto`, 16 px) + identificador sublinhado (o desenho do `LinkTexto`), à direita o "Copiar" (`IconeBotao` moldura compacto, o mesmo do Telefone). Sem a fileira de círculos, sem cor de marca nem brilho na ficha; nenhum token novo | pedido + executor-front |
| 12.2 | Tocar | A linha tocável é o glifo + identificador (alvo de 44 de altura, entra 6 px no respiro, a linha fica nos 48): abre o perfil pelo `abrirLinkExterno` (https, sem token) ou o `wa.me` da linha Telefone. Papel de botão (no react-native-web um link sem `href` não responde ao Enter, a mesma razão da fileira antiga); nome "Instagram, @usuario, abre em nova aba" (no celular "abre o aplicativo ou o navegador") | pedido + executor-front |
| 12.3 | Identificador | `@usuario` tirado do link (`rotuloCurto`); sem usuário, host e caminho; WhatsApp = o telefone como a ficha o mostra. Uma linha com reticências e o texto inteiro no nome acessível e no `title` da web | pedido + executor-front |
| 12.4 | Copiar | "Copiar Instagram" copia o `@usuario`; sem `@`, o link inteiro (o identificador corta a busca, ex. `profile.php?id=`); WhatsApp copia o telefone. Aviso "Instagram copiado." (o padrão de "Telefone copiado.") | executor-front |
| 12.5 | WhatsApp | Regra de 26/11 mantida: com alguma rede ele é a primeira linha do cartão e sai da linha do Telefone; sem rede fica no Telefone (evita dois botões de WhatsApp e não mexe na `ficha-cabecalho`) | executor-front |
| 12.6 | Vazio | O cartão aparece sempre; sem rede, "Nenhuma rede informada" no tom do "Não informado" (`Texto variante="suave"`) | pedido |
| 12.7 | Peças | Regra pura nova `dominio/redesNaFicha.ts` sobre `redesDoAluno`/`rotuloCurto`/`linkParaFalarComOTreinador` (sem tocar `dominio/redesSociais.ts`, de outras frentes); peça `treinador/RedesDaFicha.tsx` porque a `LinhaDeDado` não tem valor tocável; `ui/RedesSociais` (Conta e Meus dados do aluno) não muda | executor-front |

### Passos
- [x] 1. Capturas ANTES (1366 e 390, claro e escuro; 3 redes, 1, nenhuma) — `C:\Users\gusta\Documents\capturas\aluno-telas-01-12\antes\redes-*.png`, 12 passaram
- [x] 2. `redesNaFicha` + teste, `RedesDaFicha`, `DadosDoAluno`; tsc e lint dos arquivos tocados limpos — commit: —
- [x] 3. e2e `redes-sociais`, `ficha-cabecalho` e capturas DEPOIS (uma rodada, porta 8328, 01/12) — 57 passaram; capturas em `C:\Users\gusta\Documents\capturas\aluno-telas-01-12\depois\redes-*.png` (1366 e 390, claro e escuro, 3 redes, 1 e nenhuma)

### Fora do escopo
- Fileira de botões redondos da Conta e de Meus dados do aluno (`ui/RedesSociais`): não muda.

### O que ficou para trás
- `ficha-dados.spec.ts` e `tela-larga-ficha.spec.ts` contam o vão de 24 px entre cartões da coluna da esquerda: ganharam o "Redes sociais" na lista (o cartão agora existe sem rede). Ajuste estático, não rodado nesta frente: entram na e2e da integração.
- Na tela larga o rótulo da linha fica ~3 px abaixo da base do identificador (o glifo SVG, primeiro filho, dá a base da linha). Correção provável: `alignItems: 'baseline'` no tocável com o glifo num `View alignSelf: 'center'`; não aplicada por falta de rodada de captura.
- O telefone da linha WhatsApp sai na fonte do link (semi), não na mono da linha Telefone (o `fontFamily` do estilo vence o `numerico`); o texto é o mesmo.
- Leitor de tela no celular (TalkBack/VoiceOver) não conferido: o tocável fica dentro do par com nome da `LinhaDeDado` (como o "Tentar de novo" do responsável); temas Areia e contraste alto não capturados.

## Item 11: cartão "Progresso por exercício" (Histórico do aluno e ficha do treinador)

### Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 11.1 | Estrutura | Faixa própria do cartão (`CabecalhoDoProgresso`, local em `treinador/CartaoProgresso.tsx`, no `cabecalho` do `Cartao`, com o mesmo desenho da faixa do `Cartao`): título numa linha; abaixo, os filtros; a descrição só com o cartão aberto | pedido + executor-front |
| 11.2 | Abrir e recolher | O título é um botão da largura toda da faixa (44 px), chevron no fim da linha, `aria-expanded`, nome "Progresso por exercício, recolhido/expandido" (o mesmo de antes, os e2e não mudam); nasce fechado | pedido + executor-front |
| 11.3 | Filtros | "Período: 12 meses" (pílula de período, só leitura, `flexShrink: 0`, uma linha) e "Exercícios: 1 escolhido / N escolhidos / nenhum" (`Botao` secundário pequeno com `ListChecks`, abre a folha "Escolher exercícios" de sempre); lado a lado quando cabem, um embaixo do outro quando não; à vista também com o cartão fechado | pedido + executor-front |
| 11.4 | Textos | `PERIODO_DO_PROGRESSO` vira "12 meses" ("todas as pastas" fica na descrição); `rotuloDosExerciciosDoProgresso` em `dominio/historicoDoAluno.ts` com teste | executor-front |
| 11.5 | Alcance | O cartão é o mesmo na ficha do treinador (aba Evolução): muda lá também. Comportamento, dados e folhas não mudam | pedido |

### Passos
- [x] 1. Capturas ANTES (360 e 390, claro e escuro; fechado, aberto com um, com vários e com nenhum) — `C:\Users\gusta\Documents\capturas\aluno-telas-01-12\antes\progresso-*.png`
- [x] 2. Cartão, regra pura e teste; tsc, lint e jest dos arquivos tocados — commit: —
- [x] 3. e2e das specs que citam o cartão + capturas DEPOIS (um build, porta 8326, 01/12): 96 passaram, 1 falhou e 2 pularam. A falha é `aluno-layout-historico` 1536, aba Corpo (alturas Peso | Fotos: "fim: peso 459, fotos 922"). O Progresso não aparece nessa aba, e a captura da falha mostra as duas alturas iguais: é medida feita antes de o layout assentar, sem ligação com este cartão. Não rodei de novo (regra de um run). Capturas em `C:\Users\gusta\Documents\capturas\aluno-telas-01-12\depois\progresso-*.png`

### O que ficou para trás
- `src/ajuda/conteudo.ts:338` ainda diz 'Toque em "Escolher exercícios"'; trocar por 'Toque em "Exercícios", logo abaixo do título' (arquivo compartilhado, fora da lista desta frente).
- Sugestão para o design system: `Cartao` com uma linha de filtros abaixo do título (visível também recolhido) e o título recolhível na largura toda com o chevron no fim; aí `CabecalhoDoProgresso` volta a ser só props do `Cartao`.
