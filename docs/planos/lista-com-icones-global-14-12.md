# Lista com ícones em todo texto explicativo (D17)

Situação: Em andamento (código pronto, falta verde na e2e e `revisor`) · Onde: branch `lote/lista-icones` · Atualizado: 14/12/2026

## Objetivo
Todo texto explicativo de 2+ ideias do app vira `ui/ListaComIcones`: uma ideia por item, ícone à esquerda, colunas pela largura. Pedido do Gustavo (Plano-Mestre de 14/12, item D17).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D17 | Regra global: texto explicativo de 2+ ideias vira `ListaComIcones` | Registrada no `AGENTS.md` e em `docs/design-e-front.md` (4.20) | Gustavo, 14/12 |
| 1 | Peça evoluída | `itens {icone, texto, tom?}`, `colunas 1\|2\|3\|4\|'auto'`, `titulo`, `tom`, `larguraDisponivel`; exporta `colunasAutomaticas` e `TomDaLista`; o ícone é sempre `aria-hidden` | Claude (executor-front) |
| 2 | Não converter | Texto jurídico/LGPD, texto escrito pelo treinador, erro/validação/confirmação (`PainelConfirmacao`), subtítulo de 1 linha, `descricao` do `Cabecalho`, placeholder, PDF, estado vazio curto | Plano-Mestre |
| 3 | Dúvida | Converte se são claramente 2+ ideias; marca `[duvidoso]` para o Gustavo | Plano-Mestre |

## Passos
- [x] 1. Peça `ListaComIcones` evoluída + teste (11 casos) — commit `64f0e3e0`
- [x] 2. Regra no `AGENTS.md` e `docs/design-e-front.md`
- [x] 3. Conversão por pasta, 5 agentes (~80 textos em ~65 arquivos) — lista em [textos-explicativos-lista-com-icones-14-12.md](textos-explicativos-lista-com-icones-14-12.md)
- [x] 4. Specs ajustados (asserção mantida ou reforçada) e constantes mortas removidas
- [ ] 5. e2e nas telas tocadas e `sem-faixa-vazia` em 5 larguras × 3 temas
- [ ] 6. Revisão e subida

## Fora do escopo / adiado
- `CartaoExercicio` (legenda Cadência/Isometria), `LinhaDoExercicioSimples`, `ResumoDaSemana`, `ResumoDaSessao`, `TreinoEmLeitura`, `LinhaDoAlimento`, `FolhaAdicionarNaBiblioteca`, `FolhaNomeDoAlimento`, `AtualizacoesDaPasta`, `FormItemDeAtualizacao`: pertencem a outros lotes (2A/2B/2C); convertem lá se couber.
- `COMO_O_ALUNO_E_RECONHECIDO` (`dominio/importacaoDeCobrancas.ts`): candidato não convertido.
- Telas de Cobranças e detalhe: lote 1D.

## O que ficou para trás
- Nada foi visto renderizado: 390 px (quebra de linha) e os 3 temas não foram conferidos por quem converteu.
- O layout de 2 colunas do Catálogo decide pela largura da janela, não da área.
- Itens `[duvidoso]` para o Gustavo revisar (ver o arquivo de textos).
