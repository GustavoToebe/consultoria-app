# Soma parcial na lista de modelos e no Início do aluno + Agenda do mês (PR único, 03/12)

Situação: Em andamento (CI e subida com o ok do Gustavo dado em 02/12) · Onde: branch `agenda-mes-03-12` (worktree `consultoria-app-agenda-mes`, rebaseada na `origin/main` 1ed1b0d3) · Atualizado: 03/12/2026

Fonte: pedido do Gustavo na conversa ("Soma parcial: na lista de modelos de dieta e no resumo do Início do aluno ... Card da Agenda com o mês todo ... Juntar as duas num PR só"). Validade: vale enquanto `dominio/dieta.ts` (`somar`, `textoDosItensSemKcal`), `dominio/listaDeModelosDeDieta.ts`, `dominio/resumoDoInicio.ts` e `ui/SeloComDica` não mudarem. Continuação do hotfix do total parcial (PR #128) e da melhoria do Por refeição (PR #129).

## Decisões
| # | Decisão | Valor |
| --- | --- | --- |
| D1 | Regra | a lista e o resumo seguem a regra única do total: somam só os itens com kcal; algum item sem kcal = soma parcial, nunca "—" nem zero; "—" só quando nenhum item da refeição, do dia ou da variação tem kcal |
| D2 | Lista de modelos de dieta (`FolhaUsarModeloDeDieta`) | "590 kcal · 3 refeições" + selo "parcial" (`ui/SeloComDica`, o mesmo visual do Total da opção A) ao lado da opção, não dentro (botão dentro da opção confunde o leitor de tela); clique, toque ou Enter/Espaço mostram os itens sem kcal em linha abaixo da opção (Esc fecha); `resumoDoModelo` devolve `{ texto, semKcal }` |
| D3 | Início do aluno (`CartaoDietaDeHoje`, web larga; o celular tem a linha compacta, sem kcal) | refeição e total do dia com a soma e o selo com balão (mouse em cima, foco do teclado e toque, como no Total da opção A); `RefeicaoDeHoje.semKcal` e `DietaDeHoje.totalSemKcal` |
| D4 | Planejamento (`metadadosDoModelo`, texto em `LinhaDaLista`) | "5 refeições · 1803 kcal (parcial)" em texto, sem balão (shortcut: `LinhaDaLista.metadados` é string; trocar se aceitar um nó) |
| D5 | `kcalSeCompleta` | saiu (não há mais lista estrita) |
| D6 | Balão do selo | `SeloComDica` ganhou `semBalao`: a lista da folha rola e cortava o balão da primeira linha (`position: fixed` foi tentado e descartado: dentro de antecessor com `transform`, como o diálogo e o conteúdo do aluno, desloca o balão); na lista a dica vai em linha |
| D7 | Agenda do mês | branch `agenda-mes-03-12`, plano `agenda-mes-03-12.md` (cartão do mês e auditoria do fuso), integrada à main sem conflito |

## Evidência (03/12, base 1ed1b0d3)
- `tsc` ✅, `expo lint` ✅ (0 erros, 10 avisos antigos), jest ✅ (494 suítes, 9156 testes; os de `dieta`, `listaDeModelosDeDieta`, `resumoDoInicio`, `modelos`, `agendaDoInicio`, `agendaFuso` incluídos).
- e2e (fila): `soma-parcial-lista-e-inicio-03-12` (novo, 8 ✅: mouse, teclado e toque; 390 e 1366, claro e escuro), `usar-modelo-de-dieta-folha`, `dieta-total-parcial-hotfix`, `dieta-totais-por-refeicao-01-12`, `dieta-opcoes-em-abas`, `dieta-editor-melhorias`, `fibra-do-alimento`, `aluno-layout-dieta`, `dieta-por-dia`, `inicio-aluno`, `aluno-layout-inicio`, `inicio-aluno-sessoes-concluidas`, `inicio-nulo-e-cobertura`, `agenda-fuso-03-12`, `inicio-agenda-lista`, `agenda-aluno-avisos`, `agenda-calendario`, `agenda-composicao`, `agenda-criar-unificado`, `agenda-balao-e-detalhes`, `tela-larga-inicio-alunos`. Na 1ª rodada 5 specs falharam fora da frente (rede do PC: `ERR_NETWORK_CHANGED`, `agenda-aluno-avisos` 390 e outras) e passaram na repetição: intermitência, não defeito.
- Capturas: `Documents\capturas\soma-parcial-e-agenda-03-12\{antes,depois}`.

## Limites
- Aniversários no cartão da Agenda só até 15 dias (a API só aceita 0, 3, 7 ou 15); mostrar o mês inteiro muda o contrato.
- Toque no selo em aparelho real e leitor de tela não verificados.
