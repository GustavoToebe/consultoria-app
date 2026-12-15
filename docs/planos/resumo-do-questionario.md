# Resumo do editor de questionário em cartões e selo

Situação: Concluída em 15/12/2026, sem commit (o coordenador sobe) · Onde: branch `front/resumo-do-questionario` (worktree `resumo-questionario`) · Atualizado: 15/12/2026

## Objetivo
No editor de questionário (Anamnese, Atualização, Inscrição), o bloco "Resumo" no fim do índice "Nesta página" deixa de ser
texto solto: os números viram cartões pequenos, a proporção de obrigatórias vira uma barra fina e a publicação vira selo,
o mesmo do cabeçalho. Só visual: os números e o estado são os de antes.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Cartões | "Seções", "Perguntas", "Obrigatórias", no desenho dos cartões do Resumo da mobilidade (`superficie2`, contorno `divisor`, rótulo pequeno em cima, número 22/28 semibold com `Texto numerico`); `flexBasis` 80: no índice de 240 px ficam dois em cima e o terceiro na linha toda | Gustavo (pedido de 14/12); a cópia local do estilo é da sessão (o arquivo da mobilidade está com outra sessão) |
| D2 | Barra | `ui/BarraProgresso` com o preenchido em `acao` sobre o trilho `acaoSuave` (o `acaoSuave` como preenchido some sobre `superficie2` nas claras), "N de M obrigatórias" embaixo; some sem pergunta | Gustavo; cor exata da sessão |
| D3 | Selo | "Publicado · vN" `sucesso` + "sem alterações"; "Alterações não publicadas" `atencao` + "vN publicada em dd/mm" (sem a data, sem detalhe); "Rascunho" neutro com o ponto. Regra em `dominio/resumoDoQuestionario.seloDaPublicacao` | Gustavo |
| D4 | Cabeçalho | Com tudo salvo (fora do "Salvo às HH:MM"), o selo do cabeçalho do editor de questionário é o mesmo `seloDaPublicacao` (antes: "Publicado vN", "Alterações não publicadas" neutro, "Ainda não publicado"). Os outros editores (`seloDoEditor` sem publicação) não mudam. O âmbar contraria a D12 de cores de destaque ("rascunho salvo é neutro"): vale o pedido do Gustavo, só neste editor | Gustavo (texto e cor); a sessão aplicou só no questionário |
| D5 | Item 4 (clicar em "Obrigatórias" filtra o índice) | Não entrou: pede estado de filtro, remapear posições do índice filtrado para a rolagem até a seção e a seção à vista, saída "mostrar todas" e o caso vazio; a meta de cada seção já diz "N obrigatórias" | Sessão (o pedido deixava de fora se não fosse simples) |
| D6 | Títulos | "Nesta página" e "Resumo" já são os dois `variante="secao"`: ficam | Sessão |

## Passos
- [x] 1. Regras: `contagensDoQuestionario`, `textoDasObrigatorias`, `seloDaPublicacao` (e testes) — commit/run: —
- [x] 2. Tela: rodapé do `IndiceDoQuestionario`, selo do cabeçalho no `EditorQuestionario`, `ponto` no `SeloDoEditor`/`BarraDoEditor` — commit/run: —
- [x] 3. E2e `editor-questionario-resumo.spec.ts` (três selos, números, barra) e ajuste do `editor-questionario-tela-larga.spec.ts` (o texto pedido mudou) — commit/run: —

## Fora do escopo
- Item 4 (D5).
- Extrair o cartão pequeno de número para `ui/` (o da mobilidade e o daqui são cópias): sugestão para o design system, depois que a sessão da mobilidade fechar.

## Verificação (15/12, worktree sem commit)
- `npm run typecheck` ✅; eslint dos arquivos tocados ✅; jest de `dominio/resumoDoQuestionario`, `dominio/barraDoEditor`, `treinador/questionarios` e `treinador/plano` ✅ (6 suítes, 50 testes).
- e2e (porta 8151, export com `--clear`, 4 workers): `editor-questionario-resumo` ✅ 6/6; `editor-questionario-tela-larga`, `editor-questionario-itens`, `questionarios-editor`, `telas-painel-editor-questionario-07-12`: 84 passaram e 9 falharam com 4 workers (máquina carregada; o conjunto das falhas mudou entre duas rodadas, incluindo casos de 390 px sem o índice), e os 9 passaram rodados um por vez: intermitência. Guarda `sem-faixa-vazia --grep Questionário` ✅ 15 passaram (as três rotas nas 5 larguras), 5 pulados (o redirecionamento das Configurações).
- Não conferido: tema areia (só tokens do tema; o e2e cobre escuro e claro), capturas (dispensadas), nativo.

## O que ficou para trás
- Item 4 (D5).
