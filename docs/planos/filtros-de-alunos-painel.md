# Painel "Filtros de alunos" redesenhado

Situação: Implementado, em verificação · Onde: branch `front/filtros-alunos` (base `origin/main` 07479250, sem commit) · Atualizado: 07/12/2026

## Objetivo
O painel de filtros da lista de alunos fica legível em três segundos: seções com título e contagem, o estado escolhido igual
em todo controle, os filtros marcados à vista no topo e rótulos que dizem o que a API calcula. Só visual e organização: a
regra de cada filtro, os parâmetros de `GET /alunos` e os filtros no endereço não mudaram.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Seções | Aluno (Situação, Responsável, Tags, Acesso ao app) · Acompanhamento (Atualização, Último registro) · Plano e pasta (Plano em uso, Pasta) · Financeiro (Cobrança). Seção sem filtro permitido some (`secoesVisiveis`). | pedido (sessão principal) |
| D2 | Recolher | `ui/SecaoRecolhivel` (ganhou `rotuloAcessivel` e `aoLadoDoTitulo`, opcionais). Ao abrir o painel: a primeira seção sempre aberta, as outras só com filtro ligado no rascunho (`secoesAbertasAoAbrir`); mexer num filtro não abre nem fecha. Aberto/fechado não vai ao endereço. Fechada, o conteúdo não é montado (o rascunho mora na barra). | executor-front |
| D3 | Contagem no título | Pílula neutra (a do botão "Filtros"), um por filtro como o número do botão; nome acessível "Aluno, 2 filtros ligados" (`nomeDaSecao`). | executor-front |
| D4 | Controle por tipo | Segmento (`treinador/filtrosDeAlunos/SegmentoDoFiltro`) para Situação, Plano em uso ("Todos · Com plano · Sem plano") e Cobrança ("Todas · Em atraso"); chips múltiplos para Acesso, Atualização (Estado e Prazo) e Pasta (um chip); lista com busca para Responsável e Tags; Último registro segue em chips de uma escolha (quatro rótulos longos). | pedido |
| D5 | Escolhido igual em tudo | O segmento escolhido usa o desenho do chip marcado (`visualDoChip`, agora exportado: `acaoSuave`, contorno 35%, `acao`, ✓ e semibold). Contraste `acao` sobre `acaoSuave` ≥ 4,5:1 já travado em `tema/tokens.test.ts` para todas as paletas. | pedido |
| D6 | "pode marcar vários" | Texto pequeno ao lado do rótulo em Acesso ao app e Atualização (`ChipsMultiplos rotuloVisivel={false}` e o rótulo desenhado pela tela). | pedido |
| D7 | Atualização em duas linhas | Estado (Para revisar, Atrasada, Liberada ao aluno, Revisada) e Prazo (Em 2 a 3 dias, Em mais de 3 dias, Sem prazo definido) = partição de `FASES` (`FASES_DE_ESTADO`, `FASES_DE_PRAZO`); as duas gravam no mesmo `atualizacao` na ordem de `FASES` (`juntarFases`). | pedido |
| D8 | Topo do painel | Chips do rascunho (`chipsDoRascunho`, um por valor, texto curto; só filtros à vista, nunca a ordem; Situação "Ativos" não é filtro) com ✕ "Tirar filtro: …" (`semOChipDoRascunho`) e "Limpar tudo". Desenho das etiquetas do "Filtrando:". Ficou dentro dos seletores (recebem o rascunho e o `aoMudar`), sem prop nova na barra. | executor-front |
| D9 | Rodapé | `painelLateral.rodape: 'limparEMostrar'` (opcional; só alunos): uma linha também no celular, "Limpar" (nome acessível "Limpar filtros") à esquerda e "Mostrar N alunos" largo; sem Cancelar (X, Esc, fundo e voltar descartam). Os outros painéis seguem com o rodapé de sempre. | pedido |
| D10 | Ordem | Saiu do painel para o "Ordenar por" (`Escolha`, Nome · Mais dias de atraso) na prop `depois` da barra, só com `visiveis.includes('ordem')`; aplica na hora pelo `aplicar` da tela. O chip "Ordem: …" do Filtrando e `semOFiltro('ordem')` não mudaram. "Limpar" e "Limpar tudo" do painel mantêm a ordem (`painelLateral.limpar` = `rascunhoLimpo`). O botão "Filtros, N ligados" continua contando a ordem (é o número de etiquetas do Filtrando). | pedido + advisor |
| D11 | Contagem por opção | Não: `GET /alunos` devolve só `{itens, total}`; nenhuma consulta nova. | pedido |

## Rótulos (conferidos na API)
| Onde | Antes | Depois | Por quê |
| --- | --- | --- | --- |
| Atualização `AVISO` | Em até 3 dias | Em 2 a 3 dias | `RegrasAtualizacao.calcular`: hoje e amanhã são `ABERTA` |
| Atualização `NENHUMA` | Daqui a mais de 3 dias | Em mais de 3 dias | encurtado; também cobre a linha sem data (raro) |
| Atualização `SEM_PASTA` | Sem pasta com período | Sem prazo definido | sem linha de atualização = sem pasta vigente com período |
| Chip do Filtrando com `SEM_PASTA` | Atualização: Sem pasta com período | Atualização: Sem prazo definido | sai de `FASES` |
| Pasta (chip do painel) | A renovar em 7 dias | Termina em até 7 dias ou já terminou | `PastaRepository.aRenovar`: fim ≤ hoje + 7, inclui a vencida |
| Plano em uso (segmento) | Com plano em uso / Sem plano em uso | Com plano / Sem plano | o chip do Filtrando segue "Plano: Com plano em uso" |
| Ordem | "Ordem" no painel | "Ordenar por" na lista | D10 |
| Rodapé | Limpar filtros · Cancelar · Mostrar N | Limpar · Mostrar N | D9 (nome acessível "Limpar filtros" mantido) |

## Passos
- [x] 1. Regras puras e jest (`dominio/filtrosDeAlunos.ts`) — sem commit; evidência: `filtrosDeAlunos.test.ts`.
- [x] 2. Peças novas (`treinador/filtrosDeAlunos/SegmentoDoFiltro`, `ChipsDoRascunho`) e seletores em seções — sem commit; evidência: `SeletoresDosFiltrosDeAlunos.test.tsx`.
- [x] 3. Props opcionais nas peças compartilhadas (`BarraDeFiltros.painelLateral.rodape/limpar`, `ChipsMultiplos.rotuloVisivel`, `SecaoRecolhivel.rotuloAcessivel/aoLadoDoTitulo`, `visualDoChip` exportado) — sem commit.
- [x] 4. Tela (`app/treinador/alunos/index.tsx`): "Ordenar por", rodapé e limpar — sem commit.
- [x] 5. e2e: `lista-alunos-painel.spec.ts` (novo) e ajustes em `lista-alunos-filtros` e `filtros-laterais-fase-b` — 07/12, porta 8340, build limpo (`CI=1`): `lista-alunos-painel` + `lista-alunos-filtros` 26 passaram; `filtros-do-endereco`, `filtros-laterais` (todas as variantes), `tags-de-aluno`, `convites-em-lote`, `montador`, `biblioteca-filtros-exercicios`, `filtros-nas-listas`, `financeiro-filtro-padrao` 200 passaram, 8 pulados, 0 falhas.
- [x] 6. Ajuda (`ajuda/conteudo.ts`, "Filtros da lista") e `AGENTS.md` — sem commit.

## Fora do escopo
- `docs/design-e-front.md` 4.6 (regra única dos painéis: grupo sem título, rodapé com Cancelar, segmento com seleção neutra): esta tela agora é exceção; a decisão de mudar a regra para todos os painéis fica com o Gustavo (Sugestões no relatório).
- Capturas de tela: dispensadas no pedido.

## O que ficou para trás
- Conferir no navegador real os três temas (claro, escuro, areia) e o leitor de tela (NVDA/VoiceOver) no painel novo.
- Glossário: o grupo da lista "Sem pasta com período" e o prazo "Sem prazo definido" do filtro dizem a mesma coisa com palavras diferentes.
