# Financeiro › Cobranças: modal da cobrança, barra de seleção e menu da linha (lote 1D, só app)

Situação: Em andamento · Onde: branch `lote/cobrancas` (worktree `wt-cobrancas`, base `2795c901`, sem commit) · Atualizado: 14/12/2026

## Objetivo
A cobrança abre num modal único, "Cobrança · <aluno>", em toda largura, com a linha do tempo e as ações agrupadas; a lista
ganha a barra de seleção com as ações à vista e o ⋯ por linha. Substitui a folha da cobrança e o painel fixo da ultralarga
(`folha-da-cobranca.md`, `financeiro-em-tela-larga.md`, que ficam como histórico).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D18 | Modal da cobrança (D18 das Cobranças; não confundir com o D18 da Kiwify em `financeiro-em-fases.md`) | `treinador/financeiro/ModalDaCobranca`: `Folha` de `LARGURA_DO_MODAL_DA_COBRANCA` (760 px) centralizada no PC **sempre** (não segue "Detalhes abrem"), `telaCheiaNoCelular`; `FolhaDaCobranca` e `PainelDaCobranca` apagados; ← → e os botões do topo pela lista à vista; link direto `?aba=cobrancas&cobranca=<id>` (fechar tira só o `cobranca`, os filtros ficam); a que não está na página carregada mostra "Cobrança não encontrada" (a API não lê uma cobrança pelo id) | Lote 1D (coordenador); a confirmar pelo Gustavo |
| D18.1 | Corpo | `DetalheDaCobranca`: barra "Registrar pagamento", **Cobrar** (Enviar pelo WhatsApp, Gerar link de pagamento, Copiar mensagem), "Mudar vencimento" e ⋯ "Mais ações" (desconto, Renegociar, pausar/reativar acesso, desfazer baixa, contestação, estorno, desfazer acordo, cancelar); `LinhaDoTempoDaCobranca` (emissão, vencimento, lembretes, pagamento; tom por `dominio/folhaDaCobranca.marcosDaCobranca`, nunca só a cor); blocos em duas colunas quando cabem | Lote 1D (coordenador); a confirmar pelo Gustavo; arranjo Claude |
| D18.2 | Lista | `BarraDeSelecaoDeCobrancas` (contagem, soma, ações à vista, "Mais ações com as selecionadas"; regra pura `dominio/barraDeSelecaoDeCobrancas.ts`) e `MenuDaCobranca` (⋯ no fim da linha: Registrar pagamento, Enviar pelo WhatsApp, Gerar link, Mudar vencimento, Renegociar, Cancelar) | Lote 1D (coordenador); a confirmar pelo Gustavo |
| D18.3 | Seleção neutra | A linha marcada para o lote volta à seleção neutra do app, a mesma da lista de alunos (fundo `sobre`, sem borda nem cor de ação; `ui/Tabela`, prop `selecionada` ficou neutra) | **Decidido pelo Gustavo (14/12)**: antes era borda de 3 px `cores.acao` + `acaoSuave` |
| D18.4 | Bug do aviso do acordo | `dominio/folhaDaCobranca.mostraAvisoDoAcordo`: `RENEGOCIADA` ou `RENEGOCIACAO` **e `!ehDoContratoFechado`**; a parcela do contrato fechado (também `RENEGOCIACAO`, com contratação) não mostra mais "Ver cobranças originais" | Claude (correção) |
| D18.5 | Pausar acesso | "Pausar acesso até quitar" e "Reativar acesso" no ⋯ do modal, com `PainelConfirmacao`; o bloco "Acesso ao app" só explica onde ficam | Lote 1D (coordenador); a confirmar pelo Gustavo (**Decidido pelo Gustavo em 14/12: fica como está**) |
| D18.6 | Peça compartilhada | `ui/Tabela` ganhou `fim` (controle no fim da linha, fora do toque que abre) e `selecionada` | Claude (lote 1D) |

## Passos
- [x] 1. Modal, corpo, linha do tempo, barra de seleção e menu da linha; `FolhaDaCobranca` e `PainelDaCobranca` apagados — commit/run: —
- [x] 2. Regras puras e testes (`dominio/folhaDaCobranca`, `dominio/barraDeSelecaoDeCobrancas`, `ModalDaCobranca.test.tsx`) — commit/run: —
- [x] 3. Texto da Ajuda (`ajuda/conteudo.ts`: modal, barra de seleção, ⋯ da linha, lote, renegociar; título "Folha da cobrança" virou "Modal da cobrança", sem âncora que dependa dele), aviso do pagamento do saldo (`FolhaPagamentoDoSaldo`), `AGENTS.md` e `docs/design-e-front.md` atualizados — commit/run: —
- [x] 4. Guias em PDF regenerados (`node scripts/guias/gerar.mjs`, 14/12): só o `guia-treinador.pdf` mudou de conteúdo (o do aluno saiu igual em tamanho, só metadado, e foi devolvido ao da base) — commit/run: —
- [ ] 5. E2e: as 13+ specs do Financeiro mexidas e a nova `financeiro-barra-de-selecao.spec.ts` **ainda não rodaram**; como `ui/Tabela` é peça compartilhada, a suíte e2e inteira é obrigatória antes do push — commit/run: —
- [x] 6. Esc do modal (15/12): depois de trocar de cobrança (← →) o fechar voltava a uma entrada do histórico com a primeira cobrança e o modal reabria (`AbaCobrancas.fechar` devolve o endereço); `ui/Folha` ignora o Esc que outra camada (confirmação, balão, menu) já tratou; spec `esc-fecha-a-folha.spec.ts` (390 e 1280). Voltar do navegador após trocar (15/12): a troca por ← → fica em estado local (`trocada`) e o endereço mantém a cobrança com que o modal abriu, então o Voltar só fecha; recarregar volta à cobrança de abertura. Limite: `setParams` com Folha aberta em outras telas tem o mesmo risco — commit/run: —

## Fora do escopo
- Leitura de uma cobrança pelo id na API (o link direto depende da página carregada).

## O que ficou para trás
- "Pausar acesso" no modal chama `aoMudou` sem fechar o modal: se a lista recarregada não traz mais a cobrança na página (filtro ou ordem), o modal mostra "Cobrança não encontrada".
- O rótulo da avulsa na linha do tempo mudou de "Competência: Avulsa" para "Avulsa" (chip de `competenciaNaLista`); conferir se algum teste ou texto ainda espera o antigo.
- `ui/Tabela` ganhou `fim` e `selecionada`: peça compartilhada, suíte e2e inteira obrigatória (regra do e2e no `AGENTS.md`).
- Textos fora deste lote que ainda dizem "folha da cobrança": `treinador/financeiro/lembretes/QuemRecebe.tsx` ("o botão na folha da cobrança"), `FolhaDoLote.tsx` ("na folha da cobrança"), comentários de `CartaoPlanoContratado` e `InadimplentesPorAluno`, títulos de e2e e javadocs da API.
