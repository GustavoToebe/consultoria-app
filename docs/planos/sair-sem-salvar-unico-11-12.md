# Janela única "Sair sem salvar?"

Situação: Em andamento (código pronto, sem commit) · Onde: branch front/sair-sem-salvar-unico · Atualizado: 11/12/2026

## Objetivo
Uma janela só para "alterações não salvas" em todo o app, redesenhada (pedido do Gustavo de 11/12, noite): ícone âmbar e
título no corpo, texto curto com o nome do que se edita, "Sair sem salvar" discreto à esquerda, "Continuar editando" e
"Salvar e sair" à direita, empilhado no estreito. As regras de saída não mudam.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Componente único | `AvisoSairSemSalvar` (`ui/GuardaDeSaida.tsx`), desenhado pela variante nomeada `saida` do `PainelConfirmacao` (os outros diálogos não mudam; os mocks de `PainelConfirmacao` dos testes seguem valendo) | executor-front |
| D2 | Rótulos de outras perguntas | O seletor Treino/Dieta/Mobilidade ("Trocar de plano sem salvar?", Salvar e trocar / Cancelar / Descartar) e o Cancelar dos dados do aluno ("Descartar alterações?", Descartar / Continuar editando) usam a mesma janela com os rótulos de antes (`textos`), para os specs que clicam pelo texto continuarem valendo | executor-front |
| D3 | Texto | "Você tem [N] alterações não salvas[ em <nome>]." Número só onde o editor sabe de verdade (Início: `contarAlteracoes`). O "N alterações" da Folha da Pasta conta o que falta **publicar**, não o que não foi salvo: não entra | executor-front |
| D4 | Erro do "Salvar e sair" | A mesma mensagem de antes, agora como erro (ícone + vermelho, região viva) dentro da janela; o seletor mantém a dele, com o motivo | pedido |
| D5 | Salvando | O botão vira "Salvando…", desabilitado; Esc, clique fora, Continuar e Sair não fecham a janela até o salvar terminar (sem sair depois de a pessoa ter ficado) | executor-front |
| D6 | Perigo discreto | Texto `perigo` + lixeira, sem fundo; hover `perigoSuave`. Exceção à regra "vermelho só em texto só no menu ⋯" (4.4 do design), pedida pelo Gustavo para esta janela | Gustavo |
| D7 | Layout | Continua com duas saídas (sem "Salvar e sair"): o salvar do layout já sai sozinho; dar a terceira exige mexer no salvar do `EditorDeLayout` (frente editar-layout). Pendente de decisão | — |

## Passos
- [x] 1. `guarda.ts`: `registrar(id, salvar, sobre)` e `sobrePendente()` — teste em `ui/guarda.test.ts`
- [x] 2. `PainelConfirmacao` variante `saida` + `AvisoSairSemSalvar` novo (foco, Tab, Salvando…, erro, foco de volta ao principal depois da falha) — `ui/AvisoSairSemSalvar.test.tsx`
- [x] 3. Pontos de chamada: nome nos editores de plano, modelo, perfil, layout, contrato; Início com o número; seletor e dados do aluno na janela única
- [x] 4. e2e `app/e2e/sair-sem-salvar-unico.spec.ts` (treino, perfil 390/1280, layout; foco, Tab, empilhado)
- [x] 5. Specs existentes com a cópia ou a ordem antigas, mudadas pelo pedido (não para passar): `comunidade.spec.ts` (texto da janela) e `painel-sair-sem-salvar-hotfix.spec.ts` (ordem dos botões)
- [ ] 6. Commit por caminho — commit/run: —

Evidência (11/12, sem commit, base 73ddccea): tsc ✅; `npm run lint` ✅ (0 erros; 10 avisos antigos em testes de `dominio/`); jest completo
771 suítes / 18449 ✅; e2e porta 8831: 1ª rodada (27 specs, 725 testes) 699 ✅ e 16 ❌ (14 pela cópia ou ordem antigas, mudadas pelo
pedido; 1 intermitente do perfil sob carga, 12/12 isolado, sem trace; `regras-de-atencao.spec.ts:327` em 1280, interruptor do push,
sem relação com a janela e não conferido na main). Depois do ajuste do foco pós-falha: novo spec + hotfix do painel + seletor + série
que some + perfil + cadastro do aluno, 87/87 ✅. Revalidar depois do merge das frentes troca-planos-rapida, editar-layout e
folha-pasta-barra.

## Fora do escopo
- `beforeunload` (fechar/recarregar a aba): segue o aviso padrão do navegador, como pedido.
- "Sair da conta?" (`ui/ConfirmarSaida`) é outra pergunta (sair da conta), que só avisa das alterações: fica.
- Motivo exato do erro dentro da janela da guarda (hoje: "ver o motivo na barra do editor"): pedido manda manter a mensagem de hoje.

## O que ficou para trás
- D7: "Salvar e sair" no Editar layout depende de decisão (e da frente editar-layout).
