# Limpeza do app do aluno (04/12)

Situação: Em revisão (PR aberto pela sessão principal: #a preencher) · Onde: branch `feat/aluno-limpeza` · Atualizado: 04/12/2026

## Objetivo
Tirar do app do aluno o que sobra e confunde: textos repetidos, cartões pintados e balões, sem mudar regra, API nem dado. Seis partes do Histórico, do treino e da Conta, mais a Mobilidade (com plano próprio).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Colunas da Conta na faixa larga | 2 colunas (3 só na `ultralarga`, na prática 3440), como Aparência e preferências: sem o cartão do plano, as seis peças em 3 colunas deixam ~114 px de vão em 1920 e o e2e aceita no máximo 80 (`dominio/colunasDaConta.ts`, `colunasDaConta.test.ts`) | Claude, pela medida; Gustavo confirmou em 04/12 |
| D2 | "Saiba mais" da sincronização | Abre uma `Folha` "Sincronização" (`aluno/conta/LinhaDaSincronizacao`), não um balão | Claude (04/12), para o Gustavo conferir no PR |
| D3 | Sua consultoria e Meus contratos | Ficam na ordem da Conta (Perfil, Sua consultoria, Meu plano, Meus contratos, …), sem lugar fixo à parte | Claude (04/12), para o Gustavo conferir no PR |
| D4 | Treino do dia na tela larga | `ArranjoDoDia` com `topoDoApoio` de 16 px (`TOPO_DA_COLUNA_DO_EXERCICIO`, o mesmo do Exercício) | Claude (04/12), para o Gustavo conferir no PR |
| D5 | API | Sem endpoint novo: tudo com os dados que a tela já tinha | Claude (04/12), para o Gustavo conferir no PR |
| D6 | Chip da data aberta | Cor de ação (`acaoSuave`, contorno `acao`, halo), como a sessão ativa do `SeletorDeSessoes`; registrado como exceção na 4.1 de `docs/design-e-front.md` | Claude, pelo precedente |

## Passos
- [x] 1. Avaliação física (Histórico do aluno): resumo em tabelinha (Última · Desde a anterior · Desde a primeira), lados iguais numa linha com o selo "Direito e esquerdo iguais", esquerdo contínuo com marcador quadrado e legenda no topo (`ui/GraficoLinha`), nota que abre dentro da tabela, "Comparar" ao lado do campo Medida; ficha do treinador sem mudança — branch `feat/aluno-limpeza-fisica` (commits b42e8c4e, f7fdcc59)
- [x] 2. Outras datas do treino: fileira de chips compactos com a data aberta em cor de ação (`aluno/DatasDaDivisao`) — branch `feat/aluno-limpeza-datas` (commit 56c6ad33)
- [x] 3. Peso, lista: tabela Data | Peso | vs. anterior, "Mais recente" em selo neutro, "—" no lugar de "Sem registro anterior" — branch `feat/aluno-limpeza-peso` (commit c3c9eedc)
- [x] 4. Peso, topo: um resumo compacto no lugar do cartão pintado (peso grande; "dd/mm · ▼ −1,1 kg desde dd/mm" na cor da meta; legenda "● No caminho da meta"), só no modo aluno do `treinador/CartaoPeso`; regras em `dominio/resumoDoPeso.ts` — branch `feat/aluno-limpeza-peso` (commit c3c9eedc)
- [x] 5. Registros e cargas: barra única, semana numa linha, treino que abre — branch `feat/aluno-limpeza-registros` (commits 9cb2c36f, 42303279)
- [x] 6. Conta: reorganizada (Meus dados no Perfil, zona de perigo num cartão pequeno, 2 colunas na larga, "Saiba mais" da sincronização em folha) — branch `feat/aluno-limpeza-conta` (commits 2c391e1a, 85c870fe)
- [x] Mobilidade: datas da mobilidade e da água no padrão das Outras datas (`aluno/DatasDaMobilidade`) e ✓ do item na regra de 11/11 (neutro no já feito, verde só no recém-marcado; D9 daquele plano) — plano próprio em [mobilidade-aluno-redesenho.md](mobilidade-aluno-redesenho.md) (branch `feat/mobilidade-aluno-redesenho`, commits 326713ce, 75739fb1, integrada aqui)
- [x] 7. Integração das branches `feat/aluno-limpeza-{fisica,peso,datas,registros,conta}` e da mobilidade em `feat/aluno-limpeza`, com merge da `origin/main` — commit 18522e4f
- [x] 8. Verificações no `feat/aluno-limpeza` já com a `origin/main` e o ✓ da Mobilidade (04/12): `tsc --noEmit` sem erro; `eslint` sem erro (12 avisos antigos em specs e testes que esta frente não tocou); jest 698 suítes e 17.531 testes; e2e das specs da área mais Mobilidade, Água, Dieta, Redes sociais e Comunidade, 521 testes: 450 passaram, 69 pulados (capturas só com pasta definida), 2 falharam na primeira rodada: `agua-do-aluno` esperava a frase "1 aguardando envio.", que a Conta nova não tem mais (spec ajustado para o selo "salvo no aparelho", passa) e `cores-historico-dieta` (escuro, 390), intermitente, que passou sozinha. Capturas locais em `capturas/aluno-limpeza` (fora do git) e 13 escolhidas em `app/e2e-capturas/aluno-limpeza`
- [ ] 9. PR — #a preencher

## Fora do escopo
- "Meta: X kg · faltam Y kg" no peso: o app só guarda a direção da meta (`MetaDoPeso` = `REDUZIR`/`AUMENTAR`/`SEM_META`); precisa de um alvo em kg salvo em algum lugar (API, migration). Decisão de produto do Gustavo (em Pendências soltas).

## O que ficou para trás
- (cada sobra também vai para "Pendências soltas" no README)
- Meta em kg do peso (acima): decisão do Gustavo.
- Sugestões para o design system: uma pílula de período compartilhada, com o texto do selo ("Desde dd/mm/aaaa") vindo de `dominio/historicoDoAluno.periodoDesdeOPrimeiro`; verificação de contraste alto dos chips em cor de ação e do resumo do peso pendente.
- Sem verificação em aparelho nativo (Android e iOS): só web.
